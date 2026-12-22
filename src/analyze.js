import { mod, pcs, pattern, tuning, clamp, makeSections, waveform } from './music.js'
const SR = 22050
const sum = (a) => a.reduce((x, y) => x + y, 0)
// Onset strength from separate low, mid and high frequency envelopes at 100 Hz.
export function rhythm(x, manual = 0) {
  const flux = [],
    levels = []
  let lo = 0,
    mid = 0,
    previous = [0, 0, 0],
    peak = 0
  for (let k = 0; k < Math.floor((x.length * 100) / SR); k++) {
    let e = [0, 0, 0]
    for (let i = Math.floor((k * SR) / 100); i < Math.floor(((k + 1) * SR) / 100); i++) {
      lo += (x[i] - lo) * 0.048
      mid += (x[i] - mid) * 0.34
      e[0] += lo * lo
      e[1] += (mid - lo) ** 2
      e[2] += (x[i] - mid) ** 2
    }
    levels.push(sum(e))
    peak = Math.max(peak, sum(e))
    const a = e.map((v) => v ** 0.28)
    flux.push(sum(a.map((v, j) => Math.max(0, v - previous[j]))))
    previous = a
  }
  if (peak < 0.00001) throw Error('录音过于安静，请检查音量。')
  const first = Math.max(
    0,
    levels.findIndex((v) => v > peak * 0.003)
  )
  const mean = sum(flux) / flux.length
  const y = flux.map((v) => clamp(v / mean - 1, 0, 8))
  let bpm = manual,
    best = -Infinity
  // Look for a stable pulse at quarter, half and whole-beat subdivisions.
  const ac = [0]
  for (let lag = 1; lag <= 470; lag++) {
    let s = 0
    for (let k = lag; k < y.length; k++) s += y[k] * y[k - lag]
    ac.push(s / Math.max(y.length * 0.72, y.length - lag))
  }
  const read = (t) => {
    let i = Math.floor(t),
      f = t - i
    return ac[i] * (1 - f) + ac[i + 1] * f
  }
  function corr(t) {
    return 0.5 * read(t) + 0.25 * (read(t - 0.95) + read(t + 0.95))
  }
  if (!manual) {
    for (let b = 55; b <= 180; b += 0.1) {
      const p = 6000 / b
      const score =
        (corr(p) + corr(p * 2) * 0.78 + corr(p * 4) * 0.5 + corr(p / 2) * 0.12 + corr(p * 3) * 0.42) *
        Math.exp(-0.55 * Math.log(b / 98) ** 2)
      if (score > best) {
        best = score
        bpm = b
      }
    }
  }
  let max = -1,
    tempo = bpm,
    phase = first
  const width = manual ? 0 : Math.min(3, bpm * 0.019)
  const res = Math.max(0.01, Math.min(0.1, 80 / y.length))
  const picks = []
  for (let i = 1; i < y.length - 1; i++) if (y[i] > 0 && y[i] >= y[i - 1] && y[i] > y[i + 1]) picks.push(i)
  for (let b = bpm - width; b <= bpm + width + 0.001; b += res) {
    const p = 6000 / b,
      bins = new Float32Array(100)
    for (const i of picks) bins[Math.floor(modulo(((i - first) * 100) / p, 100))] += y[i]
    for (let h = -13; h <= 13; h++) {
      let score = 0
      for (let j = 0; j < 100; j++) {
        const d = modulo(j - h + 50, 100) - 50
        const u = modulo(j - h + 25, 50) - 25
        const v = modulo(j - h + 12.5, 25) - 12.5
        score +=
          bins[j] * (Math.exp((-d * d) / 35) + 0.48 * Math.exp((-u * u) / 26) + 0.4 * Math.exp((-v * v) / 20))
      }
      score *= 1 - Math.abs(h) * 0.008
      if (score > max) {
        max = score
        tempo = b
        phase = first + ((h + 0.5) * p) / 100
      }
    }
  }
  return { bpm: +tempo.toFixed(2), offset: Math.max(0, phase / 100) }
}
const modulo = (a, b) => ((a % b) + b) % b
const chords = Array.from({ length: 24 }, (_, i) => ({
  root: i % 12,
  minor: i >= 12,
  tones: [i % 12, (i + (i >= 12 ? 3 : 4)) % 12, (i + 7) % 12],
}))
const name = (idx, capo = 0) => (idx < 0 ? 'N.C.' : pcs[mod(idx - capo)] + (idx >= 12 ? 'm' : ''))
function harmony(notes, count, dur, offset) {
  const hist = Array.from({ length: count }, () => Array(12).fill(0)),
    bass = hist.map(() => Array(12).fill(0))
  for (const n of notes) {
    const start = n.at - offset,
      stop = start + n.len
    for (let i = Math.max(0, Math.floor(start / dur)); i < count && i * dur < stop; i++) {
      const amount = Math.min((i + 1) * dur, stop) - Math.max(start, i * dur)
      const w = (amount + 0.065) * n.vol ** 1.4
      hist[i][n.m % 12] += w * (n.m < 61 ? 1.3 : 1)
      if (n.m <= 55) bass[i][n.m % 12] += w * (56 - n.m)
    }
  }
  const total = hist.reduce((a, row) => a.map((v, i) => v + row[i]), Array(12).fill(0))
  const ranks = chords.map(({ root, minor }) => {
    const intervals = minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]
    return sum(intervals.map((t, i) => total[(root + t) % 12] * (i === 0 ? 1.32 : i === 4 ? 1.12 : 1)))
  })
  const key = ranks.indexOf(Math.max(...ranks))
  let prev = chords.map(() => 0)
  const trace = [],
    silent = []
  for (let i = 0; i < count; i++) {
    const h = hist[i],
      z = sum(h) || 1,
      bz = sum(bass[i]) || 1
    const best = Math.max(...prev),
      index = prev.indexOf(best)
    silent.push(sum(h) < 0.015)
    const links = []
    prev = chords.map(({ tones: [r, t, f] }, j) => {
      const score =
        (h[r] * 1.09 + h[t] * 0.98 + h[f] * 0.89 + Math.min(h[t], h[f]) * 0.24) / z +
        (0.18 * bass[i][r]) / bz +
        (j === key ? 0.025 : 0)
      const take = prev[j] >= best - 0.135
      links.push(take ? j : index)
      return (take ? prev[j] : best - 0.135) + score
    })
    trace.push(links)
  }
  const ids = []
  let j = prev.indexOf(Math.max(...prev))
  for (let i = count - 1; i >= 0; i--) {
    ids[i] = silent[i] ? -1 : j
    j = trace[i][j]
  }
  return { ids, key: name(key) }
}
function chooseCapo(ids) {
  let best = Infinity,
    result = 0
  for (let capo = 0; capo <= 7; capo++) {
    const cost =
      sum(
        ids.map((id) =>
          id < 0
            ? 0
            : ['C', 'D', 'E', 'G', 'A', 'Am', 'Dm', 'Em'].includes(name(id, capo))
              ? 0
              : ['F', 'Bm'].includes(name(id, capo))
                ? 0.65
                : 1
        )
      ) +
      capo * 0.028 * ids.length
    if (cost < best) {
      result = capo
      best = cost
    }
  }
  return result
}
// Assign simultaneous pitches to distinct strings. Prefer nearby frets and small stretches.
export function finger(notes, last = 2) {
  let answer = [],
    best = -Infinity
  function visit(i, ns, score, used, lo, hi) {
    if (i === notes.length) {
      if (score > best) {
        answer = ns
        best = score
      }
      return
    }
    const { m, vol } = notes[i]
    for (let s = 5; s >= 0; s--) {
      const f = m - tuning[s]
      if (f < 0 || f > 20 || used & (1 << s)) continue
      const l = f ? Math.min(f, lo) : lo,
        h = Math.max(hi, f)
      if (h - l > 4) continue
      visit(
        i + 1,
        [...ns, [s, f]],
        score + vol + 0.28 - 0.009 * f - (f ? 0.015 * Math.abs(f - last) : 0),
        used | (1 << s),
        l,
        h
      )
    }
    visit(i + 1, ns, score, used, lo, hi)
  }
  visit(0, [], 0, 0, 30, 0)
  return answer
}
export function arrange(samples, input, opt = {}) {
  const duration = samples.length / SR
  const { bpm, offset } = rhythm(samples, opt.bpm)
  const beats = opt.beats || 4,
    step = 15 / bpm,
    size = beats * 4
  const count = Math.max(1, Math.ceil((duration - offset - 0.05) / (step * size)))
  const notes = input.filter((n) => n.at < duration && n.len > 0.052 && n.vol > 0.16)
  if (!notes.length) throw Error('没有找到稳定的音符，请尝试更清晰的乐器录音。')
  const { ids, key } = harmony(notes, count * 2, (step * size) / 2, offset)
  const raw = opt.style === 'tab',
    capo = raw ? 0 : chooseCapo(ids)
  const groups = new Map()
  if (raw)
    for (const n of notes) {
      if (n.m < 40 || n.m > 84) continue
      const k = Math.max(0, Math.round((n.at - offset) / step))
      if (!groups.has(k)) groups.set(k, [])
      groups.get(k).push(n)
    }
  // Mostly monophonic takes can register a bass string's upper partials as
  // independent notes. Keep full voicings when non-harmonic stacks recur.
  const isPartial = (d) => [12, 19, 24, 28, 31, 36].includes(d)
  let stacks = 0
  for (const ns of groups.values()) {
    const low = Math.min(...ns.map((v) => v.m))
    if (ns.some((v) => v.m !== low && !isPartial(v.m - low))) stacks++
  }
  const single = groups.size >= 5 && stacks / groups.size < 0.08
  let last = 2
  const bars = Array.from({ length: count }, (_, i) => {
    let a = ids[i * 2],
      b = ids[i * 2 + 1]
    const changes = [{ c: name(a, capo), t: 0 }]
    if (a !== b) changes.push({ c: name(b, capo), t: size / 2 })
    let events = []
    if (!raw) events = pattern(changes, opt.style || 'pick', beats)
    else
      for (let t = 0; t < size; t++) {
        const ns = groups.get(i * size + t)
        if (!ns) continue
        if (single && ns.length > 1) {
          const low = Math.min(...ns.map((v) => v.m))
          for (let k = ns.length - 1; k >= 0; k--) if (isPartial(ns[k].m - low)) ns.splice(k, 1)
        }
        ns.sort((a, b) => b.vol - a.vol)
        const n = finger(
          ns.filter((x, j) => x.vol >= ns[0].vol * 0.4 && ns.findIndex((v) => v.m === x.m) === j).slice(0, 5),
          last
        )
        if (n.length) {
          const frets = n.map((v) => v[1]).filter(Boolean)
          if (frets.length) last = sum(frets) / frets.length
          events.push({ t, n, len: Math.max(1, Math.round(ns[0].len / step)) })
        }
      }
    return { changes, events, vocal: [] }
  })
  if (!bars.some((b) => b.events.length)) throw Error('未检测到吉他音域内的有效音符，请试试弹唱伴奏模式。')
  return {
    bars,
    sections: makeSections(count),
    bpm,
    beats,
    offset,
    duration,
    key,
    capo,
    wave: waveform(samples),
    style: opt.style,
    detected: notes.length,
  }
}
