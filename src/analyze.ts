import {
  names,
  tuning,
  type Song,
  type Bar,
  type Pick,
  type Change,
} from "./music";
import { rate, hop, fps, spectrum } from "./spectrum";
import { accompaniment } from "./rhythm";
export { rate };
const zeros = (n: number) => Array<number>(n).fill(0);
const maxIndex = (v: number[]) =>
  v.reduce((best, x, i) => (x > v[best] ? i : best), 0);
export type Options = {
  bpm?: number;
  offset?: number;
  capo?: number;
  melody?: boolean;
};

// Separate short attack and long spectral windows, centered on the same hop.
function features(pcm: Float32Array, progress: (p: number) => void) {
  const short = spectrum(512, 512),
    long = spectrum(4096, 2048);
  const previous = zeros(256);
  const frames = [];
  for (let center = 0; center < pcm.length; center += hop) {
    if (center % (hop * 250) === 0)
      progress(Math.round((center / pcm.length) * 72));
    let flux = 0;
    const attack = short(pcm, center);
    for (let k = 3; k < 245; k++) {
      const v = Math.log1p(attack[k] * 8);
      flux += Math.max(0, v - previous[k]);
      previous[k] = v;
    }
    const chroma = zeros(12),
      bass = zeros(12),
      mag = long(pcm, center);
    for (let k = 19; k < 480; k++) {
      if (mag[k] < 0.015 || mag[k] < mag[k - 1] || mag[k] <= mag[k + 1])
        continue;
      const bin =
        k +
        (0.5 * (mag[k - 1] - mag[k + 1])) /
          (mag[k - 1] + mag[k + 1] - 2 * mag[k]);
      const pitch = 69 + 12 * Math.log2((bin * rate) / 4096 / 440);
      const pc = Math.round(pitch) % 12;
      const weight =
        mag[k] ** 0.85 * (1 - 0.6 * Math.abs(pitch - Math.round(pitch)));
      chroma[pc] += weight * (pitch > 78 ? 0.45 : 1);
      if (pitch < 53) bass[pc] += weight;
    }
    frames.push({ flux, chroma, bass });
  }
  return frames;
}
type Frames = ReturnType<typeof features>;

function pulse(frames: Frames, first: number) {
  const env = frames.map((f) => f.flux);
  const onsets = env.map((x, i) => {
    const local = env.slice(Math.max(0, i - 7), i + 8);
    return Math.max(0, x - local.reduce((a, b) => a + b) / local.length);
  });
  const auto = zeros(205).map((_, lag) => {
    let sum = 0,
      power = 0;
    for (let i = lag; i < onsets.length; i++) {
      sum += onsets[i] * onsets[i - lag];
      power += onsets[i] ** 2 + onsets[i - lag] ** 2;
    }
    return (2 * sum) / (power + 1e-8);
  });
  function corr(lag: number) {
    const i = Math.floor(lag),
      t = lag - i;
    return (1 - t) * auto[i] + t * auto[i + 1];
  }
  let best = -1,
    bpm = 100;
  for (let n = 60; n <= 160; n += 0.05) {
    const period = (fps * 60) / n;
    const s =
      (corr(period) +
        0.68 * corr(period * 2) +
        0.5 * corr(period * 4) +
        0.25 * corr(period / 2)) *
      (1 - 0.19 * Math.abs(Math.log2(n / 94)));
    if (s > best) {
      best = s;
      bpm = n;
    }
  }
  // Resolve octave ambiguity by measuring bass changes on the implied bar grid.
  function alignment(n: number) {
    const step = (fps * 60) / n,
      start = first * fps;
    const contrast = zeros(4),
      count = zeros(4);
    let prev: number[] = [];
    for (let j = 0; start + (j + 0.6) * step < frames.length; j++) {
      const v = zeros(12);
      for (
        let i = Math.round(start + j * step);
        i < Math.min(frames.length, start + (j + 0.8) * step);
        i++
      ) {
        frames[i].bass.forEach(
          (x, k) => (v[k] += x + 0.15 * frames[i].chroma[k]),
        );
      }
      const norm = Math.hypot(...v) || 1;
      v.forEach((x, k) => (v[k] = x / norm));
      if (j) {
        contrast[j % 4] += 1 - v.reduce((s, x, k) => s + x * prev[k], 0);
        count[j % 4]++;
      }
      prev = v;
    }
    const c = contrast.map((x, i) => x / (count[i] || 1));
    return c[0] - 0.55 * c[2] - 0.225 * (c[1] + c[3]);
  }
  if (frames.length > fps * 10) {
    if (bpm >= 120 && alignment(bpm / 2) > alignment(bpm) + 0.025) bpm /= 2;
    else if (bpm <= 80 && alignment(bpm * 2) > alignment(bpm) + 0.075) bpm *= 2;
  }
  // Refine against the whole recording; avoid accumulating a hop's rounding error per beat.
  let tempo = bpm;
  best = -Infinity;
  for (let n = bpm - 1.2; n <= bpm + 1.2; n += 0.01) {
    let score = 0;
    for (let i = 0; i < onsets.length; i++) {
      const phase = (((i / fps - first) * n) / 60) * 2 * Math.PI;
      score +=
        onsets[i] *
        (Math.cos(phase) +
          0.68 * Math.cos(phase * 2) +
          0.4 * Math.cos(phase * 4));
    }
    if (score > best) {
      best = score;
      tempo = n;
    }
  }
  return Math.round(tempo * 100) / 100;
}

