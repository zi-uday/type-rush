import { useEffect, useState, useCallback, lazy, Suspense } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Home, Setup } from './components/Menu.jsx'
import RaceScreen from './components/RaceScreen.jsx'
// Charts (Recharts) load only when a results or profile screen is opened.
const Results = lazy(() => import('./components/Results.jsx'))
const Profile = lazy(() => import('./components/Profile.jsx'))
import { Modal, Screen } from './components/ui.jsx'
import { IconSound, IconMute, IconShare, IconLink, IconUser, IconSettings, IconFlag } from './components/Icons.jsx'
import * as store from './engine/storage.js'
import { audio } from './engine/audio.js'
import { DIFFICULTIES, CHALLENGE_LEVELS, makeBots } from './engine/ai.js'

const CUP_POINTS = [10, 7, 5, 3, 2, 1]
const CUP_ROUNDS = 4

// The public URL to share. On the hosted site this is simply the current
// origin; inside Colab/iframes (about:srcdoc) fall back to the build-time URL.
const SITE_URL = (() => {
  try {
    if (/^https?:$/.test(window.location.protocol) && !/localhost|127\.0\.0\.1/.test(window.location.hostname)) return window.location.origin + '/'
  } catch { /* ignore */ }
  return import.meta.env.VITE_SITE_URL || 'https://type-rush.vercel.app/'
})()

