// One tick is a sixteenth. Guitar strings are numbered high to low, frets relative to capo.
export type Pick = [string: number, fret: number];
export type Hit = {
  at: number;
  picks: Pick[];
  sweep?: number;
  treble?: number;
};
export const sweepDelay = 0.011;
export type Change = [tick: number, chord: string];
export type Bar = {
  changes: Change[];
  notes: Hit[];
  voice?: { at: number; n: string; low: boolean; word: string }[];
  uncertain?: boolean;
  ticks?: number;
};
export type Song = {
  id: string;
  title: string;
  kind:
    "参考校订" | "自动编配" | "旋律估计" | "入门练习" | "PDF 识谱" | "PDF 原谱";
  bpm: number;
  offset: number;
  capo: number;
  key: string;
  bars: Bar[];
  sections: Change[];
  peaks?: number[];
  recording?: string;
  // Public share audio is only available for the current open session.
  linkOnly?: boolean;
  edited?: boolean;
  rhythmVersion?: number;
};
export const tuning = [40, 45, 50, 55, 59, 64];
export const names = "C Db D Eb E F Gb G Ab A Bb B".split(" ");
export const pitchName = (m: number) =>
  names[m % 12] + (Math.floor(m / 12) - 1);
export const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
export const root = (name: string) =>
  names.indexOf(name.match(/^[A-G]b?/)?.[0] ?? "");

// Finger order: index, middle, ring, little. Repeated indices indicate a barre.
export const shapes: Record<string, [string, string]> = {
  Em: ["022000", "023000"],
  "D5/A": ["x0023x", "000130"],
  C: ["x32010", "032010"],
  G: ["320003", "320004"],
  D: ["xx0232", "000132"],
  Am: ["x02210", "002310"],
  F: ["133211", "134211"],
  E: ["022100", "023100"],
  A: ["x02220", "001230"],
  Dm: ["xx0231", "000231"],
  Bm: ["x24432", "013421"],
  Cmaj7: ["x32000", "032000"],
  "D/A": ["x00232", "000132"],
  "C/E": ["032010", "032010"],
  "D/F#": ["2x0232", "T00132"],
  Dsus4: ["xx0233", "000134"],
  Dsus2: ["xx0230", "000130"],
  Asus4: ["x02230", "001230"],
  Asus2: ["x02200", "001200"],
  Esus4: ["022200", "012300"],
  "G/B": ["x20003", "010004"],
  "G/D": ["xx0003", "000004"],
  "A/E": ["002220", "001230"],
  "Am/E": ["002210", "002310"],
  "F/C": ["x33211", "034211"],
  "C/G": ["332010", "342010"],
  Am7: ["x02010", "002010"],
  Em7: ["020000", "020000"],
  Dm7: ["xx0211", "000211"],
  Gmaj7: ["320002", "320001"],
  G7: ["320001", "320001"],
  A7: ["x02020", "002030"],
  D7: ["xx0212", "000213"],
  B7: ["x21202", "021304"],
  Cm: ["x35543", "013421"],
  Db: ["x46664", "012341"],
  Dbm: ["x46654", "013421"],
  Eb: ["x65343", "043121"],
  Ebm: ["x68876", "013421"],
  Fm: ["133111", "134111"],
  Gb: ["244322", "134211"],
  Gbm: ["244222", "134111"],
  Gm: ["355333", "134111"],
  Ab: ["466544", "134211"],
  Abm: ["466444", "134111"],
  Bb: ["x13331", "012341"],
  Bbm: ["x13321", "013421"],
  B: ["x24442", "012341"],
};
export function chordAt(bar: Bar, t: number) {
  return bar.changes.filter(([at]) => at <= t).at(-1)?.[1] ?? "";
}
// Compare resolved frets on the very same string, never pitch classes.
// A muted/missing string has no known chord fret and cannot replace a number.
export function tabMark(
  chord: string,
  s: number,
  fret: number,
  numbers: boolean,
) {
  return !numbers && shapes[chord]?.[0]?.[6 - s] === String(fret)
    ? "×"
    : String(fret);
}
export function sounded(hit: Hit, chord: string): Pick[] {
  const frets = shapes[chord]?.[0] ?? "xxxxxx";
  if (hit.sweep) {
    const list: Pick[] = [];
    for (let s = Math.abs(hit.sweep); s >= (hit.treble ?? 1); s--)
      if (frets[6 - s] !== "x") list.push([s, +frets[6 - s]]);
    return hit.sweep < 0 ? list.reverse() : list;
  }
  return hit.picks
    .map(([s, f]): Pick => [s, f < 0 ? Number(frets[6 - s]) : f])
    .filter(([, f]) => Number.isFinite(f));
}
export function arrange(changes: Change[], simple = false): Hit[] {
  return Array.from({ length: simple ? 4 : 8 }, (_, i) => {
    const at = i * (simple ? 4 : 2);
    const chord = changes.filter(([t]) => t <= at).at(-1)?.[1];
    const strings = [...(shapes[chord ?? ""]?.[0] ?? "")].flatMap((v, i) =>
      v === "x" ? [] : [6 - i],
    );
    if (simple) return { at, picks: [], sweep: strings[0] };
    const treble = [3, 2, 1].filter((s) => strings.includes(s));
    const pattern = [
      strings[0],
      treble[0],
      treble[1],
      treble[0],
      treble.at(-1),
      treble[0],
      treble[1],
      treble[0],
    ];
    return { at, picks: pattern[i] ? [[pattern[i], -1]] : [] } as Hit;
  }).filter((n) => n.sweep || n.picks.length);
}
export function practiceVersion(song: Song, simple: boolean): Song {
  if (!simple) return song;
  return {
    ...song,
    bars: song.bars.map((bar) =>
      bar.changes.length
        ? {
            ...bar,
            notes: arrange(bar.changes, true).filter(
              (h) => h.at < (bar.ticks ?? 16),
            ),
          }
        : bar,
    ),
  };
}
// The editor and cursor use 16 storage slots per measure. A printed pickup or
// a shorter measure must not create phantom beats in playback or MIDI.
export function timeline(song: Song) {
  const starts = [0];
  for (const b of song.bars) starts.push(starts.at(-1)! + (b.ticks ?? 16));
  const length = starts.at(-1)!;
  function elapsed(slot: number) {
    const i = Math.floor(slot / 16);
    return i >= song.bars.length
      ? length
      : starts[i] + Math.min(slot % 16, song.bars[i].ticks ?? 16);
  }
  function slot(elapsed: number) {
    if (elapsed < 0) return elapsed;
    let lo = 0,
      hi = starts.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (starts[mid] <= elapsed) lo = mid;
      else hi = mid;
    }
    return lo * 16 + elapsed - starts[lo];
  }
  return { elapsed, slot, length };
}
export const lesson: Song = {
  id: "lesson",
  title: "山间来信",
  kind: "入门练习",
  bpm: 80,
  capo: 0,
  offset: 0,
  key: "G",
  sections: [
    [0, "分解和弦"],
    [8, "扫弦练习"],
  ],
  bars: "Em C G D Em C D G G D Em C G D C G".split(" ").map((chord, i) => {
    const changes: Change[] = [[0, chord]];
    return {
      changes,
      notes:
        i < 8
          ? arrange(changes)
          : [0, 4, 6, 8, 10, 12, 14].map((at) => ({
              at,
              picks: [],
              sweep: at % 4 === 2 ? -3 : 6 - shapes[chord][0].search(/\d/),
            })),
    };
  }),
};
export function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}
