import {
  chordAt,
  hz,
  root,
  shapes,
  tuning,
  type Bar,
  type Change,
  type Hit,
  type Pick,
} from "./music";
import { rate, spectrum } from "./spectrum";

type Grid = {
  offset: number;
  beat: number;
  capo: number;
  key: number;
  prior: string[];
  progress: (n: number) => void;
};
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const mean = (xs: number[]) => sum(xs) / (xs.length || 1);
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const vector = (n: number) => Array<number>(n).fill(0);
const pc = (m: number) => m % 12;
const pitches = Array.from({ length: 56 }, (_, i) => i + 26);

// Grid-relative MIDI peaks (before folding into pitch classes). Keep octaves so
// e.g. a ringing low E and a freshly plucked high E are different observations.
function partials(mag: number[], capo: number) {
  const level = vector(96);
  let body = 0,
    air = 0;
  for (let k = 14; k < 480; k++) {
    const a = mag[k],
      l = mag[k - 1],
      r = mag[k + 1];
    if (k >= 44 && k < 450) body += a * a;
    if (a < 0.0001 || a < l || a <= r) continue;
    const bin = k + (0.5 * (l - r)) / (l + r - 2 * a);
    const m = 69 + 12 * Math.log2((bin * rate) / 4096 / 440) - capo;
    const note = Math.round(m);
    if (note >= 24 && note < 96)
      level[note] = Math.max(level[note], a * (1 - Math.abs(m - note)));
  }
  // Geometric mean discounts individual ringing partials in the upper band.
  for (let k = 540; k < 1550; k += 5) air += Math.log(1e-7 + mag[k]);
  return { level, body: Math.sqrt(body / 406), air: Math.exp(air / 202) };
}

function attacks(pcm: Float32Array) {
  const fft = spectrum(512, 512),
    prev = vector(256),
    flux = [];
  for (let center = 0; center < pcm.length; center += 110) {
    const mag = fft(pcm, center);
    let f = 0;
    for (let k = 4; k < 245; k++) {
      const v = Math.log1p(mag[k] * 5);
      f += Math.max(0, v - prev[k]);
      prev[k] = v;
    }
    flux.push(f);
  }
  return flux;
}

function measure(pcm: Float32Array, side: Float32Array | undefined, g: Grid) {
  const unit = g.beat / 4;
  const width = 2 * Math.floor((Math.min(0.15, unit * 0.88) * rate) / 2);
  const fft = spectrum(4096, width);
  const flux = attacks(pcm);
  const channel = side && attacks(side);
  const ticks = [];
  let last = vector(96);
  for (let t = 0; t < g.prior.length * 8; t++) {
    if (!(t % 128)) g.progress(84 + Math.floor((t / g.prior.length) * 1.5));
    const when = g.offset + t * unit;
    const center = Math.round((when + Math.min(0.1, 0.46 * unit)) * rate);
    const mid = partials(fft(pcm, center), g.capo);
    const wide = side && partials(fft(side, center), g.capo);
    // Difference channel attenuates centred vocals, but never rely on it for
    // the bass. Ignore near-mono differences rather than amplifying leakage.
    const weight = wide ? clamp((wide.body / (mid.body + 1e-6) - 0.06) * 5) : 0;
    const level = mid.level.map(
      (a, m) => a + (wide && m >= 40 ? 1.8 * weight * wide.level[m] : 0),
    );
    const rise = level.map((a, m) => Math.max(0, a - last[m] * 0.94));
    last = level;
    const f0 = Math.round((when * rate) / 110);
    const radius = Math.max(2, Math.floor((unit * rate) / 220));
    const env = [];
    for (let f = -radius; f <= radius; f++) {
      const i = f0 + f;
      env.push((flux[i] ?? 0) + 0.65 * weight * (channel?.[i] ?? 0));
    }
    const floor = mean(env);
    const attack = Math.max(
      0,
      ...env.map((v, i) => (v - floor) * (1 - 0.45 * Math.abs(i / radius - 1))),
    );
    const air =
      (mid.air + weight * (wide?.air ?? 0)) /
      (mid.body + weight * (wide?.body ?? 0) + 1e-6);
    const low = Math.max(...mid.level.slice(26, 43)) / (mid.body + 1e-6);
    const energy = mid.body + mid.air + (wide?.body ?? 0);
    ticks.push({ level, rise, attack, energy, air, low, when });
  }
  return ticks;
}
type Tick = ReturnType<typeof measure>[number];

