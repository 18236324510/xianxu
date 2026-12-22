import { launch } from './browser.mjs'
const { page, browser } = await launch()
try {
  await page.goto('file://' + process.cwd() + '/local/release/index.html')
  await page.waitForTimeout(500)
  async function snap(name) {
    await page.waitForTimeout(180)
    await page.screenshot({ path: 'local/tmp/' + name + '.png' })
  }
  await snap('studio')
  await page.setViewportSize({ width: 1280, height: 800 })
  await snap('small')
  await page.locator('[data-act=part-1]').click()
  await page.waitForTimeout(650)
  await snap('vocal')
} finally {
  await browser.close()
}
