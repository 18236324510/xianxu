import { shapes, type Song } from "./music";

export const digits = ["1", "2", "3", "4", "T"];
export const fingerNames = ["食指", "中指", "无名指", "小指", "拇指"];
export type Press = { fret: number; strings: number[] };
export type Grip = {
  name: string;
  frets: string;
  fingers: (Press | undefined)[];
  shift: number;
};

// Repeated finger numbers on a fret form one continuous barre. Keep the
// sounding strings separate: another fingertip may fret above that barre.
export function grip(name: string): Grip | undefined {
  if (!Object.hasOwn(shapes, name)) return;
  const [frets, ids] = shapes[name];
  const fingers = Array<Press | undefined>(5).fill(undefined);
  for (let i = 0; i < 6; i++) {
    if ("0x".includes(frets[i])) continue;
    const fret = +frets[i],
      digit = digits.indexOf(ids[i]);
    if (!fret || digit < 0) return;
    const press = (fingers[digit] ??= { fret, strings: [] });
    if (press.fret !== fret) return;
    press.strings.push(6 - i);
  }
  const highest = Math.max(...fingers.map((p) => p?.fret ?? 0));
  if (!highest) return;
  return { name, frets, fingers, shift: Math.max(0, highest - 4) };
}

export function held(a?: Press, b?: Press) {
  return (
    !!a &&
    !!b &&
    a.fret === b.fret &&
    a.strings[0] === b.strings[0] &&
    a.strings.at(-1) === b.strings.at(-1)
  );
}

// Use the player's slots (including shortened measures) rather than a
// second free-running clock. A loop boundary is itself a possible change.
export function nextGrip(song: Song, tick: number, start: number, end: number) {
  const i = Math.floor(tick / 16);
  const next = song.bars[i].changes.find(([at]) => at > tick % 16);
  if (next) return { name: next[1], left: next[0] - (tick % 16) };
  const j = i + 1 === end ? start : i + 1;
  const nextBar = song.bars[j]?.changes[0];
  if (nextBar?.[0] === 0)
    return { name: nextBar[1], left: (song.bars[i].ticks ?? 16) - (tick % 16) };
}

export function motionPhase(t: number) {
  if (t <= 0) return "准备";
  if (t < 0.23) return "抬指";
  if (t < 0.77) return "移动";
  if (t < 1) return "落指";
  return "按稳";
}