// A longer window separates close bass notes. Retain the actual octave:
// notes below the lowest guitar string are strong bass-line cues, not frets.
function fundamentals(pcm: Float32Array, g: Grid, ticks: Tick[]) {
  const fft = spectrum(
    8192,
    2 * Math.floor(rate * Math.min(0.32, g.beat * 0.44)),
  );
  return Array.from({ length: g.prior.length * 2 }, (_, i) => {
    const mag = fft(pcm, Math.round((g.offset + (i + 0.48) * g.beat) * rate));
    let peak = 0,
      runner = 0,
      note = 0;
    for (let k = 31; k <= 127; k++) {
      if (mag[k] < mag[k - 1] || mag[k] <= mag[k + 1]) continue;
      const m = 69 + 12 * Math.log2((k * rate) / 8192 / 440) - g.capo;
      const weight = mag[k] * (1 - Math.abs(Math.round(m) - m));
      if (weight > peak) {
        runner = peak;
        peak = weight;
        note = Math.round(m);
      } else runner = Math.max(runner, weight);
    }
    const confidence = clamp(1 - runner / (peak || 1)) * clamp(peak / 5);
    const beat = ticks.slice(i * 4, i * 4 + 4);
    const levels = vector(40);
    for (const t of beat) for (let k = 26; k < 40; k++) levels[k] += t.level[k];
    const sub = levels.indexOf(Math.max(...levels));
    const stable =
      levels[sub] > sum(beat.map((t) => t.energy)) * 1.1 &&
      levels[sub] > sum(levels) * 0.51 &&
      beat.filter((t) => t.level[sub] > 0.55 * t.energy).length >= 2;
    return { note, confidence, sub: stable ? sub : 0 };
  });
}
type Bass = ReturnType<typeof fundamentals>;

const templates = Object.entries(shapes).map(([name, [frets]]) => {
  const notes = [...frets].flatMap((x, i) =>
    x === "x" ? [] : [tuning[i] + Number(x)],
  );
  const tones = [...new Set(notes.map(pc))];
  const r = root(name);
  return {
    name,
    notes,
    tones,
    r,
    bass: pc(notes[0]),
    minor: tones.includes(pc(r + 3)),
  };
});

