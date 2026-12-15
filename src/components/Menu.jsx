import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { TrackRenderer, TRACKS } from '../render/track.js'
import { DIFFICULTIES, PROFILES, CHALLENGE_LEVELS, BOT_PAINTS } from '../engine/ai.js'
import { RACE_LENGTHS } from '../engine/texts.js'
import { IconArrow } from './Icons.jsx'
import './menu.css'

// Cinematic attract mode: four cars dicing down a long floodlit straight.
function HeroTrack({ track, paint }) {
  const ref = useRef(null)
  useEffect(() => {
    const cv = ref.current
    const ctx = cv.getContext('2d')
    const r = new TrackRenderer(track)
    const L = 1e7
    const cars = [
      { id: 'p', color: paint, label: 'YOU', isPlayer: true, v: 34, ph: 0 },
      { id: 'a', color: BOT_PAINTS[0], number: 7, label: 'NOVA', v: 33, ph: 1.7 },
      { id: 'b', color: BOT_PAINTS[2], number: 22, label: 'VIPER', v: 34.5, ph: 3.1 },
      { id: 'c', color: BOT_PAINTS[1], number: 41, label: 'FLUX', v: 32.5, ph: 4.4 },
    ].map((c, i) => ({ ...c, pos: 60 - i * 6 }))
    let raf, last = performance.now()
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const w = cv.clientWidth
      const { h } = r.layout(w, cars.length)
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.height = h + 'px' }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const t = now / 1000
      cars.forEach((c) => (c.pos += (c.v + 2.2 * Math.sin(t * 0.5 + c.ph)) * dt))
      const order = [...cars].sort((a, b) => b.pos - a.pos)
      r.draw(ctx, { w, dt, time: t, dpr, length: L, racers: cars.map((c) => ({ ...c, speed: 0.7, place: order.indexOf(c) + 1 })) })
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [track, paint])
  return <canvas ref={ref} className="hero-canvas" aria-hidden="true" />
}

export function Home({ profile, paint, track, onPlay, onMode }) {
  return (
    <div className="home">
      <section className="hero">
        <div className="hero-copy">
          <motion.h1 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
            Your Speed. Your Focus. <span>Your Race.</span>
          </motion.h1>
          <p className="lede">A keyboard racing game. Every correct keystroke pushes your car forward, so out-type the AI to reach the line first.</p>
          <div className="cta">
            <button className="btn primary lg" onClick={onPlay}>PLAY NOW</button>
            <div className="pb">
              <div><b className="num">{profile.records.bestWpm ? Math.round(profile.records.bestWpm) : '–'}</b><span>Best WPM</span></div>
              <div><b className="num">{profile.totals.races}</b><span>Races</span></div>
            </div>
          </div>
        </div>
        <div className="hero-visual">
          <HeroTrack track={track} paint={paint} />
        </div>
      </section>
      <nav className="quickmodes" aria-label="Game modes">
        {[
          ['quick', 'Quick Race'],
          ['practice', 'Practice'],
          ['timetrial', 'Time Trial'],
          ['championship', 'Championship'],
          ['challenge', 'Challenge'],
        ].map(([id, name]) => (
          <button key={id} onClick={() => onMode(id)}>{name}<IconArrow /></button>
        ))}
      </nav>
    </div>
  )
}

const MODES = [
  { id: 'quick', name: 'Quick Race', desc: 'One race against AI rivals.' },
  { id: 'practice', name: 'Practice', desc: 'No rivals, no clock. Finish when you like.' },
  { id: 'timetrial', name: 'Time Trial', desc: 'Type as far as you can before time runs out.' },
  { id: 'championship', name: 'Championship', desc: 'Four races. Points for every finish.' },
  { id: 'challenge', name: 'Challenge', desc: 'Five levels of faster rivals. Win to climb.' },
]

export function Setup({ cfg, setCfg, profile, onStart, onBack }) {
  const set = (k, v) => setCfg({ ...cfg, [k]: v })
  const racing = cfg.mode === 'quick' || cfg.mode === 'championship'
  return (
    <div className="setup">
      <div className="setup-head">
        <h2>Race setup</h2>
        <p className="muted">Pick a mode. Only the settings it needs are shown.</p>
      </div>
      <div className="setup-grid">
        <div className="modes" role="radiogroup" aria-label="Game mode">
          {MODES.map((m) => (
            <button key={m.id} role="radio" aria-checked={cfg.mode === m.id} className={'mode' + (cfg.mode === m.id ? ' on' : '')} onClick={() => set('mode', m.id)}>
              <b>{m.name}</b>
              <span>{m.desc}</span>
            </button>
          ))}
        </div>
        <div className="opts">
          {racing && (
            <div className="opt">
              <div className="label">AI difficulty</div>
              <div className="seg">
                {Object.entries(DIFFICULTIES).map(([k, v]) => (
                  <button key={k} className={cfg.difficulty === k ? 'on' : ''} onClick={() => set('difficulty', k)}>{v.label}</button>
                ))}
              </div>
              <p className="small muted note">Rivals: {DIFFICULTIES[cfg.difficulty].bots.map((b) => `${PROFILES[b].label} (${PROFILES[b].min}–${PROFILES[b].max} WPM)`).join(', ')}</p>
            </div>
          )}
          {cfg.mode === 'timetrial' && (
            <div className="opt">
              <div className="label">Duration</div>
              <div className="seg">
                {[30, 60, 120].map((s) => (
                  <button key={s} className={cfg.timeLimit === s ? 'on' : ''} onClick={() => set('timeLimit', s)}>{s} seconds</button>
                ))}
              </div>
              {profile.records.bestTrial[cfg.timeLimit] ? <p className="small muted note">Your best: {profile.records.bestTrial[cfg.timeLimit].toFixed(1)} WPM</p> : null}
            </div>
          )}
          {cfg.mode === 'challenge' && (
            <div className="opt">
              <div className="label">Ladder</div>
              <ol className="ladder">
                {CHALLENGE_LEVELS.map((l, i) => (
                  <li key={i} className={i < profile.challengeBest ? 'done' : ''}>
                    <span>Level {i + 1}</span>
                    <span className="muted">{[...new Set(l.map((b) => PROFILES[b].label))].join(' + ')}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {(racing || cfg.mode === 'challenge') && (
            <div className="opt">
              <div className="label">Race length</div>
              <div className="seg">
                {Object.entries(RACE_LENGTHS).map(([k, v]) => (
                  <button key={k} className={cfg.length === k ? 'on' : ''} onClick={() => set('length', k)}>{v.label}</button>
                ))}
              </div>
            </div>
          )}
          <div className="opt">
            <div className="label">Track</div>
            <div className="tracks">
              {Object.entries(TRACKS).map(([k, t]) => (
                <button key={k} className={'tk' + (cfg.track === k ? ' on' : '')} onClick={() => set('track', k)}>
                  <i style={{ background: `linear-gradient(180deg, ${t.verge} 0 28%, ${t.kerb[0]} 28% 34%, ${t.asphalt} 34% 66%, ${t.kerb[1]} 66% 72%, ${t.verge} 72%)` }} />
                  <b>{t.name}</b>
                  <span className="muted">{t.blurb}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="setup-actions">
            <button className="btn ghost" onClick={onBack}>Back</button>
            <button className="btn primary lg" onClick={onStart}>{cfg.mode === 'practice' ? 'Start practice' : cfg.mode === 'timetrial' ? 'Start trial' : 'Start race'}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
