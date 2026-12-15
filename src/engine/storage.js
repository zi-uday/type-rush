// Persistent player profile in localStorage: totals, history, records,
// achievements, XP/levels, unlockable paints and settings.
const KEY = 'typerush.profile.v1'

export const PAINTS = [
  { id: 'orange', color: '#ff6b1a', level: 1, name: 'Racing Orange' },
  { id: 'yellow', color: '#f5c518', level: 2, name: 'Circuit Yellow' },
  { id: 'lime', color: '#9fd63f', level: 3, name: 'Lime' },
  { id: 'cyan', color: '#22c3e6', level: 5, name: 'Electric Cyan' },
  { id: 'magenta', color: '#e0458f', level: 7, name: 'Magenta' },
  { id: 'carbon', color: '#3a3f47', level: 10, name: 'Carbon' },
]

export const ACHIEVEMENTS = [
  { id: 'first', name: 'First Race', desc: 'Finish your first race.', xp: 50 },
  { id: 'speed60', name: 'Speed Demon', desc: 'Reach 60+ net WPM in a session.', xp: 150 },
  { id: 'speed100', name: 'Lightning Fingers', desc: 'Reach 100+ net WPM in a session.', xp: 400 },
  { id: 'acc98', name: 'Accuracy Master', desc: '98%+ accuracy over at least 100 keystrokes.', xp: 150 },
  { id: 'acc100', name: 'Perfect Typist', desc: '100% accuracy over at least 100 keystrokes.', xp: 250 },
  { id: 'slayer', name: 'AI Slayer', desc: 'Beat every Expert or Legend bot in a race.', xp: 300 },
  { id: 'champ10', name: 'Racing Champion', desc: 'Win 10 races.', xp: 400 },
  { id: 'streak', name: 'Consistency King', desc: 'Type 150 correct characters in a row.', xp: 250 },
  { id: 'firstwin', name: 'Podium Top', desc: 'Win your first race.', xp: 100 },
  { id: 'cup', name: 'Cup Winner', desc: 'Win a Championship.', xp: 500 },
  { id: 'ladder', name: 'Ladder Climber', desc: 'Clear level 3 of the Difficulty Challenge.', xp: 300 },
  { id: 'legend', name: 'Legend Killer', desc: 'Clear the final level of the Difficulty Challenge.', xp: 800 },
  { id: 'marathon', name: 'Marathon', desc: 'Type 5,000 words in total.', xp: 300 },
]

const DEFAULT = () => ({
  name: 'Racer',
  xp: 0,
  paint: 'orange',
  totals: { races: 0, wins: 0, losses: 0, sessions: 0, words: 0, chars: 0, typingSec: 0, wpmSum: 0, accSum: 0, keys: 0 },
  records: { bestWpm: 0, bestAcc: 0, bestRaceTime: null, bestStreak: 0, bestTrial: {} },
  achievements: {}, // id -> ISO date
  history: [], // newest first, compact entries
  settings: { sound: true, music: false, sfxVol: 0.7, musicVol: 0.4, length: 'medium' },
  challengeBest: 0,
  cupsWon: 0,
})

export function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return DEFAULT()
    const d = JSON.parse(raw)
    const def = DEFAULT()
    return { ...def, ...d, totals: { ...def.totals, ...d.totals }, records: { ...def.records, ...d.records }, settings: { ...def.settings, ...d.settings } }
  } catch {
    return DEFAULT()
  }
}

export function save(p) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {
    /* storage unavailable: keep playing in memory */
  }
}

export function reset() {
  try { localStorage.removeItem(KEY) } catch { /* ignore */ }
  return DEFAULT()
}

// Level curve: level n needs 150 * n * (n - 1) / 2 total XP.
export function levelInfo(xp) {
  let lvl = 1
  while (150 * (lvl * (lvl + 1)) / 2 <= xp) lvl++
  const floor = (150 * (lvl * (lvl - 1))) / 2
  const next = (150 * (lvl * (lvl + 1))) / 2
  return { level: lvl, into: xp - floor, need: next - floor, pct: (xp - floor) / (next - floor) }
}

