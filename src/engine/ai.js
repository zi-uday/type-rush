// AI opponent simulation. Each bot "types" the same passage one character at a
// time; its car only moves when it lands a correct character. Speed comes from a
// sampled base WPM, a personality curve, slow drift, per-key jitter, hesitations
// at word boundaries and real typo/correction cycles.

export const PROFILES = {
  rookie: { key: 'rookie', cal: 1.16, label: 'Rookie', min: 20, max: 30, consistency: 0.55, mistake: 0.06, color: '#3ee08f' },
  casual: { key: 'casual', cal: 1.18, label: 'Casual', min: 35, max: 45, consistency: 0.65, mistake: 0.045, color: '#5b8cff' },
  pro: { key: 'pro', cal: 1.14, label: 'Pro', min: 50, max: 65, consistency: 0.75, mistake: 0.03, color: '#ffb02e' },
  expert: { key: 'expert', cal: 1.10, label: 'Expert', min: 70, max: 85, consistency: 0.85, mistake: 0.02, color: '#ff5e7a' },
  legend: { key: 'legend', cal: 1.085, label: 'Legend', min: 90, max: 110, consistency: 0.92, mistake: 0.012, color: '#c77dff' },
}

export const DIFFICULTIES = {
  easy: { label: 'Easy', bots: ['rookie', 'rookie', 'casual'] },
  normal: { label: 'Normal', bots: ['rookie', 'casual', 'pro'] },
  hard: { label: 'Hard', bots: ['casual', 'pro', 'expert', 'expert'] },
  insane: { label: 'Insane', bots: ['pro', 'expert', 'legend', 'legend', 'expert'] },
}

// Difficulty Challenge ladder: each level is a field of faster bots.
export const CHALLENGE_LEVELS = [
  ['rookie', 'rookie', 'rookie'],
  ['rookie', 'casual', 'casual'],
  ['casual', 'pro', 'pro'],
  ['pro', 'expert', 'expert'],
  ['expert', 'legend', 'legend'],
]

const PERSONALITIES = {
  steady: { label: 'Steady', curve: () => 1, drift: 0.04 },
  starter: { label: 'Fast starter', curve: (p) => 1.14 - 0.24 * p, drift: 0.06 },
  closer: { label: 'Strong closer', curve: (p) => 0.88 + 0.26 * p * p, drift: 0.06 },
  streaky: { label: 'Streaky', curve: () => 1, drift: 0.14 },
}

// Restrained car paints, assigned by grid slot so every rival is distinct.
export const BOT_PAINTS = ['#e6e8ec', '#5277f2', '#cf4747', '#8e97a3', '#2fae98']

const NAMES = ['Blaze', 'Nova', 'Viper', 'Echo', 'Quasar', 'Rogue', 'Flux', 'Titan', 'Zephyr', 'Onyx', 'Raven', 'Comet', 'Jinx', 'Pulse', 'Drift', 'Volt']

export function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Box–Muller standard normal.
function gauss(rng) {
  let u = 0, v = 0
  while (u === 0) u = rng()
  while (v === 0) v = rng()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

export function makeBots(keys, rng = Math.random, usedNames = new Set()) {
  return keys.map((k, i) => {
    const prof = PROFILES[k]
    let name
    do name = NAMES[Math.floor(rng() * NAMES.length)]
    while (usedNames.has(name))
    usedNames.add(name)
    const persKeys = Object.keys(PERSONALITIES)
    return {
      id: `bot${i}`,
      name,
      profile: k,
      personality: persKeys[Math.floor(rng() * persKeys.length)],
      baseWpm: prof.min + rng() * (prof.max - prof.min),
      color: BOT_PAINTS[i % BOT_PAINTS.length],
      number: 2 + Math.floor(rng() * 97),
    }
  })
}

export class AIRacer {
  constructor(spec, text, seed) {
    this.spec = spec
    this.prof = PROFILES[spec.profile]
    this.pers = PERSONALITIES[spec.personality]
    this.text = text
    this.total = text.length
    this.rng = mulberry32(seed)
    this.time = 0 // ms since GO
    this.pos = 0 // correct chars typed
    this.keystrokes = 0
    this.errors = 0
    this.backspaces = 0
    this.finishTime = null
    this.phase = this.rng() * Math.PI * 2
    // Reaction time before the first key: better bots react faster.
    this.nextAt = 180 + (1 - this.prof.consistency) * 700 + this.rng() * 250
    this.pendingFix = 0 // keystrokes still owed to correct a typo
    this.samples = [{ t: 0, progress: 0 }]
  }

  get progress() {
    return this.pos / this.total
  }

  get finished() {
    return this.finishTime != null
  }

  currentWpm() {
    const p = this.progress
    const t = this.time / 1000
    const drift = 1 + this.pers.drift * Math.sin(t / 2.3 + this.phase) + this.pers.drift * 0.5 * Math.sin(t / 0.9 + this.phase * 2)
    // cal offsets the time lost to typos and hesitations so the bot's
    // finishing WPM lands inside its advertised range.
    return this.spec.baseWpm * this.prof.cal * this.pers.curve(p) * drift
  }

  // Time until the next keystroke, in ms.
  interval() {
    const mean = 60000 / (this.currentWpm() * 5)
    const sigma = (1 - this.prof.consistency) * 0.55
    const f = Math.exp(gauss(this.rng) * sigma - (sigma * sigma) / 2) // mean-preserving lognormal
    return Math.max(25, mean * f)
  }

  step() {
    // One keystroke event.
    this.keystrokes++
    if (this.pendingFix > 0) {
      // Backspacing the typo.
      this.pendingFix--
      this.backspaces++
      this.nextAt += this.interval() * 0.7
      return
    }
    if (this.rng() < this.prof.mistake) {
      // Typo: noticed after a short reaction, then corrected with a backspace.
      this.errors++
      this.pendingFix = 1
      this.nextAt += this.interval() + 150 + this.rng() * 350 * (1.2 - this.prof.consistency)
      return
    }
    const ch = this.text[this.pos]
    this.pos++
    let wait = this.interval()
    if (ch === ' ' && this.rng() < (1 - this.prof.consistency) * 0.25) wait += 200 + this.rng() * 600 // hesitation
    if (/[.,]/.test(ch)) wait += 80 + this.rng() * 160
    this.nextAt += wait
    if (this.pos >= this.total) this.finishTime = this.nextAt - wait
  }

  update(dtMs) {
    if (this.finished) return
    this.time += dtMs
    let guard = 0
    while (!this.finished && this.nextAt <= this.time && guard++ < 5000) this.step()
    const last = this.samples[this.samples.length - 1]
    if (this.time - last.t * 1000 >= 1000) this.samples.push({ t: Math.round(this.time / 1000), progress: this.pos })
  }

  // Fast-forward to the finish (used after the player ends the race) so final
  // standings come from the same simulation, not a guess.
  finishSimulation(maxMs = 15 * 60 * 1000) {
    while (!this.finished && this.time < maxMs) this.update(50)
    if (this.finished) this.samples.push({ t: this.finishTime / 1000, progress: this.pos })
  }

  get wpm() {
    const t = (this.finished ? this.finishTime : this.time) / 1000
    return t > 0 ? this.pos / 5 / (t / 60) : 0
  }

  get accuracy() {
    const typed = this.keystrokes - this.backspaces
    return typed ? ((typed - this.errors) / typed) * 100 : 100
  }
}

export const personalityLabel = (k) => PERSONALITIES[k]?.label ?? k
