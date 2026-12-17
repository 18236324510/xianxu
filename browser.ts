// Build first. Optional arguments: HTML path and an additional user-supplied audio file.
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { wav } from "./fixtures";

async function verify() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 768 },
      offline: true,
    });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    await page.addInitScript(() => {
      // Measure rendered PCM downstream of the guitar compressor.
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (
        this: AudioNode,
        target: AudioNode,
        ...args: number[]
      ) {
        if (target instanceof AudioDestinationNode) {
          const analyser = this.context.createAnalyser();
          Reflect.apply(connect, this, [analyser]);
          const buf = new Float32Array(analyser.fftSize);
          window.setInterval(() => {
            analyser.getFloatTimeDomainData(buf);
            const max = Math.max(...buf);
            if (max > Number(document.body.dataset.peak || 0))
              document.body.dataset.peak = String(max);
          }, 25);
        }
        return Reflect.apply(connect, this, [target, ...args]);
      } as typeof connect;
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        this.ontimeupdate = () =>
          (document.body.dataset.audioTime = String(this.currentTime));
        return play.call(this);
      };
    });
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const toggle = (name: string) =>
      page.getByRole("switch", { name, exact: true }).click();
    const label = (name: string) => page.getByLabel(name, { exact: true });
    await page.goto(pathToFileURL(process.argv[2] ?? "build/Guitar.html").href);
    await page.waitForSelector(".play");
    const personal = (await page.locator("h1").innerText()) === "故乡";
    if (personal) {
      assert.equal(await page.locator(".measure").count(), 92);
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
    await button("播放").click();
    await page.waitForFunction(() => Number(document.body.dataset.peak) > 0.02);
    await page.waitForFunction(
      () => document.querySelector("time")?.textContent === "0:01",
    );
    await button("暂停").click();
    console.log(
      "播放峰值",
      await page.locator("body").getAttribute("data-peak"),
    );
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
    if (personal) {
      await button("主歌 A").click();
      await label("播放音源").selectOption("合奏");
      await label("播放速度").selectOption("0.5");
      await button("播放").click();
      await page.waitForFunction(
        () => Number(document.body.dataset.audioTime) > 55,
      );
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
    if (process.env.PRINT_FILE)
      await page.pdf({ path: process.env.PRINT_FILE, preferCSSPageSize: true });
    await button("导出").click();
    const download = page.waitForEvent("download");
    await button("导出 MIDI").click();
    assert.match((await download).suggestedFilename(), /\.mid$/);
    await button("关闭").click();
    async function submit() {
      await button("生成吉他谱").click();
      await page
        .locator("dialog")
        .waitFor({ state: "detached", timeout: 45000 });
      console.log(
        await page.locator("h1").innerText(),
        await page.locator(".meta").innerText(),
      );
    }
    if (process.argv[3]) {
      await button("导入音频").click();
      await page.locator("input[type=file]").setInputFiles(process.argv[3]);
      await submit();
      assert.equal(await page.locator(".tag").innerText(), "自动编配");
    }
    for (const single of [false, true]) {
      await button("导入音频").click();
      if (single) await button("单音旋律").click();
      await page
        .locator("input[type=file]")
        .setInputFiles({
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
    await button("我的曲库").click();
    await page.locator(".entry button").filter({ hasText: "独奏" }).click();
    assert.ok((await page.locator(".single b").innerText()).includes("2 品"));
    assert.deepEqual(errors, []);
    console.log("离线播放、循环回跳、导出、导入、校订持久化通过");
  } finally {
    await browser.close();
  }
}
void verify();