// Score legal guitar shapes over a contiguous span, not a fresh chord on
// every transient. Bass evidence is kept separate from upper chord quality.
function fit(ticks: Tick[], key: number, prior: string[], line: Bass) {
  const power = vector(96);
  for (const t of ticks) for (const m of pitches) power[m] += t.level[m];
  const classes = vector(12),
    low = vector(12);
  for (const m of pitches) {
    classes[pc(m)] += power[m] * (m < 40 ? 0.55 : m >= 70 ? 0.4 : 1);
    if (m < 50) low[pc(m)] += power[m] * (m < 40 ? 3 : m < 43 ? 1.65 : 1);
  }
  const all = sum(classes) || 1,
    bottom = sum(low) + 0.04 * all;
  const chroma = classes.map((x) => x / all),
    bass = low.map((x) => x / bottom);
  const voice = vector(12);
  for (const { note, confidence, sub } of line) {
    if (sub) voice[pc(sub)] += 0.47 / line.length;
    else
      voice[pc(note)] += (confidence * (note < 40 ? 0.39 : 0.12)) / line.length;
  }
  const ranked = templates
    .map(({ name, notes, tones, r, bass: b, minor }) => {
      const diatonic = (minor ? [2, 4, 9] : [0, 5, 7]).includes(
        (r - key + 12) % 12,
      );
      const match = mean(prior.map((n) => Number(root(n) === r)));
      let score =
        0.94 * sum(tones.map((m) => chroma[m])) +
        0.23 * chroma[r] +
        0.28 * bass[b] +
        (0.38 * sum(notes.map((m) => power[m]))) / all +
        (diatonic ? 0.07 : 0) +
        0.045 * match +
        voice[b];
      if (b !== r) {
        const lowString = power[notes[0]] / all;
        score -= 0.11;
        if (bass[b] > 0.2 && lowString > 0.03) score += 0.095;
        if (
          lowString > 0.055 &&
          bass[b] > 0.27 &&
          !line.some((t) => t.sub) &&
          power[notes[0]] > 0.4 * power[notes[1]]
        )
          score += 0.11;
        if (
          power
            .slice(40, notes[0])
            .some((v, i) => pc(i + 40) === r && v > power[notes[0]] * 0.75)
        )
          score -= 0.14;
      }
      if (tones.length === 4) {
        const seventh = notes.find((n) => (n - r + 12) % 12 >= 10)!;
        const seventhPower = power[seventh] / all;
        score -= 0.17;
        if (
          name.includes("maj7") &&
          seventhPower > 0.05 &&
          chroma[pc(seventh)] > 0.08
        )
          score += 0.12;
      }
      if (tones.length === 2) {
        // A fifth without the major or minor third: prefer a power chord to
        // inventing a third. A strong fifth's third harmonic is not a sus2.
        const third = power[notes.at(-1)! + 4] / all;
        score +=
          third < 0.015 && chroma[r] > 0.11 && bass[b] > 0.42 ? 0.2 : -0.09;
      }
      if (name.includes("sus")) score -= 0.09;
      return { name, score };
    })
    .sort((a, b) => b.score - a.score);
  const best = ranked[0];
  const margin = best.score - ranked[1].score;
  return { ...best, margin };
}

function harmony(ticks: Tick[], g: Grid, index: number, line: Bass) {
  const prior = g.prior.slice(index * 2, index * 2 + 2);
  const paths = [{ score: 0, changes: [] as Change[], weak: false }];
  // Dynamic segmentation; a single-beat passing chord needs stronger
  // evidence than a change on beat three. Sustained inversions can win.
  for (let end = 1; end <= 4; end++) {
    let best = { score: -Infinity, changes: [] as Change[], weak: false };
    for (let start = 0; start < end; start++) {
      const prev = paths[start];
      const c = fit(
        ticks.slice(start * 4, end * 4),
        g.key,
        prior.slice(Math.floor(start / 2), Math.ceil(end / 2)),
        line.slice(start, end),
      );
      if (c.name === prev.changes.at(-1)?.[1]) continue;
      const penalty =
        start === 0
          ? 0
          : start === 2
            ? 0.19
            : 0.29 + 0.13 * (prev.changes.length - 1);
      const score = prev.score + (end - start) * c.score - penalty;
      if (score > best.score)
        best = {
          score,
          changes: [...prev.changes, [start * 4, c.name]],
          weak: prev.weak || c.margin < 0.055,
        };
    }
    paths.push(best);
  }
  const result = paths[4];
  const changes = result.changes;
  // A sustained new bass under ringing upper strings can be missed by the
  // span average. Require both a new pitched attack and a stable low peak.
  for (let beat = 1; beat < 4; beat++) {
    const at = beat * 4;
    if (changes.some(([t]) => t === at)) continue;
    const chord = chordAt({ changes, notes: [] }, at);
    const sub = line[beat].sub;
    const before = ticks.slice(at - 4, at),
      now = ticks.slice(at, at + 4);
    const energy = (m: number, window: Tick[]) =>
      sum(window.map((t) => t.level[m]));
    const head = sum(now.map((t) => t.energy));
    if (!head) continue;
    let next = "";
    if (
      sub &&
      line[beat - 1].sub &&
      sub !== line[beat - 1].sub &&
      !changes.some(([at]) => at === (beat - 1) * 4 && beat > 1) &&
      pc(sub) !== root(chord) &&
      energy(sub, before) < energy(sub, now) * 0.35 &&
      (beat === 3 || line[beat + 1].sub === sub)
    ) {
      const degree = (pc(sub) - g.key + 12) % 12;
      const minor = [2, 4, 9].includes(degree);
      const target = templates.find(
        (t) =>
          t.r === pc(sub) &&
          t.r === t.bass &&
          t.minor === minor &&
          t.tones.length === 3 &&
          !t.name.includes("sus"),
      );
      if (
        target &&
        energy(sub + 12, now) + energy(sub + 19, now) + energy(sub + 24, now) >
          head * 0.5
      )
        next = target.name;
    }
    // Suspended fourth: look for a new semitone above a sounding major third.
    const sus = chord + "sus4";
    if (shapes[sus] && !next) {
      const upper = templates
        .find((t) => t.name === sus)!
        .notes.find((m) => pc(m) === pc(root(chord) + 5))!;
      const level = energy(upper, now);
      if (
        level > head &&
        level > energy(upper, before) * 2.4 &&
        level > energy(upper - 1, now) * 0.95 &&
        energy(upper - 1, before) > head &&
        (beat === 3 ||
          energy(upper, ticks.slice(at + 4, at + 8)) > level * 0.55)
      )
        next = sus;
    }
    if (next) {
      changes.push([at, next]);
      changes.sort((a, b) => a[0] - b[0]);
      result.weak = true;
    }
  }
  result.changes = changes.filter(([, c], i) => !i || changes[i - 1][1] !== c);
  return result;
}

