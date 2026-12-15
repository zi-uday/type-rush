import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, BarChart, Bar, Cell, LabelList } from 'recharts'
import { MODE_LABEL, fmtTime, ordinal } from './ui.jsx'
import { profileLabel } from '../engine/analytics.js'
import { IconChevron } from './Icons.jsx'
import './results.css'

const ACCENT = '#ff6b1a'
const AX = { stroke: 'transparent', tick: { fill: '#7d8492', fontSize: 12 }, tickLine: false }
const GRID = <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
const TIP = {
  contentStyle: { background: '#191d23', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8, color: '#f2f4f7', fontSize: 13 },
  labelStyle: { color: '#7d8492' },
  cursor: { stroke: 'rgba(255,255,255,0.15)' },
}

function Chart({ title, note, children, legend }) {
  return (
    <figure className="chart">
      <figcaption>
        <h3>{title}</h3>
        {note && <p className="small muted">{note}</p>}
      </figcaption>
      {legend && (
        <div className="legend">
          {legend.map((l) => (
            <span key={l.name}><i style={{ background: l.color, height: l.thick ? 3 : 2 }} />{l.name}</span>
          ))}
        </div>
      )}
      <ResponsiveContainer width="100%" height={240}>{children}</ResponsiveContainer>
    </figure>
  )
}

