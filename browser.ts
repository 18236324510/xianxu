// Build first. Optional arguments: HTML path or loopback root URL, then a local audio file.
import { chromium, type Browser } from "playwright";
import { PDFDocument } from "pdf-lib";
import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { mixedExample, wav } from "./fixtures";

async function upgrade(browser: Browser, legacy: string, next: string) {
  const temp = await mkdtemp(join(tmpdir(), "guitar-upgrade-"));
  const file = join(temp, "Guitar.html");
  const context = await browser.newContext({ offline: true });
  try {
    await copyFile(legacy, file);
    const page = await context.newPage();
    await page.goto(pathToFileURL(file).href);
    await page.getByLabel("校订", { exact: true }).click();
    await page.locator('input[name="bpm"]').fill("88");
    await page.getByText("保存校订", { exact: true }).click();
    await page.getByText("已保存校订", { exact: true }).waitFor();
    const hasPair = (await page.locator("h1").innerText()) === "故乡";
    const oldEngine =
      hasPair &&
      !JSON.parse((await page.locator("#library").textContent())!)[1]
        .rhythmVersion;
    if (hasPair) {
      await page.getByRole("button", { name: "已校订", exact: true }).click();
      await page.locator(".compare button").click();
      await page.getByLabel("校订", { exact: true }).click();
      await page.locator('input[name="bpm"]').fill("85");
      await page.getByText("保存校订", { exact: true }).click();
      await page.getByText("85 BPM", { exact: true }).waitFor();
    }
    await page.getByText("导入音频", { exact: true }).click();
    await page.locator("input[type=file]").setInputFiles({
      name: "旧版练习.wav",
      buffer: wav(),
      mimeType: "audio/wav",
    });
    await page.getByText("生成吉他谱", { exact: true }).click();
    await page.getByText(/已存入本机曲库/).waitFor();
    await page.getByLabel("校订", { exact: true }).click();
    await page.locator('input[name="bpm"]').fill("84");
    await page.getByText("保存校订", { exact: true }).click();
    await page.getByText("已保存校订", { exact: true }).waitFor();
    await page.close();
    await copyFile(next, file);
    const updated = await context.newPage();
    await updated.goto(pathToFileURL(file).href);
    await updated.getByText("88 BPM", { exact: true }).waitFor();
    await updated.getByText("我的曲库", { exact: true }).click();
    if (hasPair) {
      const old = updated
        .locator('.track-info[title="故乡"]')
        .filter({
          hasText: oldEngine ? "自动编配 · 旧版" : "自动编配 · 已校订",
        });
      await old.click();
      await updated.getByText(/85 BPM/).waitFor();
      assert.equal(
        await updated.locator(".chosen [aria-label=恢复]").count(),
        oldEngine ? 0 : 1,
      );
      if (oldEngine) {
        await updated
          .locator(".track-info")
          .filter({ hasText: "自动编配 · 92 小节" })
          .click();
        await updated.getByText(/71\.03 BPM/).waitFor();
      }
    }
    await updated.getByText("旧版练习", { exact: true }).click();
    await updated.getByText("重新分析", { exact: true }).click();
    await updated.getByText("生成并另存新谱", { exact: true }).click();
    await updated.getByText(/已存入本机曲库/).waitFor();
    await updated.reload();
    await updated
      .locator(".chosen")
      .filter({ hasText: "旧版练习 · 重析" })
      .waitFor();
    await updated.getByText("开始练习", { exact: true }).click();
    await updated.getByText("96 BPM", { exact: true }).waitFor();
    await updated.getByText("我的曲库", { exact: true }).click();
    await updated.getByText("旧版练习", { exact: true }).click();
    await updated.getByText("开始练习", { exact: true }).click();
    await updated.getByText("84 BPM", { exact: true }).waitFor();
    await updated.getByLabel("播放音源").selectOption("原音");
    await updated.getByLabel("播放", { exact: true }).click();
    await updated.getByText("0:01", { exact: true }).waitFor();
    console.log(
      "同路径升级、重新分析另存 96 BPM、旧版 84 BPM 校订与原音播放通过",
    );
  } finally {
    await context.close();
    await rm(temp, { recursive: true, force: true });
  }
}

