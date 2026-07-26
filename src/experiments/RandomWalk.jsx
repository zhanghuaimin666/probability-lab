import { useCallback, useEffect, useRef, useState } from 'react'
import { setupCanvas } from '../lib/canvas.js'
import { normal01 } from '../lib/random.js'
import { THEME as T } from '../lib/theme.js'
import MathCard, { Tex } from '../components/MathCard.jsx'
import NumField from '../components/NumField.jsx'

const LINES_H = 280
const WALK2D_W = 280
const WALK2D_H = 280
const HIST_W = 460
const HIST_H = 260
const PAD = { l: 50, r: 16, t: 16, b: 28 }
const BINS = 41

// 二维轨迹时间渐变 = 蓝色单色阶(暗 → 亮)
const C = {
  path: 'rgba(57, 135, 229, 0.28)',
  bar: 'rgba(57, 135, 229, 0.85)',
  barHover: T.blue,
  curve: T.orange,
  ref: T.ref,
  grid: T.grid,
  axis: T.axis,
  tick: T.tick,
  surface: T.surface,
  hint: T.hint,
  trail0: [20, 49, 94],
  trail1: [142, 194, 245],
  dot: T.ink,
}

const M_MIN = 100
const M_MAX = 20000

const PRESETS = [
  { name: '经典 ±1', step: 'pm1', T: 500, paths: 50, M: 5000 },
  { name: '长时间大样本', step: 'pm1', T: 2000, paths: 100, M: 20000 },
  { name: '正态步长', step: 'normal', T: 500, paths: 50, M: 5000 },
]

const SQRT2PI = Math.sqrt(2 * Math.PI)
const phi = (x, mu, sd) => Math.exp(-0.5 * ((x - mu) / sd) ** 2) / (sd * SQRT2PI)

// 步长分布:两者 σ 均为 1,包络线统一是 ±√t
const STEPS = [
  { id: 'pm1', name: '±1 等概率', step: () => (Math.random() < 0.5 ? 1 : -1) },
  { id: 'normal', name: '正态 N(0,1)', step: normal01 },
]

function trailColor(t) {
  const [r0, g0, b0] = C.trail0
  const [r1, g1, b1] = C.trail1
  return `rgb(${Math.round(r0 + (r1 - r0) * t)}, ${Math.round(g0 + (g1 - g0) * t)}, ${Math.round(
    b0 + (b1 - b0) * t,
  )})`
}

