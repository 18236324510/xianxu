import { launch } from './browser.mjs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import assert from 'node:assert/strict'
fs.mkdirSync('local/tmp', { recursive: true })
const { browser, page } = await launch()
const act = (a) => page.locator('[data-act="' + a + '"]:visible').click()
const fps = 24
const n = Math.round((0.35 + (4 * 240) / 71.03) * fps)
let enc
try {
  // Use exact musical time even when the headless GPU renders below 24 fps.
  await page.addInitScript(() => {
    window.audioTime = 0
    Object.defineProperty(AudioContext.prototype, 'currentTime', {
      get() {
        return window.audioTime
      },
    })
  })
  await page.goto('file://' + process.cwd() + '/local/release/index.html')
  await page.locator('.bar.current').waitFor()
  await act('hands-open')
  await act('hands-teacher')
  await act('mode')
  await act('audio-original')
  await page.evaluate(() => {
    HTMLMediaElement.prototype.play = async function () {}
  })
  await act('play')
  await page.waitForSelector('[data-act=play] rect', { timeout: 6000 })
  await page.mouse.move(3, 3)
  await page.waitForTimeout(400)
  enc = spawn(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-framerate',
      String(fps),
      '-i',
      '-',
      '-i',
      'local/practice/hometown.m4a',
      '-map',
      '0:v',
      '-map',
      '1:a',
      '-t',
      String(n / fps),
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '16',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-movflags',
      '+faststart',
      'local/tmp/demo.mp4',
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] }
  )
  const done = once(enc, 'exit')
  const chords = new Set()
  for (let i = 0; i < n; i++) {
    const shot = { 90: 'both', 171: 'pov', 252: 'teacher' }[i]
    if (shot) {
      await act('hands-' + shot)
      await page.mouse.move(3, 3)
    }
    await page.evaluate(async (time) => {
      window.audioTime = time + 0.025
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    }, i / fps)
    const frame = await page.screenshot({ type: 'jpeg', quality: 96 })
    if (!enc.stdin.write(frame)) await once(enc.stdin, 'drain')
    if (i % 60 === 0) {
      const c = await page.locator('#shown-chord').textContent()
      chords.add(c)
      console.log(i, c)
    }
  }
  enc.stdin.end()
  const [code] = await done
  assert.equal(code, 0)
  assert.equal(chords.size, 3)
  console.log('Encoded', n, 'frames with the original audio')
} finally {
  enc?.stdin.end()
  await browser.close()
}
