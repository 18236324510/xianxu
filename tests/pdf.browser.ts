// Pass local test scores as command-line arguments. No PDF samples in git.
import { strict as assert } from "node:assert";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { PDFDocument } from "pdf-lib";
import { chromium, type Page } from "playwright";
import { chordAt, lesson, sounded, timeline, type Song } from "../src/music";
import type { Entry } from "../src/library";

async function record(page: Page) {
  return page.evaluate(
    () =>
      new Promise<Song>((ok, fail) => {
        const req = indexedDB.open("xianxu-v1");
        req.onsuccess = () => {
          const q = req.result
            .transaction("scores")
            .objectStore("scores")
            .get(location.hash.split("/")[1]);
          q.onsuccess = () => ok((q.result as Entry).song);
          q.onerror = () => fail(q.error);
          req.result.close();
        };
      }),
  );
}

async function followPages(page: Page, song: Song) {
  const beforeBreak = song.sections[1][0];
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const number = page.getByLabel("预览页码");
  const bar = (n: number) => button(`原谱第 ${n} 小节`);
  async function checkView(n: number, expected: number) {
    await page.locator(`[aria-label="原谱第 ${n} 小节"].active`).waitFor();
    const state = await page.evaluate(() => {
      const viewport = document
        .querySelector(".viewport")!
        .getBoundingClientRect();
      const active = document
        .querySelector(".source-bar.active")!
        .getBoundingClientRect();
      return {
        page: document.querySelector<HTMLSelectElement>(".page-nav select")!
          .value,
        spaceAbove: Math.round(active.top - viewport.top),
        spaceBelow: Math.round(viewport.bottom - active.bottom),
        readout: document.querySelector(".pdf-practice b")!.textContent,
      };
    });
    console.log("原谱跟随", state);
    assert.equal(state.page, String(expected));
    assert.ok(state.readout?.startsWith(`${n} / `));
    assert.ok(Math.min(state.spaceAbove, state.spaceBelow) > 60);
  }
  await bar(beforeBreak).click();
  await button("播放识别谱").click();
  await checkView(beforeBreak, 1);
  await checkView(beforeBreak + 1, 2);
  await button("暂停").click();
  await button("上一页").click();
  assert.equal(await number.inputValue(), "1");
  await button("下一页").click();
  assert.equal(await number.inputValue(), "2");
  await bar(song.bars.length).click();
  await button("播放识别谱").click();
  await button("播放识别谱").waitFor();
  await checkView(1, 1);
  assert.equal(await number.inputValue(), "1");
}

