// TYPE RUSH track renderer — top-down circuit with a framing camera.
// World units are meters along the straight; the camera pans and zooms so
// every car stays in view. Pure drawing: reads a frame state, paints it.
import { mulberry32 } from '../engine/ai.js'

export const TRACKS = {
  night: {
    name: 'Night Circuit',
    blurb: 'Floodlit tarmac',
    asphalt: '#24272c',
    verge: '#151c18',
    tuft: 'rgba(120,160,120,0.10)',
    tree: ['#0f1a13', '#1d2c21'],
    kerb: ['#c43c3c', '#dcdcdc'],
    light: 'rgba(255,236,200,0.07)',
  },
  dusk: {
    name: 'Desert Dusk',
    blurb: 'Warm sand, long shadows',
    asphalt: '#2a2624',
    verge: '#2b211a',
    tuft: 'rgba(230,170,110,0.10)',
    tree: ['#1e1712', '#3a2c21'],
    kerb: ['#d9622a', '#e6ddd0'],
    light: 'rgba(255,170,110,0.07)',
  },
  alpine: {
    name: 'Alpine Pass',
    blurb: 'Cold air, snow banks',
    asphalt: '#22262c',
    verge: '#2a313a',
    tuft: 'rgba(225,235,245,0.13)',
    tree: ['#111a1d', '#1d2a2d'],
    kerb: ['#3b6fd8', '#e4e8ee'],
    light: 'rgba(200,225,255,0.07)',
  },
}

const hash = (n) => {
  let x = Math.imul(n | 0, 0x9e3779b1) ^ 0x5bd1e995
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b)
  x ^= x >>> 13
  return ((x >>> 0) % 100000) / 100000
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16)
  const f = (c) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt))))
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`
}
const luminance = (hex) => {
  const n = parseInt(hex.slice(1), 16)
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h)
}

// Pre-rendered top-down sports car pointing right. Origin = car's front-center.
function makeCarSprite(color, number, L, W, dpr) {
  const pad = Math.ceil(W * 0.5)
  const cv = document.createElement('canvas')
  cv.width = Math.ceil((L + pad * 2) * dpr)
  cv.height = Math.ceil((W + pad * 2) * dpr)
  const c = cv.getContext('2d')
  c.scale(dpr, dpr)
  c.translate(pad, pad)
  // ground shadow
  c.save()
  c.filter = `blur(${Math.max(2, W * 0.12)}px)`
  c.fillStyle = 'rgba(0,0,0,0.55)'
  rr(c, L * 0.02, W * 0.08, L, W * 0.96, W * 0.4)
  c.fill()
  c.restore()
  // tyres
  c.fillStyle = '#0a0b0d'
  ;[[0.12, -0.07], [0.12, 0.83], [0.7, -0.05], [0.7, 0.81]].forEach(([x, y]) => {
    rr(c, L * x, W * y, L * 0.17, W * 0.24, W * 0.06)
    c.fill()
  })
  // body
  const body = new Path2D()
  body.moveTo(L * 0.05, W * 0.22)
  body.bezierCurveTo(L * 0.03, W * 0.06, L * 0.12, W * 0.03, L * 0.26, W * 0.05)
  body.lineTo(L * 0.6, W * 0.07)
  body.bezierCurveTo(L * 0.82, W * 0.09, L * 0.95, W * 0.22, L * 1.0, W * 0.4)
  body.lineTo(L * 1.0, W * 0.6)
  body.bezierCurveTo(L * 0.95, W * 0.78, L * 0.82, W * 0.91, L * 0.6, W * 0.93)
  body.lineTo(L * 0.26, W * 0.95)
  body.bezierCurveTo(L * 0.12, W * 0.97, L * 0.03, W * 0.94, L * 0.05, W * 0.78)
  body.closePath()
  const g = c.createLinearGradient(0, 0, 0, W)
  g.addColorStop(0, shade(color, 0.35))
  g.addColorStop(0.28, color)
  g.addColorStop(0.72, color)
  g.addColorStop(1, shade(color, -0.45))
  c.fillStyle = g
  c.fill(body)
  // side pods / intakes
  c.save()
  c.clip(body)
  c.fillStyle = 'rgba(0,0,0,0.28)'
  c.fillRect(L * 0.3, 0, L * 0.18, W * 0.14)
  c.fillRect(L * 0.3, W * 0.86, L * 0.18, W * 0.14)
  // livery stripes
  const dark = luminance(color) > 0.6
  c.fillStyle = dark ? 'rgba(20,24,30,0.55)' : 'rgba(255,255,255,0.22)'
  c.fillRect(L * 0.08, W * 0.41, L * 0.92, W * 0.06)
  c.fillRect(L * 0.08, W * 0.53, L * 0.92, W * 0.06)
  // top highlight
  const hl = c.createLinearGradient(0, 0, L, 0)
  hl.addColorStop(0, 'rgba(255,255,255,0)')
  hl.addColorStop(0.6, 'rgba(255,255,255,0.12)')
  hl.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = hl
  c.fillRect(0, W * 0.1, L, W * 0.12)
  c.restore()
  // cockpit glass
  const cp = new Path2D()
  cp.moveTo(L * 0.38, W * 0.3)
  cp.bezierCurveTo(L * 0.5, W * 0.16, L * 0.66, W * 0.22, L * 0.7, W * 0.5)
  cp.bezierCurveTo(L * 0.66, W * 0.78, L * 0.5, W * 0.84, L * 0.38, W * 0.7)
  cp.closePath()
  const gg = c.createLinearGradient(L * 0.38, 0, L * 0.7, 0)
  gg.addColorStop(0, '#0a0d12')
  gg.addColorStop(1, '#2b3846')
  c.fillStyle = gg
  c.fill(cp)
  c.strokeStyle = 'rgba(255,255,255,0.18)'
  c.lineWidth = 1
  c.beginPath()
  c.moveTo(L * 0.5, W * 0.3)
  c.lineTo(L * 0.62, W * 0.36)
  c.stroke()
  // rear wing
  c.fillStyle = '#0e1013'
  rr(c, -L * 0.01, -W * 0.02, L * 0.08, W * 1.04, 2)
  c.fill()
  c.fillStyle = shade(color, -0.3)
  c.fillRect(L * 0.005, W * 0.08, L * 0.05, W * 0.84)
  // lights
  c.fillStyle = '#fff6dc'
  rr(c, L * 0.93, W * 0.2, L * 0.04, W * 0.12, 2)
  c.fill()
  rr(c, L * 0.93, W * 0.68, L * 0.04, W * 0.12, 2)
  c.fill()
  c.fillStyle = '#7a1414'
  c.fillRect(L * 0.06, W * 0.16, L * 0.02, W * 0.14)
  c.fillRect(L * 0.06, W * 0.7, L * 0.02, W * 0.14)
  // race number on the nose
  if (number != null) {
    c.fillStyle = dark ? '#14181e' : '#f4f5f7'
    c.beginPath()
    c.arc(L * 0.82, W * 0.5, W * 0.17, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = dark ? '#f4f5f7' : '#14181e'
    c.font = `700 ${Math.round(W * 0.2)}px Saira, system-ui, sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(String(number), L * 0.82, W * 0.51)
  }
  return { cv, pad, L, W }
}

