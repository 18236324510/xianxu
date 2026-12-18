import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  HardDrive,
  Minus,
  Play,
  Pause,
  Metronome,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { originals, type Entry, type SourcePDF } from "./library";
import { Player, type Settings } from "./audio";
import { chordAt, practiceVersion, type Song } from "./music";
import { paginate, Pages, version } from "./pages";
import { downloadPDF, loadPreviewFont } from "./pdf";

const restorable = new Set(originals.map(({ song }) => song.id));

function Jacket({ song }: { song: Song }) {
  const palette =
    song.kind === "参考校订"
      ? ["#f0e4bf", "#e9a547", "#88a394", "#365f55", "#123f37"]
      : song.kind === "自动编配"
        ? ["#f9dec4", "#dd754d", "#cd9367", "#974936", "#552c2c"]
        : song.kind === "入门练习"
          ? ["#e2edf2", "#fbca6c", "#8eb5c9", "#416888", "#253a56"]
          : ["#ecddf0", "#fcba8d", "#b190b3", "#7d547f", "#472b48"];
  return (
    <svg className="jacket" viewBox="0 0 64 64" aria-hidden="true">
      <path fill={palette[0]} d="M0 0h64v64H0z" />
      <circle cx="39" cy="21" r="11" fill={palette[1]} />
      <path fill={palette[2]} d="M0 25l18-10L40 32l24-15v24H0Z" />
      <path fill={palette[3]} d="M0 18l28 15 16 3 20-12v17H0Z" />
      <path fill={palette[0]} d="M0 36h64v13H0z" />
      <path stroke={palette[2]} d="M1 39h19m4-1h15m-7 3h20m-42 1h17m-7 2h18" />
      <path fill={palette[4]} d="M0 32l14 6 10 8 40-11v29H0Z" />
      <path
        fill={palette[4]}
        d="M5 19l5 19H0Zm7 7 5 16H7Zm46-10 7 22H51Zm-8 10 5 15H45Z"
      />
      <path
        fill="none"
        stroke={palette[4]}
        d="M12 10q3-1 4 1 2-3 5-3m0 5q2-1 3 1 1-2 3-2"
      />
    </svg>
  );
}