export default function Results({ r, paint, rec, cup, chal, primary, onMenu }) {
  const [open, setOpen] = useState(false)
  const isRace = r.standings.length > 0
  const player = paint || ACCENT
  const headline = r.mode === 'practice' ? 'Practice complete' : r.mode === 'timetrial' ? `${r.timeLimit}-second trial complete` : r.quit ? 'Race abandoned' : r.won ? 'Victory' : `You finished ${ordinal(r.position)}`
  const big = isRace ? (r.quit ? 'DNF' : ordinal(r.position)) : Math.round(r.netWpm)
  const cmp = isRace ? r.standings.map((s) => ({ name: s.isPlayer ? 'You' : s.name, wpm: s.wpm, color: s.isPlayer ? player : s.color })) : []
  const legendWpm = [{ name: 'You', color: player, thick: true }, ...r.bots.map((b) => ({ name: b.name, color: b.color }))]

  const metrics = [
    ['Net WPM', r.netWpm.toFixed(1)],
    ['Raw WPM', r.rawWpm.toFixed(1)],
    ['CPM', r.cpm],
    ['Average WPM', r.avgWpm.toFixed(1)],
    ['Peak WPM (5 s)', r.peakWpm.toFixed(1)],
    ['Consistency', `${r.consistency}/100`],
    ['Correct characters', r.correct],
    ['Incorrect characters', r.incorrect],
    ['Total keystrokes', r.keys],
    ['Error rate', `${r.errorRate.toFixed(1)}%`],
    ['Backspaces', r.backspaces],
    ['Longest streak', r.longestStreak],
    ['Words typed', r.wordsTyped],
    ['Reaction time', r.reactionMs == null ? '–' : `${r.reactionMs} ms`],
    ['Speed stability', r.speedStability == null ? '–' : `${r.speedStability}/100`],
    ['Final stretch', r.pressure ? `${r.pressure.late} vs ${r.pressure.early} WPM` : '–'],
  ]
  if (isRace) metrics.push(['Distance', `${(r.distance / 1000).toFixed(2)} km`], ['Average speed', `${r.avgSpeed} km/h`], [r.won ? 'Winning margin' : 'Gap to winner', r.margin == null ? '–' : `${r.margin.toFixed(2)} s`], ['Accuracy consistency', r.accuracyConsistency == null ? '–' : `${r.accuracyConsistency}/100`])

  return (
    <div className="results">
      <motion.section className={'summary' + (r.won ? ' won' : '')} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
        <div className="sum-left">
          <div className="eyebrow">
            {MODE_LABEL[r.mode]}
            {isRace && r.difficulty && !chal ? ` · ${r.difficulty[0].toUpperCase() + r.difficulty.slice(1)}` : ''}
            {cup ? ` · Race ${cup.round} of ${cup.rounds}` : ''}
            {chal ? ` · Level ${chal.level + 1}` : ''}
          </div>
          <div className="big">{big}{!isRace && <small>WPM</small>}</div>
          <h2>{headline}</h2>
        </div>
        <dl className="keys">
          <div><dt>WPM</dt><dd className="num">{r.netWpm.toFixed(1)}</dd></div>
          <div><dt>Accuracy</dt><dd className="num">{r.accuracy.toFixed(1)}%</dd></div>
          <div><dt>Duration</dt><dd className="num">{fmtTime(r.duration)}</dd></div>
        </dl>
      </motion.section>

      <section className="coachline">
        <p>{r.summary}</p>
        <ul>{r.suggestions.slice(0, 2).map((s) => <li key={s}>{s}</li>)}</ul>
        {(rec?.gained > 0 || rec?.unlocked?.length > 0) && (
          <div className="rewards">
            {rec.gained > 0 && <span>+{rec.gained} XP</span>}
            {rec.levelUp && <span>Level {rec.levelUp} reached</span>}
            {rec.unlocked.map((a) => <span key={a.id} className="ach">Achievement · {a.name}</span>)}
          </div>
        )}
      </section>

      <div className="actions">
        <button className="btn primary" onClick={primary.fn}>{primary.label}</button>
        <button className="btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? 'Hide details' : 'View details'}<IconChevron open={open} /></button>
        <button className="btn ghost" onClick={onMenu}>Main menu</button>
      </div>

      {cup && (
        <section className="block">
          <h3>Championship standings{cup.over ? ' · final' : ''}</h3>
          {cup.over && <p className="small muted">{cup.table[0].id === 'player' ? 'You won the championship.' : `${cup.table[0].name} won the championship.`}</p>}
          <div className="scroll">
            <table>
              <thead><tr><th>Pos</th><th>Driver</th><th>This race</th><th>Points</th></tr></thead>
              <tbody>
                {cup.table.map((t, i) => (
                  <tr key={t.id} className={t.id === 'player' ? 'me' : ''}><td>{i + 1}</td><td>{t.name}</td><td>+{t.last}</td><td><b>{t.points}</b></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {isRace && (
        <section className="block">
          <h3>Race result</h3>
          <div className="scroll">
            <table>
              <thead><tr><th>Pos</th><th>Driver</th><th>Class</th><th>Time</th><th>WPM</th><th>Acc.</th></tr></thead>
              <tbody>
                {r.standings.map((s) => (
                  <tr key={s.id} className={s.isPlayer ? 'me' : ''}>
                    <td>{s.position}</td>
                    <td><span className="dot" style={{ background: s.isPlayer ? player : s.color }} />{s.name}</td>
                    <td className="muted">{profileLabel(s.profile)}</td>
                    <td>{fmtTime(s.time)}{s.simulated ? <span className="muted" title="Still racing when you finished; run to the line by the same simulation"> *</span> : ''}</td>
                    <td>{s.wpm.toFixed(1)}</td>
                    <td>{s.acc.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {r.standings.some((s) => s.simulated) && <p className="small muted foot">* Still on track when you finished; their run was completed by the same simulation.</p>}
        </section>
      )}

      <AnimatePresence initial={false}>
        {open && (
          <motion.div className="details" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }}>
            <section className="block">
              <h3>Typing analytics</h3>
              <dl className="metrics">
                {metrics.map(([k, v]) => (
                  <div key={k}><dt>{k}</dt><dd className="num">{v}</dd></div>
                ))}
              </dl>
            </section>

            <section className="charts">
              <Chart title="WPM progression" note="Rolling 3-second speed" legend={isRace ? legendWpm : null}>
                <LineChart data={r.series} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                  {GRID}
                  <XAxis dataKey="t" {...AX} unit="s" minTickGap={24} />
                  <YAxis {...AX} />
                  <Tooltip {...TIP} formatter={(v, n) => [`${v} WPM`, n]} labelFormatter={(l) => `${l} s`} />
                  {r.bots.map((b) => (
                    <Line key={b.id} type="monotone" dataKey={b.id} name={b.name} stroke={b.color} strokeOpacity={0.75} strokeWidth={1.5} dot={false} isAnimationActive={false} />
                  ))}
                  <Line type="monotone" dataKey="wpm" name="You" stroke={player} strokeWidth={3} dot={false} isAnimationActive={false} />
                </LineChart>
              </Chart>
              <Chart title="Accuracy progression" note="Running accuracy over the session">
                <LineChart data={r.series} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                  {GRID}
                  <XAxis dataKey="t" {...AX} unit="s" minTickGap={24} />
                  <YAxis {...AX} domain={[(min) => Math.max(0, Math.floor(Math.min(min, 90) / 5) * 5), 100]} unit="%" />
                  <Tooltip {...TIP} formatter={(v) => [`${v}%`, 'Accuracy']} labelFormatter={(l) => `${l} s`} />
                  <Line type="monotone" dataKey="acc" name="Accuracy" stroke={player} strokeWidth={2.5} dot={false} connectNulls isAnimationActive={false} />
                </LineChart>
              </Chart>
              {isRace && (
                <Chart title="You vs the field" note="Finishing WPM">
                  <BarChart data={cmp} margin={{ top: 20, right: 8, bottom: 0, left: -18 }}>
                    {GRID}
                    <XAxis dataKey="name" {...AX} interval={0} />
                    <YAxis {...AX} />
                    <Tooltip {...TIP} cursor={{ fill: 'rgba(255,255,255,0.04)' }} formatter={(v) => [`${v} WPM`, 'Speed']} />
                    <Bar dataKey="wpm" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false}>
                      {cmp.map((c) => <Cell key={c.name} fill={c.color} />)}
                      <LabelList dataKey="wpm" position="top" fill="#b4bac5" fontSize={12} formatter={(v) => Math.round(v)} />
                    </Bar>
                  </BarChart>
                </Chart>
              )}
            </section>

            <section className="block two">
              <div>
                <h3>Strengths</h3>
                {r.strengths.length ? <ul>{r.strengths.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="small muted">Keep racing to build a profile of strengths.</p>}
              </div>
              <div>
                <h3>To work on</h3>
                {r.weaknesses.length ? <ul>{r.weaknesses.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="small muted">Nothing stood out in this run.</p>}
                {r.suggestions.length > 2 && <ul>{r.suggestions.slice(2).map((s) => <li key={s}>{s}</li>)}</ul>}
              </div>
            </section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
