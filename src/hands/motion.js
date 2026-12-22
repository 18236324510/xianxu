import { dictionary, notesAt, chordAt, barTime, stepSec, clamp } from '../music.js'

// Millimetres in a front view. The nut is x=0. The body extends towards -X.
export const scaleLength = 648
export const fretX = (n) => scaleLength * (2 ** (-n / 12) - 1)
export const stringY = (s, x) => (2.5 - s) * (7.2 - (3.8 * x) / scaleLength)
export const mix = (a, b, k) => a + (b - a) * k
export function ease(t) {
  const k = clamp(t, 0, 1)
  return k * k * (3 - 2 * k)
}
export const pickingNames = ['P', 'i', 'm', 'a', 'c']

// Anchor explicit melody notes before filling unused fingers from the chord shape.
// Repeated finger numbers on a single fret represent a barré.
export function fingering(c, notes, solo = false) {
  const shape = dictionary[c]
  const frets = solo ? Array(6).fill(-1) : shape.frets.slice()
  const played = new Set()
  for (const [s, f] of notes) {
    frets[s] = f
    played.add(s)
  }
  const low = Math.min(...notes.map((n) => n[1]).filter(Boolean))
  const base = Number.isFinite(low) ? (low <= 4 ? 1 : low) : 1
  const fingers = [null, null, null, null]
  const strings = [0, 1, 2, 3, 4, 5].filter((s) => frets[s] > 0)
  const known = (s) => (!solo && shape.frets[s] === frets[s] ? shape.fingers[s] : 0)
  strings.sort(
    (a, b) =>
      Number(played.has(b)) - Number(played.has(a)) ||
      Number(!!known(b)) - Number(!!known(a)) ||
      frets[a] - frets[b]
  )
  let partial = false
  for (const s of strings) {
    const f = frets[s]
    const fixed = known(s)
    if (!played.has(s) && Number.isFinite(low) && Math.abs(f - low) > 4) continue
    if (!fixed && !played.has(s)) continue
    const want = fixed ? fixed - 1 : clamp(f - base, 0, 3)
    const same = fingers[want]
    if (
      same &&
      same.f === f &&
      (fixed || want === 0) &&
      frets.slice(Math.min(s, same.s), Math.max(s, same.last) + 1).every((v) => v >= f || v < 0)
    ) {
      same.s = Math.min(s, same.s)
      same.last = Math.max(s, same.last)
      continue
    }
    let id = want
    if (same) {
      if (!played.has(s)) continue
      id = [0, 1, 2, 3].filter((i) => !fingers[i]).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0]
      if (id == null) {
        partial = true
        continue
      }
    }
    fingers[id] = { s, last: s, f }
  }
  return { fingers, partial }
}

// Assign a distinct digit to each simultaneous attack, keeping the thumb on bass.
export function plucks(notes) {
  const sorted = notes.map((n) => n[0]).sort((a, b) => a - b)
  let prev = -1
  return sorted.map((s, j) => {
    const id = clamp(s - 2, prev + 1, Math.max(3, sorted.length - 1) - sorted.length + 1 + j)
    prev = id
    return { s, id }
  })
}

export function makeTrack(song) {
  const frames = []
  let lastPosition = 2
  song.bars.forEach((bar, index) => {
    const steps = new Map(bar.changes.map(({ t }) => [t, null]))
    for (const e of bar.events) steps.set(e.t, e)
    for (const [t, e] of [...steps].sort((a, b) => a[0] - b[0])) {
      const at = barTime(song, index) + stepSec(song) * t
      if (at >= song.duration) continue
      const c = chordAt(bar, t)
      const notes = e ? notesAt(bar, e) : []
      const solo = song.style === 'tab' && !e?.d && !e?.n?.some(([, f]) => f < 0)
      const { fingers, partial } = fingering(c, notes, solo)
      const frets = fingers.filter(Boolean).map((d) => d.f)
      if (frets.length) lastPosition = Math.max(2, (Math.min(...frets) + Math.max(...frets)) / 2)
      const d = notes.length ? e?.d || (notes.length > 5 ? 'd' : null) : null
      const picking = d ? [] : plucks(notes)
      frames.push({
        at,
        beatSec: 60 / song.bpm,
        beat: index * song.beats + t / 4,
        solo,
        c,
        index,
        t,
        notes,
        d,
        picking,
        fingers,
        partial,
        position: lastPosition,
        seq: frames.length,
      })
    }
  })
  return frames
}
export function frameIndex(frames, time) {
  let lo = 0,
    hi = frames.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (frames[mid].at <= time + 0.0001) lo = mid + 1
    else hi = mid
  }
  return Math.max(0, lo - 1)
}
export function poseAt(frames, time, moving) {
  const i = frameIndex(frames, time)
  const frame = frames[i],
    next = frames[i + 1] || frame
  const age = time - frame.at
  const gap = next.at - frame.at
  // Prepare the next fingering just ahead of contact. A paused frame is inspectable.
  const lift =
    moving && gap > 0
      ? ease(1 - (next.at - time) / Math.min(frame.c !== next.c ? 0.24 : 0.14, gap * 0.65))
      : 0
  const attack = moving ? (age < 0 ? 0 : 1 - ease(age / 0.19)) : 1
  const stroke = moving ? clamp(age / (0.015 * Math.max(frame.notes.length - 1, 1)), 0, 1) : 0.48
  const pull = moving && age >= 0 ? Math.sin(Math.PI * clamp(age / Math.min(0.17, gap || 0.17), 0, 1)) : 0
  return {
    frame,
    beat: frame.beat + Math.max(0, age) / frame.beatSec,
    next,
    lift,
    age,
    attack,
    stroke,
    pull,
    moving,
    position: mix(frame.position, next.position, lift),
  }
}
