import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
export function prepareAudio() {
  fs.mkdirSync('tmp', { recursive: true })
  if (!fs.existsSync('tmp/sample.raw'))
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-i',
      'public/hometown.m4a',
      '-ac',
      '1',
      '-ar',
      '22050',
      '-f',
      'f32le',
      'tmp/sample.raw',
    ])
}
