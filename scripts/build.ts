import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import type { Song } from "../src/music";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = join(root, "src");
const resolveModule = createRequire(import.meta.url);
const pdfRequire = createRequire(resolveModule.resolve("pdf-lib"));

function bundle(entry: string) {
  return buildSync({
    entryPoints: [join(source, entry)],
    bundle: true,
    minify: true,
    define: { "process.env.NODE_ENV": '"production"' },
    target: "chrome112",
    jsx: "automatic",
    write: false,
  }).outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
}
const custom: Song[] = [];
const args = process.argv.slice(2);
const pages = args[0] === "--pages";
const web = args[0] === "--web" || pages;
if (web && args.length !== 1) throw Error("托管版不接受个人素材");
const [audio, score] = web ? [] : args;
const mit = readFileSync("node_modules/react/LICENSE", "utf8");
const notices = [
  "react",
  "react-dom",
  "scheduler",
  "lucide-react",
  "fft.js",
  "pdf-lib",
  "pdfjs-dist",
  "@pdf-lib/standard-fonts",
  "@pdf-lib/upng",
  "pako",
  "tslib",
  "@fontsource/noto-sans-sc",
]
  .map((name) => {
    const file =
      name === "fft.js"
        ? "README.md"
        : name === "tslib"
          ? "LICENSE.txt"
          : ["pdf-lib", "@pdf-lib/standard-fonts"].includes(name)
            ? "LICENSE.md"
            : "LICENSE";
    const folder =
      name === "tslib"
        ? dirname(pdfRequire.resolve("tslib"))
        : join("node_modules", name);
    return `${name}\n${readFileSync(join(folder, file), "utf8").split("#### LICENSE").at(-1)}`;
  })
  .concat(
    `@pdf-lib/fontkit · MIT\nCopyright Andrew Dillon and Devon Govett\n${mit.slice(mit.indexOf("Permission is hereby"))}`,
  )
  .join("\n\n");
let recording = "";
async function analyzeRecording(file: string): Promise<Song> {
  // Run the same engine on the original audio, in a clean offline context.
  // This process never receives a path to a reference score.
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ offline: true });
    await page.setContent('<input type="file">');
    await page.locator("input").setInputFiles(file);
    const script = buildSync({
      stdin: {
        resolveDir: source,
        contents: `import { decode } from "./decode"; import { analyze } from "./analyze";
          window.transcribe = async () => {
            const {pcm, side} = await decode(document.querySelector("input").files[0]);
            return analyze(pcm, {}, undefined, side);
          };`,
      },
      bundle: true,
      write: false,
    });
    await page.addScriptTag({ content: script.outputFiles[0].text });
    return await page.evaluate("window.transcribe()");
  } finally {
    await browser.close();
  }
}
async function personal(audio: string, score: string) {
  const run = (...args: string[]) =>
    execFileSync("ffmpeg", ["-v", "error", "-i", audio, ...args, "pipe:1"], {
      maxBuffer: 50e6,
    });
  const auto = await analyzeRecording(audio);
  recording = run("-b:a", "192k", "-f", "mp3").toString("base64");
  const bars = JSON.parse(readFileSync(score, "utf8"));
  if (bars.length !== 92) throw Error("参考谱须为本次对照的 92 小节");
  custom.push(
    {
      id: "reference",
      title: "故乡",
      kind: "参考校订",
      key: "Bb",
      capo: 3,
      bpm: 71.03,
      offset: 0.37,
      recording: "included",
      peaks: auto.peaks,
      bars,
      sections: [
        [0, "前奏"],
        [16, "主歌 A"],
        [32, "副歌 A"],
        [44, "间奏"],
        [52, "主歌 B"],
        [60, "副歌 B"],
        [84, "尾奏"],
      ],
    },
    { ...auto, title: "故乡", id: "estimate-v2", recording: "included" },
  );
}
async function build() {
  if (audio && score) await personal(audio, score);
  // fontkit needs raw TrueType tables when subsetting the CJK glyphs for a PDF.
  const { decompress } = resolveModule("wawoff2");
  const woff = readFileSync(
    "node_modules/@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-400-normal.woff2",
  );
  const printFont = Buffer.from(await decompress(woff)).toString("base64");
  // Classic self-contained worker: module workers cannot be loaded reliably
  // from a file:// origin in offline Chromium.
  const pdfWorker = buildSync({
    entryPoints: [resolveModule.resolve("pdfjs-dist/build/pdf.worker.mjs")],
    bundle: true,
    format: "iife",
    minify: true,
    write: false,
  }).outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
  const output = web ? join(root, "public/index.html") : "build/Guitar.html";
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(
    output,
    `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; media-src blob:; worker-src blob:; font-src blob: data:; connect-src ${pages ? "https://xianxu.vercel.app/api/share" : web ? "'self'" : "https://xianxu.vercel.app/api/share"} https://*.douyinvod.com">
<title>弦序 · 吉他练习室</title><style>${readFileSync(join(source, "style.css"), "utf8")}\n${readFileSync(join(source, "catalog.css"), "utf8")}</style></head>
<body><div id="root"></div><script type="application/json" id="library">${JSON.stringify(custom).replace(/</g, "\\u003c")}</script>
<script type="text/plain" id="score-font">${printFont}</script>
<script type="text/plain" id="recording">${recording}</script><script type="text/plain" id="worker">${bundle("worker.ts")}</script>
<script type="text/plain" id="pdf-worker">${pdfWorker}</script>
<script>${bundle("app.tsx")}</script><pre hidden>${notices.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</pre></body></html>`,
  );
  console.log(
    `已生成 ${output} · ${custom.length ? "个人对照版（请勿公开分发）" : "通用版"}`,
  );
}
void build();
