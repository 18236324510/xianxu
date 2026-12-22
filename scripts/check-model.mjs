import { prepareAudio } from '../scripts/probe-audio.mjs'
prepareAudio()
import fs from 'node:fs'
import { bundle } from './bundle.mjs'
import { launch } from './browser.mjs'
const code = await bundle('src/transcribe.js')
fs.writeFileSync('local/tmp/check.html', '<script id="worker" type="text/plain">' + code + '</script>')
const { browser, page } = await launch()
try {
  await page.goto('file://' + process.cwd() + '/local/tmp/check.html')
  await page.evaluate(() => {
    let i = document.createElement('input')
    i.type = 'file'
    document.body.append(i)
  })
  await page.locator('input').setInputFiles('local/tmp/sample.raw')
  console.time('model')
  const result = await page.evaluate(async () => {
    const samples = new Float32Array(await document.querySelector('input').files[0].arrayBuffer())
    const worker = new Worker(
      URL.createObjectURL(
        new Blob([document.getElementById('worker').textContent], { type: 'text/javascript' })
      )
    )
    return await new Promise((resolve, reject) => {
      worker.onmessage = (e) => {
        if (e.data.song) resolve(e.data.song)
        else if (e.data.error) reject(e.data.error)
        else if (Math.round(e.data.value * 100) % 10 === 0) console.log(e.data.value)
      }
      worker.onerror = (e) => reject(e.message)
      worker.postMessage({ samples, options: { style: 'pick' } }, [samples.buffer])
    })
  })
  console.timeEnd('model')
  console.log(
    result.bpm,
    result.offset,
    result.capo,
    result.key,
    result.detected,
    result.bars.map((b) => b.changes.map((x) => x.c).join('/')).join(' ')
  )
  fs.writeFileSync('local/tmp/result.json', JSON.stringify(result))
} finally {
  await browser.close()
}
