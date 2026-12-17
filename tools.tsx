import { useState, useEffect, useRef, type ReactNode } from "react";
import { AudioLines, FileMusic, Mic, Upload, Volume2, X } from "lucide-react";
import { pitch, type Options } from "./analyze";
import { decode } from "./decode";
import { audition, sound, standard } from "./audio";
import {
  arrange,
  chordAt,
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
  initial?: File;
  again?: Song;
  done: (e: Entry) => void;
}) {
  const [file, setFile] = useState(initial),
    [progress, setProgress] = useState(-1);
  const [melody, setMelody] = useState(again?.kind === "旋律估计"),
    [error, setError] = useState("");
  const worker = useRef<Worker | null>(null),
    cancelled = useRef(false);
  useEffect(
    () => () => {
      cancelled.current = true;
      worker.current?.terminate();
    },
    [],
  );
  function fail(reason: string) {
    setProgress(-1);
    setError(reason);
    worker.current?.terminate();
  }
  async function start(data: FormData) {
    if (!file) return;
    setError("");
    setProgress(0);
    cancelled.current = false;
    const options: Options = { melody };
    for (const k of ["bpm", "offset", "capo"] as const)
      if (data.get(k)) options[k] = Number(data.get(k));
    try {
      const { pcm, side } = await decode(file, melody);
      if (cancelled.current) return;
      const url = URL.createObjectURL(
        new Blob([document.getElementById("worker")!.textContent!], {
          type: "text/javascript",
        }),
      );
      const w = (worker.current = new Worker(url));
      URL.revokeObjectURL(url);
      w.onerror = () => fail("转谱进程启动失败，请使用新版 Chrome 或 Edge。");
      w.onmessage = ({ data }) => {
        if (data.error) return fail(data.error);
        if (!data.song) return setProgress(Math.max(1, data.progress));
        w.terminate();
        done({
          song: {
            ...data.song,
            title: again
              ? `${again.title.replace(/ · 重析$/, "")} · 重析`
              : file.name.replace(/\.[^.]+$/, ""),
            id: crypto.randomUUID(),
            recording: "local",
          },
          file,
        });
      };
      w.postMessage(
        { pcm, side, options },
        side ? [pcm.buffer, side.buffer] : [pcm.buffer],
      );
    } catch (e) {
      if (!cancelled.current)
        fail(
          e instanceof Error && !(e instanceof DOMException)
            ? e.message
            : "无法解码此音频，请换用新版 Chrome / Edge，或转为 WAV、MP3 再试。",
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
        {again ? (
          <p>
            根据「{again.title}
            」的本机录音另存一份新谱。原谱和个人校订都会保留，不会用于推断新谱。
          </p>
        ) : (
          <label
            className="drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (progress < 0) setFile(e.dataTransfer.files[0]);
            }}
          >
            <input
              type="file"
              hidden
              accept="audio/*,.m4a,.wav,.mp3,.flac"
              onChange={(e) => setFile(e.target.files?.[0])}
            />
            {file ? <FileMusic /> : <Upload />}
            <b>{file?.name ?? "拖入音频，或点击选择文件"}</b>
            <small>
              {file ? "点击可更换文件" : "MP3、WAV、M4A、FLAC · 最长 15 分钟"}
            </small>
          </label>
        )}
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
        <div className="fields">
          <label>
            速度 BPM
            <input
              name="bpm"
              placeholder="自动"
              type="number"
              min="40"
              max="220"
              step=".01"
            />
          </label>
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
          <label>
            变调夹（品）
            <input
              name="capo"
              type="number"
              placeholder={melody ? "不夹" : "自动"}
              min="0"
              max="7"
            />
          </label>
        </div>
        <p>按 4/4 拍生成。文件仅在本机分析和保存。</p>
        {error && <p role="alert">{error}</p>}
        <button className="primary full" disabled={!file}>
          <AudioLines />
          {progress < 0
            ? again
              ? "生成并另存新谱"
              : "生成吉他谱"
            : progress === 0
              ? "正在解码…"
              : `正在分析 ${progress}%`}
        </button>
      </fieldset>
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

export function Chords({ song }: { song: Song }) {
  const used = [
    ...new Set(song.bars.flatMap((b) => b.changes.map((c) => c[1]))),
  ];
  const [ch, set] = useState(used[0] ?? "Em");
  return (
    <>
      <div className="chord-demo">
        <Diagram chord={ch} />
        <div>
          <h2>{ch}</h2>
          <p>
            {shapes[ch][0]} · 从粗到细
            <br />
            图上 × 不弹，○ 空弦
            <br />
            谱上 × 按图拨弦
            <br />1 食指 · 2 中指 · 3 无名指
            <br />4 小指 · T 拇指
          </p>
          <button className="soft" onClick={() => audition(ch, song.capo)}>
            <Volume2 />
            试听 · 夹 {song.capo} 品
          </button>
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
      notes: mode === "pattern" ? arrange(changes) : notes,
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
      <p>更改变调夹会移调，原音不变。起拍和速度用于对齐原音。</p>
      {song.kind !== "旋律估计" && (
        <>
          <div className="fields">
            {[0, 4, 8, 12].map((at) => {
              const ch = changes.find(([t]) => t === at)?.[1] ?? "";
              return (
                <label key={at}>
                  第 {at / 4 + 1} 拍和弦
                  <select
                    value={ch}
                    disabled={!changes.length && at !== 0}
                    onChange={(e) => {
                      const next: Change[] = changes.filter(([t]) => t !== at);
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
            {Array.from({ length: 16 }, (_, i) => (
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