function strings(t: Tick, chord: string) {
  const frets = shapes[chord][0];
  return [...frets].flatMap((x, i) => {
    if (x === "x") return [];
    const m = tuning[i] + Number(x);
    const value =
      t.rise[m] +
      0.19 * t.rise[m + 12] +
      0.07 * t.rise[m + 19] +
      0.06 * t.level[m];
    // Discount a higher partial of a newly sounding lower string.
    const weight =
      value / (1 + (0.9 * (t.rise[m - 12] + t.rise[m - 19])) / (value + 1e-5));
    return [{ s: 6 - i, m, weight }];
  });
}

function observe(ticks: Tick[], g: Grid, i: number, noise: number, line: Bass) {
  const { changes, weak } = harmony(ticks, g, i, line);
  const bar: Bar = { changes, notes: [] };
  const slots = ticks.map((t, at) => {
    const chord = chordAt(bar, at);
    const candidates = strings(t, chord);
    const strongest = Math.max(...candidates.map((c) => c.weight));
    const fresh = strongest / (Math.max(...t.level.slice(40, 72)) + 1e-5);
    const poly = candidates.filter(
      (c) => c.weight > 0.27 * strongest && c.weight > noise * 0.3,
    ).length;
    return { at, t, candidates, poly, fresh };
  });
  const level = mean(ticks.map((t) => t.energy));
  const live = slots.filter(({ t }) => t.energy > Math.max(noise, level * 0.3));
  const avg = mean(ticks.map((t) => t.attack)) || 1;
  const spread = mean(live.map((s) => Number(s.poly >= 3 && s.fresh > 0.25)));
  const texture = mean(
    live.map(({ t }) => clamp(t.air * 16) * clamp(t.low / 2)),
  );
  const tonal = mean(live.map(({ t }) => t.air)) < 0.42;
  const cells = slots.map((s) => ({
    ...s,
    // Do not normalize the ripples of a held note up to a full attack.
    strength: Math.min(2, s.t.attack / Math.max(2, avg)),
    active:
      tonal &&
      s.t.energy > Math.max(noise, level * 0.12) &&
      (s.t.attack > 4 || s.fresh > 0.22),
  }));
  return { bar, weak, sweep: false, cells, level, texture, spread, line };
}
type Observation = ReturnType<typeof observe>;