const RACE_MODES = new Set(['quick', 'championship', 'challenge'])

/** Apply a finished session to the profile. Returns {profile, gained, unlocked, levelUp}. */
export function recordResult(profile, r, extra = {}) {
  const p = structuredClone(profile)
  const t = p.totals
  const isRace = RACE_MODES.has(r.mode)
  const countable = r.keys >= 10

  if (countable) {
    t.sessions++
    t.words += r.wordsTyped
    t.chars += r.chars
    t.typingSec += r.duration
    t.wpmSum += r.netWpm
    t.accSum += r.accuracy
    t.keys += r.keys
  }
  if (isRace) {
    t.races++
    if (r.won) t.wins++
    else t.losses++
  }
  const rec = p.records
  if (countable && r.duration >= 5) rec.bestWpm = Math.max(rec.bestWpm, r.netWpm)
  if (r.keys >= 50) rec.bestAcc = Math.max(rec.bestAcc, r.accuracy)
  rec.bestStreak = Math.max(rec.bestStreak, r.longestStreak)
  if (isRace && r.finished && (rec.bestRaceTime == null || r.duration < rec.bestRaceTime)) rec.bestRaceTime = r.duration
  if (r.mode === 'timetrial' && !r.quit) rec.bestTrial[r.timeLimit] = Math.max(rec.bestTrial[r.timeLimit] || 0, r.netWpm)

  p.history.unshift({
    id: r.id, date: r.date, mode: r.mode, difficulty: r.difficulty, track: r.track, timeLimit: r.timeLimit,
    netWpm: r.netWpm, rawWpm: r.rawWpm, accuracy: r.accuracy, duration: r.duration,
    position: r.position, fieldSize: r.fieldSize, won: r.won, quit: r.quit, words: r.wordsTyped,
  })
  p.history = p.history.slice(0, 100)

  // XP: effort + speed + accuracy + placing.
  let gained = 0
  if (countable) {
    gained += Math.round(r.wordsTyped * 2 + r.netWpm * 0.8 + Math.max(0, r.accuracy - 80) * 1.5)
    if (isRace && !r.quit) gained += [0, 120, 70, 40, 20, 10, 5][r.position] ?? 5
  }
  if (extra.cupWon) p.cupsWon++
  if (extra.challengeLevel) p.challengeBest = Math.max(p.challengeBest, extra.challengeLevel)

  // Achievements
  const unlocked = []
  const give = (id) => {
    if (!p.achievements[id]) {
      p.achievements[id] = new Date().toISOString()
      const a = ACHIEVEMENTS.find((x) => x.id === id)
      unlocked.push(a)
      gained += a.xp
    }
  }
  if (isRace && r.finished) give('first')
  if (countable && r.duration >= 5 && r.netWpm >= 60) give('speed60')
  if (countable && r.duration >= 5 && r.netWpm >= 100) give('speed100')
  if (r.keys >= 100 && r.accuracy >= 98) give('acc98')
  if (r.keys >= 100 && r.accuracy >= 100) give('acc100')
  if (r.won) give('firstwin')
  if (isRace && r.finished) {
    const strong = r.standings.filter((x) => x.profile === 'expert' || x.profile === 'legend')
    const me = r.standings.find((x) => x.isPlayer)
    if (strong.length && strong.every((x) => x.position > me.position)) give('slayer')
  }
  if (t.wins >= 10) give('champ10')
  if (r.longestStreak >= 150) give('streak')
  if (p.cupsWon >= 1) give('cup')
  if (p.challengeBest >= 3) give('ladder')
  if (p.challengeBest >= 5) give('legend')
  if (t.words >= 5000) give('marathon')

  const before = levelInfo(p.xp).level
  p.xp += gained
  const after = levelInfo(p.xp).level
  save(p)
  return { profile: p, gained, unlocked, levelUp: after > before ? after : null }
}

export function derived(p) {
  const t = p.totals
  return {
    winRate: t.races ? (t.wins / t.races) * 100 : 0,
    avgWpm: t.sessions ? t.wpmSum / t.sessions : 0,
    avgAcc: t.sessions ? t.accSum / t.sessions : 0,
  }
}
