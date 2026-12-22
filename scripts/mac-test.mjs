import { _electron as electron } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
fs.mkdirSync('local/tmp', { recursive: true })
const args = [
  '--user-data-dir=' + fs.mkdtempSync(path.resolve('local/tmp/qa-app-')),
  '--mute-audio',
  '--disable-background-networking',
]
const app = await electron.launch({
  executablePath: path.resolve('local/release/弦序.app/Contents/MacOS/弦序'),
  args,
  timeout: 20000,
})
try {
  const page = await app.firstWindow()
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => console.log(m.type(), m.text().slice(0, 280)))
  await page.waitForSelector('.bar.current')
  console.log(
    'Desktop',
    await page.title(),
    await page.evaluate(() => [
      new Audio().canPlayType('audio/mp4'),
      location.href,
      document.querySelectorAll('.bar').length,
    ])
  )
  const act = (a) => page.locator('[data-act="' + a + '"]').click()
  assert.equal(await page.locator('aside #parts button').count(), 9)
  assert.equal(await page.locator('.practice-card').count(), 0)
  await act('hands-open')
  await page.locator('#wide-hands [data-act=hands-teacher]').click()
  assert.equal(await page.locator('.live-hand:visible').count(), 2)
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'local/tmp/mac-teacher.png' })
  await page.locator('#wide-hands [data-act=hands-both]').click()
  assert.equal(await page.locator('.fret-stage').getAttribute('data-strings'), '6,4')
  await page.screenshot({ path: 'local/tmp/mac-hands.png' })
  await act('hands-next')
  assert.equal(await page.locator('.fret-stage').getAttribute('data-strings'), '3')
  await act('hands-prev')
  await act('hands-close')
  await act('metro-level')
  await page.locator('#metro-volume').fill('42')
  assert.equal(await page.locator('#metro-percent').textContent(), '42%')
  await act('metro')
  await act('count')
  await act('play')
  await page.waitForFunction(() => document.querySelector('#count').textContent === '4')
  await act('play')
  await act('count')
  await act('loop')
  await act('loop-one')
  assert.equal(await page.locator('.looped').count(), 1)
  await page.keyboard.press('l')
  assert.equal(await page.locator('.looped').count(), 0)
  await act('mode')
  await act('audio-mix')
  await act('hands-open')
  await page.locator('#wide-hands [data-act=hands-teacher]').click()
  await act('play')
  const changes = await page.evaluate(async () => {
    const el = document.querySelector('.fret-stage')
    const entries = new Set()
    let frames = 0
    const start = performance.now()
    while (performance.now() - start < 2050) {
      await new Promise(requestAnimationFrame)
      frames++
      entries.add(el.dataset.step)
    }
    return [frames, entries.size]
  })
  console.log('3D playback frames / different attacks', changes)
  assert.ok(changes[1] >= 5)
  await act('hands-close')
  await page.screenshot({ path: 'local/tmp/mac.png' })
  console.log(
    await page.locator('#elapsed').innerText(),
    await page.locator('[data-act=mode]').innerText(),
    await page.locator('#toast').textContent()
  )
  assert.equal(await page.locator('[data-act=mode]').innerText(), '原曲 + 吉他')
  await act('play')
  await act('import')
  await page.locator('#file').setInputFiles('local/practice/hometown.m4a')
  await page.locator('#start').click()
  await page.waitForFunction(
    () =>
      document.querySelector('h1').textContent.includes('hometown') ||
      document.querySelector('dialog').innerText.includes('无法'),
    null,
    { timeout: 65000 }
  )
  console.log('Import', await page.locator('#meta').innerText(), await page.locator('dialog').innerText())
  assert.equal(await page.locator('h1').innerText(), 'hometown')
  assert.deepEqual(errors, [])
  console.log('OK', errors)
} finally {
  await app.close()
}
