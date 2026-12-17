import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  HardDrive,
  Minus,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { originals, type Entry } from "./library";
import { practiceVersion, type Song } from "./music";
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
  practice: (entry: Entry, simple: boolean) => void;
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
                    {version(e.song)} · {e.song.bars.length} 小节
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
          resume={selected === current}
          notify={notify}
          reanalyze={selected.file ? reanalyze : undefined}
          initialSimple={initialSimple}
          numbers={numbers}
          numbered={numbered}
          practice={(simple) => practice(selected, simple)}
        />
      )}
    </main>
  );
}

function Preview({
  raw,
  reanalyze,
  resume,
  notify,
  initialSimple,
  numbers,
  numbered,
  practice,
}: {
  raw: Song;
  reanalyze?: () => void;
  resume: boolean;
  notify: (s: string) => void;
  initialSimple: boolean;
  numbers: boolean;
  numbered: (all: boolean) => void;
  practice: (simple: boolean) => void;
}) {
  const [simple, simplify] = useState(
    initialSimple && resume && raw.kind !== "旋律估计",
  );
  const song = useMemo(() => practiceVersion(raw, simple), [raw, simple]);
  const pages = useMemo(() => paginate(song), [song]);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState("width");
  const [busy, setBusy] = useState(0);
  const area = useRef<HTMLDivElement>(null);
  const book = useRef<HTMLDivElement>(null);

  function go(n: number) {
    const target = book.current?.children[n - 1] as SVGSVGElement | undefined;
    if (!area.current || !target) return;
    const diff =
      target.getBoundingClientRect().top -
      area.current.getBoundingClientRect().top;
    area.current.scrollTop += diff - 18;
    setPage(n);
  }
  function trackPage() {
    const viewport = area.current!,
      first = book.current!.firstElementChild!;
    const step = first.getBoundingClientRect().height + 18;
    setPage(
      Math.min(
        pages.length,
        Math.floor(
          (viewport.scrollTop + Math.min(step, viewport.clientHeight) * 0.5) /
            step,
        ) + 1,
      ),
    );
  }
  useEffect(() => {
    void loadPreviewFont().catch(() => notify("预览将改用系统字体。"));
  }, [notify]);
  async function download() {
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
    requestAnimationFrame(() => go(page));
  }
  const levels = ["fit", "width", "100", "125", "150", "200"];
  return (
    <section className="preview">
      <header className="preview-head">
        <div className="preview-label">
          <FileText />
          <h2>打印预览</h2>
          <span>A4 纵向 · {pages.length} 页</span>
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
          <button className="soft" onClick={() => practice(simple)}>
            <Play />
            {resume ? "继续练习" : "开始练习"}
          </button>
          <button className="print-btn" onClick={() => window.print()}>
            <Printer />
            打印
          </button>
          <button
            className="primary"
            disabled={!!busy}
            onClick={() => void download()}
          >
            <Download />
            {busy ? `生成中 ${busy}/${pages.length}` : "下载 PDF"}
          </button>
        </div>
      </header>
      <div className="page-tools">
        <div className="layout-select">
          {raw.kind !== "旋律估计" ? (
            <>
              <select
                aria-label="打印版本"
                disabled={!!busy}
                value={simple ? "simple" : numbers ? "numbers" : "full"}
                onChange={(e) => {
                  simplify(e.target.value === "simple");
                  if (e.target.value !== "simple")
                    numbered(e.target.value === "numbers");
                }}
              >
                <option value="full">完整六线谱 · ×</option>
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
            {pages.map((_, i) => (
              <option value={i + 1} key={i}>
                {i + 1}
              </option>
            ))}
          </select>
          <span>/　{pages.length}</span>
          <button
            className="icon"
            aria-label="下一页"
            disabled={page === pages.length}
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
          <Pages pages={pages} song={song} simple={simple} numbers={numbers} />
        </div>
      </div>
    </section>
  );
}
