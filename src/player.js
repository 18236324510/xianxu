import { tuning, dictionary, timeline, clamp } from './music.js'
import samples from '../local/generated/samples.generated.js'
const COUNT_IN = 4
export const unbase = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
export class Player {
  constructor() {
    this.audio = new Audio()
    this.active = false
    this.rate = 1
    this.volume = 0.76
    this.mode = 'guitar'
    this.metro = false
    this.metroVolume = 0.75
    this.counting = false
    this.count = false
    this.voices = new Set()
    this.accelerate = false
    this.repeats = 0
    this.onlap = () => {}
    this.audio.preservesPitch = true
    this.onchange = () => {}
    this.onError = () => {}
    this.pos = 0
    this.token = 0
  }
  async init() {
    if (!this.ctx) {
      this.ctx = new AudioContext()
      this.gain = this.ctx.createGain()
      const comp = this.ctx.createDynamicsCompressor()
      comp.threshold.value = -8
      comp.ratio.value = 7
      this.gain.connect(comp).connect(this.ctx.destination)
      this.clickGain = this.ctx.createGain()
      this.clickGain.connect(this.gain)
      this.setMetroVolume(this.metroVolume)
      this.setVolume(this.volume)
      this.ready = Promise.all(samples.map((s) => this.ctx.decodeAudioData(unbase(s).buffer)))
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume()
    this.bank = await this.ready
  }
  load(song, blob, pos = 0) {
    this.pause()
    this.song = song
    this.loop = null
    this.pos = pos
    this.repeats = 0
    this.events = timeline(song)
    if (this.url) URL.revokeObjectURL(this.url)
    this.url = URL.createObjectURL(blob)
    this.audio.src = this.url
    this.audio.load()
    this.onchange()
  }
  setVolume(v) {
    this.volume = clamp(v, 0, 1)
    if (this.gain) this.gain.gain.value = this.volume
    this.audio.volume = this.volume * (this.mode === 'mix' ? 0.55 : 0.9)
  }
  setMetroVolume(volume) {
    this.metroVolume = clamp(volume, 0, 1)
    if (this.clickGain) this.clickGain.gain.value = this.metroVolume
  }
  playNode(src, at, level, length, offset = 0, output = this.gain) {
    const ctx = this.ctx,
      g = ctx.createGain()
    const fade = Math.min(0.09, length * 0.35)
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(level, at + 0.004)
    g.gain.setValueAtTime(level, at + Math.max(0.005, length - fade))
    g.gain.exponentialRampToValueAtTime(0.0001, at + length + 0.008)
    src.connect(g).connect(output)
    this.voices.add(src)
    src.onended = () => {
      this.voices.delete(src)
      src.disconnect()
      g.disconnect()
    }
    src.start(at, offset)
    src.stop(at + length + 0.01)
  }
  pluck(m, at = this.ctx.currentTime, vol = 0.9, length = 2) {
    const i = clamp(Math.round((m - 40) / 3), 0, 11)
    const src = this.ctx.createBufferSource()
    src.buffer = this.bank[i]
    src.playbackRate.value = 2 ** ((m - 40 - i * 3) / 12)
    let data = src.buffer.getChannelData(0),
      k = 0
    while (k < data.length && Math.abs(data[k]) < 0.015) k++
    this.playNode(
      src,
      at,
      vol * (i < 6 ? 0.54 : 0.72),
      Math.max(0.055, length),
      Math.max(0, k / src.buffer.sampleRate - 0.003)
    )
  }
  tick(at, accent) {
    const osc = this.ctx.createOscillator()
    osc.frequency.value = accent ? 1350 : 910
    this.playNode(osc, at, 1 / 3, 0.055, 0, this.clickGain)
  }
  async preview(c, capo, s = null) {
    if (!this.active) this.quiet()
    await this.init()
    dictionary[c].frets.forEach((f, i) => {
      if (f >= 0 && (s === null || s === i))
        this.pluck(
          tuning[i] + capo + f,
          this.ctx.currentTime + 0.045 * (s === null ? i : 0),
          s === null ? 0.64 : 1
        )
    })
  }
  quiet() {
    for (const v of this.voices)
      try {
        v.stop()
      } catch {}
    this.voices.clear()
  }
  get time() {
    if (!this.active) return this.pos
    return Math.max(this.pos, this.pos + (this.ctx.currentTime - this.start) * this.rate)
  }
  get lead() {
    return this.active && this.counting
      ? clamp(Math.ceil(((this.start - this.ctx.currentTime) * this.rate * this.song.bpm) / 60), 0, COUNT_IN)
      : 0
  }
  get bounds() {
    return this.loop ? [this.loop.start, this.loop.end] : [0, this.song.duration]
  }
  async play(withCount = this.count, resumeAt = null) {
    if (this.active) return
    const id = ++this.token
    try {
      await this.init()
      if (id !== this.token) return
      this.quiet()
      const [a, b] = this.bounds
      if (this.pos >= b - 0.003 || this.pos < a) this.pos = a
      const beat = 60 / this.song.bpm
      if (withCount && !this.loop && this.pos < this.song.offset) this.pos = this.song.offset
      this.active = true
      this.counting = withCount
      // Preserve the beat grid across repetitions, including a change of speed.
      this.start = resumeAt ?? this.ctx.currentTime + 0.025 + (withCount ? (COUNT_IN * beat) / this.rate : 0)
      if (withCount)
        for (let i = 0; i < COUNT_IN; i++)
          this.tick(this.start + ((i - COUNT_IN) * beat) / this.rate, i === 0)
      this.nextBeat = Math.max(0, Math.ceil((this.pos - this.song.offset - 0.001) / beat))
      this.ptr = this.events.findIndex((e) => e.at >= this.pos - 0.001)
      if (this.ptr < 0) this.ptr = this.events.length
      this.setVolume(this.volume)
      if (this.mode !== 'guitar') {
        this.audio.currentTime = this.pos
        this.audio.playbackRate = this.rate
        this.audioTimer = setTimeout(
          () => {
            if (id !== this.token) return
            this.audio.play().catch(() => {
              if (this.token === id) {
                this.mode = 'guitar'
                this.restart()
                this.onError('原音暂时无法播放，已切换到吉他示范。')
              }
            })
          },
          Math.max(0, (this.start - this.ctx.currentTime) * 1000)
        )
      }
      const pump = () => {
        if (!this.active || id !== this.token) return
        // Cancelling an active loop must also release its end point immediately.
        const [a, b] = this.bounds
        const now = this.ctx.currentTime,
          t = this.time,
          until = Math.min(b, t + 0.125 * this.rate)
        if (now < this.start - 0.125) return
        if (t >= b) {
          const nextStart = this.start + (b - this.pos) / this.rate
          this.pause()
          this.pos = this.loop ? a : b
          if (this.loop) {
            this.repeats++
            if (this.accelerate && this.repeats % 3 === 0 && this.rate < 1) {
              this.rate = Math.min(1, Math.round((this.rate + 0.05) * 100) / 100)
              this.onlap(this.repeats, this.rate)
            }
            this.play(false, Math.max(nextStart, now - 0.08))
          }
          this.onchange()
          return
        }
        if (
          this.mode !== 'guitar' &&
          !this.audio.paused &&
          this.audio.readyState >= 3 &&
          !this.audio.seeking &&
          Math.abs(this.audio.currentTime - t) > 0.115
        )
          this.audio.currentTime = t
        const when = (v) => this.start + (v - this.pos) / this.rate
        while (this.ptr < this.events.length && this.events[this.ptr].at < until) {
          const e = this.events[this.ptr++],
            at = when(e.at)
          if (at >= now - 0.09 && this.mode !== 'original')
            this.pluck(e.m, Math.max(now, at), e.vol, e.len / this.rate)
        }
        while (this.nextBeat * beat + this.song.offset < until) {
          const at = when(this.nextBeat * beat + this.song.offset)
          if (this.metro && at >= now - 0.09)
            this.tick(Math.max(now, at), this.nextBeat % this.song.beats === 0)
          this.nextBeat++
        }
      }
      this.timer = setInterval(pump, 25)
      pump()
      this.onchange()
    } catch (err) {
      this.pause()
      this.onError('声音启动失败，请检查音频输出。')
      console.error(err)
    }
  }
  pause() {
    this.token++
    if (this.active) this.pos = Math.min(this.time, this.song.duration)
    this.active = false
    clearInterval(this.timer)
    clearTimeout(this.audioTimer)
    this.audio.pause()
    this.quiet()
    this.onchange()
  }
  restart(update = () => {}) {
    const playing = this.active
    this.pause()
    update()
    if (playing) this.play(false)
    else this.onchange()
  }
  seek(t) {
    this.restart(() => {
      this.pos = clamp(t, 0, this.song.duration)
      const [a, b] = this.bounds
      if (this.pos < a - 0.001 || this.pos >= b) this.loop = null
    })
  }
}
// Normalized autocorrelation with interpolated peak for one open string.
export function estimatePitch(x, sr) {
  let sum = 0
  for (let i = 0; i < x.length; i++) sum += x[i] * x[i]
  if (sum / x.length < 0.000012) return null
  const end = Math.floor(sr / 65),
    corr = new Float32Array(end + 1)
  let top = 0
  for (let lag = Math.floor(sr / 390); lag <= end; lag++) {
    let xy = 0,
      z = 0
    for (let i = 0; i < x.length - end; i += 2) {
      xy += x[i] * x[i + lag]
      z += x[i] ** 2 + x[i + lag] ** 2
    }
    corr[lag] = (2 * xy) / z
    top = Math.max(top, corr[lag])
  }
  if (top < 0.78) return null
  for (let i = Math.ceil(sr / 380); i < end; i++) {
    const [a, b, c] = [corr[i - 1], corr[i], corr[i + 1]]
    if (b >= top * 0.965 && b > a && b >= c) return sr / (i + (0.5 * (a - c)) / (a - 2 * b + c))
  }
  return null
}
