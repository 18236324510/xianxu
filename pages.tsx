import { memo } from "react";
import { type Song } from "./music";
import { Line } from "./score";

// Fixed A4 geometry, independent of screen size, viewer zoom or practice cursor.
export const paperWidth = 1120,
  paperHeight = 1584;
const lastBaseline = 1476;
type Row = {
  start: number;
  count: number;
  label: string;
  top: number;
  height: number;
};

export function paginate(song: Song) {
  const pages: Row[][] = [[]];
  let top = 206;
  song.sections.forEach(([at, section], i) => {
    const end = song.sections[i + 1]?.[0] ?? song.bars.length;
    for (let start = at; start < end; start += 2) {
      const count = Math.min(2, end - start);
      const height = song.bars
        .slice(start, start + count)
        .some((bar) => bar.voice?.length)
        ? 242
        : 183;
      const heading = start === at;
      if (top + height + (heading ? 42 : 0) > lastBaseline) {
        pages.push([]);
        top = 105;
      }
      const label = heading
        ? section
        : pages.at(-1)!.length === 0
          ? `${section}（续）`
          : "";
      if (label) top += 42;
      pages.at(-1)!.push({ start, count, label, top, height });
      top += height + 12;
    }
  });
  return pages;
}

export function version(song: Song) {
  const legacy = song.kind === "自动编配" && !song.rhythmVersion;
  return (
    song.kind + (legacy ? " · 旧版" : "") + (song.edited ? " · 已校订" : "")
  );
}
function shorten(text: string, n: number) {
  const chars = Array.from(text);
  return chars.length > n ? chars.slice(0, n - 1).join("") + "…" : text;
}
export const Pages = memo(function Pages({
  song,
  pages,
  simple,
  numbers,
}: {
  song: Song;
  pages: Row[][];
  simple: boolean;
  numbers: boolean;
}) {
  const marks = !numbers && !simple && song.kind !== "旋律估计";
  const label =
    version(song) +
    (simple
      ? " · 简易扫弦"
      : song.kind === "旋律估计"
        ? ""
        : marks
          ? "　·　谱上 × 按图拨弦，图上 × 不弹"
          : " · 全品位");
  const sub =
    song.kind === "PDF 识谱"
      ? "试读谱 · 不展开反复 · ? 请核对"
      : song.kind === "自动编配"
        ? "? 表示建议核对 · 弹法为估计"
        : song.kind === "旋律估计"
          ? "单音旋律估计"
          : "标准调弦  E A D G B E";
  const title = shorten(song.title, 42);
  return pages.map((rows, i) => {
    const last = rows.at(-1)!;
    return (
      <svg
        key={i}
        className="sheet"
        viewBox={`0 0 ${paperWidth} ${paperHeight}`}
        role="img"
        aria-label={`${song.title} · 第 ${i + 1} 页，共 ${pages.length} 页`}
        fill="#162c23"
        color="#1b2a24"
        fontSize={19}
      >
        {i === 0 ? (
          <g>
            <text
              x={560}
              y={90}
              textAnchor="middle"
              fontWeight={700}
              fontSize={Math.min(42, 920 / Array.from(title).length)}
            >
              {title}
            </text>
            <text x={560} y={127} textAnchor="middle" fill="#49685a">
              {label}
            </text>
            <text x={70} y={175}>
              1 = {song.key}　 4/4 拍　{" "}
              {song.kind === "PDF 识谱" ? "练习 " : ""}
              {song.bpm} BPM
            </text>
            <text x={1050} y={175} textAnchor="end">
              标准调弦　 {song.capo ? `变调夹 ${song.capo} 品` : "不夹变调夹"}　{" "}
              {song.bars.length} 小节
            </text>
            <path d="M70 193h980" stroke="#3c6656" strokeWidth="2" />
          </g>
        ) : (
          <g>
            <text x={70} y={68} fontWeight="700" fontSize="23">
              {shorten(title, marks ? 15 : 22)}
            </text>
            <text x={1050} y={68} textAnchor="end">
              {label}
            </text>
            <path d="M70 88h980" stroke="#749285" strokeWidth="1.5" />
          </g>
        )}
        {rows.map(({ start, count, top, label }) => (
          <g key={start} transform={`translate(70 ${top})`}>
            {label && (
              <g fill="#17583f">
                <rect y="-36" width="5" height="22" />
                <text x="15" y="-17" fontSize="21" fontWeight="700">
                  {label}
                </text>
              </g>
            )}
            <Line
              song={song}
              start={start}
              count={count}
              columns={2}
              numbers={numbers}
              tick={-1}
              a={-1}
              b={-1}
            />
          </g>
        ))}
        <g fill="#52675c" fontSize={16}>
          <path d="M70 1494h980" stroke="#a2ada6" strokeWidth="1.5" />
          <text x="70" y="1534">
            弦序　/　{sub}
          </text>
          <text x="560" y="1534" textAnchor="middle">
            第 {rows[0].start + 1} – {last.start + last.count} 小节
          </text>
          <text x="1050" y="1534" textAnchor="end">
            {i + 1} / {pages.length}
          </text>
        </g>
      </svg>
    );
  });
});