export function Catalog({
  entries,
  current,
  selected,
  select,
  practice,
  settings,
  setBeatVolume,
  suspended,
  remove,
  reanalyze,
  notify,
  initialSimple,
  numbers,
  numbered,
}: {
  entries: Entry[];
  current: Entry;
  selected: Entry;
  select: (e: Entry) => void;
  practice: (entry: Entry, simple: boolean, at?: number) => void;
  settings: Settings;
  setBeatVolume: (volume: number) => void;
  suspended: boolean;
  remove: (e: Entry) => void;
  reanalyze: () => void;
  notify: (s: string) => void;
  initialSimple: boolean;
  numbers: boolean;
  numbered: (all: boolean) => void;
}) {
  const [query, search] = useState("");
  const [filter, setFilter] = useState("全部");
  function matches(text: string, category: string) {
    return entries.filter(
      ({ song }) =>
        (category === "全部" ||
          (category === "已导入"
            ? !restorable.has(song.id)
            : category === "已校订"
              ? song.edited
              : restorable.has(song.id))) &&
        `${song.title} ${version(song)}`
          .toLowerCase()
          .includes(text.trim().toLowerCase()),
    );
  }
  const results = matches(query, filter);
  function narrow(text: string, category: string) {
    search(text);
    setFilter(category);
    const tracks = matches(text, category);
    if (tracks.length && !tracks.includes(selected)) select(tracks[0]);
  }
  return (
    <main className="catalog frame">
      <section className="shelf">
        <div className="shelf-head">
          <h1>我的曲库</h1>
          <span>{entries.length} 首</span>
        </div>
        <div className="searchbox">
          <Search />
          <input
            type="search"
            aria-label="搜索曲库"
            value={query}
            placeholder="搜索曲名或版本"
            onChange={(e) => narrow(e.target.value, filter)}
          />
          {query && (
            <button
              className="icon"
              aria-label="清空搜索"
              onClick={() => narrow("", filter)}
            >
              <X />
            </button>
          )}
        </div>
        <div className="filters">
          {["全部", "内置", "已导入", "已校订"].map((f) => (
            <button
              key={f}
              aria-pressed={filter === f}
              onClick={() => narrow(query, f)}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="tracks">
          {results.map((e) => (
            <div
              className={`track ${selected === e ? "chosen" : ""}`}
              key={e.song.id}
            >
              <button
                className="track-info"
                aria-pressed={e === selected}
                title={e.song.title}
                onClick={() => select(e)}
              >
                <Jacket song={e.song} />
                <span>
                  <b>{e.song.title}</b>
                  <small>
                    {version(e.song)} ·{" "}
                    {e.pdf
                      ? `${e.pdf.pages.length} 页`
                      : `${e.song.bars.length} 小节`}
                  </small>
                </span>
              </button>
              {!restorable.has(e.song.id) || e.song.edited ? (
                <button
                  className="icon"
                  aria-label={restorable.has(e.song.id) ? "恢复" : "删除"}
                  title={
                    restorable.has(e.song.id) ? "恢复内置版本" : "从曲库删除"
                  }
                  onClick={() => remove(e)}
                >
                  {restorable.has(e.song.id) ? <RotateCcw /> : <Trash2 />}
                </button>
              ) : (
                <ChevronRight />
              )}
            </div>
          ))}
          {!results.length && (
            <div className="no-results">
              <b>{query ? "未找到匹配的乐谱" : "这里还没有乐谱"}</b>
              <button
                className="quiet"
                onClick={() => {
                  search("");
                  setFilter("全部");
                }}
              >
                查看全部
              </button>
            </div>
          )}
        </div>
        <div className="storage">
          <HardDrive />
          曲库保存在当前浏览器中
        </div>
      </section>
      {!results.includes(selected) ? (
        <section className="preview empty-book">
          <FileText />
          请选择要预览的乐谱
        </section>
      ) : (
        <Preview
          key={selected.song.id + String(selected.song.edited)}
          raw={selected.song}
          pdf={selected.pdf}
          settings={settings}
          setBeatVolume={setBeatVolume}
          suspended={suspended}
          resume={selected === current}
          notify={notify}
          reanalyze={selected.file ? reanalyze : undefined}
          initialSimple={initialSimple}
          numbers={numbers}
          numbered={numbered}
          practice={(simple, at) => practice(selected, simple, at)}
        />
      )}
    </main>
  );
}

function Preview({
  raw,
  pdf,
  settings,
  setBeatVolume,
  suspended,
  reanalyze,
  resume,
  notify,
  initialSimple,
  numbers,
  numbered,
  practice,
}: {
  raw: Song;
  pdf?: SourcePDF;
  settings: Settings;
  setBeatVolume: (volume: number) => void;
  suspended: boolean;
  reanalyze?: () => void;
  resume: boolean;
  notify: (s: string) => void;
  initialSimple: boolean;
  numbers: boolean;
  numbered: (all: boolean) => void;
  practice: (simple: boolean, at?: number) => void;
}) {
  const [simple, simplify] = useState(
    initialSimple && resume && raw.kind !== "旋律估计",
  );
  const song = useMemo(() => practiceVersion(raw, simple), [raw, simple]);
  const [original, showOriginal] = useState(!!pdf);
  const [position, report] = useState({
    tick: 0,
    playing: false,
    countdown: 0,
  });
  const [player] = useState(() => new Player(report, notify));
  const [speed, setSpeed] = useState(1);
  const [tempo, setTempo] = useState(raw.bpm);
  const [click, setClick] = useState(false);
  const beatVolume = settings.beatVolume;
  const playable = !!raw.bars.length;
  const pages = useMemo(() => paginate(song), [song]);
  const total = original ? pdf!.pages.length : pages.length;
  const barIndex = Math.floor(position.tick / 16);
  const previewSettings: Settings = {
    ...settings,
    count: false,
    loop: !playable,
    start: 0,
    end: 1,
    mode: "吉他",
    metronome: !playable || click,
    speed,
    beatVolume,
  };
  function toggle() {
    if (position.playing) player.stop();
    else if (playable) player.play(raw, previewSettings, position.tick);
    else
      player.play(
        { ...raw, bpm: tempo, bars: [{ notes: [], changes: [] }] },
        previewSettings,
        0,
      );
  }
  useEffect(
    () => () => {
      player.stop();
    },
    [player],
  );
  useEffect(() => {
    if (suspended) player.stop();
  }, [suspended, player]);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState("width");
  const [busy, setBusy] = useState(0);
  const area = useRef<HTMLDivElement>(null);
  const book = useRef<HTMLDivElement>(null);
  const wasPlaying = useRef(false);
  const followTop = useRef<number | null>(null);
  const atStart = position.tick === 0;
  useLayoutEffect(() => {
    // The player resets its tick only on completion, not on pause.
    const finished = wasPlaying.current && !position.playing && atStart;
    wasPlaying.current = position.playing;
    if (!original || !playable || (!position.playing && !finished)) return;
    const viewport = area.current;
    const active = book.current?.querySelector(".source-bar.active");
    if (!viewport || !active || !pdf) return;
    const target = pdf.boxes[barIndex].page + 1;
    if (finished) viewport.scrollTo(0, 0);
    const rect = active.getBoundingClientRect();
    const y = rect.top - viewport.getBoundingClientRect().top;
    const margin = viewport.clientHeight * 0.2;
    const center =
      y < margin || y + rect.height > viewport.clientHeight - margin;
    active.scrollIntoView({
      block: center ? "center" : "nearest",
      inline: "nearest",
    });
    // A viewport can show parts of two sheets. Its midpoint must not
    // override the playing measure's page after a follow scroll.
    followTop.current = viewport.scrollTop;
    setPage(target);
  }, [barIndex, original, playable, position.playing, atStart, pdf, zoom]);

  function go(n: number) {
    const target = book.current?.children[n - 1] as SVGSVGElement | undefined;
    if (!area.current || !target) return;
    followTop.current = null;
    const diff =
      target.getBoundingClientRect().top -
      area.current.getBoundingClientRect().top;
    area.current.scrollTop += diff - 18;
    setPage(n);
  }
  function trackPage() {
    const viewport = area.current!;
    if (viewport.scrollTop === followTop.current) return;
    followTop.current = null;
    const middle =
      viewport.getBoundingClientRect().top + viewport.clientHeight / 2;
    const i = Array.from(book.current!.children).findLastIndex(
      (s) => s.getBoundingClientRect().top <= middle,
    );
    setPage(
      viewport.scrollTop < 10
        ? 1
        : viewport.scrollTop + viewport.clientHeight >=
            viewport.scrollHeight - 1
          ? total
          : Math.max(1, i + 1),
    );
  }
  useEffect(() => {
    void loadPreviewFont().catch(() => notify("预览将改用系统字体。"));
  }, [notify]);
  async function download() {
    if (original && pdf) {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob([pdf.file], { type: "application/pdf" }),
      );
      link.download = pdf.file.name.toLowerCase().endsWith(".pdf")
        ? pdf.file.name
        : `${song.title}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      return;
    }
    const container = book.current!;
    setBusy(1);
    try {
      await downloadPDF(
        container,
        `${song.title} - ${version(song)}${simple ? " - 简易扫弦" : numbers && song.kind !== "旋律估计" ? " - 全品位" : ""}`,
        setBusy,
      );
    } catch (error) {
      console.error(error);
      notify("PDF 生成失败，请重试或使用打印。");
    } finally {
      setBusy(0);
    }
  }
  function resize(value: string) {
    setZoom(value);
    if (!original || !playable || !position.playing)
      requestAnimationFrame(() => go(page));
  }
  const levels = ["fit", "width", "100", "125", "150", "200"];
  return (
    <section className="preview">
      <header className="preview-head">
        <div className="preview-label">
          <FileText />
          <h2>{original ? "PDF 原谱" : "打印预览"}</h2>
          <span>
            {original ? "本机文件" : "A4 纵向"} · {total} 页
          </span>
        </div>
        <div className="actions">
          {reanalyze && (
            <button
              title="从本机录音生成一份新谱，原谱与校订不变"
              onClick={reanalyze}
              disabled={!!busy}
            >
              重新分析
            </button>
          )}
          {playable && (
            <button
              className="soft"
              onClick={() =>
                practice(
                  original ? false : simple,
                  original ? barIndex * 16 : undefined,
                )
              }
            >
              <Play />
              {pdf ? "跟练与校订" : resume ? "继续练习" : "开始练习"}
            </button>
          )}
          <button
            className="print-btn"
            onClick={() => {
              player.stop();
              window.print();
            }}
          >
            <Printer />
            打印
          </button>
          <button
            className="primary"
            disabled={!!busy}
            onClick={() => void download()}
          >
            <Download />
            {busy
              ? `生成中 ${busy}/${pages.length}`
              : original
                ? "下载原 PDF"
                : "下载 PDF"}
          </button>
        </div>
      </header>
      <div className="page-tools">
        <div className="layout-select">
          {!playable ? (
            "仅原谱 · 看谱练习"
          ) : raw.kind !== "旋律估计" ? (
            <>
              <select
                aria-label="打印版本"
                disabled={!!busy}
                value={
                  original
                    ? "original"
                    : simple
                      ? "simple"
                      : numbers
                        ? "numbers"
                        : "full"
                }
                onChange={(e) => {
                  player.stop();
                  showOriginal(e.target.value === "original");
                  setPage(1);
                  area.current!.scrollTo(0, 0);
                  if (e.target.value === "original") return;
                  simplify(e.target.value === "simple");
                  if (e.target.value !== "simple")
                    numbered(e.target.value === "numbers");
                }}
              >
                {pdf && <option value="original">原文件 · PDF</option>}
                <option value="full">
                  {pdf ? "识别谱" : "完整六线谱"} · ×
                </option>
                <option value="numbers">全品位六线谱</option>
                <option value="simple">简易扫弦</option>
              </select>
              <ChevronDown />
            </>
          ) : (
            "单音六线谱"
          )}
        </div>
        <div className="page-nav">
          <button
            className="icon"
            aria-label="上一页"
            disabled={page === 1}
            onClick={() => go(page - 1)}
          >
            <ChevronLeft />
          </button>
          <select
            aria-label="预览页码"
            value={page}
            onChange={(e) => go(+e.target.value)}
          >
            {Array.from({ length: total }, (_, i) => (
              <option value={i + 1} key={i}>
                {i + 1}
              </option>
            ))}
          </select>
          <span>/　{total}</span>
          <button
            className="icon"
            aria-label="下一页"
            disabled={page === total}
            onClick={() => go(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
        <div className="magnify">
          <button
            className="icon"
            aria-label="缩小预览"
            disabled={zoom === "fit"}
            onClick={() => resize(levels[levels.indexOf(zoom) - 1])}
          >
            <Minus />
          </button>
          <select
            aria-label="预览尺寸"
            value={zoom}
            onChange={(e) => resize(e.target.value)}
          >
            {levels.map((v) => (
              <option key={v} value={v}>
                {v === "fit"
                  ? "适合整页"
                  : v === "width"
                    ? "适合页宽"
                    : v + "%"}
              </option>
            ))}
          </select>
          <button
            className="icon"
            aria-label="放大预览"
            disabled={zoom === "200"}
            onClick={() => resize(levels[levels.indexOf(zoom) + 1])}
          >
            <Plus />
          </button>
        </div>
      </div>
      {original && pdf && (
        <div className="pdf-practice">
          <div>
            <button className="primary" onClick={toggle}>
              {position.playing ? (
                <Pause />
              ) : playable ? (
                <Play />
              ) : (
                <Metronome />
              )}
              {position.playing ? "暂停" : playable ? "播放识别谱" : "开节拍器"}
            </button>
            {playable ? (
              <>
                <select
                  value={speed}
                  aria-label="原谱跟练速度"
                  onChange={(e) => {
                    setSpeed(+e.target.value);
                    player.update({
                      ...previewSettings,
                      speed: +e.target.value,
                    });
                  }}
                >
                  {[0.5, 0.65, 0.75, 0.85, 1, 1.15, 1.25].map((n) => (
                    <option value={n} key={n}>
                      {n}×
                    </option>
                  ))}
                </select>
                <button
                  title={`节拍器 · ${beatVolume}%`}
                  aria-label="原谱节拍器"
                  aria-pressed={click}
                  onClick={() => {
                    setClick(!click);
                    player.update({ ...previewSettings, metronome: !click });
                  }}
                >
                  <Metronome />
                </button>
                <b>
                  {barIndex + 1} / {raw.bars.length} 小节
                  {raw.bars[barIndex].uncertain ? " ?" : ""}
                  {"　"}
                  {chordAt(raw.bars[barIndex], position.tick % 16)}
                </b>
                <span>
                  {raw.key !== "待核对"
                    ? `1 = ${raw.key.replace("b", "♭")} · `
                    : ""}
                  {raw.bpm} BPM{!pdf.tempoRead && !raw.edited ? "（练习）" : ""}{" "}
                  ·{" "}
                  {raw.capo
                    ? `夹 ${raw.capo} 品`
                    : pdf.capoRead || raw.edited
                      ? "不夹"
                      : "夹位未识别"}
                </span>
              </>
            ) : (
              <>
                <input
                  type="range"
                  min="40"
                  max="220"
                  value={tempo}
                  aria-label="读谱练习速度"
                  onChange={(e) => {
                    const n = +e.target.value;
                    setTempo(n);
                    if (position.playing)
                      player.play(
                        { ...raw, bpm: n, bars: [{ notes: [], changes: [] }] },
                        previewSettings,
                        0,
                      );
                  }}
                />
                <b>{tempo} BPM</b>
              </>
            )}
            {(!playable || click) && (
              <label className="reader-gain">
                节拍音量
                <input
                  type="range"
                  min={0}
                  max={100}
                  aria-label="读谱节拍音量"
                  value={beatVolume}
                  onChange={(e) => {
                    setBeatVolume(+e.target.value);
                    player.update({
                      ...previewSettings,
                      beatVolume: +e.target.value,
                    });
                  }}
                />
                {beatVolume}%
              </label>
            )}
          </div>
          <small>
            {playable
              ? `点击小节定位 · 按页顺序试读，不展开反复、连音和特殊奏法。${pdf.boxes.some((b) => b.page === page - 1) ? "请对照原谱核对。" : "此页仅看谱。"}`
              : "未可靠识别六线谱。原页已保留，可看谱跟拍，不生成模拟音符。"}
          </small>
        </div>
      )}
      <div ref={area} className="viewport" onScroll={trackPage}>
        <div
          className="book"
          ref={book}
          style={{
            width:
              zoom === "fit"
                ? "min(100%, 70.707cqh)"
                : zoom === "width"
                  ? "min(100%, 980px)"
                  : `${Number(zoom) * 11.2}px`,
          }}
        >
          {original && pdf ? (
            pdf.pages.map((blob, i) => (
              <div className="sheet source-page" key={i}>
                <PageImage blob={blob} page={i + 1} />
                {pdf.boxes.map((b, j) => {
                  if (b.page !== i) return null;
                  const active = barIndex === j;
                  const x = b.positions
                    .filter(([t]) => t <= position.tick % 16)
                    .at(-1)?.[1];
                  return (
                    <button
                      key={j}
                      aria-label={`原谱第 ${j + 1} 小节`}
                      title={`从第 ${j + 1} 小节开始`}
                      className={`source-bar${active ? " active" : ""}`}
                      style={{
                        left: b.left * 100 + "%",
                        width: b.width * 100 + "%",
                        top: b.top * 100 + "%",
                        height: b.height * 100 + "%",
                      }}
                      onClick={() => player.seek(j * 16)}
                    >
                      {active && x !== undefined && (
                        <i
                          style={{ left: `${(100 * (x - b.left)) / b.width}%` }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          ) : (
            <Pages
              pages={pages}
              song={song}
              simple={simple}
              numbers={numbers}
            />
          )}
        </div>
      </div>
    </section>
  );
}

function PageImage({ blob, page }: { blob: Blob; page: number }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(blob);
    ref.current!.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  // A local raster, not a network resource suitable for an image optimizer.
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} alt={`PDF 原谱第 ${page} 页`} />;
}