export default function RandomWalk() {
  const linesCanvasRef = useRef(null)
  const linesWrapRef = useRef(null)
  const walk2dCanvasRef = useRef(null)
  const histCanvasRef = useRef(null)
  const linesCtxRef = useRef(null)
  const walk2dCtxRef = useRef(null)
  const histCtxRef = useRef(null)
  const linesWRef = useRef(800)

  const [T, setT] = useState(500)
  const [nPaths, setNPaths] = useState(50)
  const [stepId, setStepId] = useState('pm1')
  const [M, setM] = useState(5000)
  const [speed2d, setSpeed2d] = useState(200)
  const [running2d, setRunning2d] = useState(false)
  const [histStats, setHistStats] = useState({ count: 0, mean: null, sd: null })
  const [stats2d, setStats2d] = useState({ k: 0, r: 0 })
  const [tooltip, setTooltip] = useState(null)

  const TRef = useRef(T)
  const stepRef = useRef(STEPS[0])
  const speedRef = useRef(speed2d)
  const runningRef = useRef(false)
  const hoverBinRef = useRef(-1)
  const data = useRef({
    paths: [], // 一维:每条 Float32Array(T+1)
    endPos: null, // 直方图:Float32Array(M),t=T 时刻位置
    w2: { xs: [0], ys: [0], carry: 0, last: 0, raf: 0 },
  })

  TRef.current = T
  stepRef.current = STEPS.find((s) => s.id === stepId)
  speedRef.current = speed2d
  runningRef.current = running2d

  // ---------- 一维多路径 + 包络 ----------
  const drawLines = useCallback(() => {
    const ctx = linesCtxRef.current
    if (!ctx) return
    const w = linesWRef.current
    const h = LINES_H
    const plotW = w - PAD.l - PAD.r
    const plotH = h - PAD.t - PAD.b
    const TT = TRef.current
    const paths = data.current.paths

    let maxAbs = 2.5 * Math.sqrt(TT)
    for (const p of paths) {
      for (let i = 0; i < p.length; i += 8) {
        const a = Math.abs(p[i])
        if (a > maxAbs) maxAbs = a
      }
    }
    maxAbs *= 1.05
    const X = (t) => PAD.l + (t / TT) * plotW
    const Y = (v) => PAD.t + (1 - (v + maxAbs) / (2 * maxAbs)) * plotH

    ctx.fillStyle = C.surface
    ctx.fillRect(0, 0, w, h)

    ctx.font = '11px "Segoe UI", system-ui, sans-serif'
    // 零线 + y 刻度
    ctx.strokeStyle = C.grid
    ctx.lineWidth = 1
    ctx.fillStyle = C.tick
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    for (const v of [-maxAbs / 1.05, 0, maxAbs / 1.05]) {
      const y = Y(v)
      ctx.beginPath()
      ctx.moveTo(PAD.l, y)
      ctx.lineTo(w - PAD.r, y)
      ctx.stroke()
      ctx.fillText(v.toFixed(0), PAD.l - 8, y)
    }
    // x 刻度
    ctx.textBaseline = 'top'
    ctx.textAlign = 'left'
    ctx.fillText('t = 0', PAD.l, h - PAD.b + 8)
    ctx.textAlign = 'right'
    ctx.fillText(`t = ${TT}`, w - PAD.r, h - PAD.b + 8)

    // 轨迹(半透明细线,长序列抽稀绘制)
    const stride = Math.max(1, Math.floor(TT / 600))
    ctx.strokeStyle = C.path
    ctx.lineWidth = 1
    for (const p of paths) {
      ctx.beginPath()
      ctx.moveTo(X(0), Y(p[0]))
      for (let i = stride; i <= TT; i += stride) ctx.lineTo(X(i), Y(p[i]))
      if ((TT / stride) % 1 !== 0) ctx.lineTo(X(TT), Y(p[TT]))
      ctx.stroke()
    }

    // ±√t 包络
    ctx.strokeStyle = C.ref
    ctx.lineWidth = 1.5
    for (const sign of [1, -1]) {
      ctx.beginPath()
      for (let i = 0; i <= 120; i++) {
        const t = (TT * i) / 120
        const y = Y(sign * Math.sqrt(t))
        if (i === 0) ctx.moveTo(X(t), y)
        else ctx.lineTo(X(t), y)
      }
      ctx.stroke()
    }
    ctx.fillStyle = C.ref
    ctx.textAlign = 'right'
    ctx.textBaseline = 'bottom'
    ctx.fillText('+√t', w - PAD.r - 4, Y(Math.sqrt(TT)) - 3)
    ctx.textBaseline = 'top'
    ctx.fillText('−√t', w - PAD.r - 4, Y(-Math.sqrt(TT)) + 3)
  }, [])

  // ---------- 二维游走 ----------
  const drawWalk2d = useCallback(() => {
    const ctx = walk2dCtxRef.current
    if (!ctx) return
    const w = WALK2D_W
    const h = WALK2D_H
    const { xs, ys } = data.current.w2
    const len = xs.length

    ctx.fillStyle = C.surface
    ctx.fillRect(0, 0, w, h)

    // 自适应视野:包含全轨迹与原点
    let minX = 0
    let maxX = 0
    let minY = 0
    let maxY = 0
    for (let i = 0; i < len; i++) {
      if (xs[i] < minX) minX = xs[i]
      if (xs[i] > maxX) maxX = xs[i]
      if (ys[i] < minY) minY = ys[i]
      if (ys[i] > maxY) maxY = ys[i]
    }
    const span = Math.max(maxX - minX, maxY - minY, 10) * 1.15
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    const scale = (Math.min(w, h) - 24) / span
    const X = (x) => w / 2 + (x - cx) * scale
    const Y = (y) => h / 2 - (y - cy) * scale

    // 原点十字
    ctx.strokeStyle = C.axis
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(X(0) - 6, Y(0))
    ctx.lineTo(X(0) + 6, Y(0))
    ctx.moveTo(X(0), Y(0) - 6)
    ctx.lineTo(X(0), Y(0) + 6)
    ctx.stroke()

    // 轨迹:按时间分桶,颜色暗 → 亮渐变
    if (len > 1) {
      const buckets = Math.min(48, len - 1)
      const per = (len - 1) / buckets
      for (let b = 0; b < buckets; b++) {
        const i0 = Math.floor(b * per)
        const i1 = Math.min(len - 1, Math.ceil((b + 1) * per))
        ctx.strokeStyle = trailColor(b / Math.max(1, buckets - 1))
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(X(xs[i0]), Y(ys[i0]))
        for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(X(xs[i]), Y(ys[i]))
        ctx.stroke()
      }
    }

    // 当前位置
    const px = X(xs[len - 1])
    const py = Y(ys[len - 1])
    ctx.fillStyle = C.dot
    ctx.beginPath()
    ctx.arc(px, py, 3.5, 0, Math.PI * 2)
    ctx.fill()
  }, [])

  // ---------- t=T 位置直方图 ----------
  const drawHist = useCallback(() => {
    const ctx = histCtxRef.current
    if (!ctx) return
    const w = HIST_W
    const h = HIST_H
    const plotW = w - PAD.l - PAD.r
    const plotH = h - PAD.t - PAD.b
    const TT = TRef.current
    const sd = Math.sqrt(TT) // σ = 1
    const lo = -4 * sd
    const hi = 4 * sd
    const X = (x) => PAD.l + ((x - lo) / (hi - lo)) * plotW

    ctx.fillStyle = C.surface
    ctx.fillRect(0, 0, w, h)

    const samples = data.current.endPos
    const MM = samples ? samples.length : 0
    const binW = (hi - lo) / BINS
    const counts = new Array(BINS).fill(0)
    for (let i = 0; i < MM; i++) {
      let b = Math.floor((samples[i] - lo) / binW)
      if (b < 0) b = 0
      else if (b >= BINS) b = BINS - 1
      counts[b]++
    }
    const density = counts.map((c) => (MM > 0 ? c / (MM * binW) : 0))
    const ymax = Math.max(phi(0, 0, sd), ...density) * 1.15
    const Y = (v) => PAD.t + (1 - v / ymax) * plotH

    ctx.font = '11px "Segoe UI", system-ui, sans-serif'
    for (let i = 0; i <= 3; i++) {
      const v = (ymax * i) / 3
      const y = Y(v)
      ctx.strokeStyle = C.grid
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(PAD.l, y)
      ctx.lineTo(w - PAD.r, y)
      ctx.stroke()
      ctx.fillStyle = C.tick
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(v.toFixed(3), PAD.l - 8, y)
    }
    ctx.fillStyle = C.tick
    ctx.textBaseline = 'top'
    ctx.textAlign = 'left'
    ctx.fillText((-4 * sd).toFixed(0), PAD.l, h - PAD.b + 8)
    ctx.textAlign = 'center'
    ctx.fillText('0', X(0), h - PAD.b + 8)
    ctx.textAlign = 'right'
    ctx.fillText((4 * sd).toFixed(0), w - PAD.r, h - PAD.b + 8)

    const hov = hoverBinRef.current
    for (let b = 0; b < BINS; b++) {
      if (!counts[b]) continue
      const bx = X(lo + b * binW)
      const bw = plotW / BINS
      const by = Y(density[b])
      ctx.fillStyle = b === hov ? C.barHover : C.bar
      ctx.fillRect(bx + 0.5, by, bw - 1, h - PAD.b - by)
    }

    // 理论 N(0, t):σ_t = √t
    ctx.strokeStyle = C.curve
    ctx.lineWidth = 2
    ctx.lineJoin = 'round'
    ctx.beginPath()
    for (let i = 0; i <= 160; i++) {
      const x = lo + ((hi - lo) * i) / 160
      const y = Y(phi(x, 0, sd))
      if (i === 0) ctx.moveTo(X(x), y)
      else ctx.lineTo(X(x), y)
    }
    ctx.stroke()
    ctx.fillStyle = C.curve
    ctx.textAlign = 'right'
    ctx.textBaseline = 'top'
    ctx.fillText('N(0, t)', w - PAD.r - 4, PAD.t + 2)
  }, [])

  // ---------- 生成 ----------
  const regenAll = useCallback(() => {
    const TT = TRef.current
    const step = stepRef.current.step
    const d = data.current

    // 一维多路径
    const nRawPaths = []
    for (let p = 0; p < nPaths; p++) {
      const arr = new Float32Array(TT + 1)
      let pos = 0
      for (let i = 1; i <= TT; i++) {
        pos += step()
        arr[i] = pos
      }
      nRawPaths.push(arr)
    }
    d.paths = nRawPaths

    // 直方图样本:M 条游走在 t=T 的位置
    const ends = new Float32Array(M)
    let sum = 0
    let sumSq = 0
    for (let j = 0; j < M; j++) {
      let pos = 0
      for (let i = 0; i < TT; i++) pos += step()
      ends[j] = pos
      sum += pos
      sumSq += pos * pos
    }
    d.endPos = ends
    const mean = sum / M
    const sd = Math.sqrt((sumSq - (sum * sum) / M) / (M - 1))
    setHistStats({ count: M, mean, sd })

    // 二维粒子重置
    cancelAnimationFrame(d.w2.raf)
    setRunning2d(false)
    d.w2 = { xs: [0], ys: [0], carry: 0, last: 0, raf: 0 }
    setStats2d({ k: 0, r: 0 })

    drawLines()
    drawHist()
    drawWalk2d()
  }, [nPaths, M, drawLines, drawHist, drawWalk2d])

  // 初始化画布(声明在 regen effect 之前,保证 ctx 先就绪)
  useEffect(() => {
    walk2dCtxRef.current = setupCanvas(walk2dCanvasRef.current, WALK2D_W, WALK2D_H)
    histCtxRef.current = setupCanvas(histCanvasRef.current, HIST_W, HIST_H)

    const resize = () => {
      const w = linesWrapRef.current.clientWidth
      linesWRef.current = w
      linesCtxRef.current = setupCanvas(linesCanvasRef.current, w, LINES_H)
      drawLines()
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(linesWrapRef.current)
    return () => ro.disconnect()
  }, [drawLines])

  // 参数变化 → 立即重抽(含首次挂载)
  useEffect(() => {
    regenAll()
  }, [T, stepId, regenAll])

  // 二维动画循环
  useEffect(() => {
    if (!running2d) return
    const w2 = data.current.w2
    w2.last = 0

    const tick = (t) => {
      if (!w2.last) w2.last = t
      const dt = Math.min((t - w2.last) / 1000, 0.1)
      w2.last = t

      const want = speedRef.current * dt + w2.carry
      let k = Math.floor(want)
      w2.carry = want - k
      k = Math.max(0, Math.min(k, TRef.current - (w2.xs.length - 1)))

      if (k > 0) {
        const isPm1 = stepRef.current.id === 'pm1'
        let x = w2.xs[w2.xs.length - 1]
        let y = w2.ys[w2.ys.length - 1]
        for (let i = 0; i < k; i++) {
          if (isPm1) {
            // 格点游走:上下左右等概率
            const dir = (Math.random() * 4) | 0
            if (dir === 0) x += 1
            else if (dir === 1) x -= 1
            else if (dir === 2) y += 1
            else y -= 1
          } else {
            x += normal01()
            y += normal01()
          }
          w2.xs.push(x)
          w2.ys.push(y)
        }
        drawWalk2d()
        setStats2d({ k: w2.xs.length - 1, r: Math.hypot(x, y) })
      }

      if (w2.xs.length - 1 >= TRef.current) {
        setRunning2d(false)
        return
      }
      w2.raf = requestAnimationFrame(tick)
    }

    w2.raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(w2.raf)
  }, [running2d, drawWalk2d])

  // 极速模式:二维粒子瞬间走完剩余步数
  const finish2d = () => {
    setRunning2d(false)
    const w2 = data.current.w2
    cancelAnimationFrame(w2.raf)
    const remain = TRef.current - (w2.xs.length - 1)
    if (remain <= 0) return
    const isPm1 = stepRef.current.id === 'pm1'
    let x = w2.xs[w2.xs.length - 1]
    let y = w2.ys[w2.ys.length - 1]
    for (let i = 0; i < remain; i++) {
      if (isPm1) {
        const dir = (Math.random() * 4) | 0
        if (dir === 0) x += 1
        else if (dir === 1) x -= 1
        else if (dir === 2) y += 1
        else y -= 1
      } else {
        x += normal01()
        y += normal01()
      }
      w2.xs.push(x)
      w2.ys.push(y)
    }
    drawWalk2d()
    setStats2d({ k: w2.xs.length - 1, r: Math.hypot(x, y) })
  }

  const reset2d = () => {
    setRunning2d(false)
    const d = data.current
    cancelAnimationFrame(d.w2.raf)
    d.w2 = { xs: [0], ys: [0], carry: 0, last: 0, raf: 0 }
    setStats2d({ k: 0, r: 0 })
    drawWalk2d()
  }

  const onHistMove = (e) => {
    const samples = data.current.endPos
    if (!samples || !samples.length) return
    const rect = histCanvasRef.current.getBoundingClientRect()
    const px = e.clientX - rect.left
    const plotW = HIST_W - PAD.l - PAD.r
    const b = Math.floor(((px - PAD.l) / plotW) * BINS)
    if (b < 0 || b >= BINS) {
      onHistLeave()
      return
    }
    const sd = Math.sqrt(TRef.current)
    const lo = -4 * sd
    const binW = (8 * sd) / BINS
    let count = 0
    for (const v of samples) {
      if (v >= lo + b * binW && v < lo + (b + 1) * binW) count++
    }
    hoverBinRef.current = b
    setTooltip({
      x: PAD.l + ((b + 0.5) / BINS) * plotW,
      y: PAD.t,
      text: `[${(lo + b * binW).toFixed(1)}, ${(lo + (b + 1) * binW).toFixed(1)}) · ${count} 条`,
    })
    drawHist()
  }

  const onHistLeave = () => {
    hoverBinRef.current = -1
    setTooltip(null)
    drawHist()
  }

  const done2d = stats2d.k >= T

  return (
    <div className="experiment">
      {/* 控制面板 */}
      <aside className="panel">
        <h2>控制面板</h2>

        <div className="control">
          <label>步长分布</label>
          <div className="dist-grid">
            {STEPS.map((s) => (
              <button
                key={s.id}
                className={`dist-btn${s.id === stepId ? ' active' : ''}`}
                onClick={() => setStepId(s.id)}
              >
                {s.name}
              </button>
            ))}
          </div>
          <div className="hint">两者 σ = 1,包络线均为 ±√t</div>
        </div>

        <div className="control">
          <label>
            步数 t <b>{T}</b>
          </label>
          <input
            type="range"
            min={100}
            max={2000}
            step={50}
            value={T}
            onChange={(e) => setT(Number(e.target.value))}
          />
        </div>

        <div className="control">
          <label>
            一维路径数 <b>{nPaths}</b>
          </label>
          <input
            type="range"
            min={10}
            max={200}
            step={10}
            value={nPaths}
            onChange={(e) => setNPaths(Number(e.target.value))}
          />
        </div>

        <div className="control">
          <label>直方图样本数</label>
          <NumField
            value={M}
            min={M_MIN}
            max={M_MAX}
            step={1000}
            onCommit={setM}
            ariaLabel="直方图样本数"
          />
          <div className="hint">范围 100 ~ 20,000</div>
        </div>

        <div className="control">
          <label>参数预设</label>
          <div className="preset-row">
            {PRESETS.map((p) => (
              <button
                key={p.name}
                className="chip"
                onClick={() => {
                  setStepId(p.step)
                  setT(p.T)
                  setNPaths(p.paths)
                  setM(p.M)
                }}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        <div className="buttons">
          <button className="btn primary" onClick={regenAll}>
            重新模拟
          </button>
        </div>

        <div className="control" style={{ marginTop: 20 }}>
          <label>
            二维动画速度 <b>{speed2d} 步/秒</b>
          </label>
          <input
            type="range"
            min={10}
            max={2000}
            step={10}
            value={speed2d}
            onChange={(e) => setSpeed2d(Number(e.target.value))}
          />
        </div>

        <div className="buttons">
          <button
            className="btn primary"
            disabled={done2d && !running2d}
            onClick={() => setRunning2d((r) => !r)}
          >
            {running2d ? '暂停游走' : stats2d.k > 0 && !done2d ? '继续游走' : '开始游走'}
          </button>
          <button className="btn" disabled={done2d} onClick={finish2d}>
            极速
          </button>
          <button className="btn" onClick={reset2d}>
            重置粒子
          </button>
        </div>

        <div className="legend">
          <span>
            <i className="swatch" style={{ background: '#3987e5' }} /> 模拟
          </span>
          <span>
            <i className="swatch" style={{ background: C.ref }} /> ±√t 包络
          </span>
          <span>
            <i className="swatch" style={{ background: C.curve }} /> 理论正态
          </span>
        </div>
      </aside>

      {/* 可视化区 */}
      <section className="viz" style={{ alignItems: 'stretch' }}>
        <div className="chart-box" style={{ width: '100%' }}>
          <h3>
            一维随机游走 · {nPaths} 条路径,{T} 步
          </h3>
          <div ref={linesWrapRef} style={{ width: '100%' }}>
            <canvas ref={linesCanvasRef} aria-label="一维随机游走多条轨迹,叠加正负根号 t 包络线" />
          </div>
        </div>

        <div className="charts-row" style={{ marginTop: 8 }}>
          <div className="chart-box">
            <h3>
              二维随机游走(暗 → 亮 = 时间先后)
            </h3>
            <canvas ref={walk2dCanvasRef} aria-label="二维随机游走轨迹动画,颜色随时间渐变" />
          </div>
          <div className="chart-box">
            <h3>t = {T} 时刻位置分布({M.toLocaleString('zh-CN')} 条游走)</h3>
            <div className="chart-wrap">
              <canvas
                ref={histCanvasRef}
                onMouseMove={onHistMove}
                onMouseLeave={onHistLeave}
                aria-label="一维随机游走末位置直方图,叠加理论正态曲线"
              />
              {tooltip && (
                <div className="chart-tooltip" style={{ left: tooltip.x, top: tooltip.y - 6 }}>
                  {tooltip.text}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 统计结果区 */}
      <section className="stats">
        <div className="stat-tile">
          <div className="stat-label">末位置均值</div>
          <div className="stat-value">
            {histStats.mean !== null ? histStats.mean.toFixed(3) : '—'}
          </div>
          <div className="stat-sub">理论 0</div>
        </div>
        <div className="stat-tile">
          <div className="stat-label">末位置标准差</div>
          <div className="stat-value">{histStats.sd !== null ? histStats.sd.toFixed(3) : '—'}</div>
          <div className="stat-sub">理论 √t = {Math.sqrt(T).toFixed(3)}</div>
        </div>
        <div className="stat-tile">
          <div className="stat-label">二维已走步数</div>
          <div className="stat-value">{stats2d.k.toLocaleString('zh-CN')}</div>
          <div className="stat-sub">上限 {T.toLocaleString('zh-CN')} 步</div>
        </div>
        <div className="stat-tile">
          <div className="stat-label">二维离原点距离</div>
          <div className="stat-value">{stats2d.r.toFixed(2)}</div>
          <div className="stat-sub">
            理论 RMS √t = {stats2d.k > 0 ? Math.sqrt(stats2d.k).toFixed(2) : '—'}
          </div>
        </div>
      </section>

      <MathCard>
        <p>
          一维随机游走 <Tex tex="S_t = \sum_{i=1}^{t} X_i" />,步长{' '}
          <Tex tex="X_i" /> 独立同分布且 <Tex tex="E[X_i]=0" />,
          <Tex tex="\mathrm{Var}(X_i)=\sigma^2" />(本实验两种步长均取{' '}
          <Tex tex="\sigma = 1" />)。则:
        </p>
        <Tex block tex="E[S_t] = 0, \qquad \mathrm{Var}(S_t) = \sigma^2 t, \qquad \mathrm{sd}(S_t) = \sigma\sqrt{t}" />
        <p>
          这就是 <Tex tex="\pm\sqrt{t}" /> 包络的含义:它是一个标准差带,轨迹以{' '}
          <Tex tex="\sqrt{t}" /> 的速率扩散(而非线性)。由中心极限定理,固定时刻 t:
        </p>
        <Tex block tex="\frac{S_t}{\sigma\sqrt{t}} \xrightarrow{d} N(0,1), \qquad S_t \approx N(0, \sigma^2 t)" />
        <p>
          右下直方图对比的正是 <Tex tex="N(0, t)" />。二维格点游走中位移满足{' '}
          <Tex tex="E\big[\lVert R_t \rVert^2\big] = t" />,故离原点的均方根距离为{' '}
          <Tex tex="\sqrt{t}" /> —— 布朗运动的雏形。
        </p>
      </MathCard>
    </div>
  )
}
