// Run with tsx tests/hand.browser.ts <built HTML or web edition URL>
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { shapes } from "../src/music";

async function verify(file: string) {
  const web = file.startsWith("http");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 768 },
      offline: !web,
    });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url()) && !r.isNavigationRequest())
        errors.push(r.url());
    });
    page.setDefaultTimeout(6000);
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const label = (name: string) => page.getByLabel(name, { exact: true });
    const illustration = page.locator(".paper .hand-art");
    const current = (name: string) =>
      page
        .locator(`.paper .hand-art[aria-label^="左手指法 ${name}，"]`)
        .waitFor();
    await page.goto(web ? file : pathToFileURL(file).href);
    if (web) {
      assert.equal(await page.locator("#library").textContent(), "[]");
      assert.equal(await page.locator("#recording").textContent(), "");
    } else if ((await page.locator("h1").innerText()) !== "山间来信") {
      await button("和弦库").click();
      assert.match(
        (await page.locator("dialog .hand-art").getAttribute("aria-label")) ??
          "",
        /变调夹 3 品/,
      );
      await button("关闭").click();
      await button("我的曲库").click();
      await page.locator('.track-info[title="山间来信"]').click();
      await button("开始练习").click();
    }
    await button("静态图").click();
    await page.locator(".finger .diagram").waitFor();
    await button("动态手型").click();
    await button("放大动态手型").click();
    await current("Em");
    await label("播放速度").selectOption("1.5");
    await page.getByRole("switch", { name: "A-B 循环" }).click();
    await button("播放").click();
    for (const [chord, index] of [
      ["C", "2"],
      ["Em", "1"],
    ]) {
      await illustration.locator("circle[stroke-dasharray]").first().waitFor();
      await page.waitForFunction(
        (n) => document.querySelector(".left b")?.textContent === n,
        index,
      );
      await current(chord);
    }
    await button("慢看换指").click();
    await button("播放").waitFor();
    const progress = label("手型示范进度");
    const saved = await label("播放进度").inputValue();
    await progress.fill("460");
    await button("播放示范").waitFor();
    assert.equal(await page.locator(".hand-tips strong").textContent(), "移动");
    await progress.fill("1000");
    await current("C");
    assert.equal(await label("播放进度").inputValue(), saved);
    await button("返回跟谱").click();
    await current("Em");
    await button("下一小节").click();
    await current("C");
    await button("下一小节").click();
    await current("G");
    await button("返回谱面").click();
    assert.equal(await page.locator(".finger .chord-title").textContent(), "G");
    console.log("跟播 Em→C→Em、慢放独立暂停及拖动、定位、返回谱面通过");
    await button("和弦库").click();
    const art = page.locator("dialog .hand-art");
    const choose = async (name: string) => {
      await page
        .locator("dialog .chips")
        .getByRole("button", { name, exact: true })
        .click();
      await progress.press("End");
    };
    for (const [name, [frets, digits]] of Object.entries(shapes)) {
      await choose(name);
      const contacts = await art.evaluate((svg) =>
        Array.from(svg.querySelectorAll("[data-string]"), (note) => {
          const c = note.querySelector("circle")!.getBoundingClientRect();
          const top = document.elementFromPoint(
            c.x + c.width / 2,
            c.y + c.height / 2,
          );
          return {
            string: Number(note.getAttribute("data-string")),
            digit: note.textContent,
            fret: note.parentElement!.getAttribute("data-fret"),
            visible: !!top && note.contains(top),
          };
        }),
      );
      for (const [i, f] of [...frets].entries()) {
        const press = contacts.find((c) => c.string === 6 - i);
        if ("x0".includes(f)) assert.equal(press, undefined, name);
        else
          assert.deepEqual(
            press,
            { string: 6 - i, digit: digits[i], fret: f, visible: true },
            name,
          );
      }
    }
    console.log(
      `${Object.keys(shapes).length} 个和弦全部弦品、指号与落点无遮挡通过`,
    );
    await choose("C");
    await choose("Am");
    const anchors = art.locator('[data-held="true"] circle');
    const coords = () =>
      anchors.evaluateAll((circles) =>
        circles.map((c) => c.getBoundingClientRect().x),
      );
    const end = await coords();
    assert.equal(end.length, 2);
    for (const position of [0, 120, 500, 820, 1000]) {
      await progress.fill(String(position));
      assert.deepEqual(await coords(), end);
    }
    await button("慢看换指").click();
    await button("暂停示范").click();
    await button("播放示范").click();
    await page.getByText("按稳", { exact: true }).waitFor();
    assert.equal(await progress.inputValue(), "1000");
    assert.deepEqual(errors, []);
    console.log("C→Am 两指保留、独立慢动作暂停续播通过，无额外网络请求");
  } finally {
    await browser.close();
  }
}

void verify(process.argv[2] ?? "build/Guitar.html");
