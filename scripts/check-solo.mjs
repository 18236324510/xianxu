import { launch } from './browser.mjs'
import fs from 'node:fs'
import { execFileSync as exec } from 'node:child_process'
import assert from 'node:assert/strict'
fs.mkdirSync('local/tmp', { recursive: true })
const args = ['-v', 'error', '-ac', '1', '-ar', '22050', '-f', 's16le']
const pitches = ['E2', 'G2', 'As2', 'Cs3', 'E3', 'G3', 'As3', 'Cs4', 'E4', 'G4', 'As4', 'Cs5']
const pcm = Buffer.concat(
  pitches.map((p) =>
    exec('ffmpeg', ['-v', 'error', '-i', 'public/guitar/' + p + '.mp3', '-t', '0.5', ...args, '-'])
  )
)
exec('ffmpeg', ['-y', ...args, '-i', '-', 'local/tmp/solo.wav'], { input: pcm })
const { page, browser } = await launch()
page.setDefaultTimeout(6000)
try {
  await page.goto('file://' + process.cwd() + '/local/release/index.html')
  await page.waitForSelector('.bar.current')
  const act = (a) => page.locator('[data-act="' + a + '"]').click()
  await act('import')
  await page.locator('#file').setInputFiles('local/tmp/solo.wav')
  await page.locator('[value=tab]').check()
  await page.locator('#tempo').fill('120')
  await page.locator('#start').click()
  await page.waitForFunction(() => document.querySelector('h1').textContent === 'solo')
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    (async () => {
      await act('export')
      await act('xml')
    })(),
  ])
  await file.saveAs('local/tmp/solo.xml')
  const xml = fs.readFileSync('local/tmp/solo.xml', 'utf8')
  const matches = [...xml.matchAll(/<string>(\d+)<\/string><fret>(\d+)<\/fret>/g)]
  const pitchesOut = matches.map((m) => [0, 64, 59, 55, 50, 45, 40][m[1]] + Number(m[2]))
  console.log(
    'expected pitches',
    pitches.map((_, i) => 40 + 3 * i),
    'found',
    pitchesOut
  )
  assert.deepEqual(
    pitchesOut,
    pitches.map((_, i) => 40 + 3 * i)
  )
  await act('loop')
  await page.locator('#autoRate').check()
  await act('loop-one')
  await act('play')
  await page.waitForTimeout(10800)
  console.log('accelerate', await page.locator('[data-act=speed]').textContent())
  assert.equal((await page.locator('[data-act=speed]').textContent()).trim(), '0.65×')
  await act('play')
  await act('loop')
  await act('loop-off')
  await act('import')
  await page.locator('#file').setInputFiles('local/tmp/solo.wav')
  await page.locator('[value=strum]').check()
  await page.locator('#meter').selectOption('3')
  await page.locator('#start').click()
  await page.waitForFunction(() => !document.querySelector('dialog').open)
  await act('count')
  await act('play')
  await page.waitForFunction(
    () => document.querySelector('#count').textContent === '4' && !document.querySelector('#count').hidden
  )
  await act('play')
  console.log('3/4', await page.locator('#meta').innerText())
  assert.ok((await page.locator('#meta').innerText()).includes('3/4'))
} finally {
  await browser.close()
}
