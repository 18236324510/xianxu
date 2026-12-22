import fs from 'node:fs'
import { performance } from '../src/hands/rig.js'
import { anatomy, instrument } from '../src/hands/posture.js'
import { poseAt, makeTrack } from '../src/hands/motion.js'
const bars = JSON.parse(fs.readFileSync('local/practice/reference.json')).slice(0, 4)
const song = { bars, bpm: 71.03, offset: 0, duration: 13.5, capo: 3, beats: 4 }
const frames = makeTrack(song)
const encode = (matrices) =>
  Object.fromEntries(Object.entries(matrices).map(([k, m]) => [k, m.toArray().map((x) => +x.toFixed(7))]))
const seq = Array.from({ length: 324 }, (_, i) => {
  const { L, R, body } = performance(3, poseAt(frames, i / 24, true))
  return { L: encode(L.matrices), R: encode(R.matrices), body: encode(body) }
})
fs.mkdirSync('local/tmp', { recursive: true })
fs.writeFileSync('local/tmp/poses.json', JSON.stringify(seq))
fs.writeFileSync('local/tmp/stage.json', JSON.stringify({ anatomy, instrument: instrument.toArray() }))