export class TrackRenderer {
  constructor(trackKey = 'night') {
    this.key = TRACKS[trackKey] ? trackKey : 'night'
    this.T = TRACKS[this.key]
    this.cam = { center: 40, span: 140, init: false }
    this.particles = []
    this.sprites = new Map()
    this.noise = null
    this.flash = 0
  }

  layout(w, lanes) {
    const laneH = Math.round(Math.max(40, Math.min(62, w / 17)))
    const verge = Math.round(laneH * 0.95)
    const kerb = Math.max(6, Math.round(laneH * 0.13))
    return { laneH, verge, kerb, h: verge * 2 + kerb * 2 + laneH * lanes }
  }

  asphalt(dpr) {
    if (this.noise) return this.noise
    const s = 192
    const cv = document.createElement('canvas')
    cv.width = cv.height = s
    const c = cv.getContext('2d')
    c.fillStyle = this.T.asphalt
    c.fillRect(0, 0, s, s)
    const rng = mulberry32(7)
    for (let i = 0; i < 2600; i++) {
      const v = rng()
      c.fillStyle = v > 0.5 ? `rgba(255,255,255,${0.025 + rng() * 0.03})` : `rgba(0,0,0,${0.08 + rng() * 0.08})`
      c.fillRect(rng() * s, rng() * s, 1 + rng(), 1 + rng())
    }
    this.noise = cv
    void dpr
    return cv
  }

  sprite(color, number, L, W, dpr) {
    const k = `${color}|${number}|${L}|${W}|${dpr}`
    let s = this.sprites.get(k)
    if (!s) {
      s = makeCarSprite(color, number, L, W, dpr)
      this.sprites.set(k, s)
    }
    return s
  }