async function verify() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const file = process.argv[2] ?? "build/Guitar.html";
    const web = /^http:\/\/127\.0\.0\.1:\d+\/$/.test(file);
    if (!web && process.env.LEGACY_FILE)
      await upgrade(browser, process.env.LEGACY_FILE, file);
    const page = await browser.newPage({
      viewport: { width: 1366, height: 768 },
      offline: !web,
    });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (r) => {
      if (
        web &&
        r.url() === file &&
        r.isNavigationRequest() &&
        r.method() === "GET"
      )
        return;
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    await page.addInitScript(() => {
      window.addEventListener(
        "beforeprint",
        () => (document.body.dataset.printed = "yes"),
      );
      // Sample each output separately: guitar after compression, clicks after gain.
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (
        this: AudioNode,
        target: AudioNode,
        ...args: number[]
      ) {
        if (target instanceof AudioDestinationNode) {
          const key = this instanceof GainNode ? "clickPeak" : "peak";
          const analyser = this.context.createAnalyser();
          Reflect.apply(connect, this, [analyser]);
          const buf = new Float32Array(analyser.fftSize);
          window.setInterval(() => {
            analyser.getFloatTimeDomainData(buf);
            const max = Math.max(...buf);
            if (max > Number(document.body.dataset[key] || 0))
              document.body.dataset[key] = String(max);
          }, 25);
        }
        return Reflect.apply(connect, this, [target, ...args]);
      } as typeof connect;
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        this.ontimeupdate = () => {
          document.body.dataset.audioTime = String(this.currentTime);
          document.body.dataset.mediaVolume = String(this.volume);
        };
        return play.call(this);
      };
    });
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const toggle = (name: string) =>
      page.getByRole("switch", { name, exact: true }).click();
    const label = (name: string) => page.getByLabel(name, { exact: true });
    const fretMarks = (bar: number) =>
      page
        .locator(`[data-bar="${bar}"] text[paint-order="stroke"]`)
        .allTextContents();
    const allFrets = ["0", "2", "3", "2", "2", "2", "3", "2"];
    await page.goto(web ? file : pathToFileURL(file).href);
    await page.waitForSelector(".play");
    if (web) {
      assert.equal(await page.locator("h1").innerText(), "山间来信");
      assert.equal(await page.locator("#library").textContent(), "[]");
      assert.equal(await page.locator("#recording").textContent(), "");
    }
    const personal = (await page.locator("h1").innerText()) === "故乡";
    if (!personal) {
      assert.deepEqual(await fretMarks(4), Array(8).fill("×"));
      await toggle("显示全部品位");
      assert.deepEqual(await fretMarks(4), allFrets);
      await toggle("显示全部品位");
    }
    if (personal) {
      assert.equal(await page.locator(".measure").count(), 92);
      assert.deepEqual((await fretMarks(2)).slice(-4), ["×", "0", "×", "0"]);
      await button("主歌 A").click();
      await button("参考校订").click();
      console.log(await page.locator(".compare").innerText());
      await page.locator(".compare button").click();
      await page.waitForFunction(
        () => document.querySelector(".left b")?.textContent === "17",
      );
      await button("自动编配").click();
      await page.locator(".compare button").click();
      await button("前奏").click();
    }
    const volume = label("节拍器音量");
    assert.equal(await volume.inputValue(), "75");
    const peak = () =>
      page.evaluate(() => Number(document.body.dataset.clickPeak || 0));
    await toggle("预备拍");
    await volume.fill("0");
    await button("播放").click();
    await page.waitForFunction(
      () => document.querySelector(".play")?.textContent === "3",
    );
    assert.equal(await peak(), 0, "静音预备拍仍有倒数");
    await volume.fill("100");
    await page.waitForFunction(
      () => Number(document.body.dataset.clickPeak) > 0.1,
    );
    const countPeak = await peak();
    await volume.fill("0");
    await toggle("节拍器");
    await page.waitForFunction(
      () => document.querySelector(".play")?.textContent === "1",
    );
    await page.evaluate(() => delete document.body.dataset.clickPeak);
    await page.waitForFunction(() => Number(document.body.dataset.peak) > 0.02);
    await page.waitForFunction(
      () => document.querySelector("time")?.textContent === "0:01",
    );
    assert.equal(await peak(), 0, "节拍声已静音，吉他仍播放");
    await volume.fill("25");
    await page.waitForFunction(
      () => Number(document.body.dataset.clickPeak) > 0.02,
    );
    const quarter = await peak();
    await volume.fill("100");
    await page.waitForFunction(
      () => Number(document.body.dataset.clickPeak) > 0.1,
    );
    const full = await peak();
    assert.ok(quarter / full > 0.22 && quarter / full < 0.28);
    console.log("预备拍、25%、100% 节拍峰值", countPeak, quarter, full);
    await volume.fill("0");
    await page.waitForTimeout(120); // Drain the analyser's ~46 ms sample window.
    await page.evaluate(() => {
      delete document.body.dataset.clickPeak;
      delete document.body.dataset.peak;
    });
    await page.waitForTimeout(1100); // More than a beat for either built-in song.
    assert.equal(await peak(), 0);
    assert.equal(await label("音量").inputValue(), "0.8");
    assert.ok(
      Number(await page.locator("body").getAttribute("data-peak")) > 0.02,
    );
    await button("暂停").click();
    console.log(
      "播放峰值",
      await page.locator("body").getAttribute("data-peak"),
    );
    await page.reload();
    assert.equal(await volume.inputValue(), "0");
    await button("重置设置").click();
    assert.equal(await volume.inputValue(), "75");
    await label("播放速度").selectOption("1.5");
    await toggle("A-B 循环");
    await label("循环终点").selectOption("1");
    await toggle("预备拍");
    await toggle("节拍器");
    await button("播放").click();
    await page.waitForFunction(
      () => document.querySelector(".play")?.textContent === "4",
    );
    await page.waitForFunction(
      () => document.querySelector("time")?.textContent === "0:02",
    );
    await page.waitForFunction(
      () => document.querySelector("time")?.textContent === "0:00",
    );
    await button("暂停").click();
    await toggle("预备拍");
    await toggle("A-B 循环");
    await volume.fill("37");
    if (personal) {
      await button("主歌 A").click();
      await label("播放音源").selectOption("合奏");
      await label("播放速度").selectOption("0.5");
      await button("播放").click();
      await page.waitForFunction(
        () => Number(document.body.dataset.audioTime) > 55,
      );
      await volume.fill("0");
      await page.waitForFunction(
        () => Number(document.body.dataset.audioTime) > 55.5,
      );
      const media = Number(
        await page.locator("body").getAttribute("data-media-volume"),
      );
      assert.ok(Math.abs(media - 0.8 * 0.54) < 0.0001);
      await volume.fill("37");
      await button("暂停").click();
      const audio = Number(
        await page.locator("body").getAttribute("data-audio-time"),
      );
      const grid =
        (Number(await label("播放进度").inputValue()) * 0.01 * 92 * 240) /
          71.03 +
        0.37;
      console.log("慢速合奏：媒体时间与光标时间", audio, grid);
      assert.ok(Math.abs(audio - grid) < 0.35);
      await label("播放音源").selectOption("原音");
      await button("尾奏").click();
      await button("播放").click();
      await page.waitForFunction(
        () => Number(document.body.dataset.audioTime) > 284,
      );
      await button("暂停").click();
    }
    async function checkPDF(name: string) {
      const pages = await page.locator(".sheet").count();
      assert.ok(pages > 0);
      const [d] = await Promise.all([
        page.waitForEvent("download"),
        button("下载 PDF").click(),
      ]);
      assert.match(d.suggestedFilename(), /\.pdf$/);
      const bytes = await readFile(await d.path());
      assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
      const doc = await PDFDocument.load(bytes);
      assert.equal(doc.getPageCount(), pages);
      for (const p of doc.getPages()) {
        assert.ok(Math.abs(p.getWidth() - 595.28) < 1);
        assert.ok(Math.abs(p.getHeight() - 841.89) < 1);
      }
      if (process.env.PDF_DIR)
        await d.saveAs(join(process.env.PDF_DIR, name + ".pdf"));
      const print = await page.pdf({
        path: process.env.PDF_DIR
          ? join(process.env.PDF_DIR, name + "-print.pdf")
          : undefined,
        preferCSSPageSize: true,
      });
      assert.equal((await PDFDocument.load(print)).getPageCount(), pages);
      console.log(d.suggestedFilename(), pages, "页，下载与打印分页一致");
    }
    const previous = await label("播放进度").inputValue();
    await button("我的曲库").click();
    await page.waitForSelector(".catalog");
    assert.equal(await page.locator("dialog,footer").count(), 0);
    await button("下一页").click();
    await label("预览尺寸").selectOption("fit");
    assert.equal(await label("预览页码").inputValue(), "2");
    await checkPDF("built-in");
    await button("练习室").click();
    assert.equal(await label("播放进度").inputValue(), previous);
    await button("导出").click();
    const download = page.waitForEvent("download");
    await button("导出 MIDI").click();
    assert.match((await download).suggestedFilename(), /\.mid$/);
    await button("预览、下载 PDF 或打印").click();
    if (personal) {
      await page.locator(".track-info").filter({ hasText: "自动编配" }).click();
      await checkPDF("auto");
      await label("打印版本").selectOption("numbers");
      await checkPDF("auto-numbers");
      await label("打印版本").selectOption("full");
      await label("搜索曲库").fill("山间");
      assert.equal(await page.locator(".track").count(), 1);
      await checkPDF("lesson");
    }
    assert.deepEqual(await fretMarks(4), Array(8).fill("×"));
    await label("打印版本").selectOption("numbers");
    assert.deepEqual(await fretMarks(4), allFrets);
    await checkPDF("lesson-numbers");
    await label("打印版本").selectOption("full");
    await button("练习室").click();
    async function submit() {
      const start = performance.now();
      await button("生成吉他谱").click();
      await page
        .locator("dialog")
        .waitFor({ state: "detached", timeout: 45000 });
      console.log(
        `制谱至打开 ${Math.round(performance.now() - start)} ms`,
        await page.locator("h1").innerText(),
        await page.locator(".meta").innerText(),
      );
    }
    if (process.argv[3]) {
      await button("导入音频").click();
      await page.locator("input[type=file]").setInputFiles(process.argv[3]);
      await submit();
      assert.equal(await page.locator(".tag").innerText(), "自动编配");
      if (personal && process.env.CHECK_EMBEDDED) {
        await page.getByText(/已存入本机曲库/).waitFor();
        assert.ok(
          await page.evaluate(async () => {
            const original = JSON.parse(
              document.getElementById("library")!.textContent!,
            )[1];
            const songs = await new Promise<{ song: typeof original }[]>(
              (resolve, reject) => {
                const req = indexedDB.open("xianxu-v1");
                req.onsuccess = () => {
                  const all = req.result
                    .transaction("scores")
                    .objectStore("scores")
                    .getAll();
                  all.onsuccess = () => resolve(all.result);
                  all.onerror = () => reject(all.error);
                  req.result.close();
                };
              },
            );
            return (
              JSON.stringify(songs[0].song.bars) ===
              JSON.stringify(original.bars)
            );
          }),
        );
        console.log("音频重新导入与内置自动谱逐事件完全一致");
      }
    }
    await button("导入音频").click();
    await page.locator("input[type=file]").setInputFiles({
      name: "交替节奏.wav",
      buffer: wav(false, mixedExample().pcm),
      mimeType: "audio/wav",
    });
    await submit();
    await button("2 · 扫弦").click();
    await button("播放").click();
    await page.waitForFunction(
      () => document.querySelector(".left b")?.textContent === "3",
    );
    await button("暂停").click();
    await button("我的曲库").click();
    await checkPDF("mixed");
    await button("继续练习").click();
    await button("校订").click();
    await button("↑ 回扫").click();
    await button("保存校订").click();
    await page.getByText("已保存校订", { exact: true }).waitFor();
    // Explicit numbers written by an editor, including a new two-note pluck.
    await button("1 · 分解").click();
    await button("校订").click();
    await label("选择弦").selectOption("3");
    await label("选择品").selectOption("2");
    await button("写入").click();
    await label("选择弦").selectOption("2");
    await label("选择品").selectOption("0");
    await button("叠加此弦").click();
    await button("保存校订").click();
    assert.deepEqual((await fretMarks(1)).slice(0, 2), ["×", "0"]);
    await button("我的曲库").click();
    assert.deepEqual((await fretMarks(1)).slice(0, 2), ["×", "0"]);
    await checkPDF("dyad");
    await label("打印版本").selectOption("numbers");
    await button("继续练习").click();
    assert.deepEqual((await fretMarks(1)).slice(0, 2), ["2", "0"]);
    for (const single of [false, true]) {
      await button("导入音频").click();
      if (single) await button("单音旋律").click();
      await page.locator("input[type=file]").setInputFiles({
        name: single ? "独奏.wav" : "独立和声.wav",
        buffer: wav(single),
        mimeType: "audio/wav",
      });
      await submit();
      assert.equal(await page.locator(".measure").count(), single ? 2 : 4);
    }
    await button("校订").click();
    await label("选择品").selectOption("2");
    await button("写入").click();
    await button("保存校订").click();
    await page.waitForFunction(
      () =>
        document.querySelector('[role="status"]')?.textContent === "已保存校订",
    );
    await page.reload();
    assert.equal(await volume.inputValue(), "37");
    await button("我的曲库").click();
    await button("已导入").click();
    await page.locator(".track-info").filter({ hasText: "独立和声" }).click();
    await checkPDF("import");
    await button("已校订").click();
    await page.locator(".track-info").filter({ hasText: "独奏" }).click();
    await page.reload();
    await page.locator(".chosen").filter({ hasText: "独奏" }).waitFor();
    assert.ok((await fretMarks(1)).every((t) => /^\d+$/.test(t)));
    await checkPDF("edited");
    await button("开始练习").click();
    assert.ok((await page.locator(".single b").innerText()).includes("2 品"));
    // A real window.print() holds the print session open in headless Chrome.
    // Verify that button only after the print-to-PDF checks have completed.
    await button("我的曲库").click();
    await page.evaluate(() => delete document.body.dataset.printed);
    await button("打印").click();
    await page.locator('body[data-printed="yes"]').waitFor();
    assert.deepEqual(errors, []);
    console.log(
      web ? "托管版" : "离线版",
      "播放、循环回跳、导出、导入、校订持久化通过",
    );
  } finally {
    await browser.close();
  }
}
void verify();
