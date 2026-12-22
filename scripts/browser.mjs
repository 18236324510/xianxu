import { chromium } from 'playwright-core'
import fs from 'node:fs'
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const executablePath = process.env.CHROME_PATH || (fs.existsSync(chrome) ? chrome : undefined)
export async function launch() {
  const browser = await chromium.launch({
    executablePath,
    args: [
      '--allow-file-access-from-files',
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
    ],
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.on('console', (m) => console.log(m.type(), m.text().slice(0, 500)))
  page.on('pageerror', (e) => console.log('Error:', e))
  return { browser, page }
}
