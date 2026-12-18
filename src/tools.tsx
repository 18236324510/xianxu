import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  AudioLines,
  FileMusic,
  FileText,
  Mic,
  Upload,
  Volume2,
  X,
  Link2,
  AppWindow,
  ArrowUpRight,
  ShieldCheck,
  Square,
  LoaderCircle,
  CheckCircle2,
} from "lucide-react";
import { pitch, type Options } from "./analyze";
import { decode } from "./decode";
import { audioTrack, captureTab, fromFile, fromLink } from "./media";
import { pasted } from "./share";
import { audition, sound, standard } from "./audio";
import {
  arrange,
  chordAt,
  clock,
  hz,
  pitchName,
  shapes,
  tuning,
  type Song,
  type Bar,
  type Pick,
  type Change,
} from "./music";
import type { Entry } from "./library";
import { Diagram } from "./score";
import { HandStudy } from "./hand-study";
import { grip } from "./fingering";
import { isPDF, readPDF } from "./read-pdf";

export function Dialog({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide" : ""}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="inside">
        <header>
          <h2>{title}</h2>
          <button className="icon" aria-label="关闭" onClick={onClose}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function Importer({
  initial,
  again,
  done,
}: {
  initial?: File | string;
  again?: Song;
  done: (e: Entry) => void;
}) {
  const [file, setFile] = useState(
      typeof initial === "string" ? undefined : initial,
    ),
    [progress, setProgress] = useState(-1);
  const [source, setSource] = useState<"file" | "link" | "tab" | "pdf">(
    typeof initial === "string" ? "link" : isPDF(initial) ? "pdf" : "file",
  );
  const pdf = source === "pdf";
  const local = pdf || source === "file";
  const chosen = pdf === isPDF(file) ? file : undefined;
  function selectFile(value?: File) {
    if (!value) return;
    setFile(value);
    switchTo(isPDF(value) ? "pdf" : "file");
  }
  const [text, write] = useState(typeof initial === "string" ? initial : "");
  const link = pasted(text);
  const [status, report] = useState("");
  const [stop, setStop] = useState<null | (() => void)>(null);
  const [[seconds, level], meter] = useState([0, 0]);
  const [melody, setMelody] = useState(again?.kind === "旋律估计"),
    [error, setError] = useState("");
  const worker = useRef<Worker | null>(null),
    task = useRef<AbortController | null>(null);
  useEffect(() => {
    function cancel() {
      task.current?.abort();
      worker.current?.terminate();
    }
    window.addEventListener("pagehide", cancel);
    return () => {
      window.removeEventListener("pagehide", cancel);
      cancel();
    };
  }, []);
  function switchTo(mode: typeof source) {
    setSource(mode);
    setError("");
  }
  useEffect(() => {
    if (again || source !== "file" || progress >= 0) return;
    function paste(e: ClipboardEvent) {
      if (e.target instanceof HTMLInputElement) return;
      const value = e.clipboardData?.getData("text/plain").slice(0, 4096);
      if (value && pasted(value)) {
        e.preventDefault();
        write(value);
        setSource("link");
        setError("");
      }
    }
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [source, progress, again]);
  function fail(reason: string) {
    setProgress(-1);
    setError(reason);
    worker.current?.terminate();
  }
  async function start(data: FormData) {
    if (progress >= 0 || (local && !chosen) || (source === "link" && !link))
      return;
    setError("");
    setProgress(0);
    const controller = new AbortController();
    task.current = controller;
    const { signal } = controller;
    const options: Options = { melody };
    for (const k of ["bpm", "offset", "capo"] as const)
      if (data.get(k)) options[k] = Number(data.get(k));
    try {
      if (pdf) {
        report("正在本机打开曲谱…");
        const entry = await readPDF(
          chosen!,
          signal,
          report,
          options.bpm,
          options.capo,
        );
        signal.throwIfAborted();
        done(entry);
        return;
      }
      let input: File;
      if (source === "tab") {
        report("请选择浏览器标签页并勾选共享音频…");
        meter([0, 0]);
        const blob = await captureTab(
          signal,
          (fn) => setStop(() => fn),
          (s, v) => meter([s, v]),
        );
        signal.throwIfAborted();
        setStop(null);
        report("正在提取共享音轨…");
        input = await audioTrack(
          blob,
          `标签页录音 · ${new Date().toLocaleString("zh-CN", { hour12: false }).replaceAll("/", "-").replaceAll(":", "-")}`,
        );
      } else if (source === "link") {
        const timeout = window.setTimeout(
          () => controller.abort("timeout"),
          45000,
        );
        try {
          input = await fromLink(link!, signal, report);
        } finally {
          clearTimeout(timeout);
        }
      } else {
        report("正在解码音轨…");
        input = await fromFile(file!);
      }
      signal.throwIfAborted();
      const { pcm, side } = await decode(input, melody);
      signal.throwIfAborted();
      const url = URL.createObjectURL(
        new Blob([document.getElementById("worker")!.textContent!], {
          type: "text/javascript",
        }),
      );
      const w = (worker.current = new Worker(url));
      URL.revokeObjectURL(url);
      w.onerror = () => fail("转谱进程启动失败，请使用新版 Chrome 或 Edge。");
      w.onmessage = ({ data }) => {
        if (signal.aborted) return;
        if (data.error) return fail(data.error);
        if (!data.song) return setProgress(Math.max(1, data.progress));
        w.terminate();
        done({
          song: {
            ...data.song,
            title: again
              ? `${again.title.replace(/ · 重析$/, "")} · 重析`
              : input.name.replace(/\.[^.]+$/, ""),
            id: crypto.randomUUID(),
            recording: "local",
            linkOnly: source === "link" || again?.linkOnly,
          },
          file: input,
        });
      };
      w.postMessage(
        { pcm, side, options },
        side ? [pcm.buffer, side.buffer] : [pcm.buffer],
      );
    } catch (e) {
      if (signal.aborted && signal.reason !== "timeout") return;
      setStop(null);
      if (signal.aborted) return fail("读取超时，请稍后重试或使用本地文件。");
      if (e instanceof TypeError && source === "link")
        return fail("无法直读。请检查网络，或在官方允许时共享标签页声音。");
      fail(
        e instanceof Error && !(e instanceof DOMException)
          ? e.message
          : "无法解码此音轨，请使用新版 Chrome / Edge，或转为 WAV、MP3 再试。",
      );
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void start(new FormData(e.currentTarget));
      }}
    >
      <fieldset disabled={progress >= 0}>
        {!again && (
          <div className="source-choices">
            <button
              type="button"
              aria-pressed={source === "file"}
              onClick={() => switchTo("file")}
            >
              <FileMusic />
              本地文件
            </button>
            <button
              type="button"
              aria-pressed={pdf}
              onClick={() => switchTo("pdf")}
            >
              <FileText />
              PDF 曲谱
            </button>
            <button
              type="button"
              aria-pressed={source === "link"}
              onClick={() => switchTo("link")}
            >
              <Link2 />
              分享链接
            </button>
            <button
              type="button"
              aria-pressed={source === "tab"}
              onClick={() => switchTo("tab")}
            >
              <AppWindow />
              标签页声音
            </button>
          </div>
        )}
        {again ? (
          <p>
            根据「{again.title}
            」的本机录音另存一份新谱。原谱和个人校订都会保留，不会用于推断新谱。
          </p>
        ) : source === "link" ? (
          <div className="share-input">
            <textarea
              rows={3}
              maxLength={4096}
              aria-label="分享文案或链接"
              value={text}
              onChange={(e) => {
                write(e.target.value);
                setError("");
              }}
              placeholder="粘贴抖音或汽水音乐的整段分享文案，也可以只粘贴链接"
            />
            <div className="link-check">
              {link ? (
                <>
                  <b>
                    <CheckCircle2 />
                    {link.platform} · 已识别链接
                  </b>
                  <a href={link.url} target="_blank" rel="noopener noreferrer">
                    打开官方页
                    <ArrowUpRight />
                  </a>
                </>
              ) : text.trim() ? (
                <span>没有找到支持的官方 HTTPS 分享链接</span>
              ) : (
                <span>自动识别文案中的官方链接</span>
              )}
              <button
                type="button"
                className="quiet"
                onClick={() => switchTo("tab")}
              >
                改用标签页声音
              </button>
            </div>
            <small>
              {link?.platform === "汽水音乐"
                ? "只读取公开试听，不是整曲。"
                : "仅支持公开可读的作品或试听。"}
              点击制谱后联网，仅向弦序发送官方链接，曲库只保存乐谱。
            </small>
          </div>
        ) : source === "tab" ? (
          <div className="share-guide">
            <b>只采集你选定的标签页声音</b>
            {link && (
              <a href={link.url} target="_blank" rel="noopener noreferrer">
                打开{link.platform}
                <ArrowUpRight />
              </a>
            )}
            <ol>
              <li>在另一标签页打开有权使用的音频或视频，暂停在起点。</li>
              <li>点击下方开始，选择该标签页并勾选「同时分享标签页音频」。</li>
              <li>播放后回到弦序，点「停止并制谱」。最长 15 分钟。</li>
            </ol>
            <small>
              不录画面或麦克风。仅用于获授权的内容，不适用于受保护的音频。
            </small>
          </div>
        ) : (
          <label
            className="drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (progress < 0) {
                selectFile(e.dataTransfer.files[0]);
              }
            }}
          >
            <input
              type="file"
              hidden
              accept={
                pdf
                  ? "application/pdf,.pdf"
                  : "audio/*,video/*,.m4a,.wav,.mp3,.flac,.mp4,.mov,.webm,.mkv,.pdf"
              }
              onChange={(e) => {
                selectFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {pdf ? <FileText /> : chosen ? <FileMusic /> : <Upload />}
            <b>
              {chosen?.name ??
                (pdf
                  ? "拖入 PDF 曲谱，或点击选择文件"
                  : "拖入音视频或 PDF，点击选文件，或粘贴分享链接")}
            </b>
            <small>
              {chosen
                ? "点击可更换文件"
                : pdf
                  ? "图片或文字版 · 24 页以内 · 最大 30 MB"
                  : "MP3、WAV、M4A、FLAC、MP4、WebM · 100 MB 内"}
            </small>
          </label>
        )}
        {pdf ? (
          <p>
            保留原谱，尝试识别清晰的 4/4
            六线谱。识别成功可听吉他、慢练和校订；无法识别时仍可看原谱打拍。可选填速度和夹位，未读出时按
            80 BPM、不夹练习。
          </p>
        ) : (
          <>
            <div className="tabs">
              <button
                type="button"
                className={!melody ? "on" : ""}
                onClick={() => setMelody(false)}
              >
                和弦伴奏
              </button>
              <button
                type="button"
                className={melody ? "on" : ""}
                onClick={() => setMelody(true)}
              >
                单音旋律
              </button>
            </div>
            <p>
              {melody
                ? "适合干净的独奏，检测基频并按十六分音符量化到弦、品；不适合人声混音或同时弹多根弦。"
                : "适合弹唱和整曲。按录音估计和弦、低音与十六分起音，编配扫弦、分解和双音。混音不能逐音还原，? 表示建议核对。"}
            </p>
          </>
        )}
        <div className="fields" key={pdf ? "pdf" : "audio"}>
          <label>
            速度 BPM
            <input
              name="bpm"
              placeholder={pdf ? "自动 / 80" : "自动"}
              type="number"
              min="40"
              max="220"
              step=".01"
            />
          </label>
          {!pdf && (
            <label>
              起拍（秒）
              <input
                name="offset"
                placeholder="自动"
                type="number"
                min="0"
                max="900"
                step=".001"
              />
            </label>
          )}
          <label>
            变调夹（品）
            <input
              name="capo"
              type="number"
              placeholder={pdf ? "自动 / 不夹" : melody ? "不夹" : "自动"}
              min="0"
              max="7"
            />
          </label>
        </div>
        <div className="local-only">
          <ShieldCheck />
          {pdf
            ? "本机读取 · 原文件存入此浏览器 · 不上传"
            : "本机分析 · 4/4 拍 · 最长 15 分钟"}
          {source === "file"
            ? " · 视频只保存音轨"
            : source === "link"
              ? " · 仅限获授权使用"
              : ""}
        </div>
        {error && <p role="alert">{error}</p>}
        {!stop && (
          <button
            className="primary full"
            disabled={local ? !chosen : source === "link" ? !link : false}
          >
            {progress >= 0 ? (
              <LoaderCircle className="turning" />
            ) : pdf ? (
              <FileText />
            ) : (
              <AudioLines />
            )}
            {progress < 0
              ? pdf
                ? "导入 PDF 并识谱"
                : again
                  ? "生成并另存新谱"
                  : source === "tab"
                    ? "选择标签页并开始录音"
                    : source === "link"
                      ? link?.platform === "汽水音乐"
                        ? "读取试听并制谱"
                        : "读取分享并制谱"
                      : "生成吉他谱"
              : progress === 0
                ? status
                : `正在分析 ${progress}%`}
          </button>
        )}
      </fieldset>
      {stop && (
        <div className="capture-live">
          <b>录音中　{clock(seconds)}</b>
          <meter aria-label="音频电平" value={level} />
          <button type="button" onClick={stop}>
            <Square />
            停止并制谱
          </button>
        </div>
      )}
    </form>
  );
}

export function Tuner() {
  const [note, setNote] = useState(40),
    [freq, setFreq] = useState(0);
  const [listening, listen] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    if (!listening) return;
    let active = true,
      timer = 0,
      stream: MediaStream;
    async function measure() {
      try {
        const ctx = sound();
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const input = ctx.createMediaStreamSource(stream),
          analyser = ctx.createAnalyser();
        analyser.fftSize = 4096;
        input.connect(analyser);
        const buf = new Float32Array(analyser.fftSize);
        timer = window.setInterval(() => {
          analyser.getFloatTimeDomainData(buf);
          setFreq(
            buf.some((x) => Math.abs(x) > 0.008)
              ? pitch(buf, ctx.sampleRate)
              : 0,
          );
        }, 120);
      } catch {
        if (active) {
          setError("麦克风不可用，请检查权限或点弦听标准音。");
          listen(false);
        }
      }
    }
    void measure();
    return () => {
      active = false;
      stream?.getTracks().forEach((t) => t.stop());
      clearInterval(timer);
    };
  }, [listening]);
  const cents = Math.round(1200 * Math.log2(freq / hz(note)));
  return (
    <>
      <p>先取下变调夹。选择要调的弦，听标准音，再单独拨响这一根弦。</p>
      <div className="six">
        {tuning.map((m, i) => (
          <button
            key={m}
            className={note === m ? "on" : ""}
            onClick={() => {
              setNote(m);
              standard(m);
            }}
          >
            {6 - i} 弦<b>{pitchName(m)}</b>
          </button>
        ))}
      </div>
      <div className="meter">
        <b>{listening && freq ? freq.toFixed(1) : hz(note).toFixed(1)} Hz</b>
        <div>
          <i
            style={{
              left: `${listening && freq ? Math.min(100, Math.max(0, cents + 50)) : 50}%`,
            }}
          />
        </div>
        {listening && freq
          ? Math.abs(cents) <= 5
            ? "音准合适"
            : `${cents < 0 ? "偏低" : "偏高"} ${Math.abs(cents)} 音分${Math.abs(cents) > 80 ? " · 请先确认弦号与八度" : ""}`
          : listening
            ? "请拨弦…"
            : "标准音 · A4 = 440 Hz"}
      </div>
      {error && <p role="alert">{error}</p>}
      <button
        className="primary full"
        onClick={() => {
          listen(!listening);
          setError("");
        }}
      >
        <Mic />
        {listening ? "停止监听" : "启用麦克风调音"}
      </button>
    </>
  );
}

