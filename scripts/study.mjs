import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dictionary, freq, pattern, timeline, waveform } from '../src/music.js'

// Supply a self-contained exercise only in a checkout without local practice material.
export function prepareStudy() {
  fs.mkdirSync('local/practice', { recursive: true })
  const paths = ['local/practice/hometown.m4a', 'local/practice/reference.json', 'local/practice/wave.json']
  if (paths.every((p) => fs.existsSync(p))) return
  if (paths.some((p) => fs.existsSync(p)))
    throw Error('本地练习素材不完整，请检查 local/practice 下的音频、曲谱和波形文件。')
  const progression = [
    'Em',
    'D5/A',
    'C',
    'D5/A',
    'G',
    'Am',
    'Cmaj7',
    'D',
    'G',
    'Em7',
    'Am7',
    'D7',
    'C',
    'G',
    'D',
    'G',
  ]
  const bars = Array.from({ length: 92 }, (_, i) => {
    const c = i === 91 ? 'G' : progression[i % progression.length]
    const changes = [{ t: 0, c }]
    const low = dictionary[c].frets.findIndex((f) => f >= 0)
    let events = pattern(changes, i % 16 < 8 ? 'pick' : 'strum')
    if (i < 4) {
      events = Array.from({ length: 16 }, (_, t) => ({ t, n: [[[low, 3, 2, 4, 2, 3, 4, 3][t % 8], -1]] }))
      events[0].n.push([2, -1])
    }
    if (i === 91) events = [{ t: 0, d: 'd' }]
    return { changes, events, vocal: [] }
  })
  bars[0].study = true
  const rate = 16000
  const pcm = new Float32Array(rate * 315.07)
  const song = { bars, offset: 0.35, bpm: 71.03, beats: 4, capo: 3 }
  for (const { at, m, len, vol } of timeline(song)) {
    const start = Math.round(at * rate)
    const step = (2 * Math.PI * freq(m)) / rate
    const gain =
      vol *
      (Math.abs(((at - song.offset) * song.bpm) / 60 - Math.round(((at - song.offset) * song.bpm) / 60)) <
      0.12
        ? 0.21
        : 0.095)
    const count = Math.round(len * rate)
    for (let j = 0; j < count; j++) {
      const a = j * step
      const env = Math.min(1, j / 32, (count - j) / 240) * Math.exp((-3.4 * j) / rate)
      pcm[start + j] += gain * env * (Math.sin(a) + 0.32 * Math.sin(2 * a) + 0.14 * Math.sin(3 * a))
    }
  }
  execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-n',
      '-f',
      'f32le',
      '-ar',
      String(rate),
      '-ac',
      '1',
      '-i',
      'pipe:0',
      '-c:a',
      'aac',
      '-b:a',
      '48k',
      paths[0],
    ],
    { input: Buffer.from(pcm.buffer) }
  )
  fs.writeFileSync(paths[1], JSON.stringify(bars), { flag: 'wx' })
  fs.writeFileSync(paths[2], JSON.stringify(waveform(pcm)), { flag: 'wx' })
}
