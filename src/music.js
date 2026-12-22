// String indices run from the lowest (sixth) string to the highest (first).
export const tuning = [40, 45, 50, 55, 59, 64]
export const pcs = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
export const mod = (n) => ((n % 12) + 12) % 12
export const clamp = (v, min, max) => Math.min(max, Math.max(min, v))
export const pitch = (m) => pcs[mod(m)] + (Math.floor(m / 12) - 1)
export const freq = (m) => 440 * Math.pow(2, (m - 69) / 12)
export const digitName = ['', '食指', '中指', '无名指', '小指']
const shapes = {
  C: ['x32010', '032010'],
  D: ['xx0232', '000132'],
  E: ['022100', '023100'],
  F: ['133211', '134211'],
  G: ['320003', '210003'],
  A: ['x02220', '001230'],
  B: ['x24442', '012341'],
  Am: ['x02210', '002310'],
  Dm: ['xx0231', '000231'],
  Em: ['022000', '023000'],
  Bm: ['x24432', '013421'],
  'D5/A': ['x0023x', '000130'],
  'D/A': ['x00232', '000132'],
  'C/E': ['032010', '032010'],
  'D/F#': ['2x0232', '200134'],
  Cmaj7: ['x32000', '032000'],
  Dsus2: ['xx0230', '000130'],
  Dsus4: ['xx0233', '000134'],
  A7: ['x02020', '002030'],
  B7: ['x21202', '021304'],
  D7: ['xx0212', '000213'],
  E7: ['020100', '020100'],
  G7: ['320001', '320001'],
  Am7: ['x02010', '002010'],
  Em7: ['022030', '023040'],
  Dm7: ['xx0211', '000211'],
  Fmaj7: ['xx3210', '003210'],
  Asus2: ['x02200', '001200'],
  Asus4: ['x02230', '001230'],
}
export const dictionary = {}
for (const [name, [s, f]] of Object.entries(shapes))
  dictionary[name] = { frets: [...s].map((x) => (x === 'x' ? -1 : +x)), fingers: [...f].map(Number) }
for (let root = 0; root < 12; root++)
  for (const minor of [false, true]) {
    const c = pcs[root] + (minor ? 'm' : '')
    if (dictionary[c]) continue
    const base = mod(root - 4) <= mod(root - 9) ? 0 : 1
    const fret = mod(root - tuning[base])
    const tpl = base ? (minor ? 'x02210' : 'x02220') : minor ? '022000' : '022100'
    const fing = base ? (minor ? '013421' : '012341') : minor ? '134111' : '134211'
    dictionary[c] = {
      frets: [...tpl].map((x) => (x === 'x' ? -1 : +x + fret)),
      fingers: [...fing].map(Number),
    }
  }
dictionary['N.C.'] = { frets: Array(6).fill(-1), fingers: Array(6).fill(0) }
export const chordAt = (bar, t = 0) => bar.changes.filter((x) => x.t <= t).at(-1)?.c || 'N.C.'
export function notesAt(bar, e) {
  const fs = dictionary[chordAt(bar, e.t)].frets
  if (e.d) {
    const all = fs.map((f, i) => [i, f]).filter(([, f]) => f >= 0)
    return e.d === 'u' ? all.slice(-4).reverse() : all
  }
  return (e.n || []).map(([s, f]) => [s, f < 0 ? fs[s] : f]).filter(([, f]) => f >= 0)
}
export function pattern(changes, style, beats = 4) {
  const result = []
  if (style === 'rest') return result
  for (let t = 0; t < beats * 4; t += 2) {
    const c = chordAt({ changes }, t),
      fs = dictionary[c].frets
    if (c === 'N.C.') continue
    const playable = fs.map((f, i) => (f < 0 ? -1 : i)).filter((i) => i >= 0)
    const hi = playable.at(-1),
      lo = playable[0]
    if (style === 'pick') {
      const s = [lo, hi - 2, hi - 1, hi - 2, hi, hi - 2, hi - 1, hi - 2][(t / 2) % 8]
      result.push({ t, n: [[fs[s] === -1 ? lo : s, -1]] })
    } else if (style === 'strum') {
      const d = ['d', null, 'd', 'u', null, 'u', 'd', 'u'][t / 2]
      if (d || changes.some((x) => x.t === t)) result.push({ t, d: d || 'd' })
    } else if (t % 4 === 0) result.push({ t, d: 'd' })
  }
  return result
}
export function simplified(song) {
  return {
    ...song,
    bars: song.bars.map((b) => ({
      ...b,
      events: b.events.length ? pattern(b.changes, 'basic', song.beats) : [],
    })),
  }
}
export const stepSec = (song) => 15 / song.bpm
export const barSec = (song) => stepSec(song) * 4 * song.beats
export const barTime = (song, i) => song.offset + barSec(song) * i
export const barIndex = (song, time) =>
  clamp(Math.floor((time - song.offset + 0.0001) / barSec(song)), 0, song.bars.length - 1)
export function timeline(song) {
  let out = []
  song.bars.forEach((b, i) =>
    b.events.forEach((e) => {
      const at = barTime(song, i) + e.t * stepSec(song)
      const notes = notesAt(b, e)
      notes.forEach(([s, f], n) =>
        out.push({
          at: at + (e.d ? 0.015 * n : 0),
          m: tuning[s] + f + song.capo,
          s,
          vol: (e.d ? 0.52 : 0.93) * (e.t % 4 === 0 ? 1 : 0.83),
          len: e.len ? e.len * stepSec(song) : 2.7,
        })
      )
    })
  )
  let next = []
  for (let i = out.length - 1; i >= 0; i--) {
    const e = out[i]
    e.len = Math.min(e.len, (next[e.s] ?? Infinity) - e.at)
    next[e.s] = e.at
  }
  return out
}
export function waveform(samples, points = 1200) {
  const stride = samples.length / points
  let values = []
  for (let k = 0; k < points; k++) {
    let energy = 0
    for (let i = Math.floor(k * stride); i < (k + 1) * stride && i < samples.length; i += 4)
      energy += samples[i] ** 2
    values.push(Math.sqrt(energy))
  }
  const peak = Math.max(...values) || 1
  return values.map((x) => Math.round(100 * Math.pow(x / peak, 0.74)))
}
export function makeSections(n) {
  const size = n > 96 ? 16 : 8
  return Array.from({ length: Math.ceil(n / size) }, (_, i) => ({
    start: i * size,
    name: '练习段 ' + (i + 1),
  }))
}
