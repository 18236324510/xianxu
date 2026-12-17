import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  ChevronDown,
  CircleHelp,
  Download,
  FileMusic,
  Grid2X2,
  Guitar,
  Hand,
  Headphones,
  LibraryBig,
  Lightbulb,
  Maximize2,
  Metronome,
  Mic,
  Minus,
  Music2,
  Pause,
  Play,
  Plus,
  Printer,
  Repeat2,
  RotateCcw,
  Settings2,
  SkipBack,
  SkipForward,
  SquarePen,
  Timer,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  Player,
  audition,
  type Position,
  type Settings,
  type Mode,
} from "./audio";
import {
  practiceVersion,
  timeline,
  chordAt,
  clock,
  root,
  shapes,
  sounded,
  type Song,
} from "./music";
import {
  embedded,
  originals,
  library,
  recording,
  midi,
  type Entry,
} from "./library";
import { Diagram, Score } from "./score";
import { Landscape } from "./landscape";
import { Chords, Dialog, Editor, Importer, Tuner } from "./tools";
import { Catalog } from "./catalog";
import { HandStudy, LiveHand } from "./hand-study";
import { grip, nextGrip } from "./fingering";
import { pasted } from "./share";

const Cover = memo(Landscape);
function Compare({ other, open }: { other: Entry; open: () => void }) {
  const [reference, auto] = embedded;
  let exact = 0,
    sameRoot = 0,
    matched = 0,
    expected = 0,
    generated = 0;
  reference.bars.forEach((b, i) => {
    for (const at of [0, 4, 8, 12]) {
      const a = chordAt(b, at),
        c = auto.bars[i] ? chordAt(auto.bars[i], at) : "";
      if (a === c) exact++;
      if (root(a) === root(c)) sameRoot++;
    }
    const times = new Set(auto.bars[i]?.notes.map((h) => h.at));
    generated += times.size;
    expected += b.notes.length;
    matched += b.notes.filter((h) => times.has(h.at)).length;
  });
  return (
    <div className="compare">
      <h4>原始两版对照 · 不含个人校订</h4>
      <p>
        录音自动估计 {auto.bpm} BPM、夹 {auto.capo} 品，共 {auto.bars.length}{" "}
        小节；参考谱标记 71 BPM、夹 3 品，共 92 小节。
      </p>
      <p>
        按参考谱逐拍对照，{reference.bars.length * 4} 拍中有 {exact}{" "}
        拍和弦名相同、{sameRoot} 拍根音相同。按十六分格比较起音，参考谱{" "}
        {expected} 处，自动谱 {generated} 处，重合 {matched}{" "}
        处。相同位置不代表弹法、音高也相同。
      </p>
      <button className="soft full" onClick={open}>
        在这里切换到{other.song.kind}版 <ArrowRight />
      </button>
    </div>
  );
}
const titles = {
  import: "导入曲谱与音频",
  reanalyze: "重新分析录音",
  chords: "和弦库",
  tuner: "标准调音",
  help: "新手指南",
  export: "导出乐谱",
  edit: "校订乐谱",
  about: "乐谱来源",
};
type Panel = keyof typeof titles;
const defaults: Settings = {
  speed: 1,
  mode: "吉他",
  volume: 0.8,
  beatVolume: 75,
  count: false,
  metronome: false,
  loop: false,
  start: 0,
  end: 2,
};
const beatVolumeKey = "xianxu:beat-volume";
function initialSettings(): Settings {
  try {
    const saved = localStorage.getItem(beatVolumeKey);
    if (saved && /^\d{1,3}$/.test(saved) && Number(saved) <= 100)
      return { ...defaults, beatVolume: Number(saved) };
  } catch {
    // Storage may be unavailable when a local HTML file is opened.
  }
  return defaults;
}
function Logo() {
  return (
    <div className="logo">
      <svg viewBox="0 0 40 42" fill="none">
        <path
          d="M4 5 C10 -1 31 -1 36 5S38 28 23 39Q20 41 17 39C1 28 -2 11 4 5"
          fill="var(--green)"
        />
        <g stroke="#fff" strokeLinecap="round" strokeWidth="2.6">
          <path d="M10 15v6m5-10v14M20 7v22M25 12v12m5-9v6" />
        </g>
      </svg>
      弦序
    </div>
  );
}
function Switch({
  label,
  value,
  toggle,
}: {
  label: string;
  value: boolean;
  toggle: () => void;
}) {
  return (
    <button
      aria-label={label}
      role="switch"
      aria-checked={value}
      className="toggle"
      onClick={toggle}
    >
      <i />
    </button>
  );
}
function Wave({
  song,
  percent,
  seek,
}: {
  song: Song;
  percent: number;
  seek: (n: number) => void;
}) {
  const path = useMemo(() => {
    const grid = timeline(song);
    return Array.from({ length: 280 }, (_, i) => {
      const bar =
        song.bars[Math.floor(grid.slot((i * grid.length) / 280) / 16)];
      const level =
        song.peaks?.[Math.floor((i * song.peaks.length) / 280)] ??
        bar.notes.length * (4 + 3 * Math.abs(Math.cos(i * 2.5)));
      const h = Math.max(1, Math.min(16, level * 0.155));
      return `M${i * 4 + 2} ${17 - h}v${h * 2}`;
    }).join("");
  }, [song]);
  return (
    <div className="wave">
      <svg viewBox="0 0 1120 34" preserveAspectRatio="none">
        <path d={path} stroke="#c7d3ca" strokeWidth="2.45" />
        <path
          d={path}
          stroke="var(--green)"
          strokeWidth="2.45"
          style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}
        />
      </svg>
      <i style={{ left: `${percent}%` }} />
      <input
        aria-label="播放进度"
        type="range"
        min="0"
        max="100"
        step=".01"
        value={percent}
        onChange={(e) => seek(+e.target.value)}
      />
    </div>
  );
}
function App() {
  const [entries, setEntries] = useState(originals);
  const [entry, setEntry] = useState(originals[0]);
  const [route, setRoute] = useState(location.hash);
  const inCatalog = route.startsWith("#library/");
  const selected =
    entries.find((e) => e.song.id === route.slice("#library/".length)) ?? entry;
  const [panel, setPanel] = useState<Panel | null>(null);
  const [incoming, setIncoming] = useState<File | string>();
  const [position, report] = useState<Position>({
    tick: 0,
    playing: false,
    countdown: 0,
  });
  const [settings, configure] = useState(initialSettings);
  const [simple, simplify] = useState(false),
    [numbers, numbered] = useState(false),
    [columns, zoom] = useState(2);
  const [focus, focusScore] = useState(false);
  const [motion, setMotion] = useState(true);
  const [expanded, expand] = useState(false);
  const [handSession, resetHand] = useState(0);
  const [notice, notify] = useState(""),
    [drag, dragging] = useState(false);
  const [player] = useState(() => new Player(report, notify));
  const scroller = useRef<HTMLDivElement>(null);
  const pendingTick = useRef(0);
  const raw = entry.song;
  const other =
    raw.recording === "included" && embedded.some((s) => s.id === raw.id)
      ? entries.find((e) => e.song.recording === "included" && entry !== e)
      : null;
  const song = useMemo(() => practiceVersion(raw, simple), [raw, simple]);
  const { bars, bpm, capo, sections } = song;
  const length = bars.length * 16;
  const grid = useMemo(() => timeline(song), [song]);
  const { playing, countdown } = position;
  const tick = Math.min(length - 0.001, Math.max(0, position.tick)),
    index = Math.floor(tick / 16),
    local = tick % 16;
  const bar = bars[index],
    chord = chordAt(bar, local);
  const next = nextGrip(
    song,
    tick,
    settings.start,
    settings.loop ? settings.end : -1,
  );
  const upcoming = next?.name;
  const section = sections.filter(([at]) => at <= index).at(-1)!;
  const hit = bar.notes.filter((n) => n.at <= local).at(-1);
  const currentPicks =
    hit && chordAt(bar, hit.at) === chord ? sounded(hit, chord) : [];
  const shape = grip(chord);
  const changedNotes = currentPicks.filter(
    ([s, f]) => shape?.frets[6 - s] !== String(f),
  );
  const nextName =
    upcoming && upcoming !== chord && grip(upcoming) ? upcoming : undefined;
  const lastChange = bar.changes.filter(([at]) => at <= local).at(-1)?.[0] ?? 0;
  // Lift before the beat so fingers are already down on the audio attack.
  const windowTicks = Math.min(
    (local - lastChange + (next?.left ?? 0)) * 0.48,
    (bpm * settings.speed * 0.43) / 15,
  );
  const cue = {
    chord,
    capo,
    next: nextName,
    progress:
      playing && !countdown && nextName && next && windowTicks > 0
        ? Math.max(0, 1 - next.left / windowTicks)
        : 0,
    lit: playing && !countdown ? currentPicks.map(([s]) => s).join("") : "",
    exception: changedNotes.map(([s, f]) => `${s}弦${f}品`).join("、"),
  };
  const change = useCallback(
    (update: Partial<Settings>) => configure((s) => ({ ...s, ...update })),
    [],
  );
  useEffect(() => {
    function navigate() {
      player.stop();
      setPanel(null);
      setRoute(location.hash);
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, [player]);
  useEffect(() => {
    document.title = inCatalog ? "我的曲库 · 弦序" : "弦序 · 吉他练习室";
  }, [inCatalog]);
  function openCatalog(next: Entry) {
    player.stop();
    setPanel(null);
    const hash = `#library/${next.song.id}`;
    if (inCatalog) history.replaceState(null, "", hash);
    else history.pushState(null, "", hash);
    setRoute(hash);
  }
  function practice(next: Entry, asSimple: boolean, at?: number) {
    if (next !== entry) choose(next, at);
    else if (at !== undefined) seek(at);
    simplify(asSimple);
    history.pushState(null, "", "#practice");
    setRoute("#practice");
  }
  useEffect(() => {
    library()
      .then((records) => {
        const all = originals.map(
          (e) => records.find((r) => r.song.id === e.song.id) ?? e,
        );
        setEntries([
          ...all,
          ...records.filter(
            (e) => !originals.some((r) => r.song.id === e.song.id),
          ),
        ]);
        setEntry((old) => all.find((e) => e.song.id === old.song.id) ?? old);
      })
      .catch(() => notify("浏览器阻止了本地存储，本次练习仍可使用。"));
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 4500);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    const url = recording(entry);
    player.load(url);
    if (pendingTick.current) player.seek(pendingTick.current);
    pendingTick.current = 0;
    return () => {
      player.stop();
      if (url && entry.file) URL.revokeObjectURL(url);
    };
  }, [player, entry]);
  useEffect(() => player.update(settings), [player, settings]);
  useEffect(() => {
    try {
      localStorage.setItem(beatVolumeKey, String(settings.beatVolume));
    } catch {
      // The slider still works for the current session.
    }
  }, [settings.beatVolume]);
  useEffect(() => {
    const node = scroller.current?.querySelector(".selected");
    node?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [section, inCatalog]);
  const seek = useCallback(
    (t: number) => {
      t = grid.slot(
        Math.min(
          grid.length - 1,
          grid.elapsed(Math.max(0, Math.min(length - 1, t))),
        ),
      );
      if (
        settings.loop &&
        (t < settings.start * 16 || t >= settings.end * 16)
      ) {
        const next = { ...settings, loop: false };
        player.update(next);
        configure(next);
      }
      player.seek(t);
      resetHand((n) => n + 1);
      const target = document
        .querySelector(`[data-bar="${Math.floor(t / 16) + 1}"]`)
        ?.closest(".line");
      target?.scrollIntoView({ block: "nearest" });
    },
    [player, length, grid, settings],
  );
  function toggle() {
    if (playing) player.stop();
    else {
      resetHand((n) => n + 1);
      player.play(song, settings, tick);
    }
  }
  function show(which: Panel, file?: File | string) {
    player.stop();
    setPanel(which);
    setIncoming(file);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        panel ||
        inCatalog ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target instanceof HTMLElement &&
          ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName))
      )
        return;
      if (e.code === "Space") {
        e.preventDefault();
        toggle();
      }
      if (e.code === "ArrowRight" || e.code === "ArrowLeft") {
        e.preventDefault();
        seek((index + (e.code === "ArrowRight" ? 1 : -1)) * 16);
      }
    }
    function paste(e: ClipboardEvent) {
      if (
        panel ||
        (e.target instanceof HTMLElement &&
          (e.target.isContentEditable || e.target.matches("input,textarea")))
      )
        return;
      const text = e.clipboardData?.getData("text/plain").slice(0, 4096);
      if (text && pasted(text)) {
        e.preventDefault();
        show("import", text);
      }
    }
    window.addEventListener("keydown", key);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("paste", paste);
    };
  });
  function choose(next: Entry, at = 0) {
    player.stop();
    expand(false);
    pendingTick.current = Math.min(at, next.song.bars.length * 16 - 1);
    setPanel(null);
    setEntry(next);
    simplify(false);
    player.seek(0);
    change({
      loop: false,
      start: 0,
      end: Math.min(2, next.song.bars.length),
      mode: "吉他",
    });
  }
  async function save(next: Entry, edited = false) {
    setIncoming(undefined);
    setEntries((all) =>
      all.some((e) => e.song.id === next.song.id)
        ? all.map((e) => (e.song.id === next.song.id ? next : e))
        : [...all, next],
    );
    if (edited) {
      pendingTick.current = tick;
      setEntry(next);
      setPanel(null);
      simplify(false);
    } else if (inCatalog || next.pdf) openCatalog(next);
    else choose(next);
    try {
      await library(next);
      notify(
        edited
          ? "已保存校订"
          : next.pdf
            ? `原谱 ${next.pdf.pages.length} 页已存入本机曲库。`
            : `已生成 ${next.song.bars.length} 小节，已存入本机曲库。${next.song.linkOnly ? "分享音轨仅本次可用。" : ""}`,
      );
    } catch {
      notify("已打开乐谱，但本机存储失败。请在关闭前导出。");
    }
  }
  async function remove(e: Entry) {
    const original = originals.find((r) => r.song.id === e.song.id);
    if (
      !window.confirm(
        original
          ? "恢复内置版本，放弃所有校订？"
          : e.song.linkOnly
            ? "从本机删除这份分享谱及校订？"
            : e.pdf
              ? "从本机删除这份 PDF、识别谱和校订？"
              : e.file
                ? "从本机删除这首曲子和音频？"
                : "删除本机保存的这份旧版校订谱？此操作不可撤销。",
      )
    )
      return;
    try {
      await library(e.song.id);
    } catch {
      notify("未能从本机存储删除。");
      return;
    }
    setEntries((all) =>
      all.flatMap((v) => (v === e ? (original ? [original] : []) : [v])),
    );
    const fallback =
      original ??
      entries.find((v) => v !== e && v.song.bars.length) ??
      originals[0];
    if (e === entry) choose(fallback);
    if (e === selected) openCatalog(fallback);
  }
  function loop() {
    if (settings.loop) return change({ loop: false });
    change({ loop: true, start: index, end: Math.min(index + 2, bars.length) });
    seek(index * 16);
  }
  const modes: Mode[] = song.recording ? ["吉他", "原音", "合奏"] : ["吉他"];
  const tag = song.edited ? "已校订" : song.kind;
  return (
    <div
      className={`app ${inCatalog ? "in-catalog" : focus ? "focus" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!panel) dragging(true);
      }}
      onDrop={(e) => {
        e.preventDefault();
        dragging(false);
        if (!panel) show("import", e.dataTransfer.files[0]);
      }}
    >
      <nav>
        <div className="frame">
          <Logo />
          <div className="navgroup">
            <button
              className={!inCatalog ? "nav-active" : ""}
              onClick={() =>
                inCatalog ? practice(entry, simple) : seek(index * 16)
              }
            >
              <AudioLines />
              练习室
            </button>
            <button
              className={inCatalog ? "nav-active" : ""}
              onClick={() => openCatalog(inCatalog ? selected : entry)}
            >
              <LibraryBig />
              我的曲库
            </button>
            <button onClick={() => show("chords")}>
              <Grid2X2 />
              和弦库
            </button>
          </div>
          <div className="spacer" />
          <button className="tune" onClick={() => show("tuner")}>
            <Mic />
            调音器
          </button>
          <button
            className="icon guide"
            aria-label="新手指南"
            title="新手指南"
            onClick={() => show("help")}
          >
            <CircleHelp />
          </button>
          <button className="primary" onClick={() => show("import")}>
            <Plus />
            导入音频 / PDF
          </button>
        </div>
      </nav>
      {inCatalog ? (
        <Catalog
          key={entries.length}
          entries={entries}
          current={entry}
          selected={selected}
          select={openCatalog}
          practice={practice}
          settings={settings}
          setBeatVolume={(beatVolume) => change({ beatVolume })}
          suspended={!!panel}
          remove={remove}
          reanalyze={() => {
            const file = selected.file;
            if (file)
              show(
                "reanalyze",
                file instanceof File
                  ? file
                  : new File([file], selected.song.title, { type: file.type }),
              );
          }}
          notify={notify}
          initialSimple={simple}
          numbers={numbers}
          numbered={numbered}
        />
      ) : (
        <>
          <main className="frame">
            <section className="paper">
              {expanded ? (
                <HandStudy
                  key={`${handSession}:${chord}`}
                  cue={cue}
                  live={playing}
                  onClose={() => expand(false)}
                  onReplay={() => player.stop()}
                />
              ) : (
                <>
                  <header className="hero">
                    <Cover />
                    <div className="hero-content">
                      <div className="headline">
                        <h1 title={song.title}>{song.title}</h1>
                        <button className="tag" onClick={() => show("about")}>
                          {tag}
                          <ChevronDown />
                        </button>
                        {simple && <span className="tag">简易扫弦</span>}
                      </div>
                      <div className="meta">
                        <span>1 = {song.key.replace("b", "♭")}</span>
                        <span>4/4 拍</span>
                        <span>
                          <Music2 />
                          {entry.pdf ? "练习 " : ""}
                          {Math.round(bpm)} BPM
                        </span>
                        <span>
                          <Guitar />
                          {capo ? `变调夹 ${capo} 品` : "不夹变调夹"}
                        </span>
                        <span>{bars.length} 小节</span>
                      </div>
                    </div>
                  </header>
                  <div className="toolbar">
                    <div className="sections" ref={scroller}>
                      {sections.map(([at, name]) => (
                        <button
                          key={at}
                          className={section[0] === at ? "selected" : ""}
                          onClick={() => seek(at * 16)}
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                    <div className="tools">
                      <button
                        className="focusBtn"
                        onClick={() => focusScore(!focus)}
                      >
                        {focus ? "退出专注" : "专注"}
                      </button>
                      <button
                        className="icon"
                        aria-label="缩小"
                        title="增加每行小节"
                        disabled={columns === 3}
                        onClick={() => zoom(columns + 1)}
                      >
                        <Minus />
                      </button>
                      <span>{["", "125%", "100%", "90%"][columns]}</span>
                      <button
                        className="icon"
                        aria-label="放大"
                        title="减少每行小节"
                        disabled={columns === 1}
                        onClick={() => zoom(columns - 1)}
                      >
                        <Plus />
                      </button>
                      <button
                        className="icon"
                        aria-label="校订"
                        title="校订当前小节"
                        onClick={() => show("edit")}
                      >
                        <SquarePen />
                      </button>
                      <button
                        className="icon"
                        aria-label="导出"
                        title="导出乐谱"
                        onClick={() => show("export")}
                      >
                        <Download />
                      </button>
                    </div>
                  </div>
                  <Score
                    {...{ song, tick, numbers, columns }}
                    follow={true}
                    a={settings.loop ? settings.start : -1}
                    b={settings.loop ? settings.end : -1}
                    onSeek={seek}
                  />
                </>
              )}
            </section>
            <aside>
              <section className="card finger">
                <header>
                  <h2>
                    <Hand />
                    {shape ? (expanded ? "谱面和弦" : "和弦指法") : "单音指法"}
                  </h2>
                  {shape && (
                    <button
                      className="quiet"
                      onClick={() => audition(chord, capo)}
                    >
                      <Volume2 />
                      试听
                    </button>
                  )}
                </header>
                {shape ? (
                  <>
                    {!expanded && (
                      <div className="hand-tabs">
                        <button
                          aria-pressed={motion}
                          onClick={() => setMotion(true)}
                        >
                          动态手型
                        </button>
                        <button
                          aria-pressed={!motion}
                          onClick={() => setMotion(false)}
                        >
                          静态图
                        </button>
                      </div>
                    )}
                    <div className="chord-title">{chord}</div>
                    {motion && !expanded ? (
                      <button
                        className="hand-small"
                        onClick={() => expand(true)}
                        aria-label="放大动态手型"
                      >
                        <LiveHand cue={cue} compact />
                        <span>
                          <Maximize2 />
                          放大 · 慢看
                        </span>
                      </button>
                    ) : (
                      <Diagram
                        chord={chord}
                        playing={
                          playing && !countdown
                            ? currentPicks.map((p) => p[0])
                            : []
                        }
                      />
                    )}
                    <div className="legend">
                      {motion && !expanded && cue.exception ? (
                        `临时音 ${cue.exception} · 手型示范基础和弦`
                      ) : (
                        <>
                          <span>○ 空弦</span>
                          <span>× 不弹</span>
                          <span>
                            {shape.fingers[4]
                              ? "T 拇指"
                              : motion && !expanded
                                ? "1–4 指号"
                                : "数字为指法"}
                          </span>
                        </>
                      )}
                    </div>
                    <button className="next" onClick={() => show("chords")}>
                      {upcoming ? (
                        <>
                          下一个和弦 <ArrowRight />
                          <b>{upcoming}</b>
                        </>
                      ) : (
                        "查看和弦库"
                      )}
                    </button>
                  </>
                ) : (
                  <div className="single">
                    <b>
                      {chord
                        ? "暂无可靠指法"
                        : currentPicks.length
                          ? `${currentPicks[0][0]} 弦 · ${currentPicks[0][1]} 品`
                          : "休止"}
                    </b>
                    {[1, 2, 3, 4, 5, 6].map((s) => (
                      <div
                        key={s}
                        className={
                          currentPicks.some((p) => p[0] === s) ? "lit" : ""
                        }
                      >
                        {s} 弦<i />
                      </div>
                    ))}
                  </div>
                )}
              </section>
              <section className="card settings">
                <header>
                  <h2>
                    <Settings2 />
                    练习设置
                  </h2>
                  <button
                    className="icon"
                    title="重置设置"
                    aria-label="重置设置"
                    onClick={() => {
                      player.stop();
                      configure({ ...defaults, end: Math.min(2, bars.length) });
                      simplify(false);
                      numbered(false);
                    }}
                  >
                    <RotateCcw />
                  </button>
                </header>
                <div className="setting">
                  <Metronome />
                  节拍器
                  <label
                    className="beat-volume"
                    title="节拍器和预备拍共用音量，0% 静音"
                  >
                    <input
                      type="range"
                      aria-label="节拍器音量"
                      aria-valuetext={`${settings.beatVolume}%`}
                      min="0"
                      max="100"
                      value={settings.beatVolume}
                      onChange={(e) => change({ beatVolume: +e.target.value })}
                    />
                    <span>{settings.beatVolume}%</span>
                  </label>
                  <Switch
                    label="节拍器"
                    value={settings.metronome}
                    toggle={() => change({ metronome: !settings.metronome })}
                  />
                </div>
                <div className="setting">
                  <Timer />
                  预备 4 拍
                  <Switch
                    label="预备拍"
                    value={settings.count}
                    toggle={() => change({ count: !settings.count })}
                  />
                </div>
                <div className="setting">
                  <Repeat2 />
                  A-B 循环
                  <Switch
                    label="A-B 循环"
                    value={settings.loop}
                    toggle={loop}
                  />
                </div>
                {settings.loop && (
                  <div className="range">
                    <label>
                      A
                      <select
                        aria-label="循环起点"
                        value={settings.start}
                        onChange={(e) =>
                          change({
                            start: +e.target.value,
                            end: Math.max(+e.target.value + 1, settings.end),
                          })
                        }
                      >
                        {bars.map((_, i) => (
                          <option key={i} value={i}>
                            {i + 1}
                          </option>
                        ))}
                      </select>
                    </label>
                    至
                    <label>
                      B
                      <select
                        aria-label="循环终点"
                        value={settings.end}
                        onChange={(e) => change({ end: +e.target.value })}
                      >
                        {bars.map((_, i) =>
                          i >= settings.start ? (
                            <option key={i} value={i + 1}>
                              {i + 1}
                            </option>
                          ) : null,
                        )}
                      </select>
                    </label>
                    小节
                  </div>
                )}
                {raw.kind !== "旋律估计" && (
                  <div className="setting">
                    <BookOpen />
                    简易扫弦
                    <Switch
                      label="简易扫弦"
                      value={simple}
                      toggle={() => {
                        player.stop();
                        simplify(!simple);
                      }}
                    />
                  </div>
                )}
                {raw.kind !== "旋律估计" && !simple && (
                  <div className="setting">
                    <FileMusic />
                    全品位
                    {!numbers && <small>谱上 × 按图拨弦</small>}
                    <Switch
                      label="显示全部品位"
                      value={numbers}
                      toggle={() => numbered(!numbers)}
                    />
                  </div>
                )}
              </section>
              <button
                className={`hint ${settings.loop ? "loop-hint" : ""}`}
                onClick={() => show("help")}
              >
                <Lightbulb />
                <div>
                  <b>练习小贴士</b>
                  <p>
                    {chord
                      ? shapes[chord]?.[1]?.includes("T")
                        ? "T 表示用拇指绕过琴颈按住低音弦。"
                        : simple
                          ? "先练每拍向下一扫，换和弦时右手别停。"
                          : hit?.sweep
                            ? "下扫从粗弦扫向细弦，上扫轻轻带过高音弦。"
                            : "拇指负责 6、5、4 弦，食指、中指和无名指依次拨 3、2、1 弦。"
                      : "六线谱从上到下是 1 到 6 弦。数字代表品位，0 表示空弦。"}
                  </p>
                </div>
              </button>
            </aside>
          </main>
          <footer>
            <div className="frame">
              <div className="progress">
                <time>{clock((grid.elapsed(tick) * 15) / bpm)}</time>
                <Wave
                  song={song}
                  percent={(grid.elapsed(tick) / grid.length) * 100}
                  seek={(p) => seek(grid.slot((p / 100) * grid.length))}
                />
                <time>{clock((grid.length * 15) / bpm)}</time>
              </div>
              <div className="transport">
                <div className="left">
                  <div className="mode">
                    <Headphones />
                    <select
                      aria-label="播放音源"
                      value={settings.mode}
                      onChange={(e) => change({ mode: e.target.value as Mode })}
                    >
                      {modes.map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                    <ChevronDown />
                  </div>
                  <span>
                    第 <b>{index + 1}</b> / {bars.length} 小节
                  </span>
                  <div className="beats">
                    {[0, 1, 2, 3].slice(0, (bar.ticks ?? 16) / 4).map((n) => (
                      <i
                        className={Math.floor(local / 4) === n ? "now" : ""}
                        key={n}
                      />
                    ))}
                  </div>
                </div>
                <div className="center">
                  <button
                    title="上一小节（←）"
                    aria-label="上一小节"
                    className="icon"
                    disabled={!index}
                    onClick={() => seek((index - 1) * 16)}
                  >
                    <SkipBack />
                  </button>
                  <button
                    className="play"
                    aria-label={playing ? "暂停" : "播放"}
                    title="空格键 播放 / 暂停"
                    onClick={toggle}
                  >
                    {countdown || (playing ? <Pause /> : <Play />)}
                  </button>
                  <button
                    title="下一小节（→）"
                    aria-label="下一小节"
                    className="icon"
                    disabled={index === bars.length - 1}
                    onClick={() => seek((index + 1) * 16)}
                  >
                    <SkipForward />
                  </button>
                </div>
                <div className="right">
                  <div className="speed">
                    <select
                      aria-label="播放速度"
                      value={settings.speed}
                      onChange={(e) => change({ speed: +e.target.value })}
                    >
                      {[
                        0.4, 0.5, 0.6, 0.7, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5,
                      ].map((v) => (
                        <option key={v} value={v}>
                          {v === 1 ? "1.0" : v}×
                        </option>
                      ))}
                    </select>
                    <ChevronDown />
                  </div>
                  <button
                    aria-label="静音切换"
                    className="icon"
                    onClick={() =>
                      change({ volume: settings.volume ? 0 : 0.8 })
                    }
                  >
                    {settings.volume ? <Volume2 /> : <VolumeX />}
                  </button>
                  <input
                    aria-label="音量"
                    type="range"
                    min="0"
                    max="1"
                    step=".01"
                    value={settings.volume}
                    onChange={(e) => change({ volume: +e.target.value })}
                  />
                </div>
              </div>
            </div>
          </footer>
        </>
      )}
      {notice && <div role="status">{notice}</div>}
      {drag && (
        <div className="drag" onDragLeave={() => dragging(false)}>
          松开文件，开始本地转谱
        </div>
      )}
      {panel && (
        <Dialog
          title={
            titles[panel] + (panel === "edit" ? ` · 第 ${index + 1} 小节` : "")
          }
          onClose={() => {
            setIncoming(undefined);
            setPanel(null);
          }}
          wide={panel === "chords" || panel === "import"}
        >
          {panel === "import" && (
            <Importer initial={incoming} done={(e) => void save(e)} />
          )}
          {panel === "reanalyze" && (
            <Importer
              initial={incoming}
              again={selected.song}
              done={(e) => void save(e)}
            />
          )}
          {panel === "chords" && (
            <Chords
              song={inCatalog ? selected.song : song}
              initial={inCatalog ? undefined : chord}
            />
          )}
          {panel === "tuner" && <Tuner />}
          {panel === "edit" && (
            <Editor
              song={raw}
              index={index}
              save={(s) => void save({ ...entry, song: s }, true)}
            />
          )}
          {panel === "help" && inCatalog && (
            <>
              <h4>在曲库选一份谱</h4>
              <p>
                点左侧曲名预览。选中已导入的曲目后，「重新分析」会使用本机原音另存新谱，不覆盖原谱和校订。问号表示和弦或节奏建议核对。
              </p>
              <h4>查看和下载打印版</h4>
              <p>
                可翻页、缩放，或在完整六线谱与简易扫弦之间切换。「下载
                PDF」保存整份 A4
                文件；「打印」可选打印机和页码范围。缩放只影响预览。 六线谱上的
                × 表示按当前和弦图拨响这根弦，图上的 ×
                才是不弹。需要所有数字时，选择「全品位六线谱」。
              </p>
              <h4>回到练习</h4>
              <p>
                导入 PDF
                后，点原谱小节可定位，点「播放识别谱」听合成吉他。「跟练与校订」支持循环、改速度与夹位。不能可靠识别的页面仍可手动翻页、开节拍器练习。选择「原文件
                · PDF」可下载未改动的原件。
              </p>
              <p>
                右上方的练习按钮打开正在预览的曲目。顶部「练习室」则返回之前的曲目和位置。
              </p>
            </>
          )}
          {panel === "help" && !inCatalog && (
            <>
              <h4>01　调音，再夹变调夹</h4>
              <p>
                先用调音器校准 E A D G B E，最粗的是 6 弦。
                {capo
                  ? `夹在第 ${capo} 品，谱上 0 代表夹子处空弦，1 是再高一品。`
                  : "本曲不需要变调夹。"}
              </p>
              <h4>02　读懂两种数字</h4>
              <p>
                和弦图左粗右细，圆点 1 至 4 对应食指到小指。六线谱最上面是最细的
                1 弦；线上的数字是品位，竖直对齐表示一起弹。×
                在和弦图上是不弹，在六线谱上则按和弦拨响（含空弦）。临时换品仍显示数字。打开「全品位」可查看全部数字。↓
                下扫，↑ 回扫。
              </p>
              <h4>03　先练两小节</h4>
              <p>
                点右侧「动态手型」放大，正对琴颈，上面是粗弦。金色指保持不动，虚线圈标出换指位置。点「慢看换指」会暂停伴奏，可拖动看每一步；空格回到原位继续跟谱。手型示范和弦，临时换品以六线谱为准。
              </p>
              <p>
                点谱面定位，选择
                0.5×，开启预备拍和循环。双横梁每拍四下，单横梁每拍两下。跟不上时先练简易扫弦，连续弹稳三遍再加速。
                节拍器旁的滑杆同时调节节拍声和预备拍，0%
                时保留倒数提示，不影响吉他和原音。
              </p>
              <h4>04　边听边核对</h4>
              <p>
                空格播放或暂停，← →
                切换小节。可切换吉他、原音与合奏。铅笔图标可修正和弦、品位、速度与起拍。选到循环外会退出循环。
              </p>
              <button
                className="primary full"
                onClick={() => {
                  change({
                    speed: 0.5,
                    count: true,
                    loop: true,
                    start: index,
                    end: Math.min(index + 2, bars.length),
                  });
                  player.seek(index * 16);
                  setPanel(null);
                }}
              >
                从这里开始半速练习
              </button>
            </>
          )}
          {panel === "about" && (
            <>
              <h4>
                {raw.kind} · {bpm} BPM ·{" "}
                {entry.pdf ? "练习速度" : `起拍 ${raw.offset.toFixed(3)} 秒`}
              </h4>
              <p>
                {entry.pdf
                  ? "从 PDF 六线谱图像试读，按纸面顺序演奏已识别部分。反复、连音与特殊奏法不展开；? 提示重点核对。点「打开曲库」可回看原谱，校订不改原文件。"
                  : raw.kind === "参考校订"
                    ? "按提供的 5 页弹唱谱提取和弦、节奏、简谱和歌词，结合录音校准起拍与速度。扫弦按和弦展开，简谱仅供跟唱。不是自动扒出的原声分轨。"
                    : raw.kind === "自动编配"
                      ? raw.rhythmVersion
                        ? "从音频估计速度、和弦、低音与十六分起音，按可弹指法编配分解、双音和扫弦。扫弦方向和弦品是估计，可能混入人声、鼓或贝斯。? 表示建议核对和声或节奏。"
                        : "旧版谱使用固定分解节奏。可在曲库选中导入曲，点「重新分析」另存新版，原谱和校订会保留。"
                      : raw.kind === "旋律估计"
                        ? "按单音基频估计，按十六分音符量化后映射到吉他指板，不识别和声与演奏技法。"
                        : "原创四和弦练习。先熟悉分解和弦，再练上下扫弦。"}
              </p>
              {raw.linkOnly && (
                <p>
                  分享谱仅反映可读的片段。链接音频仅供本次播放，刷新后保留乐谱和校订，仍可用吉他跟练。
                </p>
              )}
              <p>
                简易扫弦是另外编配的每拍下扫版。所有校订仅保存在当前浏览器。
              </p>
              {other && (
                <Compare other={other} open={() => choose(other, tick)} />
              )}
              <button
                className="primary full"
                onClick={() => openCatalog(entry)}
              >
                打开曲库
              </button>
            </>
          )}
          {panel === "export" && (
            <>
              <p>
                在曲库预览当前{simple ? "简易扫弦" : "练习"}版本的 A4
                分页，可直接下载 PDF 或打印。MIDI
                包含实际音高和节奏，不含原音与歌词。
              </p>
              <button
                className="primary full"
                onClick={() => openCatalog(entry)}
              >
                <Printer />
                预览、下载 PDF 或打印
              </button>
              <button className="soft full" onClick={() => midi(song)}>
                <Download />
                导出 MIDI
              </button>
            </>
          )}
        </Dialog>
      )}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