export function Chords({ song, initial }: { song: Song; initial?: string }) {
  const used = [
    ...new Set(song.bars.flatMap((b) => b.changes.map((c) => c[1]))),
  ].filter((name) => grip(name));
  const [ch, set] = useState(
    initial && grip(initial) ? initial : (used[0] ?? "Em"),
  );
  const [previous, remember] = useState("");
  return (
    <>
      <div className="hand-library">
        <HandStudy
          key={ch}
          library
          cue={{
            chord: previous || ch,
            next: ch,
            capo: song.capo,
            progress: 1,
            lit: "",
          }}
        />
        <div className="chord-demo">
          <h2>{ch}</h2>
          <Diagram chord={ch} />
          <div>
            <p>
              {shapes[ch][0]} · 从粗到细
              <br />
              图上 × 不弹，○ 空弦
              <br />
              谱上 × 按图拨弦
            </p>
            <button className="soft" onClick={() => audition(ch, song.capo)}>
              <Volume2 />
              试听 · {song.capo ? `夹 ${song.capo} 品` : "不夹变调夹"}
            </button>
          </div>
        </div>
      </div>
      {[used, Object.keys(shapes).filter((c) => !used.includes(c))].map(
        (group, i) =>
          group.length ? (
            <div key={i}>
              <h4>{i ? "更多和弦" : "本曲和弦"}</h4>
              <div className="chips">
                {group.map((c) => (
                  <button
                    key={c}
                    className={ch === c ? "on" : ""}
                    onClick={() => {
                      if (c !== ch) remember(ch);
                      set(c);
                      audition(c, song.capo);
                    }}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          ) : null,
      )}
    </>
  );
}

export function Editor({
  song,
  index,
  save,
}: {
  song: Song;
  index: number;
  save: (s: Song) => void;
}) {
  const bar = song.bars[index];
  const [error, setError] = useState("");
  const [mode, setMode] = useState("keep");
  const [changes, setChanges] = useState(bar.changes);
  const [cell, setCell] = useState(0);
  const [notes, setNotes] = useState(bar.notes);
  const current = notes.find((n) => n.at === cell);
  const [str, setStr] = useState(1),
    [fret, setFret] = useState(0);
  const chord = chordAt({ changes, notes }, cell);
  function replace(picks: Pick[], sweep?: number) {
    setError("");
    setNotes(
      [
        ...notes.filter((n) => n.at !== cell),
        ...(picks.length || sweep ? [{ at: cell, picks, sweep }] : []),
      ].sort((a, b) => a.at - b.at),
    );
  }
  function submit(data: FormData) {
    const updated: Bar = {
      ...bar,
      changes,
      notes:
        mode === "pattern"
          ? arrange(changes).filter((n) => n.at < (bar.ticks ?? 16))
          : notes,
      uncertain: false,
    };
    if (mode === "pattern" && !changes.length)
      return setError("请先选择和弦。");
    if (
      updated.notes.some((n) =>
        n.picks.some(
          ([s, f]) =>
            f === -1 &&
            shapes[changes.filter(([t]) => t <= n.at).at(-1)?.[1] ?? ""]?.[0][
              6 - s
            ] === "x",
        ),
      )
    )
      return setError("原指法用到了新和弦的禁弹弦，请改选重新编配。");
    save({
      ...song,
      bpm: Number(data.get("bpm")),
      capo: Number(data.get("capo")),
      offset: Number(data.get("offset")),
      edited: true,
      bars: song.bars.map((b, i) => (i === index ? updated : b)),
    });
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(new FormData(e.currentTarget));
      }}
    >
      <div className="fields">
        <label>
          全曲 BPM
          <input
            name="bpm"
            required
            type="number"
            min="40"
            max="220"
            step=".01"
            defaultValue={song.bpm}
          />
        </label>
        {song.kind !== "PDF 识谱" && (
          <label>
            起拍（秒）
            <input
              name="offset"
              required
              type="number"
              min="0"
              max="900"
              step=".001"
              defaultValue={song.offset.toFixed(3)}
            />
          </label>
        )}
        <label>
          变调夹（品）
          <input
            name="capo"
            required
            type="number"
            min="0"
            max="7"
            defaultValue={song.capo}
          />
        </label>
      </div>
      <p>
        {song.kind === "PDF 识谱"
          ? "调整练习速度和变调夹不改变 PDF 原件。短小节保留原拍数。"
          : "更改变调夹会移调，原音不变。起拍和速度用于对齐原音。"}
      </p>
      {song.kind !== "旋律估计" && (
        <>
          <div className="fields">
            {[0, 4, 8, 12]
              .filter((at) => at < (bar.ticks ?? 16))
              .map((at) => {
                const ch = changes.find(([t]) => t === at)?.[1] ?? "";
                return (
                  <label key={at}>
                    第 {at / 4 + 1} 拍和弦
                    <select
                      value={ch}
                      disabled={!changes.length && at !== 0}
                      onChange={(e) => {
                        const next: Change[] = changes.filter(
                          ([t]) => t !== at,
                        );
                        if (e.target.value) next.push([at, e.target.value]);
                        setChanges(next.sort((a, b) => a[0] - b[0]));
                      }}
                    >
                      {(at > 0 || !ch) && (
                        <option value="">{at ? "沿用" : "未识别"}</option>
                      )}
                      {Object.keys(shapes).map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                );
              })}
          </div>
          <div className="tabs">
            <button
              type="button"
              className={mode === "keep" ? "on" : ""}
              onClick={() => setMode("keep")}
            >
              保留节奏
            </button>
            <button
              type="button"
              className={mode === "pattern" ? "on" : ""}
              onClick={() => setMode("pattern")}
            >
              重新编配本小节
            </button>
          </div>
        </>
      )}
      {mode === "keep" && (
        <>
          <p>选择十六分音符位置，替换该处的拨弦。● 有音，– 空位。</p>
          <div className="ticks">
            {Array.from({ length: bar.ticks ?? 16 }, (_, i) => (
              <button
                type="button"
                key={i}
                className={cell === i ? "on" : ""}
                onClick={() => setCell(i)}
              >
                {i % 4 ? ["", "e", "+", "a"][i % 4] : i / 4 + 1}
                <br />
                {notes.some((n) => n.at === i) ? "●" : "–"}
              </button>
            ))}
          </div>
          <p>
            当前：
            {current?.sweep
              ? current.sweep < 0
                ? "上扫"
                : "下扫"
              : (current?.picks
                  .map(([s, f]) => `${s} 弦${f < 0 ? "随和弦" : f + " 品"}`)
                  .join("、") ?? "空位")}
          </p>
          <div className="fields">
            <select
              aria-label="选择弦"
              value={str}
              onChange={(e) => setStr(+e.target.value)}
            >
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <option key={i} value={i}>
                  {i} 弦
                </option>
              ))}
            </select>
            <select
              aria-label="选择品"
              value={fret}
              onChange={(e) => setFret(+e.target.value)}
            >
              {Array.from({ length: 21 }, (_, i) => (
                <option key={i} value={i}>
                  {i} 品
                </option>
              ))}
            </select>
            <button
              type="button"
              className="soft"
              onClick={() => replace([[str, fret]])}
            >
              写入
            </button>
            <button type="button" onClick={() => replace([])}>
              清空
            </button>
          </div>
          {song.kind !== "旋律估计" && (
            <div className="chips">
              <button
                type="button"
                disabled={
                  !current?.picks.length ||
                  current.picks.some(([s]) => s === str)
                }
                onClick={() =>
                  replace([...(current?.picks ?? []), [str, fret]])
                }
              >
                叠加此弦
              </button>
              <button
                type="button"
                disabled={!chord}
                onClick={() => replace([], 6 - shapes[chord][0].search(/\d/))}
              >
                ↓ 下扫
              </button>
              <button
                type="button"
                disabled={!chord}
                onClick={() => replace([], -3)}
              >
                ↑ 回扫
              </button>
            </div>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="primary full">保存校订</button>
    </form>
  );
}