  burst(x, y, colors) {
    for (let i = 0; i < 36; i++) {
      const a = Math.random() * Math.PI * 2
      const v = 60 + Math.random() * 160
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.9, max: 0.9, color: colors[i % colors.length], size: 2 + Math.random() * 2 })
    }
    this.flash = 1
  }

  /**
   * st: { w, dt, time, dpr, length (m) | null for endless,
   *       racers: [{ id, pos (m), speed (0..1), color, number, label, place, isPlayer, penalty }] }
   */
  draw(ctx, st) {
    const { w, dt, time, dpr = 1 } = st
    const T = this.T
    if (!(w > 60)) return { h: 0, X: () => 0, roadTop: 0, laneH: 0 } // not laid out yet
    const endless = st.length == null
    const lanes = endless ? 2 : st.racers.length
    const { laneH, verge, kerb, h } = this.layout(w, lanes)
    const roadTop = verge + kerb
    const roadH = laneH * lanes

    // ---------- camera ----------
    const ps = st.racers.map((r) => r.pos)
    const minP = Math.min(...ps), maxP = Math.max(...ps)
    let tCenter, tSpan
    if (endless) {
      tSpan = Math.max(90, w / 7.5)
      tCenter = maxP + tSpan * 0.18
    } else {
      // Fit the whole pack plus fixed pixel margins (labels behind, room ahead).
      const minSpan = Math.max(45, w / 9)
      const backPx = Math.min(150, w * 0.3), aheadPx = Math.min(170, w * 0.22)
      const usable = w - backPx - aheadPx
      tSpan = Math.max(minSpan, ((maxP - minP) * w) / usable)
      tSpan = Math.min(tSpan, st.length + 80)
      const s0 = w / tSpan
      tCenter = (minP + maxP) / 2 - (backPx + usable / 2) / s0 + tSpan / 2
      const lo = -(laneH * 1.5 + 24) / s0 + tSpan / 2, hi = st.length + 50 - tSpan / 2
      tCenter = lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, tCenter))
    }
    if (!this.cam.init) {
      this.cam.center = tCenter
      this.cam.span = tSpan
      this.cam.init = true
    }
    if (!Number.isFinite(tCenter) || !Number.isFinite(tSpan)) return { h, X: () => 0, roadTop, laneH }
    if (!Number.isFinite(this.cam.center) || !Number.isFinite(this.cam.span)) this.cam.init = false
    const k = 1 - Math.exp(-dt * 3)
    this.cam.center += (tCenter - this.cam.center) * k
    this.cam.span += (tSpan - this.cam.span) * k
    const scale = w / this.cam.span
    const left = this.cam.center - this.cam.span / 2
    const X = (m) => (m - left) * scale

    // ---------- verge ----------
    ctx.fillStyle = T.verge
    ctx.fillRect(0, 0, w, h)
    // tufts (fixed world spacing, culled to view)
    const step = Math.max(1.5, 7 / scale)
    for (let m = Math.floor(left / step) * step; m < left + this.cam.span + step; m += step) {
      const i = Math.round(m / step)
      for (const band of [0, 1]) {
        const r = hash(i * 7 + band * 131)
        const y = band ? h - verge * r : verge * r
        ctx.fillStyle = T.tuft
        ctx.fillRect(X(m), y, 2, 2)
      }
    }
    // trees / scenery on outer edges
    const tStep = 9
    for (let m = Math.floor((left - 20) / tStep) * tStep; m < left + this.cam.span + 20; m += tStep) {
      const i = Math.round(m / tStep)
      for (const band of [0, 1]) {
        const r = hash(i * 13 + band * 977)
        if (r > 0.55) continue
        const rad = verge * (0.22 + 0.2 * hash(i * 31 + band))
        const x = X(m + hash(i * 3 + band) * tStep)
        const y = band ? h - rad * 0.9 - verge * 0.05 : rad * 0.9 + verge * 0.05
        ctx.fillStyle = 'rgba(0,0,0,0.35)'
        ctx.beginPath()
        ctx.arc(x + rad * 0.25, y + rad * 0.25, rad, 0, 7)
        ctx.fill()
        ctx.fillStyle = T.tree[0]
        ctx.beginPath()
        ctx.arc(x, y, rad, 0, 7)
        ctx.fill()
        ctx.fillStyle = T.tree[1]
        ctx.beginPath()
        ctx.arc(x - rad * 0.25, y - rad * 0.25, rad * 0.55, 0, 7)
        ctx.fill()
      }
    }

    // ---------- road ----------
    const pat = ctx.createPattern(this.asphalt(dpr), 'repeat')
    const off = (-left * scale) % 192
    pat.setTransform(new DOMMatrix().translate(off, 0))
    ctx.fillStyle = pat
    ctx.fillRect(0, roadTop, w, roadH)
    // subtle racing line wear in the middle of each lane
    for (let i = 0; i < lanes; i++) {
      const g = ctx.createLinearGradient(0, roadTop + i * laneH, 0, roadTop + (i + 1) * laneH)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(0.5, 'rgba(0,0,0,0.12)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, roadTop + i * laneH, w, laneH)
    }
    // kerbs
    const kStep = 4
    for (let m = Math.floor(left / kStep) * kStep; m < left + this.cam.span + kStep; m += kStep) {
      const idx = Math.round(m / kStep)
      ctx.fillStyle = T.kerb[((idx % 2) + 2) % 2]
      const x = X(m), ww = kStep * scale + 0.5
      ctx.fillRect(x, verge, ww, kerb)
      ctx.fillRect(x, roadTop + roadH, ww, kerb)
    }
    // edge lines
    ctx.fillStyle = 'rgba(255,255,255,0.75)'
    ctx.fillRect(0, roadTop, w, 2)
    ctx.fillRect(0, roadTop + roadH - 2, w, 2)
    // lane dashes
    ctx.fillStyle = 'rgba(255,255,255,0.42)'
    const dStep = 12
    for (let i = 1; i < lanes; i++) {
      const y = roadTop + i * laneH - 1
      for (let m = Math.floor(left / dStep) * dStep; m < left + this.cam.span + dStep; m += dStep) ctx.fillRect(X(m), y, 6 * scale, 2)
    }
    // floodlight pools
    if (this.key !== 'dusk' || true) {
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      const lStep = 60
      for (let m = Math.floor((left - 60) / lStep) * lStep; m < left + this.cam.span + 60; m += lStep) {
        const x = X(m)
        const r = Math.max(roadH * 0.9, 30 * scale)
        const g = ctx.createRadialGradient(x, verge * 0.6, 0, x, verge * 0.6, r)
        g.addColorStop(0, T.light)
        g.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = g
        ctx.fillRect(x - r, 0, r * 2, h)
      }
      ctx.restore()
      ctx.fillStyle = '#0b0c0e'
      for (let m = Math.floor((left - 60) / lStep) * lStep; m < left + this.cam.span + 60; m += lStep) {
        ctx.beginPath()
        ctx.arc(X(m), verge * 0.6, 3, 0, 7)
        ctx.fill()
      }
    }

    if (!endless) {
      // start grid
      const sx = X(0)
      ctx.fillStyle = 'rgba(255,255,255,0.85)'
      ctx.fillRect(sx, roadTop, 3, roadH)
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'
      ctx.lineWidth = 2
      for (let i = 0; i < lanes; i++) {
        const y = roadTop + i * laneH
        const bx = X(-1 - (i % 2) * 6)
        ctx.beginPath()
        ctx.moveTo(bx - 9 * scale, y + laneH * 0.18)
        ctx.lineTo(bx, y + laneH * 0.18)
        ctx.lineTo(bx, y + laneH * 0.82)
        ctx.lineTo(bx - 9 * scale, y + laneH * 0.82)
        ctx.stroke()
      }
      // finish line: checkered band + gantry shadow
      const fx = X(st.length)
      const sq = Math.max(5, Math.round(laneH / 6))
      const cols = 3
      for (let r = 0; r * sq < roadH; r++)
        for (let cI = 0; cI < cols; cI++) {
          ctx.fillStyle = (r + cI) % 2 ? '#111317' : '#f3f4f6'
          ctx.fillRect(fx + cI * sq, roadTop + r * sq, sq, Math.min(sq, roadH - r * sq))
        }
      ctx.fillStyle = 'rgba(0,0,0,0.28)'
      ctx.fillRect(fx + cols * sq + 6, 0, 10, h)
      ctx.fillStyle = '#0c0d10'
      ctx.fillRect(fx + cols * sq + 2, verge * 0.25, 6, h - verge * 0.5)
      // distance-to-go boards
      ctx.font = `600 ${Math.round(verge * 0.26)}px Saira, system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      for (const d of [300, 200, 100]) {
        if (st.length - d < 50) continue
        const x = X(st.length - d)
        if (x < -40 || x > w + 40) continue
        const bw = verge * 0.8, bh = verge * 0.42
        ctx.fillStyle = '#e9eaee'
        ctx.fillRect(x - bw / 2, h - verge * 0.75, bw, bh)
        ctx.fillStyle = '#16181c'
        ctx.fillText(String(d), x, h - verge * 0.75 + bh / 2 + 1)
      }
    } else {
      // distance boards every 100 m
      ctx.font = `600 ${Math.round(verge * 0.26)}px Saira, system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      for (let m = Math.max(0, Math.floor(left / 100) * 100); m < left + this.cam.span + 100; m += 100) {
        const x = X(m)
        const bw = verge * 0.95, bh = verge * 0.42
        ctx.fillStyle = '#e9eaee'
        ctx.fillRect(x - bw / 2, h - verge * 0.75, bw, bh)
        ctx.fillStyle = '#16181c'
        ctx.fillText(`${m} m`, x, h - verge * 0.75 + bh / 2 + 1)
      }
    }

    // ---------- cars ----------
    const L = Math.round(laneH * 1.5), W = Math.round(laneH * 0.62)
    const laneOf = (i) => (endless ? 1 : i)
    st.racers.forEach((r, i) => {
      const cy = roadTop + laneOf(i) * laneH + laneH / 2
      const fx = X(r.pos)
      // speed streaks
      if (r.speed > 0.15) {
        const len = L * 0.9 * r.speed
        const g = ctx.createLinearGradient(fx - L - len, 0, fx - L, 0)
        g.addColorStop(0, 'rgba(255,255,255,0)')
        g.addColorStop(1, `rgba(255,255,255,${0.12 * r.speed})`)
        ctx.fillStyle = g
        ctx.fillRect(fx - L - len, cy - W * 0.38, len, 1.5)
        ctx.fillRect(fx - L - len, cy + W * 0.36, len, 1.5)
      }
      if (r.isPlayer) {
        const g = ctx.createRadialGradient(fx - L / 2, cy, 0, fx - L / 2, cy, L * 0.9)
        g.addColorStop(0, 'rgba(255,107,26,0.18)')
        g.addColorStop(1, 'rgba(255,107,26,0)')
        ctx.fillStyle = g
        ctx.fillRect(fx - L * 1.5, cy - L, L * 2, L * 2)
      }
      const s = this.sprite(r.color, r.isPlayer ? null : r.number, L, W, dpr)
      const jitter = r.penalty ? Math.sin(time * 80) * 1.2 : 0
      ctx.drawImage(s.cv, fx - L - s.pad, cy - W / 2 - s.pad + jitter, s.cv.width / dpr, s.cv.height / dpr)
      if (r.penalty) {
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'
        const g = ctx.createRadialGradient(fx - L * 0.95, cy, 0, fx - L * 0.95, cy, W * 0.8)
        g.addColorStop(0, 'rgba(255,40,40,0.55)')
        g.addColorStop(1, 'rgba(255,40,40,0)')
        ctx.fillStyle = g
        ctx.fillRect(fx - L * 1.8, cy - W, W * 2, W * 2)
        ctx.restore()
      }
      // position tag
      if (r.label) {
        const txt = `${r.place ? 'P' + r.place + '  ' : ''}${r.label}`
        ctx.font = `600 ${Math.round(Math.max(11, laneH * 0.22))}px Saira, system-ui, sans-serif`
        const tw = ctx.measureText(txt).width + 14
        const th = Math.round(Math.max(18, laneH * 0.38))
        let tx = fx - L - 10 - tw
        if (tx < 4) tx = fx + 10
        const ty = cy - th / 2
        ctx.fillStyle = r.isPlayer ? '#ff6b1a' : 'rgba(10,12,15,0.78)'
        rr(ctx, tx, ty, tw, th, 4)
        ctx.fill()
        ctx.fillStyle = r.isPlayer ? '#120700' : '#e9ecf1'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(txt, tx + 7, cy + 1)
      }
    })

    // particles
    this.particles = this.particles.filter((p) => (p.life -= dt) > 0)
    this.particles.forEach((p) => {
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vx *= 0.96
      p.vy *= 0.96
      ctx.globalAlpha = Math.max(0, p.life / p.max)
      ctx.fillStyle = p.color
      ctx.fillRect(p.x, p.y, p.size, p.size)
    })
    ctx.globalAlpha = 1
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${this.flash * 0.12})`
      ctx.fillRect(0, 0, w, h)
      this.flash = Math.max(0, this.flash - dt * 2)
    }
    // vignette
    const vg = ctx.createLinearGradient(0, 0, w, 0)
    vg.addColorStop(0, 'rgba(0,0,0,0.35)')
    vg.addColorStop(0.08, 'rgba(0,0,0,0)')
    vg.addColorStop(0.92, 'rgba(0,0,0,0)')
    vg.addColorStop(1, 'rgba(0,0,0,0.35)')
    ctx.fillStyle = vg
    ctx.fillRect(0, 0, w, h)
    ctx.textAlign = 'left'
    return { h, X, roadTop, laneH }
  }
}
