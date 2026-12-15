// Racing engine: owns the racers, advances AI, applies car physics and decides
// finishing order. Rendering reads from it; it never touches the DOM.
import { AIRacer } from './ai.js'

export const METERS_PER_CHAR = 10 // each correct character = 10 m of track

// Car physics: a critically-damped chase of the "true" progress, so cars glide
// instead of teleporting. Errors apply a short throttle cut to the player car.
export class CarBody {
  constructor() {
    this.x = 0 // displayed progress 0..1 (or meters in endless mode)
    this.v = 0 // units per second
    this.penaltyUntil = 0
    this.boost = 0 // 0..1 visual intensity (exhaust, speed lines)
  }
  update(target, dt, now, maxV) {
    if (dt > 0.03) {
      const n = Math.min(60, Math.ceil(dt / 0.03))
      for (let i = 0; i < n; i++) this.step(target, dt / n, now, maxV)
    } else this.step(target, dt, now, maxV)
  }
  step(target, dt, now, maxV) {
    const k = 28, damp = 2 * Math.sqrt(k)
    let a = (target - this.x) * k - this.v * damp
    this.v += a * dt
    let cap = maxV
    if (now < this.penaltyUntil) cap *= 0.3
    if (this.v > cap) this.v = cap
    if (this.v < 0) this.v = 0 // cars never roll backwards
    this.x = Math.min(this.x + this.v * dt, Math.max(target, this.x))
    this.boost += ((maxV > 0 ? Math.min(1, this.v / (maxV * 0.6)) : 0) - this.boost) * Math.min(1, dt * 6)
  }
}

export class Race {
  /**
   * @param {object} o
   * @param {import('./typing.js').TypingSession} o.session
   * @param {Array} o.bots     bot specs from makeBots()
   * @param {string} o.text    passage (empty for endless)
   * @param {boolean} o.endless
   */
  constructor({ session, bots = [], text = '', endless = false, seed = Date.now() }) {
    this.session = session
    this.endless = endless
    this.text = text
    this.ai = bots.map((b, i) => new AIRacer(b, text, seed + i * 7919))
    this.player = { body: new CarBody(), finishTime: null }
    this.aiBodies = this.ai.map(() => new CarBody())
    this.goAt = null // performance.now() at GO
    this.order = [] // ids in finishing order
    this.samples = [] // player 1s samples
    this.lastSampleSec = -1
  }

  // GO: AI clocks start now. The caller starts the typing clock (at GO for
  // races and time trials, at the first keystroke in practice).
  start(now) {
    this.goAt = now
  }

  get raceTime() {
    return this.goAt == null ? 0 : this.clock - this.goAt
  }

  markPlayerError(now) {
    this.player.body.penaltyUntil = now + 450
  }

  update(now, dt) {
    this.clock = now
    const s = this.session
    if (this.goAt != null) {
      const dms = dt * 1000
      this.ai.forEach((a) => {
        const was = a.finished
        a.update(dms)
        if (!was && a.finished) this.order.push(a.spec.id)
      })
      if (s.finished && this.player.finishTime == null) {
        this.player.finishTime = s.lastKeyAt // ms since GO of the final keystroke
        this.order.push('player')
      }
      // Player 1-second samples (from real counters).
      if (s.startedAt != null) {
        const sec = Math.floor((now - s.startedAt) / 1000)
        if (sec > this.lastSampleSec && !s.finished) {
          this.lastSampleSec = sec
          this.samples.push(s.snapshot(now))
        }
      }
    }
    // Physics. Max speed lets a car cover a 200-char track at ~180 WPM.
    if (this.endless) {
      const meters = s.progressChars * METERS_PER_CHAR
      this.player.body.update(meters, dt, now, 200)
    } else {
      const maxV = 0.35
      this.player.body.update(s.progress, dt, now, maxV)
      this.ai.forEach((a, i) => this.aiBodies[i].update(a.progress, dt, now, maxV))
    }
  }

  // Ordered standings for the live leaderboard.
  standings() {
    const rows = [
      { id: 'player', progress: this.endless ? 0 : this.session.progress, finishTime: this.player.finishTime },
      ...this.ai.map((a) => ({ id: a.spec.id, progress: a.progress, finishTime: a.finishTime })),
    ]
    return rows.sort((a, b) => {
      if (a.finishTime != null && b.finishTime != null) return a.finishTime - b.finishTime
      if (a.finishTime != null) return -1
      if (b.finishTime != null) return 1
      return b.progress - a.progress
    })
  }
}