function pooled(frames: Frames, a: number, b: number) {
  const v = zeros(12),
    bass = zeros(12);
  for (let i = Math.round(a * fps); i < Math.min(frames.length, b * fps); i++) {
    frames[i].chroma.forEach((x, k) => {
      v[k] += x;
      bass[k] += frames[i].bass[k];
    });
  }
  const sum = v.reduce((a, b) => a + b);
  const low = bass.reduce((a, b) => a + b);
  return {
    v: v.map((x) => x / (sum || 1)),
    bass: bass.map((x) => x / (low + sum * 0.045 || 1)),
    sum,
  };
}
function harmony(frames: Frames, offset: number, beat: number, count: number) {
  const blocks = Array.from({ length: count * 2 }, (_, i) =>
    pooled(frames, offset + beat * 2 * i, offset + beat * (2 * i + 2)),
  );
  const global = pooled(frames, 0, frames.length / fps);
  const scale = [0, 2, 4, 5, 7, 9, 11];
  const key = maxIndex(
    names.map((_, i) =>
      scale.reduce(
        (s, k, j) =>
          s + global.v[(k + i) % 12] * [1.25, 1, 1, 1.13, 1.19, 1.1, 0.85][j],
        0,
      ),
    ),
  );
  const candidates = names.flatMap((_, i) => [i, i + 12]);
  const scores = blocks.map(({ v, bass }) =>
    candidates.map((c) => {
      const r = c % 12,
        third = (r + (c < 12 ? 4 : 3)) % 12,
        fifth = (r + 7) % 12;
      const diatonic = (c < 12 ? [0, 5, 7] : [2, 4, 9]).includes(
        (r - key + 12) % 12,
      );
      return (
        v[r] +
        0.88 * v[third] +
        0.76 * v[fifth] +
        0.35 * bass[r] +
        0.055 * bass[fifth] +
        (diatonic ? 0.075 : 0)
      );
    }),
  );
  const trace: number[][] = [];
  let prev = zeros(24);
  scores.forEach((vector, i) => {
    const path: number[] = [];
    prev = vector.map((score, j) => {
      const options = prev.map(
        (x, k) => x - (k === j ? 0 : i % 2 ? 0.085 : 0.025),
      );
      const best = maxIndex(options);
      path.push(best);
      return score + options[best];
    });
    trace.push(path);
  });
  let last = maxIndex(prev);
  const chords = scores.map(() => 0);
  for (let i = scores.length - 1; i >= 0; i--) {
    chords[i] = candidates[last];
    last = trace[i][last];
  }
  return {
    chords,
    key: names[key],
  };
}
function shape(c: number, capo: number) {
  return names[(c + 12 - capo) % 12] + (c >= 12 ? "m" : "");
}

