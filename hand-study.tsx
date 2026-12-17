import { useEffect, useState } from "react";
import {
  ArrowRight,
  Hand,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Turtle,
} from "lucide-react";
import { HandView } from "./hand";
import { fingerNames, grip, held, motionPhase } from "./fingering";

export type HandCue = {
  chord: string;
  next?: string;
  capo: number;
  progress: number;
  lit: string;
  exception?: string;
};

export function LiveHand({
  cue,
  compact = false,
}: {
  cue: HandCue;
  compact?: boolean;
}) {
  const { chord, next, progress, capo, lit } = cue;
  return (
    <HandView
      from={chord}
      to={next || chord}
      progress={progress}
      capo={capo}
      compact={compact}
      lit={lit}
    />
  );
}

// In practice the replay is silent and independent of the audio timeline.
// The library uses the previous selection as its starting grip.
export function HandStudy({
  cue,
  live,
  library = false,
  onReplay,
  onClose,
}: {
  cue: HandCue;
  live?: boolean;
  library?: boolean;
  onReplay?: () => void;
  onClose?: () => void;
}) {
  const { chord, next, capo } = cue;
  const [at, seek] = useState<number | null>(library ? 0 : null);
  const [running, run] = useState(library);
  const [duration, setDuration] = useState(library ? 850 : 3200);
  const replay = at !== null;
  const change = next && chord !== next;
  const from = change ? chord : "",
    to = change ? next : chord;
  const start = grip(from),
    end = grip(to);
  const progress = at ?? cue.progress;
  const showTarget = progress >= 0.5;
  const diagram = showTarget ? end : (start ?? end);
  const anchor = end?.fingers
    .flatMap((p, i) => (held(start?.fingers[i], p) ? [fingerNames[i]] : []))
    .join("、");
  const barre =
    diagram?.fingers.findIndex((p) => p && p.strings.length > 1) ?? -1;
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last = performance.now();
    function advance(time: number) {
      const step = Math.max(0, time - last) / duration;
      last = time;
      seek((old) => Math.min(1, (old ?? 0) + step));
      frame = requestAnimationFrame(advance);
    }
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [duration, running]);
  if (running && at === 1) run(false);
  if (!end || !diagram || (change && !start))
    return (
      <div className="hand-empty">
        <Hand />
        这里没有可靠的和弦指法，请按谱面弦品练习。
        <button className="soft" onClick={onClose}>
          返回谱面
        </button>
      </div>
    );
  const demo = () => {
    onReplay?.();
    setDuration(3200);
    seek(0);
    run(true);
  };
  return (
    <div className={`hand-study${library ? " hand-picker" : ""}`}>
      <div className="hand-title">
        <Hand />
        <h2>{library ? "左手示范" : "动态手型"}</h2>
        <span className="hand-mode">
          {replay
            ? library && duration === 850
              ? "试按"
              : "慢动作"
            : live
              ? "跟播中"
              : "跟谱"}
        </span>
        <div className="spacer" />
        <span>{capo ? `变调夹 ${capo} 品 · 品位从夹后算` : "不夹变调夹"}</span>
        {onClose && (
          <button className="soft" onClick={onClose}>
            <Minimize2 />
            返回谱面
          </button>
        )}
      </div>
      <div className="hand-stage">
        <div className="hand-caption">
          <span className="hand-pair">
            {from && (
              <>
                <b className={!showTarget ? "active" : ""}>{from}</b>
                <ArrowRight />
              </>
            )}
            <b className={showTarget || !from ? "active" : ""}>{to}</b>
          </span>
          {from && progress > 0 && progress < 1 && (
            <span className="motion-guide">虚线圈为换指位置</span>
          )}
          <span className="spacer" />
          正面视角 · 上粗下细
        </div>
        <div className="hand-frame">
          {replay ? (
            <HandView from={from} to={to} capo={capo} progress={progress} />
          ) : (
            <LiveHand cue={cue} />
          )}
        </div>
        <div className="hand-key">
          <span>
            1 食指　2 中指　3 无名指　4 小指
            {diagram.fingers[4] ? "　T 拇指" : ""}
          </span>
          <span>○ 空弦　× 不弹</span>
        </div>
      </div>
      <div className="hand-tips">
        {anchor && <b>{anchor}保留</b>}
        {replay && <strong>{motionPhase(progress)}</strong>}
        {!replay && cue.exception
          ? `临时音 ${cue.exception}，手型仅示范基础和弦。`
          : barre >= 0
            ? `${fingerNames[barre]}横按 ${diagram.fingers[barre]!.strings[0]} 至 ${diagram.fingers[barre]!.strings.at(-1)} 弦，其余手指弯起。`
            : diagram.fingers[4]
              ? "拇指从琴颈上方绕过来，按住 6 弦。"
              : anchor
                ? "金色指不松开，其他手指轻抬，移到新位置再按下。"
                : "指尖立起，靠近品丝按下，别碰到相邻的空弦。"}
      </div>
      <div className="hand-replay">
        <button className="primary" onClick={demo}>
          <Turtle />
          {replay && duration === 3200
            ? "重新慢看"
            : change
              ? "慢看换指"
              : "慢看按弦"}
        </button>
        {replay && (
          <>
            <button
              className="icon"
              aria-label={running ? "暂停示范" : "播放示范"}
              onClick={() => {
                if (at === 1) seek(0);
                run(!running);
              }}
            >
              {running ? <Pause /> : at === 1 ? <RotateCcw /> : <Play />}
            </button>
            <input
              aria-label="手型示范进度"
              type="range"
              min="0"
              max="1000"
              value={Math.round(at * 1000)}
              onChange={(e) => {
                run(false);
                seek(+e.target.value / 1000);
              }}
            />
            {!library && (
              <button
                className="soft"
                onClick={() => {
                  run(false);
                  seek(null);
                }}
              >
                返回跟谱
              </button>
            )}
          </>
        )}
        {!replay && <span>独立慢放 · 暂停伴奏，保留练习位置</span>}
      </div>
    </div>
  );
}
