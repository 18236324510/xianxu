import { launch } from './browser.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const { browser, page } = await launch()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(12000)
try {
  const find = (s) => page.locator(s)
  const click = (s) => find(s).click()
  const act = (a) => click('[data-act="' + a + '"]')
  async function snap(name) {
    await page.waitForTimeout(190)
    await page.screenshot({ path: 'local/tmp/' + name + '.png' })
  }
  fs.mkdirSync('local/tmp', { recursive: true })
  await page.addInitScript(() => {
    const compressor = AudioContext.prototype.createDynamicsCompressor
    AudioContext.prototype.createDynamicsCompressor = function (...args) {
      const result = compressor.apply(this, args)
      const a = this.createAnalyser(),
        timeData = new Float32Array(2048)
      result.connect(a)
      window.signalPeak = 0
      setInterval(() => {
        a.getFloatTimeDomainData(timeData)
        window.signalPeak = Math.max(window.signalPeak, ...timeData)
      }, 40)
      return result
    }
  })
  await page.goto('file://' + process.cwd() + '/local/release/index.html')
  await find('.bar.current').waitFor()
  assert.equal(await find('.bar').count(), 92)
  console.log(
    'formats',
    await page.evaluate(() => [new Audio().canPlayType('audio/mp4'), new Audio().canPlayType('audio/mpeg')])
  )
  await snap('studio')
  await page.evaluate(() => (window.print = () => {}))
  await act('export')
  await act('pdf')
  await page.pdf({ path: 'local/tmp/reference-print.pdf', format: 'A4', preferCSSPageSize: true })
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await act('easy')
  assert.equal(await find('.bar.current .note').count(), 0)
  await act('normal')
  await act('play')
  await page.waitForTimeout(1650)
  console.log('playing', await find('#elapsed').innerText())
  assert.notEqual(await find('#elapsed').innerText(), '00:00')
  const level = await page.evaluate(() => window.signalPeak)
  console.log('Audio bus peak', level)
  assert.ok(level > 0.001)
  await act('speed')
  await act('rate-0.75')
  await act('metro')
  await act('play')
  await act('part-1')
  await page.waitForTimeout(800)
  await snap('vocal')
  await act('loop')
  await act('loop-one')
  assert.equal(await find('.looped').count(), 1)
  await act('loop')
  await act('loop-off')
  await act('edit')
  await snap('edit')
  await find('#chord').selectOption('Am')
  await find('#pattern').selectOption('strum')
  await click('#audition')
  await click('#saveEdit')
  await page.waitForTimeout(450)
  assert.equal(await find('#hand b').textContent(), 'Am')
  await act('display')
  await act('pref-diagrams')
  await page.keyboard.press('Escape')
  assert.equal(await find('#music .mini').count(), 0)
  await act('display')
  await act('pref-diagrams')
  await page.keyboard.press('Escape')
  await act('tune')
  await click('[data-midi="40"]')
  await snap('tune')
  await click('#mic')
  await page.waitForTimeout(600)
  await page.keyboard.press('Escape')
  await act('focus')
  await snap('focus')
  await act('focus')
  await act('heart')
  await act('library')
  await snap('lib')
  await act('stats')
  await snap('stats')
  await act('studio')
  await page.setViewportSize({ width: 1260, height: 760 })
  await act('part-0')
  await page.waitForTimeout(650)
  await snap('small')
  await page.setViewportSize({ width: 900, height: 650 })
  await snap('compact')
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const exp of ['xml', 'midi']) {
    await act('export')
    const [dl] = await Promise.all([page.waitForEvent('download'), act(exp)])
    await dl.saveAs('local/tmp/check.' + exp)
  }
  await page.evaluate(() => (window.print = () => {}))
  await act('export')
  await act('pdf')
  await page.pdf({ path: 'local/tmp/print.pdf', format: 'A4', preferCSSPageSize: true })
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await act('import')
  await snap('import')
  await find('#file').setInputFiles('local/practice/hometown.m4a')
  await click('#start')
  await page.waitForFunction(
    () =>
      document.querySelector('h1').innerText.includes('hometown') ||
      document.querySelector('dialog').innerText.includes('无法解码这个文件'),
    null,
    { timeout: 70000 }
  )
  console.log(
    'import',
    await find('#studio h1').textContent(),
    await find('#meta').textContent(),
    await find('.bar').count()
  )
  await snap('imported')
  assert.equal(await find('#studio h1').innerText(), 'hometown')
  await act('mode')
  await act('audio-mix')
  await act('play')
  await page.waitForTimeout(2100)
  await act('play')
  console.log('mix played', await find('#elapsed').textContent())
  await page.reload({ timeout: 45000 })
  await find('.bar.current').waitFor()
  assert.equal(await find('#studio h1').innerText(), 'hometown')
  await act('library')
  await click('[data-act^=delete-]')
  await click('#confirm')
  await page.waitForTimeout(350)
  assert.equal(await find('.entry').count(), 1)
  console.log('all checks done', errors)
  assert.deepEqual(errors, [])
} catch (e) {
  await page.screenshot({ path: 'local/tmp/failure.png' })
  console.log(await page.locator('#toast').textContent())
  throw e
} finally {
  await browser.close()
}
