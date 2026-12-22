import { launch } from './browser.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'

fs.mkdirSync('local/tmp', { recursive: true })
const { browser, page } = await launch()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(9000)
const find = (s) => page.locator(s)
const control = (a) => find('[data-act="' + a + '"]')
const act = (a) => control(a).click()
const state = async (k) => (await control(k).getAttribute('aria-pressed')) === 'true'
const volume = find('#metro-volume')
const press = (key) => page.keyboard.press(key)
try {
  // Capture the actual oscillator starts and their independent gain bus.
  await page.addInitScript(() => {
    const start = OscillatorNode.prototype.start
    const link = AudioNode.prototype.connect
    const outputs = new WeakMap()
    window.ticks = []
    AudioNode.prototype.connect = function (node, ...args) {
      outputs.set(this, node)
      return link.call(this, node, ...args)
    }
    OscillatorNode.prototype.start = function (time, ...args) {
      const click = outputs.get(outputs.get(this))
      window.ticks.push({
        hz: this.frequency.value,
        time,
        volume: click.gain.value,
        master: outputs.get(click).gain.value,
      })
      return start.call(this, time, ...args)
    }
  })
  await page.goto('file://' + process.cwd() + '/local/release/index.html')
  await find('.bar.current').waitFor()
  assert.equal(await find('aside #parts button').count(), 9)
  assert.equal(await find('.practice-card, [data-act=sections]').count(), 0)
  assert.equal(await find('#totalBars').textContent(), '共 92 小节')
  for (const id of ['metro', 'count', 'loop']) assert.equal(await state(id), false)
  await page.screenshot({ path: 'local/tmp/studio.png' })
  for (const [width, height] of [
    [1920, 1080],
    [1440, 930],
    [1321, 810],
    [1280, 800],
    [1211, 740],
    [1141, 735],
    [1041, 720],
    [1024, 720],
    [951, 680],
    [900, 635],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(75)
    const issues = await page.evaluate(() => {
      const box = (sel) => document.querySelector(sel).getBoundingClientRect()
      const all = ['.left', '.transport', '.right'].map((s) => box('.controls ' + s))
      const p = box('[data-act=play]')
      const issues = []
      if (
        all[0].right > all[1].left + 1 ||
        all[1].right > all[2].left + 1 ||
        all[2].right > innerWidth ||
        document.body.scrollWidth > innerWidth
      )
        issues.push('overlap')
      if (Math.abs((p.right + p.left - innerWidth) / 2) > 1)
        issues.push('off-center ' + (p.right + p.left - innerWidth) / 2)
      for (const el of document.querySelectorAll('.controls button, .controls input')) {
        const r = el.getBoundingClientRect()
        if (
          r.width &&
          (r.bottom > innerHeight ||
            r.left < 0 ||
            r.right > innerWidth ||
            el.scrollWidth > el.clientWidth + 1)
        )
          issues.push(el.dataset.act || el.id)
      }
      const part = box('[data-act=part-0]')
      if (part.bottom > box('footer').top || !part.height) issues.push('parts')
      return issues
    })
    if (issues.length || width === 900) await page.screenshot({ path: 'local/tmp/width-' + width + '.png' })
    assert.deepEqual(issues, [], width + ' px ' + issues.join(','))
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  console.log('Original sidebar and centered controls OK at all 10 sizes')
  await act('metro-level')
  assert.equal(await volume.inputValue(), '75')
  await page.mouse.move(0, 0)
  await page.waitForTimeout(180)
  await page.screenshot({ path: 'local/tmp/settings.png', clip: { x: 455, y: 634, width: 960, height: 266 } })
  await volume.fill('35')
  assert.equal(await find('.level-panel output').textContent(), '35%')
  assert.equal(await find('#metro-percent').textContent(), '35%')
  assert.equal(await find('#volume').inputValue(), '76')
  await act('tick')
  await page.waitForFunction(() => window.ticks.length === 1)
  const click = await page.evaluate(() => window.ticks.pop())
  assert.ok(Math.abs(click.volume - 0.35) < 0.001 && Math.abs(click.master - 0.76) < 0.001)
  await volume.fill('0')
  await act('tick')
  await page.waitForFunction(() => window.ticks.length === 1)
  assert.equal(await page.evaluate(() => window.ticks.pop().volume), 0)
  await volume.fill('35')
  await press('Escape')
  await act('count')
  await act('play')
  await page.waitForFunction(() => document.querySelector('#count').textContent === '4')
  const clicks = await page.evaluate(() => window.ticks)
  assert.deepEqual(
    clicks.map((c) => c.hz),
    [1350, 910, 910, 910]
  )
  for (let i = 1; i < 4; i++) assert.ok(Math.abs(clicks[i].time - clicks[i - 1].time - 60 / 71.03) < 0.00001)
  await page.waitForFunction(() => document.querySelector('#count').hidden)
  await act('play')
  await press('c')
  assert.equal(await state('count'), false)
  await press('m')
  await act('play')
  await page.waitForFunction(() => window.ticks.length > 4)
  await act('play')
  await act('metro')
  assert.equal(await state('metro'), false)
  console.log('Click gain, preview, metronome and timed 4-beat countdown OK')
  await act('part-1')
  assert.equal(await find('#elapsed').textContent(), '00:54')
  await act('loop')
  assert.equal(await find('#from').inputValue(), '17')
  await find('#to').fill('16')
  await find('#autoRate').check()
  await act('loop-set')
  assert.ok(await find('.loop-error').isVisible())
  assert.equal((await control('speed').textContent()).trim(), '1.0×')
  await find('#autoRate').uncheck()
  await find('#to').fill('20')
  await act('loop-set')
  assert.equal(await find('.looped').count(), 4)
  assert.ok(await find('#range').isVisible())
  await act('easy')
  assert.equal(await find('.looped').count(), 4)
  await act('normal')
  await press('l')
  assert.equal(await find('.looped').count(), 0)
  await act('loop')
  await act('loop-part')
  assert.equal(await find('.looped').count(), 8)
  await act('loop')
  await act('loop-off')
  await act('part-0')
  await act('loop')
  await act('loop-time')
  assert.ok(
    (await find('#popover').boundingBox()).y + (await find('#popover').boundingBox()).height <
      (await find('.wave').boundingBox()).y
  )
  await act('mark-a')
  assert.equal(await find('#time-a').inputValue(), '00:00.35')
  await act('play')
  await page.waitForTimeout(700)
  await act('play')
  await act('mark-b')
  assert.notEqual(await find('#time-b').inputValue(), '00:00.35')
  await page.screenshot({ path: 'local/tmp/loop-time.png', clip: { x: 370, y: 365, width: 560, height: 535 } })
  await find('#time-b').fill('0.4')
  await act('loop-set')
  assert.ok(await find('.loop-error').isVisible())
  await find('#time-b').fill('00:00.97')
  await find('#time-b').press('Enter')
  assert.ok(await state('loop'))
  await act('count')
  await page.evaluate(() => (window.ticks = []))
  await act('play')
  await page.waitForFunction(() => document.querySelector('#count').hidden && window.ticks.length === 4)
  await page.waitForTimeout(1850)
  assert.equal(await page.evaluate(() => window.ticks.length), 4)
  assert.equal(await find('#elapsed').textContent(), '00:00')
  await press('l')
  await page.waitForFunction(() => document.querySelector('#elapsed').textContent === '00:02')
  await act('play')
  assert.equal(await state('loop'), false)
  await act('metro')
  await page.reload()
  await find('.bar.current').waitFor()
  assert.equal(await state('count'), true)
  assert.equal(await state('metro'), true)
  assert.equal(await state('loop'), false)
  assert.equal(await find('#metro-percent').textContent(), '35%')
  await act('focus')
  await act('loop')
  await find('#from').fill('5')
  await find('#to').fill('8')
  await act('loop-set')
  await act('focus')
  await page.waitForTimeout(350)
  await act('loop')
  await page.mouse.move(0, 0)
  await page.waitForTimeout(250)
  await page.screenshot({ path: 'local/tmp/loop.png' })
  await press('Escape')
  await act('part-2')
  assert.equal(await state('loop'), false)
  assert.deepEqual(errors, [])
  console.log('A–B by bars, section & live time, no extra count-in, cancel during playback, persistence OK')
} finally {
  await browser.close()
}
