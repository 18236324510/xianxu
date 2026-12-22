import fs from 'node:fs'
import { bundle } from './bundle.mjs'
import { waveform } from '../src/music.js'
import { prepareStudy } from './study.mjs'
prepareStudy()
for (const dir of ['local/generated', 'local/release']) fs.mkdirSync(dir, { recursive: true })
const read = (path, fmt = 'utf8') => fs.readFileSync(path, fmt)
const sampleList = 'E2 G2 As2 Cs3 E3 G3 As3 Cs4 E4 G4 As4 Cs5'.split(' ')
const generated = (name, obj) =>
  fs.writeFileSync('local/generated/' + name + '.generated.js', 'export default ' + JSON.stringify(obj))
generated(
  'samples',
  sampleList.map((s) => read('public/guitar/' + s + '.mp3', 'base64'))
)
if (fs.existsSync('local/tmp/sample.raw'))
  fs.writeFileSync(
    'local/practice/wave.json',
    JSON.stringify(waveform(new Float32Array(fs.readFileSync('local/tmp/sample.raw').buffer)))
  )
generated('worker', await bundle('src/transcribe.js'))
const app = await bundle('src/main.js')
const html =
  '<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>弦序 · 吉他练习室</title><link rel="icon" href="data:image/svg+xml;base64,' +
  read('public/logo.svg', 'base64') +
  '"><style>' +
  read('src/style.css') +
  '</style></head><body><script>' +
  app.replace(/<\/script/gi, '<\\/script') +
  '</script></body></html>'
fs.writeFileSync('local/release/index.html', html)
