// Browser regression with synthetic media only. Real share sites are not a
// deterministic test fixture. Run with a display and a built local web edition.
import { chromium, type Page } from "playwright";
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { mixedExample, wav } from "./fixtures";

async function records(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ name: string; media?: string; recording?: string }[]>(
        (resolve, reject) => {
          const request = indexedDB.open("xianxu-v1");
          request.onsuccess = () => {
            const all = request.result
              .transaction("scores")
              .objectStore("scores")
              .getAll();
            all.onerror = () => reject(all.error);
            all.onsuccess = () =>
              resolve(
                all.result.map((e) => ({
                  name: e.song.title,
                  media: e.file?.type,
                  recording: e.song.recording,
                })),
              );
            request.result.close();
          };
        },
      ),
  );
}

async function check() {
  const browser = await chromium.launch({
    channel: "chrome",
    headless: false,
    args: [
      "--auto-select-tab-capture-source-by-title=XianxuFixture",
      "--autoplay-policy=no-user-gesture-required",
      "--disable-background-timer-throttling",
    ],
  });
  try {
    const audio = wav(false, mixedExample().pcm);
    const context = await browser.newContext();
    const tab = await context.newPage();
    await tab.setContent(
      `<title>XianxuFixture</title><audio loop src="data:audio/wav;base64,${audio.toString("base64")}"></audio>`,
    );
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const saved = () => page.getByText(/已存入本机曲库/).waitFor();
    const link = "https://qishui.douyin.com/s/TestTwo/";
    const media = "https://v1-luna.douyinvod.com/test";
    const calls: string[] = [];
    await page.route("**/*", async (route) => {
      const r = route.request();
      if (r.isNavigationRequest() && r.url() === "http://127.0.0.1:8182/")
        return route.continue();
      if (!r.url().startsWith("http")) return route.continue();
      if (
        r.url() === "http://127.0.0.1:8182/api/share" &&
        r.method() === "POST"
      ) {
        calls.push(r.postData()!);
        return route.fulfill({
          json: {
            platform: "汽水音乐",
            media,
            title: "合成样本",
            seconds: audio.readUInt32LE(40) / audio.readUInt32LE(28),
          },
        });
      }
      if (r.url() === media && r.method() === "GET")
        return route.fulfill({
          contentType: "audio/wav",
          body: audio,
          headers: { "Access-Control-Allow-Origin": "*" },
        });
      errors.push(r.url());
      await route.abort();
    });
    await page.goto("http://127.0.0.1:8182/");
    await page.waitForSelector(".play");
    await page.evaluate((link) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData(
        "text/plain",
        `私密备注 [试听](${link}?extra=unused)`,
      );
      window.dispatchEvent(new ClipboardEvent("paste", { clipboardData }));
    }, link);
    await button("读取试听并制谱").waitFor();
    assert.equal(calls.length, 0);
    await button("读取试听并制谱").click();
    await saved();
    assert.deepEqual(calls, [JSON.stringify({ url: link })]);
    assert.equal(await page.locator(".measure").count(), 6);
    assert.match(await page.locator("h1").innerText(), /试听/);
    await page.getByLabel("播放音源").selectOption("原音");
    await button("播放").click();
    await page.getByText("0:01", { exact: true }).waitFor();
    await button("暂停").click();
    await button("我的曲库").click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      button("下载 PDF").click(),
    ]);
    assert.equal(
      (await readFile(await download.path())).subarray(0, 5).toString(),
      "%PDF-",
    );
    await page.reload();
    await page.locator(".chosen").filter({ hasText: "合成样本" }).waitFor();
    await button("已导入").click();
    assert.equal(await page.locator(".track").count(), 1);
    const [score] = await records(page);
    assert.equal(score.media, undefined);
    assert.equal(score.recording, undefined);
    await button("开始练习").click();
    console.log("合成试听：只发送规范链接，播放、PDF、刷新后只存谱通过");

    for (const file of process.argv.slice(2)) {
      await button("导入音频 / PDF").click();
      await page.locator("input[type=file]").setInputFiles(file);
      await button("生成吉他谱").click();
      await page.locator("dialog").waitFor({ state: "detached" });
      await saved();
      assert.equal(await page.locator(".measure").count(), 6);
    }
    const inputs = await records(page);
    assert.equal(inputs.length, process.argv.length - 1);
    assert.ok(
      inputs.filter((e) => e.media).every((e) => e.media === "audio/wav"),
    );
    console.log(`${inputs.length - 1} 份合成视频只存 WAV`);
    await button("导入音频 / PDF").click();
    await button("标签页声音").click();
    await button("选择标签页并开始录音").click();
    await button("停止并制谱").waitFor({ timeout: 10000 });
    await tab.evaluate(() => document.querySelector("audio")!.play());
    await page.bringToFront();
    await page.waitForFunction(
      () => document.querySelector("meter")!.value > 0.01,
    );
    await page.waitForTimeout(5500);
    await button("停止并制谱").click();
    await page.locator("dialog").waitFor({ state: "detached" });
    await saved();
    assert.equal(
      (await records(page)).find((e) => e.name.startsWith("标签页录音"))?.media,
      "audio/wav",
    );
    await button("导入音频 / PDF").click();
    await button("标签页声音").click();
    await button("选择标签页并开始录音").click();
    await button("停止并制谱").waitFor({ timeout: 10000 });
    await button("关闭").click();
    assert.equal((await records(page)).length, inputs.length + 1);
    assert.equal(calls.length, 1);
    assert.deepEqual(errors, []);
    console.log("真实浏览器标签页采音、电平、停止制谱及关闭放弃通过");
  } finally {
    await browser.close();
  }
}
void check();
