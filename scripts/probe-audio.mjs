import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
export function prepareAudio() {
  fs.mkdirSync('local/tmp', { recursive: true })
  if (!fs.existsSync('local/tmp/sample.raw'))
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-i',
      'local/practice/hometown.m4a',
      '-ac',
      '1',
      '-ar',
      '22050',
      '-f',
      'f32le',
      'local/tmp/sample.raw',
    ])
}
