import fs from 'node:fs'
import { execFileSync as exec } from 'node:child_process'
const base = 'https://github.com/electron/electron/releases/download/v38.7.2/'
fs.mkdirSync('local/tmp/runtime', { recursive: true })
for (const [arch, dir, digest] of [
  ['darwin-arm64', 'local/tmp/mac', 'b91e12ec6695f969ccf792d95dc7ea5da35f399cec2bed4d7b25d8a1f545b5de'],
  ['win32-x64', 'local/tmp/win', '0401b898a8d83523694bd0afa6dc3035a54c57404a914725baa621c3378b5885'],
]) {
  const archive = 'electron-v38.7.2-' + arch + '.zip'
  const file = 'local/tmp/runtime/' + archive
  if (!fs.existsSync(file))
    exec('curl', ['--fail', '--location', '--retry', '2', base + archive, '-o', file], { stdio: 'inherit' })
  if (exec('shasum', ['-a', '256', file]).toString().split(' ')[0] !== digest)
    throw Error(archive + ' 校验失败')
  exec('unzip', ['-qo', file, '-d', dir])
}
