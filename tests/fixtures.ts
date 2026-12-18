import { rate } from "../src/analyze";

// Independent equal-tempered test stimulus, without using the application's voicings or synth.
export function example(single = false) {
  const bpm = single ? 120 : 96;
  const pitches = single
    ? [40, 45, 50, 55, 59, 64, 67, 69].map((n) => [n])
    : [
        [48, 52, 55, 60],
        [43, 47, 50, 55],
        [45, 48, 52, 57],
        [41, 45, 48, 53],
      ].flatMap((chord) => Array(4).fill(chord) as number[][]);
  const pcm = Float32Array.from(
    { length: Math.round((rate * pitches.length * 60) / bpm) },
    (_, i) => {
      const beat = (i * bpm) / (rate * 60),
        t = ((beat % 1) * 60) / bpm;
      return pitches[Math.floor(beat)].reduce((sum, m) => {
        const a = 2 * Math.PI * 440 * 2 ** ((m - 69) / 12) * t;
        return (
          sum + 0.16 * (Math.sin(a) + 0.23 * Math.sin(2 * a)) * Math.exp(-6 * t)
        );
      }, 0);
    },
  );
  return pcm;
}
// Independent performance in A major. There are gaps, simultaneous notes and
// unequal stroke delays; no dependence on the analyser's chord dictionary.
export function mixedExample() {
  const bpm = 108;
  const step = (rate * 15) / bpm;
  const events: [number, number[]][] = [
    [0, [45, 61]],
    [2, [52]],
    [3, [57]],
    [5, [61]],
    [6, [64]],
    [8, [45, 57]],
    [10, [52]],
    [11, [61]],
    [14, [64]],
    [16, [40, 56]],
    [19, [47]],
    [20, [52]],
    [22, [59]],
    [24, [64]],
    [25, [59]],
    [27, [56]],
    [30, [47, 52]],
  ];
  const strums = [
    [50, 57, 62, 66],
    [45, 52, 57, 61, 64],
    [40, 47, 52, 56, 59, 64],
    [45, 52, 57, 61, 64],
  ];
  strums.forEach((chord, i) => {
    for (const at of i % 2 ? [0, 4, 7, 8, 12, 15] : [0, 3, 4, 6, 10, 12, 14]) {
      events.push([32 + 16 * i + at, at % 4 ? [...chord].reverse() : chord]);
    }
  });
  const pcm = new Float32Array(Math.round(96 * step));
  for (const [at, pitches] of events) {
    pitches.forEach((pitch, i) => {
      const start = Math.round(
        at * step + (pitches.length >= 3 ? i * 0.009 * rate : 0),
      );
      const f = 440 * 2 ** ((pitch - 69) / 12);
      for (let j = start; j < Math.min(start + rate * 0.7, pcm.length); j++) {
        const t = (j - start) / rate;
        const a = 2 * Math.PI * f * t;
        pcm[j] +=
          0.1 *
          Math.exp(-7 * t) *
          (Math.sin(a) + 0.25 * Math.sin(2 * a) + 0.14 * Math.sin(3 * a));
      }
    });
  }
  return { bpm, pcm, events };
}
export function wav(single = false, pcm = example(single)) {
  const out = Buffer.alloc(44 + pcm.length * 2);
  out.write("RIFF");
  out.writeUInt32LE(out.length - 8, 4);
  out.write("WAVEfmt ", 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36);
  out.writeUInt32LE(pcm.length * 2, 40);
  pcm.forEach((x, i) => out.writeInt16LE(Math.round(x * 32767), 44 + i * 2));
  return out;
}
