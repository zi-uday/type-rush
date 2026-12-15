// Typing engine: turns raw input-field values into keystroke events and stats.
// It never invents numbers: every counter is incremented by a real input event.
import { makeWords } from './texts.js'

export class TypingSession {
  /**
   * @param {object} o
   * @param {string} [o.text]   fixed passage (race modes)
   * @param {boolean} [o.endless] keep generating words (practice / time trial)
   */
  constructor({ text = '', endless = false } = {}) {
    this.endless = endless
    this.words = endless ? makeWords(60) : text.split(' ').filter(Boolean)
    this.totalChars = endless ? Infinity : this.words.join(' ').length
    this.wordIndex = 0
    this.input = ''
    this.committedChars = 0 // characters of finished words incl. trailing spaces
    this.wordsCompleted = 0

    this.keystrokes = 0 // inserted characters (not backspaces)
    this.correctKeys = 0
    this.incorrectKeys = 0
    this.backspaces = 0
    this.streak = 0
    this.longestStreak = 0
    this.errorsByChar = {} // expected char -> miss count
    this.keyTimes = [] // timestamps (ms since start) of every inserted keystroke
    this.keyOk = [] // parallel to keyTimes: was that keystroke correct?
    this.progressLog = [[0, 0]] // [ms since start, progressChars] after each input
    this.firstKeyAt = null
    this.lastKeyAt = null
    this.finished = false
    this.startedAt = null // performance.now() when the clock started
  }

  start(now) {
    if (this.startedAt == null) this.startedAt = now
  }

  get currentWord() {
    return this.words[this.wordIndex] ?? ''
  }

  get isLastWord() {
    return !this.endless && this.wordIndex === this.words.length - 1
  }

  // The exact string the input must equal to complete the current word.
  get target() {
    return this.isLastWord ? this.currentWord : this.currentWord + ' '
  }

  // Length of the input prefix that matches the target.
  get correctPrefix() {
    const t = this.target
    let i = 0
    while (i < this.input.length && i < t.length && this.input[i] === t[i]) i++
    return i
  }

  get hasError() {
    return this.correctPrefix < this.input.length
  }

  // Characters that are correctly in place = real distance covered.
  get progressChars() {
    return this.committedChars + this.correctPrefix
  }

  get progress() {
    if (this.endless) return 0
    return Math.min(1, this.progressChars / this.totalChars)
  }

  /**
   * Feed the new value of the input field. Returns a summary of what happened.
   * Works with desktop keyboards, mobile soft keyboards and key-repeat, because
   * it diffs values instead of trusting keydown events (no duplicates).
   */
  handleInput(value, now) {
    const res = { added: 0, removed: 0, errors: 0, correct: 0, wordDone: false, finished: false }
    if (this.finished || this.startedAt == null) return res
    const t = now - this.startedAt
    const old = this.input
    let p = 0
    while (p < old.length && p < value.length && old[p] === value[p]) p++

    const removed = old.length - p
    if (removed > 0) {
      this.backspaces += removed
      res.removed = removed
    }

    const added = value.slice(p)
    const target = this.target
    let prefixOk = true
    for (let i = 0; i < p; i++) if (value[i] !== target[i]) { prefixOk = false; break }

    for (let k = 0; k < added.length; k++) {
      const i = p + k
      const ch = added[k]
      const expected = target[i]
      this.keystrokes++
      this.keyTimes.push(t)
      if (this.firstKeyAt == null) this.firstKeyAt = t
      this.lastKeyAt = t
      if (prefixOk && ch === expected) {
        this.correctKeys++
        this.keyOk.push(true)
        this.streak++
        if (this.streak > this.longestStreak) this.longestStreak = this.streak
        res.correct++
      } else {
        prefixOk = false
        this.keyOk.push(false)
        this.incorrectKeys++
        this.streak = 0
        const key = expected === undefined ? 'extra' : expected === ' ' ? 'space' : expected.toLowerCase()
        this.errorsByChar[key] = (this.errorsByChar[key] || 0) + 1
        res.errors++
      }
    }
    res.added = added.length
    this.input = value

    if (this.input === target) {
      this.committedChars += target.length
      this.wordsCompleted++
      this.wordIndex++
      this.input = ''
      res.wordDone = true
      if (this.endless && this.words.length - this.wordIndex < 30) this.words.push(...makeWords(40))
      if (!this.endless && this.wordIndex >= this.words.length) {
        this.finished = true
        res.finished = true
      }
    }
    this.progressLog.push([t, this.progressChars])
    return res
  }

  // Progress (chars) as it stood at time tMs since start.
  progressAt(tMs) {
    const log = this.progressLog
    let lo = 0, hi = log.length - 1
    if (tMs <= 0) return 0
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (log[mid][0] <= tMs) lo = mid
      else hi = mid - 1
    }
    return log[lo][1]
  }

  // Snapshot of the counters used for 1-second samples.
  snapshot(now) {
    return {
      t: this.startedAt == null ? 0 : (now - this.startedAt) / 1000,
      progress: this.progressChars,
      keys: this.keystrokes,
      correct: this.correctKeys,
      incorrect: this.incorrectKeys,
      backspaces: this.backspaces,
    }
  }
}

// --- metric helpers (shared by HUD and analytics) ---
export const wpmFrom = (chars, seconds) => (seconds > 0 ? chars / 5 / (seconds / 60) : 0)

export function liveStats(s, now) {
  const elapsed = s.startedAt == null ? 0 : Math.max(0, (now - s.startedAt) / 1000)
  // Clock for WPM starts at the first keystroke in practice modes, at GO in races.
  const typingSec = elapsed
  const net = wpmFrom(s.progressChars, typingSec)
  const raw = wpmFrom(s.keystrokes, typingSec)
  const acc = s.keystrokes ? (s.correctKeys / s.keystrokes) * 100 : 100
  // Live WPM: correct distance gained in the last 5 seconds.
  const win = 5
  const tNow = elapsed * 1000
  const span = Math.min(win, typingSec)
  const live = span > 0.5 ? wpmFrom(s.progressChars - s.progressAt(tNow - span * 1000), span) : 0
  return {
    elapsed,
    net,
    raw,
    live,
    acc,
    cpm: typingSec > 0 ? s.progressChars / (typingSec / 60) : 0,
    correct: s.correctKeys,
    incorrect: s.incorrectKeys,
    keys: s.keystrokes,
    backspaces: s.backspaces,
    streak: s.streak,
    longestStreak: s.longestStreak,
  }
}
