import {
  chordAt,
  hz,
  sounded,
  sweepDelay,
  timeline,
  tuning,
  type Song,
} from "./music";

let context: AudioContext;
let master: GainNode;
const cache = new Map<number, AudioBuffer>();
export function sound() {
  if (!context) {
    context = new AudioContext({ latencyHint: "interactive" });
    master = context.createGain();
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.ratio.value = 4;
    master.connect(compressor).connect(context.destination);
  }
  void context.resume();
  return context;
}

// Plucked string: a short noisy attack, slightly inharmonic partials, and
// frequency-dependent decay. Cache at a fixed sample rate for cheap retriggers.
function sample(midi: number) {
  const saved = cache.get(midi);
  if (saved) return saved;
  const rate = 24000,
    f = hz(midi);
  const buffer = context.createBuffer(1, rate * 3, rate),
    y = buffer.getChannelData(0);
  for (let n = 1; n <= 22 && n * f < 9800; n++) {
    const w = (2 * Math.PI * n * f * Math.sqrt(1 + 0.000035 * n * n)) / rate;
    const decay = Math.exp(-(1.5 + f / 420 + n * n * 0.077) / rate);
    let amp = (0.54 * Math.sin(n * 0.61) * Math.cos(n * 0.21)) / n;
    for (let i = 0; i < y.length && Math.abs(amp) > 0.00001; i++) {
      y[i] += amp * Math.sin(i * w);
      amp *= decay;
    }
  }
  for (let i = 0; i < y.length; i++) {
    if (i < 1600) y[i] += (Math.random() - 0.5) * 0.12 * Math.exp(-i / 280);
    y[i] *= Math.min(1, i / 55, (y.length - i) / 800);
  }
  cache.set(midi, buffer);
  return buffer;
}
function pluck(midi: number, when: number, gain: number, bus: AudioNode) {
  const source = context.createBufferSource(),
    volume = context.createGain();
  source.buffer = sample(midi);
  volume.gain.value = gain;
  source.connect(volume).connect(bus);
  source.start(when);
  return volume;
}
function fade(node: GainNode, at: number) {
  node.gain.setTargetAtTime(0, at, 0.009);
  window.setTimeout(
    () => node.disconnect(),
    Math.max(0, (at - context.currentTime) * 1000) + 100,
  );
}
export function audition(chord: string, capo = 0) {
  const start = sound().currentTime + 0.02;
  sounded({ at: 0, sweep: 6, picks: [] }, chord).forEach(([s, f], i) =>
    pluck(tuning[6 - s] + capo + f, start + i * 0.085, 0.55, master),
  );
}
export function standard(midi: number) {
  pluck(midi, sound().currentTime, 0.85, master);
}
function click(when: number, accent: boolean, bus: AudioNode) {
  const oscillator = context.createOscillator(),
    volume = context.createGain();
  oscillator.frequency.value = accent ? 1400 : 900;
  volume.gain.setValueAtTime(0.18, when);
  volume.gain.exponentialRampToValueAtTime(0.0001, when + 0.055);
  oscillator.connect(volume).connect(bus);
  oscillator.start(when);
  oscillator.stop(when + 0.06);
}
export type Mode = "吉他" | "原音" | "合奏";
export type Settings = {
  mode: Mode;
  speed: number;
  volume: number;
  beatVolume: number;
  metronome: boolean;
  count: boolean;
  loop: boolean;
  start: number;
  end: number;
};
export type Position = { tick: number; playing: boolean; countdown: number };
export class Player {
  private media = new Audio();
  private bus?: GainNode;
  private beats?: GainNode;
  private strings = new Map<number, GainNode>();
  private timer = 0;
  private origin = 0;
  private anchor = 0;
  private next = 0;
  private starting = false;
  private version = 0;
  private lastReport = 0;
  private song!: Song;
  private settings!: Settings;
  private position = 0;
  private grid!: ReturnType<typeof timeline>;
  constructor(
    private report: (p: Position) => void,
    private onError: (text: string) => void,
  ) {}
  load(url?: string) {
    this.stop();
    this.media.removeAttribute("src");
    if (url) this.media.src = url;
    this.media.load();
    this.position = 0;
    this.report({ playing: false, tick: 0, countdown: 0 });
  }
  private get step() {
    return 15 / this.song.bpm;
  }
  private get live() {
    return this.settings.mode !== "吉他";
  }
  private get limit() {
    return this.settings.loop
      ? this.grid.elapsed(this.settings.end * 16)
      : this.grid.length;
  }
  private get time() {
    if (this.live && !this.starting)
      return (this.media.currentTime - this.song.offset) / this.step;
    return (
      this.anchor +
      ((context.currentTime - this.origin) * this.settings.speed) / this.step
    );
  }
  private reset() {
    window.clearInterval(this.timer);
    this.timer = 0;
    this.version++;
    this.media.pause();
    if (this.bus) fade(this.bus, context.currentTime);
    if (this.beats) {
      this.beats.gain.cancelScheduledValues(context.currentTime);
      fade(this.beats, context.currentTime);
    }
    this.bus = undefined;
    this.beats = undefined;
    this.strings.clear();
  }
  stop() {
    this.reset();
    this.report({ playing: false, tick: this.position, countdown: 0 });
  }
  seek(tick: number) {
    this.position = tick;
    if (this.timer) this.play(this.song, this.settings, tick, false);
    else this.stop();
  }
  private get beatGain() {
    return (this.settings.volume * this.settings.beatVolume) / 100;
  }
  update(settings: Settings) {
    const old = this.settings;
    this.settings = settings;
    if (master) master.gain.value = settings.volume;
    this.media.volume = settings.volume * (settings.mode === "合奏" ? 0.54 : 1);
    if (this.beats) {
      const gain = this.beats.gain;
      const now = context.currentTime;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value, now);
      gain.linearRampToValueAtTime(this.beatGain, now + 0.006);
    }
    if (
      this.timer &&
      (old.speed !== settings.speed ||
        old.mode !== settings.mode ||
        (settings.loop &&
          (this.position < settings.start * 16 ||
            this.position >= settings.end * 16)))
    ) {
      this.play(this.song, settings, this.position, false);
    }
  }
  play(song: Song, settings: Settings, tick: number, count = true) {
    this.reset();
    const ctx = sound();
    this.song = song;
    this.grid = timeline(song);
    this.update(settings);
    tick = this.grid.elapsed(tick);
    const start = settings.loop ? this.grid.elapsed(settings.start * 16) : 0;
    if (tick >= this.limit - 0.02 || tick < start) tick = start;
    this.anchor = this.position = tick;
    this.next = Math.ceil(tick - 0.025);
    this.bus = ctx.createGain();
    this.bus.connect(master);
    // Keep the click out of the guitar compressor so it never ducks the strings.
    // All pre-scheduled count-in clicks also follow this live fader.
    this.beats = ctx.createGain();
    this.beats.gain.value = this.beatGain;
    this.beats.connect(ctx.destination);
    const lead = settings.count && count ? 4 : 0;
    this.origin = ctx.currentTime + (lead * 4 * this.step) / settings.speed;
    for (let i = 0; i < lead; i++)
      click(
        ctx.currentTime + (i * 4 * this.step) / settings.speed,
        i === 0,
        this.beats,
      );
    this.starting = true;
    if (this.live) {
      this.media.playbackRate = settings.speed;
      this.media.preservesPitch = true;
      this.media.currentTime = song.offset + tick * this.step;
    }
    this.timer = window.setInterval(() => this.pump(), 20);
    this.lastReport = -1;
    this.pump();
  }
  private pump() {
    const { settings: s, song, bus, beats } = this;
    if (!bus || !beats) return;
    const now = context.currentTime;
    if (this.starting && now >= this.origin) {
      this.starting = false;
      const version = this.version;
      if (this.live)
        this.media.play().catch(() => {
          if (this.version !== version) return;
          this.stop();
          this.onError("原音无法播放，请切回吉他或重新导入音频。");
        });
    }
    const t = this.time;
    if (t >= this.limit || (this.live && !this.starting && this.media.ended)) {
      if (
        s.loop &&
        (!this.live ||
          this.media.duration > song.offset + s.start * 16 * this.step)
      ) {
        this.play(song, s, s.start * 16, false);
      } else {
        this.position = 0;
        this.stop();
      }
      return;
    }
    this.position = this.grid.slot(Math.max(t, this.anchor));
    if (now - this.lastReport > 0.035) {
      this.report({
        playing: true,
        tick: this.position,
        countdown: this.starting ? Math.ceil((this.anchor - t) / 4) : 0,
      });
      this.lastReport = now;
    }
    if (this.starting) return;
    while (
      this.next < this.limit &&
      ((this.next - t) * this.step) / s.speed < 0.095
    ) {
      const tick = this.next++,
        slot = this.grid.slot(tick),
        local = slot % 16;
      if (tick < t - 0.6) continue;
      const at = now + Math.max(0, ((tick - t) * this.step) / s.speed);
      if (s.metronome && local % 4 === 0) click(at, local === 0, beats);
      if (s.mode === "原音") continue;
      const bar = song.bars[Math.floor(slot / 16)];
      const hit = bar.notes.find((n) => n.at === local);
      if (!hit) continue;
      sounded(hit, chordAt(bar, local)).forEach(([str, f], i) => {
        const atString = at + (hit.sweep ? i * sweepDelay : 0);
        const old = this.strings.get(str);
        if (old) fade(old, atString);
        const gain = (hit.sweep ? 0.42 : 0.8) * (local % 4 === 0 ? 1 : 0.86);
        this.strings.set(
          str,
          pluck(tuning[6 - str] + song.capo + f, atString, gain, bus),
        );
      });
    }
  }
}