// Cumulative mean normalized difference (YIN) on a short, isolated note.
export function pitch(pcm: Float32Array, sr: number) {
  const end = Math.min(Math.ceil(sr / 72), Math.floor(pcm.length / 2) - 1);
  if (end < 3) return 0;
  const d = zeros(end + 1);
  let sum = 0;
  for (let tau = 1; tau <= end; tau++) {
    let diff = 0;
    for (let j = 0; j < pcm.length - end; j++)
      diff += (pcm[j] - pcm[j + tau]) ** 2;
    sum += diff;
    d[tau] = sum ? (diff * tau) / sum : 1;
  }
  for (let t = Math.max(2, Math.round(sr / 1200)); t < end; t++) {
    if (d[t] > 0.21 || d[t] > d[t + 1] || d[t] > d[t - 1]) continue;
    const lag =
      t + (0.5 * (d[t - 1] - d[t + 1])) / (d[t - 1] + d[t + 1] - 2 * d[t] || 1);
    return sr / lag;
  }
  return 0;
}
function melodyBars(
  pcm: Float32Array,
  frames: Frames,
  count: number,
  offset: number,
  beat: number,
  capo: number,
) {
  const bars: Bar[] = Array.from({ length: count }, () => ({
    changes: [],
    notes: [],
  }));
  const avg = frames.reduce((s, f) => s + f.flux, 0) / frames.length;
  let prev = -1,
    fret = 1,
    misses = 0;
  for (let tick = 0; tick < count * 16; tick++) {
    const time = offset + (tick * beat) / 4;
    const i = Math.round((time + Math.min(0.04, beat / 16)) * rate);
    const freq = pitch(pcm.subarray(i, i + 850), rate);
    const midi = Math.round(69 + 12 * Math.log2(freq / 440)) - capo;
    const bar = bars[Math.floor(tick / 16)];
    if (!freq || midi < 40 || midi > 84) {
      prev = -1;
      misses++;
      continue;
    }
    const attacks = frames.slice(
      Math.max(0, Math.floor((time - 0.055) * fps)),
      Math.ceil((time + 0.055) * fps),
    );
    if (midi === prev && !attacks.some((f) => f.flux > avg * 2.4)) continue;
    const choices = tuning
      .map((open, i): Pick => [6 - i, midi - open])
      .filter(([, f]) => f >= 0 && f <= 20);
    const cost = (p: Pick) => p[1] * 0.65 + Math.abs(fret - p[1]);
    const pick = choices.sort((a, b) => cost(a) - cost(b))[0];
    bar.notes.push({ at: tick % 16, picks: [pick] });
    prev = midi;
    fret = pick[1];
  }
  if (misses === count * 16)
    throw Error("没找到稳定的单音，请试试「和弦伴奏」或换一段清晰的独奏。");
  return bars;
}
export function analyze(
  pcm: Float32Array,
  options: Options = {},
  progress: (p: number) => void = () => {},
  side?: Float32Array,
) {
  if (pcm.length < rate * 1.5)
    throw Error("音频过短，请导入至少 1.5 秒的演奏。");
  let peak = 0;
  for (const x of pcm) peak = Math.max(peak, Math.abs(x));
  if (peak < 0.001) throw Error("音量太低，未检测到演奏。");
  const offset =
    options.offset ?? pcm.findIndex((v) => Math.abs(v) > peak * 0.035) / rate;
  const duration = pcm.length / rate;
  if (offset >= duration - 0.1 || offset < 0)
    throw Error("起拍位置须在音频范围内。");
  const frames = features(pcm, progress);
  const bpm = options.bpm ?? pulse(frames, offset);
  progress(82);
  const beat = 60 / bpm,
    count = Math.max(1, Math.ceil((duration - offset - 0.08) / (4 * beat)));
  const { key, chords } = harmony(frames, offset, beat, count);
  const capo =
    options.capo ??
    (options.melody
      ? 0
      : maxIndex(
          zeros(7).map(
            (_, i) =>
              chords.reduce(
                (s, c) =>
                  s +
                  (["C", "D", "G", "Em", "Am", "Dm", "A", "E"].includes(
                    shape(c, i),
                  )
                    ? 1
                    : 0),
                0,
              ) -
              i * 0.018 * chords.length,
          ),
        ));
  const bars: Bar[] = options.melody
    ? melodyBars(pcm, frames, count, offset, beat, capo)
    : accompaniment(pcm, side, {
        offset,
        beat,
        capo,
        key: (names.indexOf(key) + 12 - capo) % 12,
        prior: chords.map((c) => shape(c, capo)),
        progress,
      });
  const peaks = zeros(512).map((_, i) => {
    const step = pcm.length / 512;
    let max = 0;
    for (let j = Math.floor(step * i); j < step * (i + 1); j++)
      max = Math.max(max, Math.abs(pcm[j]));
    return Math.round((100 * max) / peak);
  });
  const sections: Change[] = [];
  const style = bars.map((b) =>
    b.notes.filter((h) => h.sweep).length > b.notes.length / 2
      ? "扫弦"
      : "分解",
  );
  let current = style[0];
  for (let i = 0; i < bars.length; i++) {
    const changed = style[i] !== current && style[i + 1] === style[i];
    if (i === 0 || changed || i - sections.at(-1)![0] >= 16) {
      if (changed) current = style[i];
      const n = sections.length + 1;
      sections.push([i, options.melody ? `第 ${n} 段` : `${n} · ${current}`]);
    }
  }
  const song: Song = {
    id: "",
    title: "",
    kind: options.melody ? "旋律估计" : "自动编配",
    rhythmVersion: options.melody ? undefined : 2,
    bpm,
    capo,
    offset,
    key,
    bars,
    sections,
    peaks,
  };
  return song;
}
