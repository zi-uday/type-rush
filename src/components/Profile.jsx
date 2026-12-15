import { useState } from 'react'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts'
import { ACHIEVEMENTS, PAINTS, levelInfo, derived } from '../engine/storage.js'
import { Modal, MODE_LABEL, fmtTime, ordinal } from './ui.jsx'
import './profile.css'

const AX = { stroke: 'transparent', tick: { fill: '#7d8492', fontSize: 12 }, tickLine: false }

export default function Profile({ profile, onChange, onReset, onBack }) {
  const [tab, setTab] = useState('overview')
  const [confirm, setConfirm] = useState(false)
  const lv = levelInfo(profile.xp)
  const d = derived(profile)
  const t = profile.totals
  const rec = profile.records
  const prog = [...profile.history].reverse().slice(-40).map((h, i) => ({ n: i + 1, wpm: h.netWpm, mode: MODE_LABEL[h.mode] }))
  const got = Object.keys(profile.achievements).length

  return (
    <div className="profile">
      <div className="phead">
        <div className="who">
          <input aria-label="Driver name" className="name" maxLength={16} value={profile.name} onChange={(e) => onChange({ ...profile, name: e.target.value || 'Racer' })} />
          <div className="lvl">
            <span>Level {lv.level}</span>
            <div className="bar"><span style={{ width: `${lv.pct * 100}%` }} /></div>
            <span className="muted small num">{Math.round(lv.into)} / {lv.need} XP</span>
          </div>
        </div>
        <button className="btn ghost" onClick={onBack}>Back</button>
      </div>

      <div className="seg tabs" role="tablist">
        {[['overview', 'Overview'], ['history', 'History'], ['achievements', `Achievements ${got}/${ACHIEVEMENTS.length}`]].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === 'overview' && (
        <>
          <dl className="headline">
            <div><dt>Best WPM</dt><dd className="num">{rec.bestWpm ? rec.bestWpm.toFixed(1) : '–'}</dd></div>
            <div><dt>Average WPM</dt><dd className="num">{d.avgWpm ? d.avgWpm.toFixed(1) : '–'}</dd></div>
            <div><dt>Races</dt><dd className="num">{t.races}</dd></div>
            <div><dt>Wins</dt><dd className="num">{t.wins}</dd></div>
            <div><dt>Win rate</dt><dd className="num">{t.races ? `${Math.round(d.winRate)}%` : '–'}</dd></div>
          </dl>

          <div className="pgrid">
            <section className="block">
              <h3>Progress</h3>
              <p className="small muted">Net WPM, last {prog.length} sessions</p>
              {prog.length < 2 ? (
                <p className="muted empty">Play two sessions to see your progress line.</p>
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={prog} margin={{ top: 12, right: 8, bottom: 0, left: -18 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="n" {...AX} />
                    <YAxis {...AX} />
                    <Tooltip contentStyle={{ background: '#191d23', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8 }} labelFormatter={(l, p) => `Session ${l}${p?.[0] ? ' · ' + p[0].payload.mode : ''}`} formatter={(v) => [`${v} WPM`, 'Net']} />
                    <Line dataKey="wpm" stroke="#ff6b1a" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </section>
            <section className="block">
              <h3>Personal records</h3>
              <dl className="records">
                <div><dt>30 s trial</dt><dd className="num">{rec.bestTrial[30] ? `${rec.bestTrial[30].toFixed(1)} WPM` : '–'}</dd></div>
                <div><dt>60 s trial</dt><dd className="num">{rec.bestTrial[60] ? `${rec.bestTrial[60].toFixed(1)} WPM` : '–'}</dd></div>
                <div><dt>120 s trial</dt><dd className="num">{rec.bestTrial[120] ? `${rec.bestTrial[120].toFixed(1)} WPM` : '–'}</dd></div>
                <div><dt>Fastest race</dt><dd className="num">{rec.bestRaceTime ? fmtTime(rec.bestRaceTime) : '–'}</dd></div>
                <div><dt>Best accuracy</dt><dd className="num">{rec.bestAcc ? `${rec.bestAcc.toFixed(1)}%` : '–'}</dd></div>
                <div><dt>Longest streak</dt><dd className="num">{rec.bestStreak || '–'}</dd></div>
                <div><dt>Challenge</dt><dd className="num">{profile.challengeBest ? `Level ${profile.challengeBest}` : '–'}</dd></div>
                <div><dt>Championships</dt><dd className="num">{profile.cupsWon}</dd></div>
              </dl>
            </section>
          </div>

          <section className="block">
            <h3>Garage</h3>
            <p className="small muted">New paint unlocks as you level up.</p>
            <div className="paints">
              {PAINTS.map((p) => {
                const ok = lv.level >= p.level
                const on = profile.paint === p.id
                return (
                  <button key={p.id} disabled={!ok} className={'paint' + (on ? ' on' : '')} onClick={() => onChange({ ...profile, paint: p.id })} aria-pressed={on}>
                    <i style={{ background: p.color }} />
                    <span>{p.name}</span>
                    <small className="muted">{ok ? (on ? 'Equipped' : 'Equip') : `Level ${p.level}`}</small>
                  </button>
                )
              })}
            </div>
          </section>
        </>
      )}

      {tab === 'history' && (
        <section className="block">
          {profile.history.length === 0 ? (
            <p className="muted">No sessions yet.</p>
          ) : (
            <div className="scroll">
              <table>
                <thead><tr><th>Date</th><th>Mode</th><th>Result</th><th>WPM</th><th>Accuracy</th><th>Time</th></tr></thead>
                <tbody>
                  {profile.history.slice(0, 50).map((h) => (
                    <tr key={h.id}>
                      <td className="muted">{new Date(h.date).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                      <td>{MODE_LABEL[h.mode]}{h.mode === 'timetrial' ? ` ${h.timeLimit}s` : ''}</td>
                      <td>{h.quit ? 'DNF' : h.position ? `${ordinal(h.position)} of ${h.fieldSize}` : '–'}</td>
                      <td><b>{h.netWpm.toFixed(1)}</b></td>
                      <td>{h.accuracy.toFixed(1)}%</td>
                      <td>{h.duration.toFixed(1)}s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <button className="btn ghost reset" onClick={() => setConfirm(true)}>Reset all progress</button>
        </section>
      )}

      {tab === 'achievements' && (
        <section className="achs">
          {ACHIEVEMENTS.map((a) => {
            const when = profile.achievements[a.id]
            return (
              <div key={a.id} className={'ach' + (when ? ' got' : '')}>
                <span className="mark" aria-hidden="true" />
                <div>
                  <b>{a.name}</b>
                  <p className="small muted">{a.desc}</p>
                </div>
                <span className="small muted num">{when ? new Date(when).toLocaleDateString() : `+${a.xp} XP`}</span>
              </div>
            )
          })}
        </section>
      )}

      <Modal open={confirm} onClose={() => setConfirm(false)} title="Reset progress?">
        <p className="muted">This clears races, records, XP and achievements saved in this browser. It can't be undone.</p>
        <div className="row" style={{ marginTop: 20, justifyContent: 'flex-end' }}>
          <button className="btn ghost" onClick={() => setConfirm(false)}>Cancel</button>
          <button className="btn primary" onClick={() => { onReset(); setConfirm(false) }}>Reset</button>
        </div>
      </Modal>
    </div>
  )
}
