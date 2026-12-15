// Post-race analytics. Everything here is derived from the recorded event logs
// of the typing session (progressLog, keyTimes, keyOk) and the AI simulations.
import { wpmFrom } from './typing.js'
import { PROFILES } from './ai.js'
import { METERS_PER_CHAR } from './race.js'

const round = (x, d = 1) => (Number.isFinite(x) ? Math.round(x * 10 ** d) / 10 ** d : 0)
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0)
const std = (a) => {
  if (a.length < 2) return 0
  const m = mean(a)
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2)))
}

function interpAI(samples, t) {
  if (!samples.length) return 0
  if (t <= samples[0].t) return samples[0].progress
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i]
    if (t <= b.t) return a.progress + ((b.progress - a.progress) * (t - a.t)) / (b.t - a.t || 1)
  }
  return samples[samples.length - 1].progress
}

/**
 * @param {object} o
 * @param {import('./typing.js').TypingSession} o.session
 * @param {import('./race.js').Race} o.race
 * @param {object} o.config   { mode, difficulty, track, timeLimit, length }
 * @param {number} o.durationSec  how long the player's run lasted
 * @param {object} o.botsMeta  id -> spec
 * @param {boolean} o.quit
 */
export function analyze({ session: s, race, config, durationSec, quit = false, playerName = 'You' }) {
  const isRace = !race.endless
  const dur = Math.max(0.001, durationSec)
  const chars = s.progressChars
  const keys = s.keystrokes

  // --- headline typing metrics ---
  const netWpm = wpmFrom(chars, dur)
  const rawWpm = wpmFrom(keys, dur)
  const accuracy = keys ? (s.correctKeys / keys) * 100 : 0
  const cpm = chars / (dur / 60)

  // --- per-second series ---
  const W = 3
  const seconds = Math.max(1, Math.ceil(dur))
  const series = []
  const windowWpm = []
  let ki = 0, okCum = 0, keysCum = 0
  for (let t = 1; t <= seconds; t++) {
    const tt = Math.min(t, dur)
    const w = Math.min(W, tt)
    const gained = s.progressAt(tt * 1000) - s.progressAt((tt - w) * 1000)
    const wpm = wpmFrom(gained, w)
    // keystrokes inside (t-1, t]
    let winKeys = 0, winOk = 0
    while (ki < s.keyTimes.length && s.keyTimes[ki] <= tt * 1000) {
      keysCum++
      if (s.keyOk[ki]) okCum++
      ki++
    }
    for (let j = s.keyTimes.length - 1; j >= 0; j--) {
      const kt = s.keyTimes[j]
      if (kt > tt * 1000) continue
      if (kt <= (tt - W) * 1000) break
      winKeys++
      if (s.keyOk[j]) winOk++
    }
    const row = {
      t,
      wpm: round(wpm),
      net: round(wpmFrom(s.progressAt(tt * 1000), tt)),
      raw: round(wpmFrom(winKeys, w)),
      acc: keysCum ? round((okCum / keysCum) * 100) : null,
      accWin: winKeys ? round((winOk / winKeys) * 100) : null,
    }
    if (isRace) {
      race.ai.forEach((a) => {
        const end = a.finishTime != null ? a.finishTime / 1000 : Infinity
        if (tt > end + 0.5) return
        const p1 = interpAI(a.samples, tt), p0 = interpAI(a.samples, tt - w)
        row[a.spec.id] = round(wpmFrom(p1 - p0, w))
      })
    }
    series.push(row)
    if (t >= 2 || seconds < 2) windowWpm.push(wpm)
  }

  // Peak WPM: best 5-second stretch (or whole run if shorter).
  let peakWpm = 0
  const pw = Math.min(5, dur)
  for (let t = pw; t <= dur + 1e-9; t += 0.25) {
    peakWpm = Math.max(peakWpm, wpmFrom(s.progressAt(t * 1000) - s.progressAt((t - pw) * 1000), pw))
  }
  if (!peakWpm) peakWpm = netWpm

  // --- skill analysis ---
  const m = mean(windowWpm)
  const consistency = m > 0 ? clamp(100 * (1 - std(windowWpm) / m), 0, 100) : 0
  const gaps = []
  for (let i = 1; i < s.keyTimes.length; i++) {
    const g = s.keyTimes[i] - s.keyTimes[i - 1]
    if (g > 0 && g < 1500) gaps.push(g)
  }
  const speedStability = gaps.length > 4 ? clamp(100 * (1 - std(gaps) / mean(gaps)), 0, 100) : null
  const chunkAcc = []
  for (let c = 0; c < dur; c += 5) {
    let k = 0, ok = 0
    s.keyTimes.forEach((kt, i) => {
      if (kt >= c * 1000 && kt < (c + 5) * 1000) {
        k++
        if (s.keyOk[i]) ok++
      }
    })
    if (k >= 5) chunkAcc.push((ok / k) * 100)
  }
  const accuracyConsistency = chunkAcc.length > 1 ? clamp(100 - std(chunkAcc) * 2, 0, 100) : chunkAcc.length ? 100 : null
  const reactionMs = config.mode === 'practice' || s.firstKeyAt == null ? null : s.firstKeyAt

  // Pressure: final quarter vs the rest.
  let pressure = null
  if (isRace && s.totalChars > 20 && chars >= s.totalChars * 0.75) {
    const mark = s.totalChars * 0.75
    const tMark = s.progressLog.find(([, p]) => p >= mark)?.[0] / 1000
    if (tMark > 0 && dur - tMark > 0.5) {
      const early = wpmFrom(mark, tMark)
      const late = wpmFrom(chars - mark, dur - tMark)
      pressure = { early: round(early), late: round(late), ratio: round(late / early, 2), basis: 'final 25% of the track vs first 75%' }
    }
  } else if (!isRace && dur >= 12) {
    const tMark = dur * 0.75
    const pMark = s.progressAt(tMark * 1000)
    const early = wpmFrom(pMark, tMark)
    const late = wpmFrom(chars - pMark, dur - tMark)
    if (early > 0) pressure = { early: round(early), late: round(late), ratio: round(late / early, 2), basis: 'final 25% of the time vs first 75%' }
  }

  const weakKeys = Object.entries(s.errorsByChar).sort((a, b) => b[1] - a[1]).slice(0, 6)

  // --- race results ---
  let standings = [], position = null, margin = null, winner = null
  if (isRace) {
    race.ai.forEach((a) => a.finishSimulation())
    const rows = [
      { id: 'player', name: playerName, isPlayer: true, profile: 'you', time: quit ? null : dur, wpm: netWpm, acc: accuracy, color: null },
      ...race.ai.map((a) => ({
        id: a.spec.id,
        name: a.spec.name,
        profile: a.spec.profile,
        personality: a.spec.personality,
        time: a.finishTime / 1000,
        wpm: a.wpm,
        acc: a.accuracy,
        color: a.spec.color,
        simulated: a.finishTime / 1000 > dur + 0.05,
      })),
    ]
    rows.sort((a, b) => (a.time == null ? 1 : b.time == null ? -1 : a.time - b.time))
    rows.forEach((r, i) => (r.position = i + 1))
    standings = rows
    position = rows.find((r) => r.isPlayer).position
    winner = rows[0]
    if (!quit) {
      if (position === 1) margin = rows[1] ? rows[1].time - dur : null
      else margin = dur - rows[0].time
    }
  }

  const distance = chars * METERS_PER_CHAR
  const avgSpeed = (distance / dur) * 3.6

  const result = {
    id: Date.now().toString(36),
    date: new Date().toISOString(),
    mode: config.mode,
    difficulty: config.difficulty,
    track: config.track,
    timeLimit: config.timeLimit,
    quit,
    duration: round(dur, 2),
    finished: isRace ? !quit && s.finished : true,
    position,
    fieldSize: isRace ? race.ai.length + 1 : 1,
    won: isRace && position === 1 && !quit,
    margin: margin == null ? null : round(margin, 2),
    winnerName: winner?.name ?? null,
    standings: standings.map((r) => ({ ...r, time: r.time == null ? null : round(r.time, 2), wpm: round(r.wpm), acc: round(r.acc) })),
    netWpm: round(netWpm),
    rawWpm: round(rawWpm),
    accuracy: round(accuracy),
    cpm: round(cpm, 0),
    chars,
    correct: s.correctKeys,
    incorrect: s.incorrectKeys,
    keys,
    backspaces: s.backspaces,
    errorRate: keys ? round((s.incorrectKeys / keys) * 100) : 0,
    avgWpm: round(m),
    peakWpm: round(peakWpm),
    longestStreak: s.longestStreak,
    wordsTyped: s.wordsCompleted,
    distance,
    trackLength: isRace ? s.totalChars * METERS_PER_CHAR : null,
    avgSpeed: round(avgSpeed, 0),
    consistency: round(consistency, 0),
    speedStability: speedStability == null ? null : round(speedStability, 0),
    accuracyConsistency: accuracyConsistency == null ? null : round(accuracyConsistency, 0),
    reactionMs: reactionMs == null ? null : Math.round(reactionMs),
    pressure,
    weakKeys,
    series,
    bots: isRace ? race.ai.map((a) => ({ id: a.spec.id, name: a.spec.name, profile: a.spec.profile, color: a.spec.color })) : [],
  }
  Object.assign(result, coach(result))
  return result
}