export default function App() {
  const [profile, setProfile] = useState(() => store.load())
  const [cfg, setCfg] = useState(() => {
    const s = profile.settings
    return { mode: s.lastMode || 'quick', difficulty: s.difficulty || 'normal', track: s.track || 'night', length: s.length || 'medium', timeLimit: s.timeLimit || 60 }
  })
  const [screen, setScreen] = useState('home')
  const [run, setRun] = useState(null)
  const [result, setResult] = useState(null)
  const [rec, setRec] = useState(null)
  const [cup, setCup] = useState(null)
  const [chal, setChal] = useState(null)
  const [modal, setModal] = useState(null) // 'settings' | 'share'
  const [toast, setToast] = useState(null)

  useEffect(() => { audio.apply(profile.settings) }, [profile.settings])
  useEffect(() => {
    const unlock = () => audio.init()
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
  }, [])
  useEffect(() => { window.scrollTo({ top: 0 }) }, [screen])

  const updateProfile = useCallback((p) => {
    setProfile(p)
    store.save(p)
  }, [])
  const setSettings = (s) => updateProfile({ ...profile, settings: { ...profile.settings, ...s } })
  const paint = store.PAINTS.find((p) => p.id === profile.paint)?.color ?? store.PAINTS[0].color
  const flash = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(null), 1800)
  }

  const launch = (c, bots, header, cupState, chalState) => {
    audio.init()
    import('./components/Results.jsx') // warm the results chunk while racing
    setRun({ cfg: c, bots, header, key: Date.now() })
    setCup(cupState)
    setChal(chalState)
    setScreen('race')
  }

  const start = (c = cfg) => {
    setSettings({ lastMode: c.mode, difficulty: c.difficulty, track: c.track, length: c.length, timeLimit: c.timeLimit })
    if (c.mode === 'championship') {
      const bots = makeBots(DIFFICULTIES[c.difficulty].bots)
      const points = { player: 0 }
      bots.forEach((b) => (points[b.id] = 0))
      launch(c, bots, `Championship · Race 1 of ${CUP_ROUNDS}`, { round: 1, rounds: CUP_ROUNDS, bots, points, over: false }, null)
    } else if (c.mode === 'challenge') {
      launch(c, makeBots(CHALLENGE_LEVELS[0]), `Challenge · Level 1 of ${CHALLENGE_LEVELS.length}`, null, { level: 0 })
    } else {
      launch(c, makeBots(DIFFICULTIES[c.difficulty].bots), null, null, null)
    }
  }

  const onDone = (r) => {
    const extra = {}
    let cupView = null
    if (cup) {
      const pts = { ...cup.points }
      const last = {}
      r.standings.forEach((s) => {
        const add = s.isPlayer && r.quit ? 0 : CUP_POINTS[s.position - 1] ?? 0
        pts[s.id] = (pts[s.id] || 0) + add
        last[s.id] = add
      })
      const names = { player: profile.name }
      cup.bots.forEach((b) => (names[b.id] = b.name))
      const table = Object.keys(pts).map((id) => ({ id, name: names[id], points: pts[id], last: last[id] ?? 0 })).sort((a, b) => b.points - a.points || (a.id === 'player' ? -1 : 1))
      cupView = { ...cup, points: pts, over: cup.round >= cup.rounds, table }
      setCup(cupView)
      if (cupView.over && table[0].id === 'player') extra.cupWon = true
    }
    if (chal && r.won) extra.challengeLevel = chal.level + 1
    const res = store.recordResult(profile, r, extra)
    setProfile(res.profile)
    if (res.unlocked.length) setTimeout(() => audio.unlock(), 500)
    setRec(res)
    setResult({ r, cupView })
    setScreen('results')
  }

  const toHome = () => {
    setCup(null)
    setChal(null)
    setScreen('home')
  }

  // Primary results action depends on mode.
  let primary = null
  if (screen === 'results' && result) {
    const r = result.r
    if (cup && !cup.over) primary = { label: `Next race (${cup.round + 1} of ${cup.rounds})`, fn: () => launch(run.cfg, cup.bots, `Championship · Race ${cup.round + 1} of ${cup.rounds}`, { ...cup, round: cup.round + 1 }, null) }
    else if (cup) primary = { label: 'New championship', fn: () => start(run.cfg) }
    else if (chal && r.won && chal.level + 1 < CHALLENGE_LEVELS.length) {
      const L = chal.level + 1
      primary = { label: `Next level (${L + 1})`, fn: () => launch(run.cfg, makeBots(CHALLENGE_LEVELS[L]), `Challenge · Level ${L + 1} of ${CHALLENGE_LEVELS.length}`, null, { level: L }) }
    } else if (chal && !r.won) primary = { label: `Retry level ${chal.level + 1}`, fn: () => launch(run.cfg, makeBots(CHALLENGE_LEVELS[chal.level]), `Challenge · Level ${chal.level + 1} of ${CHALLENGE_LEVELS.length}`, null, chal) }
    else primary = { label: 'Race again', fn: () => start(run.cfg) }
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(SITE_URL)
      flash('Link copied')
    } catch {
      flash('Copy failed. Select the link and copy it.')
    }
  }
  const shareGame = async () => {
    const best = profile.records.bestWpm ? ` My best is ${Math.round(profile.records.bestWpm)} WPM. Can you beat it?` : ''
    const data = { title: 'TYPE RUSH', text: `Race me in TYPE RUSH, the typing racing game.${best}`, url: SITE_URL }
    if (navigator.share) {
      try {
        await navigator.share(data)
        return
      } catch (e) {
        if (e?.name === 'AbortError') return
      }
    }
    copyLink()
  }

  const s = profile.settings
  const racing = screen === 'race'
  return (
    <div className="wrap">
      <header className="topbar">
        <button className="logo" onClick={() => !racing && toHome()} aria-label="TYPE RUSH home">
          <IconFlag /> TYPE<span>RUSH</span>
        </button>
        <nav className="nav">
          {!racing && (
            <>
              <button className="navbtn" aria-label="Share" onClick={() => setModal('share')}><IconShare /><span className="lbl-hide">Share</span></button>
              <button className="navbtn" aria-label="Profile" onClick={() => setScreen('profile')}><IconUser /><span className="lbl-hide">Profile</span></button>
            </>
          )}
          <button className="navbtn icon" onClick={() => setSettings({ sound: !s.sound })} aria-label={s.sound ? 'Mute sound' : 'Turn sound on'} title={s.sound ? 'Mute' : 'Sound on'}>
            {s.sound ? <IconSound /> : <IconMute />}
          </button>
          {!racing && (
            <button className="navbtn icon" onClick={() => setModal('settings')} aria-label="Sound settings" title="Sound settings"><IconSettings /></button>
          )}
        </nav>
      </header>

      <Suspense fallback={<div style={{ minHeight: '60vh' }} />}>
      <AnimatePresence mode="wait">
        {screen === 'home' && (
          <Screen k="home">
            <Home profile={profile} paint={paint} track={cfg.track} onPlay={() => setScreen('setup')} onMode={(m) => { setCfg({ ...cfg, mode: m }); setScreen('setup') }} />
          </Screen>
        )}
        {screen === 'setup' && (
          <Screen k="setup">
            <Setup cfg={cfg} setCfg={setCfg} profile={profile} onStart={() => start(cfg)} onBack={toHome} />
          </Screen>
        )}
        {screen === 'race' && run && (
          <Screen k={'race' + run.key}>
            <RaceScreen key={run.key} config={run.cfg} bots={run.bots} paint={paint} playerName={profile.name} header={run.header} onDone={onDone} onExit={toHome} />
          </Screen>
        )}
        {screen === 'results' && result && (
          <Screen k={'res' + result.r.id}>
            <Results r={result.r} paint={paint} rec={rec} cup={result.cupView} chal={chal} primary={primary} onMenu={toHome} />
          </Screen>
        )}
        {screen === 'profile' && (
          <Screen k="profile">
            <Profile profile={profile} onChange={updateProfile} onReset={() => setProfile(store.reset())} onBack={toHome} />
          </Screen>
        )}
      </AnimatePresence>
      </Suspense>

      <Modal open={modal === 'settings'} onClose={() => setModal(null)} title="Sound">
        <label className="field"><span>Sound effects</span><input type="checkbox" checked={s.sound} onChange={(e) => setSettings({ sound: e.target.checked })} /></label>
        <label className="field col"><span className="small muted">Effects volume</span><input type="range" min="0" max="1" step="0.05" value={s.sfxVol} onChange={(e) => setSettings({ sfxVol: +e.target.value })} /></label>
        <label className="field"><span>Background music</span><input type="checkbox" checked={s.music} onChange={(e) => { audio.init(); setSettings({ music: e.target.checked }) }} /></label>
        <label className="field col"><span className="small muted">Music volume</span><input type="range" min="0" max="1" step="0.05" value={s.musicVol} onChange={(e) => setSettings({ musicVol: +e.target.value })} /></label>
      </Modal>

      <Modal open={modal === 'share'} onClose={() => setModal(null)} title="Share TYPE RUSH">
        <p className="muted small">Anyone with this link can play in their browser. No install or sign-up needed.</p>
        <input className="textin" readOnly value={SITE_URL} onFocus={(e) => e.target.select()} aria-label="Game link" style={{ marginTop: 14 }} />
        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn" onClick={copyLink}><IconLink />Copy game link</button>
          <button className="btn primary" onClick={shareGame}><IconShare />Share game</button>
        </div>
      </Modal>

      <AnimatePresence>
        {toast && (
          <motion.div className="toast" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="status">{toast}</motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
