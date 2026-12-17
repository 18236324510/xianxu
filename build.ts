import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { buildSync } from "esbuild";
import { analyze, rate } from "./analyze";
import type { Song } from "./music";

function bundle(entry: string) {
  return buildSync({
    entryPoints: [`guitar/${entry}`],
    bundle: true,
    minify: true,
    define: { "process.env.NODE_ENV": '"production"' },
    target: "chrome112",
    jsx: "automatic",
    write: false,
  }).outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
}
const custom: Song[] = [];
const [audio, score] = process.argv.slice(2);
const mit = readFileSync("node_modules/react/LICENSE", "utf8");
const notices = [
  "react",
  "react-dom",
  "scheduler",
  "lucide-react",
  "fft.js",
  "pdf-lib",
  "@pdf-lib/standard-fonts",
  "@pdf-lib/upng",
  "pako",
  "pdf-lib/node_modules/tslib",
  "@fontsource/noto-sans-sc",
]
  .map((name) => {
    const file =
      name === "fft.js"
        ? "README.md"
        : name.endsWith("tslib")
          ? "LICENSE.txt"
          : ["pdf-lib", "@pdf-lib/standard-fonts"].includes(name)
            ? "LICENSE.md"
            : "LICENSE";
    return `${name}\n${readFileSync(`node_modules/${name}/${file}`, "utf8").split("#### LICENSE").at(-1)}`;
  })
  .concat(
    `@pdf-lib/fontkit · MIT\nCopyright Andrew Dillon and Devon Govett\n${mit.slice(mit.indexOf("Permission is hereby"))}`,
  )
  .join("\n\n");
let recording = "";
if (audio && score) {
  const run = (...args: string[]) =>
    execFileSync("ffmpeg", ["-v", "error", "-i", audio, ...args, "pipe:1"], {
      maxBuffer: 50e6,
    });
  const data = run("-ac", "1", "-ar", String(rate), "-f", "f32le");
  const auto = analyze(
    new Float32Array(data.buffer, data.byteOffset, data.length / 4),
  );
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
    { ...auto, title: "故乡", id: "estimate", recording: "included" },
  );
}
async function build() {
  // fontkit needs raw TrueType tables when subsetting the CJK glyphs for a PDF.
  const { decompress } = createRequire(import.meta.url)("wawoff2");
  const woff = readFileSync(
    "node_modules/@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-400-normal.woff2",
  );
  const printFont = Buffer.from(await decompress(woff)).toString("base64");
  mkdirSync("build", { recursive: true });
  writeFileSync(
    "build/Guitar.html",
    `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; media-src blob:; worker-src blob:">
<title>弦序 · 吉他练习室</title><style>${readFileSync("guitar/style.css", "utf8")}\n${readFileSync("guitar/catalog.css", "utf8")}</style></head>
<body><div id="root"></div><script type="application/json" id="library">${JSON.stringify(custom).replace(/</g, "\\u003c")}</script>
<script type="text/plain" id="score-font">${printFont}</script>
<script type="text/plain" id="recording">${recording}</script><script type="text/plain" id="worker">${bundle("worker.ts")}</script>
<script>${bundle("app.tsx")}</script><pre hidden>${notices.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</pre></body></html>`,
  );
  console.log(
    `已生成 build/Guitar.html · ${custom.length ? "个人对照版（请勿公开分发）" : "通用版"}`,
  );
}
void build();