async function check() {
  const [app, ...files] = process.argv.slice(2);
  const web = app.startsWith("http");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      offline: !web,
      viewport: { width: 1536, height: 1050 },
    });
    page.setDefaultTimeout(9500);
    const errors: string[] = [];
    page.on("dialog", (d) => {
      if (d.type() !== "confirm") {
        errors.push("unexpected document action");
        void d.dismiss();
      }
    });
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url()) && !r.isNavigationRequest())
        errors.push(r.url());
    });
    await page.addInitScript(() => {
      window.addEventListener(
        "beforeprint",
        () => (document.body.dataset.printed = "yes"),
      );
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (
        this: AudioNode,
        target: AudioNode,
        ...args: number[]
      ) {
        if (target instanceof AudioDestinationNode) {
          const meter = this.context.createAnalyser();
          Reflect.apply(connect, this, [meter]);
          const buffer = new Float32Array(meter.fftSize);
          const name = this instanceof GainNode ? "click" : "pluck";
          setInterval(() => {
            meter.getFloatTimeDomainData(buffer);
            const peak = Math.max(...buffer);
            if (peak > Number(document.body.dataset[name] || 0))
              document.body.dataset[name] = String(peak);
          }, 25);
        }
        return Reflect.apply(connect, this, [target, ...args]);
      } as typeof connect;
    });
    const btn = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const file = page.locator("input[type=file]");
    const start = () => btn("导入 PDF 并识谱").click();
    const saved = () => page.getByText(/原谱 \d+ 页已存入本机曲库/).waitFor();
    const ready = () =>
      page.waitForFunction(
        () =>
          document.querySelectorAll(".source-page img").length > 0 &&
          Array.from(
            document.querySelectorAll<HTMLImageElement>(".source-page img"),
          ).every((i) => i.naturalWidth > 0),
      );
    const open = async () => {
      await btn("导入音频 / PDF").click();
      await btn("PDF 曲谱").click();
    };
    await page.goto(web ? app : pathToFileURL(app).href);
    for (const [i, path] of files.entries()) {
      const bytes = await readFile(path);
      const pages = (await PDFDocument.load(bytes)).getPageCount();
      const begin = performance.now();
      if (i === 0) {
        await open();
        await file.setInputFiles(path);
      } else {
        const dataTransfer = await page.evaluateHandle((base64) => {
          const dt = new DataTransfer();
          dt.items.add(
            new File(
              [Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))],
              "异名练习.pdf",
              { type: "application/pdf" },
            ),
          );
          return dt;
        }, bytes.toString("base64"));
        await page.locator(".app").dispatchEvent("drop", { dataTransfer });
        await dataTransfer.dispose();
      }
      await start();
      await saved();
      await ready();
      const song = await record(page);
      const notes = song.bars.flatMap((b) => b.notes);
      console.log({
        pages,
        ms: Math.round(performance.now() - begin),
        bars: song.bars.length,
        sections: song.sections,
        notes: notes.length,
        swipes: notes.filter((n) => n.sweep).length,
        uncertain: song.bars.filter((b) => b.uncertain).length,
        short: song.bars.filter((b) => b.ticks === 8).length,
        key: song.key,
        bpm: song.bpm,
        capo: song.capo,
        seconds: (timeline(song).length * 15) / song.bpm,
      });
      if (process.env.PDF_QA)
        await writeFile(
          `${process.env.PDF_QA}-${i}.json`,
          JSON.stringify(song),
        );
      assert.equal(await page.locator(".source-page").count(), pages);
      assert.equal(await page.locator(".source-bar").count(), song.bars.length);
      assert.ok(notes.length > 0);
      for (const b of song.bars)
        for (const n of b.notes)
          assert.ok(
            n.at < (b.ticks ?? 16) && sounded(n, chordAt(b, n.at)).length,
          );
      if (process.env.LESSON_INDEX === String(i)) {
        const sound = (s: Song) =>
          s.bars.map((b) =>
            b.notes.map((n) => [n.at, sounded(n, chordAt(b, n.at))]),
          );
        assert.deepEqual(sound(song), sound(lesson));
      }
      await page.reload();
      await ready();
      assert.deepEqual(await record(page), song);
      if (pages === 2 && song.sections.length === 2)
        await followPages(page, song);
      await page.getByLabel("预览尺寸").selectOption("125");
      for (let k = 1; k <= pages; k++) {
        await page.getByLabel("预览页码").selectOption(String(k));
        const pageImage = page.getByAltText(`PDF 原谱第 ${k} 页`, {
          exact: true,
        });
        await pageImage.waitFor();
        assert.equal(await page.getByLabel("预览页码").inputValue(), String(k));
        const measure = page
          .locator(".source-page")
          .nth(k - 1)
          .locator(".source-bar")
          .first();
        await measure.click();
        await btn("播放识别谱").click();
        await page.waitForFunction(
          () => Number(document.body.dataset.pluck) > 0.02,
        );
        await page.waitForTimeout(350);
        await btn("暂停").click();
        console.log(
          "原谱页",
          k,
          await page.locator(".pdf-practice b").innerText(),
          "峰值",
          await page.evaluate(() => document.body.dataset.pluck),
        );
        await page.evaluate(() => delete document.body.dataset.pluck);
      }
      const print = await page.pdf({
        preferCSSPageSize: true,
        printBackground: true,
      });
      assert.equal((await PDFDocument.load(print)).getPageCount(), pages);
      if (process.env.PDF_QA)
        await writeFile(`${process.env.PDF_QA}-${i}-print.pdf`, print);
      await page.evaluate(() => delete document.body.dataset.printed);
      await btn("打印").click();
      await page.waitForFunction(() => document.body.dataset.printed === "yes");
      await page.reload();
      await ready();
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        btn("下载原 PDF").click(),
      ]);
      assert.ok((await readFile(await download.path())).equals(bytes));
      if (i === 0) {
        await page.getByLabel("预览页码").selectOption("1");
        await page.getByLabel("预览尺寸").selectOption("width");
        await btn("原谱第 1 小节").click();
        await btn("播放识别谱").click();
        await page.mouse.move(20, 20);
        await page.locator('[aria-label="原谱第 2 小节"].active').waitFor();
        if (process.env.SCREENSHOT)
          await page.screenshot({ path: process.env.SCREENSHOT });
        await btn("暂停").click();
        await page.getByLabel("原谱跟练速度").selectOption("0.5");
        await btn("原谱节拍器").click();
        await page.getByLabel("读谱节拍音量").fill("40");
        await btn("播放识别谱").click();
        await page.waitForFunction(
          () => Number(document.body.dataset.click) > 0.01,
        );
        await btn("暂停").click();
        await page.getByLabel("打印版本").selectOption("full");
        assert.equal(await page.locator(".measure").count(), song.bars.length);
        const [exported] = await Promise.all([
          page.waitForEvent("download"),
          btn("下载 PDF").click(),
        ]);
        assert.equal(
          (
            await PDFDocument.load(await readFile(await exported.path()))
          ).getPageCount(),
          await page.locator(".sheet").count(),
        );
        await page.getByLabel("打印版本").selectOption("original");
        await btn("原谱第 2 小节").click();
        await btn("跟练与校订").click();
        assert.equal(await page.locator(".left b").innerText(), "2");
        assert.equal(
          await page.getByLabel("节拍器音量", { exact: true }).inputValue(),
          "40",
        );
        await btn("播放").click();
        await page.waitForFunction(
          () => Number(document.body.dataset.pluck) > 0.02,
        );
        await btn("暂停").click();
        await btn("校订").click();
        await page.locator('input[name="bpm"]').fill("94");
        await btn("保存校订").click();
        await page.getByText("已保存校订", { exact: true }).waitFor();
        await btn("我的曲库").click();
        await page.reload();
        await ready();
        const edited = await record(page);
        assert.equal(edited.bpm, 94);
        assert.equal(edited.edited, true);
        const [original] = await Promise.all([
          page.waitForEvent("download"),
          btn("下载原 PDF").click(),
        ]);
        assert.ok((await readFile(await original.path())).equals(bytes));
      }
    }
    const fixture = await PDFDocument.create();
    const blank = fixture.addPage([500, 350]);
    const png = await fixture.embedPng(await page.locator("nav").screenshot());
    blank.drawImage(png, { x: 10, y: 150, width: 480, height: 28 });
    fixture.addJavaScript("test", "alert('script should not run')");
    await open();
    await file.setInputFiles({
      name: "仅图像.pdf",
      buffer: Buffer.from(await fixture.save()),
      mimeType: "application/pdf",
    });
    await start();
    await saved();
    await ready();
    assert.equal((await record(page)).bars.length, 0);
    assert.equal(await btn("跟练与校订").count(), 0);
    await btn("开节拍器").click();
    await page.waitForFunction(
      () => Number(document.body.dataset.click) > 0.02,
    );
    await btn("暂停").click();
    await page.reload();
    await ready();
    const before = await page.locator(".track").count();
    for (const invalid of [
      Buffer.from("not a document"),
      Buffer.from("%PDF-invalid"),
      ...(process.env.LOCKED ? [await readFile(process.env.LOCKED)] : []),
    ]) {
      await open();
      await file.setInputFiles({
        name: "错误.pdf",
        buffer: invalid,
        mimeType: "application/pdf",
      });
      await start();
      console.log(await page.getByRole("alert").innerText());
      await btn("关闭").click();
    }
    assert.equal(await page.locator(".track").count(), before);
    page.once("dialog", (d) => d.accept());
    await page.locator(".track.chosen").getByLabel("删除").click();
    await page.waitForFunction(
      (n) => document.querySelectorAll(".track").length < n,
      before,
    );
    assert.deepEqual(errors, []);
    console.log(
      "PDF 逐页显示、跟播、校订、刷新、原件字节、下载与打印、图片回退、异常和删除通过，零外部请求",
    );
  } finally {
    await browser.close();
  }
}
void check();
