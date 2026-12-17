import { rate } from "./analyze";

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
export function wav(single = false) {
  const pcm = example(single);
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