function passing(t: Tick, key: number, weight: number) {
  // Allow a clearly articulated step outside the held shape in first position.
  // Test each fundamental against its subharmonics before accepting an ornament.
  let best = weight * 1.5,
    pick: Pick | undefined;
  for (let m = 40; m <= 68; m++) {
    const value = t.rise[m];
    if (
      value < best ||
      value < t.energy * 1.25 ||
      value < t.rise[m - 12] * 1.5 ||
      value < t.rise[m - 19] * 1.5 ||
      ![0, 2, 4, 5, 7, 9, 11].includes((m - key) % 12)
    )
      continue;
    const s = tuning.findLastIndex((open) => open <= m);
    if (m - tuning[s] > 4) continue;
    best = value;
    pick = [6 - s, m - tuning[s]];
  }
  return pick;
}

function bassRun(obs: Observation) {
  const run = new Map<number, Pick>();
  for (let i = 0; i < 4; i++) {
    if (obs.line[i].sub) continue;
    const low = [obs.cells[4 * i], obs.cells[4 * i + 2]].map(({ t }) => {
      const rises = t.rise.slice(40, 50);
      const peak = Math.max(...rises);
      return peak > t.energy * 2.3 &&
        peak > Math.max(...t.rise.slice(50, 66)) * 0.78
        ? 40 + rises.indexOf(peak)
        : 0;
    });
    const step = Math.abs(low[0] - low[1]);
    if (step < 1 || step > 3) continue;
    low.forEach((m, k) =>
      run.set(i * 4 + k * 2, m < 45 ? [6, m - 40] : [5, m - 45]),
    );
  }
  return run;
}

// For exposed strokes, compare the arrival of several fundamentals. Broad
// noise, a sustained chord, or simultaneous attacks leave direction unknown.
function strokeDirection(
  pcm: Float32Array,
  when: number,
  capo: number,
  notes: number[],
) {
  const arrivals: number[] = [];
  for (const m of notes) {
    const w = 2 * Math.cos((2 * Math.PI * hz(m + capo)) / rate);
    const env = [];
    for (let j = -6; j <= 12; j++) {
      const start = Math.round((when + j * 0.006) * rate) - 160;
      let a = 0,
        b = 0;
      for (let k = 0; k < 320; k++) {
        const next =
          (pcm[start + k] ?? 0) * (1 - Math.abs(k / 160 - 1)) + w * a - b;
        b = a;
        a = next;
      }
      env.push(a * a + b * b - w * a * b);
    }
    const head = Math.max(...env.slice(0, 3));
    const peak = Math.max(...env);
    if (peak > head * 4 && peak > 0.015)
      arrivals.push(env.findIndex((v) => v >= peak * 0.35));
  }
  if (arrivals.length < 3) return 0;
  const delta = arrivals.at(-1)! - arrivals[0];
  if (Math.abs(delta) < 2) return 0;
  const sign = Math.sign(delta);
  return arrivals.every((t, i) => !i || (t - arrivals[i - 1]) * sign >= -1)
    ? sign
    : 0;
}

