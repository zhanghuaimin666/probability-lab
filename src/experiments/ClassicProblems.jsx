import { useCallback, useEffect, useRef, useState } from 'react'
import { setupCanvas } from '../lib/canvas.js'
import { THEME as T } from '../lib/theme.js'
import MathCard, { Tex } from '../components/MathCard.jsx'

const C = {
  hit: T.blue,
  miss: T.red,
  axis: T.axis,
  surface: T.surface,
}

/* ---------------- Buffon 投针 ---------------- */

const BUF_W = 520
const BUF_H = 300
const BUF_D = 60 // 平行线间距(像素)
const BUF_L = 48 // 针长,l/d = 0.8,P(相交) = 2(l/d)/π

function BuffonCard() {
  const canvasRef = useRef(null)
  const ctxRef = useRef(null)
  const [running, setRunning] = useState(false)
  const [speed, setSpeed] = useState(500)
  const [stats, setStats] = useState({ n: 0, hits: 0 })
  const speedRef = useRef(speed)
  const sim = useRef({ n: 0, hits: 0, carry: 0, last: 0, raf: 0 })
  speedRef.current = speed

  const strokeLines = (ctx) => {
    ctx.strokeStyle = C.axis
    ctx.lineWidth = 1.5
    for (let y = 0; y <= BUF_H; y += BUF_D) {
      ctx.beginPath()
      ctx.moveTo(0, y + 0.5)
      ctx.lineTo(BUF_W, y + 0.5)
      ctx.stroke()
    }
  }

  const drawGuide = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    ctx.fillStyle = C.surface
    ctx.fillRect(0, 0, BUF_W, BUF_H)
    strokeLines(ctx)
  }, [])

  useEffect(() => {
    ctxRef.current = setupCanvas(canvasRef.current, BUF_W, BUF_H)
    drawGuide()
  }, [drawGuide])

  const throwNeedles = useCallback((k) => {
    const s = sim.current
    const ctx = ctxRef.current
    const hitSeg = []
    const missSeg = []
    for (let i = 0; i < k; i++) {
      const cx = BUF_L / 2 + 2 + Math.random() * (BUF_W - BUF_L - 4)
      const cy = Math.random() * BUF_H
      const th = Math.random() * Math.PI
      const dx = (BUF_L / 2) * Math.cos(th)
      const dy = (BUF_L / 2) * Math.sin(th)
      const off = cy % BUF_D
      const dist = Math.min(off, BUF_D - off)
      if (Math.abs(dy) >= dist) {
        s.hits++
        hitSeg.push(cx - dx, cy - dy, cx + dx, cy + dy)
      } else {
        missSeg.push(cx - dx, cy - dy, cx + dx, cy + dy)
      }
    }
    s.n += k
    ctx.lineWidth = 1
    for (const [segs, color] of [
      [missSeg, 'rgba(230, 103, 103, 0.6)'],
      [hitSeg, 'rgba(57, 135, 229, 0.65)'],
    ]) {
      ctx.strokeStyle = color
      ctx.beginPath()
      for (let i = 0; i < segs.length; i += 4) {
        ctx.moveTo(segs[i], segs[i + 1])
        ctx.lineTo(segs[i + 2], segs[i + 3])
      }
      ctx.stroke()
    }
    strokeLines(ctx) // 平行线保持在最上层
  }, [])

  useEffect(() => {
    if (!running) return
    const s = sim.current
    s.last = 0

    const tick = (t) => {
      if (!s.last) s.last = t
      const dt = Math.min((t - s.last) / 1000, 0.1)
      s.last = t
      const want = speedRef.current * dt + s.carry
      const k = Math.floor(want)
      s.carry = want - k
      if (k > 0) {
        throwNeedles(k)
        setStats({ n: s.n, hits: s.hits })
      }
      s.raf = requestAnimationFrame(tick)
    }

    s.raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(s.raf)
  }, [running, throwNeedles])

  const reset = () => {
    setRunning(false)
    cancelAnimationFrame(sim.current.raf)
    sim.current = { n: 0, hits: 0, carry: 0, last: 0, raf: 0 }
    setStats({ n: 0, hits: 0 })
    drawGuide()
  }

  // 极速模式:一次性投 5 万根,不做动画
  const fastThrow = () => {
    setRunning(false)
    cancelAnimationFrame(sim.current.raf)
    const CHUNK = 10000
    for (let left = 50000; left > 0; left -= CHUNK) {
      throwNeedles(Math.min(CHUNK, left))
    }
    setStats({ n: sim.current.n, hits: sim.current.hits })
  }

  const freq = stats.n > 0 ? stats.hits / stats.n : null
  const piEst = stats.hits > 0 ? (2 * (BUF_L / BUF_D) * stats.n) / stats.hits : null

  return (
    <section className="classic-card">
      <h2>Buffon 投针</h2>
      <p className="classic-desc">
        向间距 d 的平行线随机投长度 l = 0.8d 的针,P(相交) = 2(l/d)/π,故 π ≈ 1.6 ×
        总针数 / 相交数。三门问题与生日悖论已搬进「反直觉专区」,可先猜后验。
      </p>
      <div className="classic-grid">
        <div>
          <div className="control">
            <label>
              投针速度 <b>{speed} 针/秒</b>
            </label>
            <input
              type="range"
              min={10}
              max={5000}
              step={10}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
            />
          </div>
          <div className="buttons">
            <button className="btn primary" onClick={() => setRunning((r) => !r)}>
              {running ? '暂停' : stats.n > 0 ? '继续' : '开始'}
            </button>
            <button className="btn" onClick={fastThrow}>
              极速 +5万
            </button>
            <button className="btn" onClick={reset}>
              重置
            </button>
          </div>
          <div className="legend">
            <span>
              <i className="swatch" style={{ background: C.hit }} /> 相交
            </span>
            <span>
              <i className="swatch" style={{ background: C.miss }} /> 未相交
            </span>
          </div>
          <div className="mini-stats">
            <div className="mini-stat">
              <span>已投针</span>
              <b>{stats.n.toLocaleString('zh-CN')}</b>
            </div>
            <div className="mini-stat">
              <span>相交</span>
              <b>{stats.hits.toLocaleString('zh-CN')}</b>
            </div>
            <div className="mini-stat">
              <span>相交频率</span>
              <b>{freq !== null ? freq.toFixed(4) : '—'}</b>
            </div>
            <div className="mini-stat">
              <span>π 估计</span>
              <b>{piEst !== null ? piEst.toFixed(5) : '—'}</b>
            </div>
          </div>
        </div>
        <div className="classic-viz">
          <canvas ref={canvasRef} aria-label="Buffon 投针:平行线与随机投针,相交为蓝色" />
        </div>
      </div>

      <MathCard>
        <p>
          设针心到最近平行线的距离 <Tex tex="D \sim U(0, d/2)" />,针与线的夹角{' '}
          <Tex tex="\theta \sim U(0, \pi)" />,二者独立。针与线相交当且仅当{' '}
          <Tex tex="D \le \tfrac{l}{2}\sin\theta" />(短针 <Tex tex="l \le d" />)。于是:
        </p>
        <Tex
          block
          tex="P(\text{相交}) = \int_0^{\pi} \frac{1}{\pi} \cdot \frac{(l/2)\sin\theta}{d/2} \, d\theta = \frac{l}{\pi d} \int_0^{\pi} \sin\theta \, d\theta = \frac{2l}{\pi d}"
        />
        <p>
          反解出 π 的估计(本实验 <Tex tex="l/d = 0.8" />):
        </p>
        <Tex block tex="\hat{\pi} = \frac{2l}{d} \cdot \frac{N}{\text{相交数}} = 1.6 \times \frac{N}{\text{相交数}}" />
      </MathCard>
    </section>
  )
}

export default function ClassicProblems() {
  return (
    <div className="classic-stack">
      <BuffonCard />
    </div>
  )
}