// Strengths, weaknesses, suggestions and a summary — rule-based on real numbers.
function coach(r) {
  const strengths = [], weaknesses = [], tips = []
  if (r.keys < 10) {
    return {
      strengths,
      weaknesses: ['Too few keystrokes were recorded to judge this run.'],
      suggestions: ['Type at least a few words so there is something to analyse.'],
      summary: `Only ${r.keys} keystrokes were recorded in ${r.duration}s.`,
    }
  }
  if (r.accuracy >= 97) strengths.push(`Clean typing: ${r.accuracy}% accuracy.`)
  else if (r.accuracy < 92) {
    weaknesses.push(`Accuracy of ${r.accuracy}% cost you time on corrections.`)
    tips.push('Slow down about 10% until accuracy stays above 95%; every error forces a backspace and a car stall.')
  }
  if (r.netWpm >= 70) strengths.push(`Top-tier speed at ${r.netWpm} net WPM.`)
  else if (r.netWpm >= 45) strengths.push(`Solid pace of ${r.netWpm} net WPM.`)
  else tips.push('Build speed with short daily Time Trials (60s) and keep your fingers on the home row.')

  if (r.consistency >= 75) strengths.push(`Steady rhythm (consistency ${r.consistency}/100).`)
  else if (r.consistency < 55) {
    weaknesses.push(`Speed swings a lot (consistency ${r.consistency}/100).`)
    tips.push('Aim for an even rhythm instead of bursts; read one word ahead while typing the current one.')
  }
  if (r.backspaces > Math.max(4, r.incorrect * 1.6)) {
    weaknesses.push(`${r.backspaces} backspaces for ${r.incorrect} errors: you delete more than you need to.`)
    tips.push('Backspace only up to the first red letter, not the whole word.')
  }
  if (r.pressure) {
    if (r.pressure.ratio >= 1.08) strengths.push(`Strong finisher: ${r.pressure.late} WPM at the end vs ${r.pressure.early} before.`)
    else if (r.pressure.ratio <= 0.9) {
      weaknesses.push(`Faded late: ${r.pressure.late} WPM at the end vs ${r.pressure.early} before.`)
      tips.push('Pace the opening so you have energy left for the final stretch.')
    }
  }
  if (r.reactionMs != null && r.mode !== 'practice') {
    if (r.reactionMs <= 600) strengths.push(`Quick launch: first key ${r.reactionMs} ms after GO.`)
    else if (r.reactionMs > 1200) tips.push(`Your first key came ${(r.reactionMs / 1000).toFixed(1)}s after GO; read the first word during the countdown.`)
  }
  const wk = r.weakKeys.filter(([, n]) => n >= 2).slice(0, 3)
  if (wk.length) {
    weaknesses.push(`Most missed: ${wk.map(([k, n]) => `"${k}" (${n})`).join(', ')}.`)
    tips.push(`Drill words containing ${wk.map(([k]) => `"${k}"`).join(', ')} in Practice mode.`)
  }
  if (r.longestStreak >= 60) strengths.push(`Long clean streak of ${r.longestStreak} characters.`)
  if (!tips.length) tips.push('Great run. Try the next difficulty up to keep improving.')

  let summary
  const base = `${r.netWpm} net WPM at ${r.accuracy}% accuracy over ${r.duration}s (${r.wordsTyped} words)`
  if (r.mode === 'practice' || r.mode === 'timetrial') summary = `You typed ${base}, peaking at ${r.peakWpm} WPM.`
  else if (r.quit) summary = `You left the race after ${r.duration}s with ${base}.`
  else if (r.won) summary = `You won by ${r.margin ?? 0}s with ${base}, peaking at ${r.peakWpm} WPM.`
  else summary = `You finished P${r.position} of ${r.fieldSize}, ${r.margin}s behind ${r.winnerName}, with ${base}.`
  return { strengths, weaknesses, suggestions: tips, summary }
}

export const profileLabel = (k) => (k === 'you' ? 'You' : PROFILES[k]?.label ?? k)