function playBar(
  obs: Observation,
  index: number,
  all: Observation[],
  pcm: Float32Array,
  g: Grid,
) {
  const { cells, bar, sweep } = obs;
  const peers = all
    .slice(Math.max(0, index - 4), index + 5)
    .filter((x) => x.sweep === sweep);
  const groove = cells.map(({ at }) =>
    mean(peers.map((o) => o.cells[at].strength)),
  );
  const runs = sweep ? bassRun(obs) : new Map<number, Pick>();
  const dense =
    !sweep && obs.texture < 0.14 && mean(groove.filter((_, i) => i % 2)) > 0.8;
  let last = 0;
  for (const { at, t, candidates, poly, fresh, active, strength } of cells) {
    if (
      !active ||
      t.when >= pcm.length / rate ||
      (strength < 0.13 && fresh < 0.18)
    )
      continue;
    const pulse = 0.44 * strength + 0.56 * groove[at];
    const confidence = pulse + 0.42 * clamp(fresh);
    const strong = at % 4 === 0;
    const threshold = dense
      ? 0.42
      : strong
        ? 0.5
        : at % 2
          ? sweep
            ? 1.31
            : 0.83
          : 0.72;
    // In a fast alternating stroke the return can mask the preceding downstroke.
    const rebound =
      sweep &&
      at % 4 === 2 &&
      groove[at + 1] > 1 &&
      cells[at + 1].strength > 0.8 &&
      confidence > 0.37;
    const run = runs.get(at);
    const ornament =
      !sweep && !strong
        ? passing(t, g.key, Math.max(...candidates.map((c) => c.weight)))
        : undefined;
    const pick = run ?? ornament;
    if (
      confidence < threshold &&
      !rebound &&
      !run &&
      !(ornament && pulse > 0.62)
    )
      continue;
    const hit: Hit = { at, picks: [] };
    if (pick) {
      hit.picks = [pick];
      last = pick[0];
    } else if (
      sweep ||
      (poly >= 3 && fresh > 0.6 && strength > 1.3 && t.air < 0.005)
    ) {
      const direction =
        poly >= 3 && fresh > 0.55
          ? strokeDirection(
              pcm,
              t.when,
              g.capo,
              candidates.map((c) => c.m),
            )
          : 0;
      const up = at % 2 === 1 || (!strong && !rebound && pulse < 1.25);
      hit.sweep = direction
        ? direction * candidates[0].s
        : up
          ? -3
          : candidates[0].s;
    } else {
      const bass = candidates[0];
      const ranked = candidates
        .map((c) => ({
          ...c,
          value:
            c.weight *
            (last === c.s ? 0.47 : 1) *
            (strong && c === bass ? 1.5 : 1),
        }))
        .sort((a, b) => b.value - a.value);
      const [first, second] = ranked;
      const picks: Pick[] = [[first.s, -1]];
      if (
        second.value > first.value * (strong ? 0.21 : 0.8) &&
        fresh > 0.2 &&
        pulse > 1.2 &&
        t.rise[second.m] > second.weight * 0.15
      )
        picks.push([second.s, -1]);
      hit.picks = picks;
      last = first.s;
    }
    bar.notes.push(hit);
  }
  bar.uncertain =
    obs.weak ||
    bar.notes.length < 2 ||
    (obs.texture > 0.28 && obs.texture < 0.38);
  if (!bar.notes.length) bar.changes = [];
  return bar;
}

export function accompaniment(
  pcm: Float32Array,
  side: Float32Array | undefined,
  g: Grid,
) {
  const ticks = measure(pcm, side, g);
  const line = fundamentals(pcm, g, ticks);
  const noise = mean(ticks.map((t) => t.energy)) * 0.045;
  const bars = Array.from({ length: g.prior.length / 2 }, (_, i) =>
    observe(
      ticks.slice(i * 16, i * 16 + 16),
      g,
      i,
      noise,
      line.slice(i * 4, i * 4 + 4),
    ),
  );
  const typical = mean(bars.map((b) => b.level));
  while (bars.length > 1 && bars.at(-1)!.level < typical * 0.16) bars.pop();
  const smooth = bars.map(
    (b, i) =>
      b.spread > 0.45 ||
      b.texture > 0.6 ||
      (b.texture > 0.22 &&
        mean(bars.slice(Math.max(0, i - 1), i + 2).map((c) => c.texture)) >
          0.33 &&
        (b.texture > 0.34 || b.line.some((t) => t.sub))),
  );
  bars.forEach((b, i) => (b.sweep = smooth[i]));
  const result = bars.map((obs, i) => playBar(obs, i, bars, pcm, g));
  if (!result.some((b) => b.notes.length))
    throw Error("没有找到清晰的起音，请更换音乐片段或尝试单音旋律。");
  return result;
}
