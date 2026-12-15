import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { TypingSession, liveStats } from '../engine/typing.js'
import { Race, METERS_PER_CHAR } from '../engine/race.js'
import { makePassage, RACE_LENGTHS } from '../engine/texts.js'
import { analyze } from '../engine/analytics.js'
import { audio } from '../engine/audio.js'
import { TrackRenderer } from '../render/track.js'
import { MODE_LABEL, ordinal } from './ui.jsx'
import './race.css'

const clock = (s) => {
  const m = Math.floor(s / 60)
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`
}

export default function RaceScreen({ config, bots, paint, playerName, header, onDone, onExit }) {
  const endless = config.mode === 'practice' || config.mode === 'timetrial'
  const practice = config.mode === 'practice'

  // One race object per mount (the parent remounts with a new key per race).
  const { session, race } = useMemo(() => {
    const text = endless ? '' : makePassage(RACE_LENGTHS[config.length]?.chars ?? 200)
    const session = new TypingSession({ text, endless })
    const race = new Race({ session, bots: endless ? [] : bots, text, endless, seed: Math.floor(Math.random() * 1e9) })
    return { session, race }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const trackLen = endless ? null : session.totalChars * METERS_PER_CHAR

  const [phase, setPhase] = useState(practice ? 'live' : 'countdown')
  const [count, setCount] = useState(3)
  const [, setTick] = useState(0)
  const [focused, setFocused] = useState(true)
  const inputRef = useRef(null)
  const canvasRef = useRef(null)
  const textRef = useRef(null)
  const boxRef = useRef(null)
  const doneRef = useRef(false)
  const phaseRef = useRef(phase)
  phaseRef.current = phase
  const rerender = useCallback(() => setTick((t) => t + 1), [])

  const finalize = useCallback(
    (quit = false) => {
      if (doneRef.current) return
      doneRef.current = true
      audio.engineStop()
      const now = performance.now()
      let dur
      if (config.mode === 'timetrial') dur = quit ? (now - (session.startedAt ?? now)) / 1000 : config.timeLimit
      else if (practice) dur = session.lastKeyAt != null ? session.lastKeyAt / 1000 : 0
      else dur = quit || session.lastKeyAt == null ? (now - (race.goAt ?? now)) / 1000 : session.lastKeyAt / 1000
      if (session.keystrokes === 0) return onExit()
      session.finished = true
      onDone(analyze({ session, race, config, durationSec: dur, quit, playerName }))
    },
    [config, practice, race, session, onDone, onExit, playerName],
  )

  // countdown
  useEffect(() => {
    audio.init()
    inputRef.current?.focus()
    if (practice) return
    let n = 3
    audio.beep(false)
    const id = setInterval(() => {
      n--
      setCount(n)
      if (n > 0) return audio.beep(false)
      clearInterval(id)
      audio.beep(true)
      const now = performance.now()
      race.start(now)
      session.start(now)
      audio.engineStart()
      setPhase('live')
      inputRef.current?.focus()
    }, 1000)
    return () => clearInterval(id)
  }, [practice, race, session])

  // game loop
  useEffect(() => {
    const cv = canvasRef.current
    const ctx = cv.getContext('2d')
    const renderer = new TrackRenderer(config.track)
    let raf, last = performance.now(), lastHud = 0, finishAt = null
    const burstDone = new Set()

    const loop = (now) => {
      const dt = Math.max(0, (now - last) / 1000)
      last = now
      race.update(now, dt)
      const pb = race.player.body
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const w = cv.clientWidth
      const lanes = endless ? 2 : race.ai.length + 1
      const { h } = renderer.layout(w, lanes)
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr)
        cv.height = Math.round(h * dpr)
        cv.style.height = h + 'px'
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const places = {}
      if (!endless) race.standings().forEach((r, i) => (places[r.id] = i + 1))
      const racers = endless
        ? [{ id: 'player', pos: pb.x, speed: Math.min(1, pb.v / 60), color: paint, label: 'YOU', isPlayer: true, penalty: now < pb.penaltyUntil }]
        : [
            { id: 'player', pos: pb.x * trackLen, speed: pb.boost, color: paint, label: 'YOU', place: places.player, isPlayer: true, penalty: now < pb.penaltyUntil, done: session.finished },
            ...race.ai.map((a, i) => ({ id: a.spec.id, pos: race.aiBodies[i].x * trackLen, speed: race.aiBodies[i].boost, color: a.spec.color, number: a.spec.number, label: a.spec.name, place: places[a.spec.id], done: a.finished })),
          ]
      const out = renderer.draw(ctx, { w, dt: Math.min(dt, 0.05), time: now / 1000, dpr, length: trackLen, racers })
      if (!endless) {
        racers.forEach((r, i) => {
          if (r.done && r.pos >= trackLen - 0.5 && !burstDone.has(r.id) && (r.isPlayer || race.order[0] === r.id)) {
            burstDone.add(r.id)
            renderer.burst(out.X(trackLen), out.roadTop + i * out.laneH + out.laneH / 2, r.isPlayer ? ['#ff6b1a', '#ffffff', '#ffb37a'] : ['#ffffff', '#c9ced6'])
          }
        })
      }
      audio.engineSet(endless ? Math.min(1, pb.v / 80) : pb.boost)

      if (!doneRef.current && phaseRef.current !== 'countdown') {
        if (config.mode === 'timetrial' && session.startedAt != null && (now - session.startedAt) / 1000 >= config.timeLimit) {
          session.finished = true
          return finalize(false)
        }
        if (!endless && session.finished && finishAt == null) {
          finishAt = now
          setPhase('finishing')
          race.order[0] === 'player' ? audio.win() : audio.lose()
        }
        if (finishAt != null && now - finishAt > 2300) return finalize(false)
      }
      if (now - lastHud > 100) {
        lastHud = now
        rerender()
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      audio.engineStop()
    }
  }, [config, endless, finalize, paint, race, rerender, session, trackLen])

  // keyboard: Esc quits, any printable key refocuses the input
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        session.keystrokes === 0 ? onExit() : finalize(!practice)
        return
      }
      if (document.activeElement !== inputRef.current && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) inputRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [finalize, onExit, practice, session])

  // keep the current word visible
  useEffect(() => {
    const box = textRef.current
    const el = box?.querySelector('.w.cur')
    if (!el) return
    const top = el.offsetTop
    if (top > box.scrollTop + box.clientHeight - el.offsetHeight || top < box.scrollTop) box.scrollTo({ top: Math.max(0, top - el.offsetHeight * 0.1), behavior: 'smooth' })
  }, [session.wordIndex])

  const onChange = (e) => {
    if (e.nativeEvent?.isComposing) return
    const now = performance.now()
    if (phaseRef.current === 'countdown' || doneRef.current || session.finished) {
      e.target.value = session.input
      return
    }
    if (practice && session.startedAt == null) {
      session.start(now)
      race.start(now)
      audio.engineStart()
    }
    if (e.target.value.length > session.target.length + 10 && e.target.value.length > session.input.length) {
      e.target.value = session.input
      return
    }
    const res = session.handleInput(e.target.value, now)
    if (res.added) audio.click(res.errors === 0)
    if (res.errors) {
      race.markPlayerError(now)
      const el = boxRef.current
      if (el) {
        el.classList.remove('shake')
        void el.offsetWidth
        el.classList.add('shake')
      }
    }
    rerender()
  }

  // ---- derived view state ----
  const st = liveStats(session, performance.now())
  const remaining = config.mode === 'timetrial' ? Math.max(0, config.timeLimit - st.elapsed) : null
  const standings = endless ? [] : race.standings()
  const myPlace = standings.findIndex((r) => r.id === 'player') + 1
  const cp = session.correctPrefix
  const word = session.currentWord
  const firstShown = endless ? Math.max(0, session.wordIndex - 8) : 0
  const lastShown = endless ? session.wordIndex + 30 : session.words.length

  const curWord = () => {
    const out = []
    const n = Math.max(word.length, session.input.length)
    for (let i = 0; i < n; i++) {
      const typed = session.input[i]
      const exp = word[i]
      let cls = typed === undefined ? 'c' : i < cp ? 'c ok' : 'c bad'
      if (exp === undefined) cls = 'c bad extra'
      out.push(
        <span key={i} className={cls}>
          {i === session.input.length && <i className="caret" />}
          {exp ?? (typed === ' ' ? ' ' : typed)}
        </span>,
      )
    }
    return out
  }

  const dist = `${Math.round(race.player.body.x)} m`

  return (
    <div className="race">
      <div className="hud">
        <div className="hud-l">
          <span className="hud-mode">{header || MODE_LABEL[config.mode]}</span>
          {!endless && (
            <span className="hud-pos num">
              <b>P{myPlace || '–'}</b><span>/{race.ai.length + 1}</span>
            </span>
          )}
        </div>
        <div className="hud-c">
          {endless ? (
            <span className="hud-dist num">{practice && session.startedAt == null ? 'Start typing to begin' : dist}</span>
          ) : (
            <div className="mini" aria-label={`Race progress ${Math.round(session.progress * 100)}%`}>
              <div className="mini-track" />
              {race.ai.map((a) => (
                <span key={a.spec.id} className="mini-dot" style={{ left: `${a.progress * 100}%`, background: a.spec.color }} title={a.spec.name} />
              ))}
              <span className="mini-dot me" style={{ left: `${session.progress * 100}%` }} title="You" />
              <span className="mini-flag" />
            </div>
          )}
        </div>
        <div className="hud-r">
          <span className={'hud-time num' + (remaining != null && remaining < 10 ? ' low' : '')}>{remaining != null ? clock(remaining) : clock(st.elapsed)}</span>
          {practice ? (
            <button className="btn primary sm" onClick={() => finalize(false)} disabled={session.keystrokes === 0}>Finish</button>
          ) : (
            <button className="btn ghost sm" onClick={() => (session.keystrokes === 0 ? onExit() : finalize(true))}>Quit</button>
          )}
        </div>
      </div>

      <div className="stage">
        <canvas ref={canvasRef} className="track" aria-label="Race track" />
        <AnimatePresence>
          {phase === 'countdown' && (
            <motion.div key={count} className="count" initial={{ scale: 1.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.85, opacity: 0 }} transition={{ duration: 0.3, ease: 'easeOut' }}>
              {count > 0 ? count : 'GO'}
            </motion.div>
          )}
          {phase === 'finishing' && (
            <motion.div className={'finish' + (race.order[0] === 'player' ? ' win' : '')} initial={{ y: -12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.35 }}>
              <span>{race.order[0] === 'player' ? 'Victory' : 'Finished'}</span>
              <b>{ordinal(race.order.indexOf('player') + 1)}</b>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="typer" ref={boxRef}>
        <div className="passage" ref={textRef}>
          {session.words.slice(firstShown, lastShown).map((w, j) => {
            const i = j + firstShown
            if (i < session.wordIndex) return <span key={i} className="w done">{w} </span>
            if (i === session.wordIndex)
              return (
                <span key={i} className={'w cur' + (session.hasError ? ' err' : '')}>
                  {curWord()}
                  {session.input.length <= word.length && <span className="c sp">{session.input.length === word.length && <i className="caret" />}{' '}</span>}
                </span>
              )
            return <span key={i} className="w">{w} </span>
          })}
        </div>
        <div className="inrow">
          <input
            ref={inputRef}
            className={'typein' + (session.hasError ? ' err' : '')}
            value={session.input}
            onChange={onChange}
            onPaste={(e) => e.preventDefault()}
            onDrop={(e) => e.preventDefault()}
            onBlur={() => setFocused(false)}
            onFocus={() => setFocused(true)}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="next"
            aria-label="Type the highlighted word"
            placeholder={phase === 'countdown' ? 'Get ready…' : practice && session.startedAt == null ? 'Type the first word' : ''}
          />
          <div className="live">
            <div><b className="num">{Math.round(st.live)}</b><span>WPM</span></div>
            <div><b className="num">{st.keys ? Math.round(st.acc) : 100}%</b><span>ACC</span></div>
          </div>
        </div>
        {!endless && <div className="bar prog"><span style={{ width: `${session.progress * 100}%` }} /></div>}
        {!focused && !doneRef.current && (
          <button className="refocus" onClick={() => inputRef.current?.focus()}>Click or press any key to keep typing</button>
        )}
      </div>
      <p className="hint small muted">Type the highlighted word, then space. Fix red letters with Backspace. Esc to {practice ? 'finish' : 'quit'}.</p>
    </div>
  )
}
