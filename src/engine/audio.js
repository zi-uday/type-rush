// All sound is synthesised with the Web Audio API (no asset files needed),
// created lazily on the first user gesture. Every channel can be muted.
class AudioEngine {
  constructor() {
    this.ctx = null
    this.settings = { sound: true, music: false, sfxVol: 0.7, musicVol: 0.4 }
    this.engine = null
    this.musicTimer = null
    this.musicStep = 0
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
      return
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return
      this.ctx = new AC()
      this.sfx = this.ctx.createGain()
      this.mus = this.ctx.createGain()
      this.sfx.connect(this.ctx.destination)
      this.mus.connect(this.ctx.destination)
      this.apply(this.settings)
    } catch {
      this.ctx = null
    }
  }

  apply(s) {
    this.settings = { ...this.settings, ...s }
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.sfx.gain.setTargetAtTime(this.settings.sound ? this.settings.sfxVol : 0, t, 0.02)
    this.mus.gain.setTargetAtTime(this.settings.music ? this.settings.musicVol * 0.5 : 0, t, 0.05)
    if (this.settings.music) this.startMusic()
    else this.stopMusic()
  }

  tone(freq, dur, { type = 'sine', vol = 0.3, at = 0, slide = null, dest } = {}) {
    if (!this.ctx) return
    const t = this.ctx.currentTime + at
    const o = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(dest || this.sfx)
    o.start(t)
    o.stop(t + dur + 0.02)
  }

  click(ok = true) {
    if (!this.ctx || !this.settings.sound) return
    const t = this.ctx.currentTime
    const len = Math.floor(this.ctx.sampleRate * 0.025)
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3
    const src = this.ctx.createBufferSource()
    src.buffer = buf
    const f = this.ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = ok ? 3200 + Math.random() * 800 : 900
    const g = this.ctx.createGain()
    g.gain.value = ok ? 0.35 : 0.5
    src.connect(f).connect(g).connect(this.sfx)
    src.start(t)
    if (!ok) this.tone(140, 0.12, { type: 'square', vol: 0.12 })
  }

  beep(go = false) {
    this.tone(go ? 880 : 440, go ? 0.45 : 0.18, { type: 'triangle', vol: 0.35 })
  }

  win() {
    ;[523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, { type: 'triangle', vol: 0.3, at: i * 0.12 }))
  }

  lose() {
    ;[392, 330, 262].forEach((f, i) => this.tone(f, 0.4, { type: 'sawtooth', vol: 0.12, at: i * 0.18 }))
  }

  unlock() {
    ;[660, 990].forEach((f, i) => this.tone(f, 0.25, { type: 'sine', vol: 0.25, at: i * 0.09 }))
  }

  // Continuous engine: a low sawtooth whose pitch follows car speed.
  engineStart() {
    if (!this.ctx || this.engine) return
    const o = this.ctx.createOscillator()
    const o2 = this.ctx.createOscillator()
    const f = this.ctx.createBiquadFilter()
    const g = this.ctx.createGain()
    o.type = 'sawtooth'
    o2.type = 'square'
    o.frequency.value = 45
    o2.frequency.value = 90
    f.type = 'lowpass'
    f.frequency.value = 400
    g.gain.value = 0.0001
    o.connect(f)
    o2.connect(f)
    f.connect(g).connect(this.sfx)
    o.start()
    o2.start()
    this.engine = { o, o2, f, g }
  }

  engineSet(speed01) {
    if (!this.engine) return
    const t = this.ctx.currentTime
    const s = Math.max(0, Math.min(1, speed01))
    this.engine.o.frequency.setTargetAtTime(45 + s * 110, t, 0.08)
    this.engine.o2.frequency.setTargetAtTime(90 + s * 220, t, 0.08)
    this.engine.f.frequency.setTargetAtTime(350 + s * 1400, t, 0.08)
    this.engine.g.gain.setTargetAtTime(0.05 + s * 0.12, t, 0.08)
  }

  engineStop() {
    if (!this.engine) return
    const { o, o2, g } = this.engine
    const t = this.ctx.currentTime
    g.gain.setTargetAtTime(0.0001, t, 0.1)
    o.stop(t + 0.5)
    o2.stop(t + 0.5)
    this.engine = null
  }

  // Simple synthwave loop: bass + arpeggio, scheduled 16th by 16th.
  startMusic() {
    if (!this.ctx || this.musicTimer) return
    const prog = [[45, 57, 60, 64], [41, 53, 57, 60], [48, 60, 64, 67], [43, 55, 59, 62]]
    const mtof = (m) => 440 * 2 ** ((m - 69) / 12)
    const step = 60 / 112 / 4
    this.musicStep = 0
    this.musicTimer = setInterval(() => {
      const bar = Math.floor(this.musicStep / 16) % 4
      const i = this.musicStep % 16
      const chord = prog[bar]
      if (i % 4 === 0) this.tone(mtof(chord[0]), step * 3.5, { type: 'sawtooth', vol: 0.18, dest: this.mus })
      this.tone(mtof(chord[1 + (i % 3)] + 12), step * 0.9, { type: 'square', vol: 0.05, dest: this.mus })
      this.musicStep++
    }, step * 1000)
  }

  stopMusic() {
    clearInterval(this.musicTimer)
    this.musicTimer = null
  }
}

export const audio = new AudioEngine()
