import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import * as RE from 'resedit'
import { createPackage } from '@electron/asar'
import { execFileSync as exec } from 'node:child_process'
const mac = 'local/release/弦序.app',
  win = 'local/tmp/windows/弦序',
  dir = 'local/tmp/core',
  resources = mac + '/Contents/Resources'
const read = (f) => fs.readFileSync(f, 'utf8')
for (const d of [dir, 'local/tmp/logo.iconset', 'local/tmp/windows']) fs.mkdirSync(d, { recursive: true })
const icon = read('public/logo.svg').replace('width="48" height="48"', 'width="1024" height="1024"')
const png = (size) => sharp(Buffer.from(icon)).resize(size).png().toBuffer()
const sizes = [16, 24, 32, 48, 64, 128, 256]
for (const n of [16, 32, 128, 256, 512])
  for (const m of [1, 2]) {
    fs.writeFileSync(
      'local/tmp/logo.iconset/icon_' + n + 'x' + n + (m === 1 ? '' : '@2x') + '.png',
      await png(n * m)
    )
  }
function icns(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length + 8)
  return Buffer.concat([Buffer.from(type), len, data])
}
const icnsItems = []
for (const [type, n] of Object.entries({
  icp4: 16,
  icp5: 32,
  icp6: 64,
  ic07: 128,
  ic08: 256,
  ic09: 512,
  ic10: 1024,
  ic11: 32,
  ic12: 64,
  ic13: 256,
  ic14: 512,
})) {
  icnsItems.push(icns(type, await png(n)))
}
fs.writeFileSync('local/tmp/logo.icns', icns('icns', Buffer.concat(icnsItems)))
const chunks = await Promise.all(sizes.map(png))
const head = Buffer.alloc(6 + 16 * sizes.length)
head.writeUInt16LE(1, 2)
head.writeUInt16LE(sizes.length, 4)
let at = head.length
chunks.forEach((buf, i) => {
  const j = 6 + i * 16
  head[j] = head[j + 1] = sizes[i] % 256
  head.writeUInt16LE(1, j + 4)
  head.writeUInt16LE(32, j + 6)
  head.writeUInt32LE(buf.length, j + 8)
  head.writeUInt32LE(at, j + 12)
  at += buf.length
})
const ico = RE.Data.IconFile.from(Buffer.concat([head, ...chunks]))
const exe = RE.NtExecutable.from(fs.readFileSync('local/tmp/win/electron.exe'), { ignoreCert: true })
const res = RE.NtExecutableResource.from(exe)
RE.Resource.IconGroupEntry.replaceIconsForResource(
  res.entries,
  1,
  1033,
  ico.icons.map((i) => i.data)
)
const vi = RE.Resource.VersionInfo.fromEntries(res.entries)[0]
vi.setFileVersion(1, 5, 0, 0, 1033)
vi.setProductVersion(1, 5, 0, 0, 1033)
vi.setStringValues(
  { lang: 1033, codepage: 1200 },
  {
    FileDescription: '弦序 · 吉他练习室',
    ProductName: '弦序',
    OriginalFilename: '弦序.exe',
    InternalName: 'Xianxu',
    CompanyName: '弦序',
  }
)
vi.outputToResourceEntries(res.entries)
res.outputResource(exe)
fs.writeFileSync(dir + '/icon.png', await png(512))
fs.copyFileSync('desktop.cjs', dir + '/desktop.cjs')
fs.copyFileSync('local/release/index.html', dir + '/index.html')
fs.writeFileSync(
  dir + '/package.json',
  JSON.stringify({ name: 'xianxu', productName: '弦序', version: '1.5.0', main: 'desktop.cjs' })
)
await createPackage(dir, 'local/tmp/app.asar')
if (!fs.existsSync(mac)) {
  exec('ditto', ['local/tmp/mac/Electron.app', mac])
  fs.renameSync(mac + '/Contents/MacOS/Electron', mac + '/Contents/MacOS/弦序')
  fs.renameSync(resources + '/default_app.asar', 'local/tmp/default_mac.asar')
}
if (!fs.existsSync(win)) {
  fs.cpSync('local/tmp/win', win, {
    recursive: true,
    filter: (p) => !['electron.exe', 'default_app.asar'].includes(path.basename(p)),
  })
}
fs.writeFileSync(win + '/弦序.exe', Buffer.from(exe.generate()))
fs.copyFileSync('local/tmp/logo.icns', resources + '/electron.icns')
for (const f of ['LICENSE', 'LICENSES.chromium.html']) fs.copyFileSync('local/tmp/mac/' + f, resources + '/' + f)
for (const dest of [resources, win + '/resources']) {
  fs.copyFileSync('local/tmp/app.asar', dest + '/app.asar')
  fs.copyFileSync('THIRD_PARTY.txt', dest + '/THIRD_PARTY.txt')
}
const plist = mac + '/Contents/Info.plist'
const entries = {
  CFBundleName: '弦序',
  CFBundleDisplayName: '弦序',
  CFBundleExecutable: '弦序',
  CFBundleIdentifier: 'studio.xianxu.practice',
  CFBundleShortVersionString: '1.5.0',
  CFBundleVersion: '1.5.0',
  LSApplicationCategoryType: 'public.app-category.music',
  NSMicrophoneUsageDescription: '仅在打开调音器并点击开启麦克风后，用于识别吉他空弦的音高。',
}
for (const [k, v] of Object.entries(entries)) exec('plutil', ['-replace', k, '-string', v, plist])
if (
  read(plist).includes('ElectronAsarIntegrity') ||
  exec('plutil', ['-p', plist]).toString().includes('ElectronAsarIntegrity')
)
  exec('plutil', ['-remove', 'ElectronAsarIntegrity', plist])
exec('codesign', ['--force', '--deep', '--sign', '-', mac])
exec('codesign', ['--verify', '--deep', '--strict', mac])
if (!process.argv.includes('--quick')) {
  exec('ditto', ['-c', '-k', '--keepParent', '--norsrc', mac, 'local/release/弦序-macOS-Apple芯片.zip'])
  exec('python3', ['-m', 'zipfile', '-c', '../../release/弦序-Windows-x64.zip', '弦序'], { cwd: 'local/tmp/windows' })
}
