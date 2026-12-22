import { prepareAudio } from '../scripts/probe-audio.mjs'
prepareAudio()
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {
  notesAt,
  barTime,
  barIndex,
  dictionary,
  timeline,
  simplified,
  pattern,
  freq,
  tuning,
} from '../src/music.js'
import { estimatePitch } from '../src/player.js'
import { rhythm, arrange, finger } from '../src/analyze.js'
import { musicXML, midi } from '../src/export.js'
const bars = JSON.parse(fs.readFileSync('local/practice/reference.json'))
const song = { title: '故乡', artist: '许巍', bars, offset: 0.35, bpm: 71.03, beats: 4, capo: 3 }
function clickTrack(tempo) {
  const x = new Float32Array(22050 * 12)
  for (let i = 0; i < 30; i++)
    for (let k = 0; k < 6000; k++)
      x[Math.floor((0.14 + (60 / tempo) * i) * 22050) + k] =
        Math.sin((k / 22050) * 440 * Math.PI * 2) * Math.exp(-k / 2500)
  return x
}
test('reference score has a playable 92-bar timeline and aligned vocal measures', () => {
  assert.equal(song.bars.length, 92)
  bars.forEach((b, i) => {
    assert.equal(barIndex(song, barTime(song, i)), i)
    assert.equal(b.changes[0].t, 0)
    for (const { c } of b.changes) assert.ok(dictionary[c])
    let last = -1
    for (const e of b.events) {
      assert.ok(e.t > last && e.t < 16)
      const notes = notesAt(b, e)
      assert.ok(notes.length)
      if (e.n) assert.equal(notes.length, e.n.length)
      for (const [s, f] of notes) assert.ok(s >= 0 && s <= 5 && f >= 0 && f <= 20)
      last = e.t
    }
    if (b.vocal.length)
      assert.equal(
        b.vocal.reduce((d, v) => d + v[3], 0),
        16
      )
  })
  const ticks = timeline(song)
  assert.ok(ticks.every((x, i) => x.len > 0 && (!i || x.at >= ticks[i - 1].at)))
  assert.equal(ticks[0].m, 43)
  assert.equal(simplified(song).bars[0].events.length, 4)
  assert.equal(bars[0].events.length, 16)
})
test('reference bpm and offset are inferred independently of score', () => {
  const a = rhythm(new Float32Array(fs.readFileSync('local/tmp/sample.raw').buffer))
  assert.ok(Math.abs(a.offset - 0.35) < 0.03 && Math.abs(a.bpm - 71.03) < 0.04)
})
test('tempo handles common rates, manual override and silence', () => {
  for (const bpm of [60, 71, 80, 90, 100, 110, 120, 130])
    assert.ok(Math.abs(rhythm(clickTrack(bpm)).bpm - bpm) < 0.25, 'tempo ' + bpm)
  assert.equal(rhythm(clickTrack(80), 160).bpm, 160)
  assert.throws(() => rhythm(new Float32Array(44100)))
})
test('chords and fingering derive from varied note input', () => {
  const x = clickTrack(120)
  const notes = [
    [48, 52, 55],
    [43, 47, 50],
    [45, 48, 52],
    [41, 45, 48],
    [48, 52, 55],
    [43, 47, 50],
  ].flatMap((ms, i) => ms.map((m) => ({ m, at: 0.14 + 2 * i, len: 1.95, vol: 0.85 })))
  const a = arrange(x, notes, { bpm: 120, style: 'strum' })
  assert.deepEqual(
    a.bars.map((b) => b.changes[0].c),
    ['C', 'G', 'Am', 'F', 'C', 'G']
  )
  const out = finger([40, 47, 52, 55, 59, 64].map((m) => ({ m, vol: 0.9 })))
  assert.equal(out.length, 6)
  assert.equal(new Set(out.map((v) => v[0])).size, 6)
  for (const beats of [2, 3, 4]) assert.equal(pattern([{ t: 0, c: 'Am' }], 'pick', beats).length, beats * 2)
})
test('all standard open-string pitches are within one cent at two sample rates', () => {
  for (const sr of [44100, 48000])
    for (const n of tuning) {
      const p = freq(n)
      const samples = Float32Array.from({ length: 4096 }, (_, i) => Math.sin((i * 2 * Math.PI * p) / sr))
      assert.ok(Math.abs(1200 * Math.log2(estimatePitch(samples, sr) / p)) < 1)
    }
  assert.equal(estimatePitch(new Float32Array(4096), 48000), null)
})
test('MusicXML timing, chord grouping, technical notation and MIDI structure', () => {
  const xml = musicXML({ ...song, title: 'A & B' })
  assert.ok(xml.includes('A &amp; B'))
  const measures = [...xml.matchAll(/<measure number="\d+">([\s\S]*?)<\/measure>/g)]
  assert.equal(measures.length, 92)
  for (const [, measure] of measures) {
    const notes = [...measure.matchAll(/<note>(.*?)<\/note>/g)].map((m) => m[1])
    assert.equal(
      notes
        .filter((n) => !n.includes('<chord/>'))
        .reduce((d, n) => d + Number(n.match(/<duration>(\d+)/)[1]), 0),
      16
    )
    assert.ok(notes.every((n) => n.includes('<rest/>') || n.includes('<technical>')))
  }
  const mid = Buffer.from(midi(song))
  assert.equal(mid.subarray(0, 4).toString(), 'MThd')
  assert.equal(mid.readUInt32BE(18), mid.length - 22)
  assert.deepEqual([...mid.subarray(-3)], [255, 47, 0])
})
