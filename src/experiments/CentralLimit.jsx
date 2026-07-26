import { useCallback, useEffect, useRef, useState } from 'react'
import { setupCanvas } from '../lib/canvas.js'
import { normal01 } from '../lib/random.js'
import { THEME as T } from '../lib/theme.js'
import MathCard, { Tex } from '../components/MathCard.jsx'
import NumField from '../components/NumField.jsx'

const POP_W = 300
const POP_H = 240
const HIST_W = 520
const HIST_H = 240
const PAD = { l: 46, r: 14, t: 16, b: 28 }
const BINS = 36

const C = {
  bar: T.blue,
  barFill: 'rgba(57, 135, 229, 0.85)',
  popFill: 'rgba(57, 135, 229, 0.22)',
  curve: T.orange,
  ref: T.ref,
  grid: T.grid,
  axis: T.axis,
  tick: T.tick,
  surface: T.surface,
  hint: T.hint,
}

const M_MIN = 100
const M_MAX = 20000

const PRESETS = [
  { name: '偏态冲击', dist: 'exp', n: 2, m: 5000 },
  { name: '双峰合一', dist: 'bimodal', n: 30, m: 5000 },
  { name: '经典教科书', dist: 'uniform', n: 30, m: 10000 },
]

const SQRT2PI = Math.sqrt(2 * Math.PI)
const phi = (x, mu, sd) => Math.exp(-0.5 * ((x - mu) / sd) ** 2) / (sd * SQRT2PI)

const DISTS = [
  {
    id: 'uniform',
    name: '均匀 U(0,1)',
    mu: 0.5,
    variance: 1 / 12,
    range: [-0.1, 1.1],
    kind: 'pdf',
    pdf: (x) => (x >= 0 && x <= 1 ? 1 : 0),
    sample: () => Math.random(),
  },
  {
    id: 'exp',
    name: '指数 Exp(1)',
    mu: 1,
    variance: 1,
    range: [0, 5],
    kind: 'pdf',
    pdf: (x) => (x >= 0 ? Math.exp(-x) : 0),
    sample: () => -Math.log(1 - Math.random()),
  },
  {
    id: 'bern',
    name: '伯努利 B(0.3)',
    mu: 0.3,
    variance: 0.3 * 0.7,
    range: [-0.3, 1.3],
    kind: 'pmf',
    pmf: [
      [0, 0.7],
      [1, 0.3],
    ],
    sample: () => (Math.random() < 0.3 ? 1 : 0),
  },
  {
    id: 'bimodal',
    name: '双峰混合',
    mu: 0.5,
    variance: 0.08 * 0.08 + 0.25 * 0.25,
    range: [-0.05, 1.05],
    kind: 'pdf',
    pdf: (x) => 0.5 * phi(x, 0.25, 0.08) + 0.5 * phi(x, 0.75, 0.08),
    sample: () => (Math.random() < 0.5 ? 0.25 : 0.75) + 0.08 * normal01(),
  },
]

export default function CentralLimit() {
  const popCanvasRef = useRef(null)
  const histCanvasRef = useRef(null)
  const popCtxRef = useRef(null)
  const histCtxRef = useRef(null)

  const [distId, setDistId] = useState('uniform')
  const [n, setN] = useState(5)
  const [m, setM] = useState(5000)
  const [speed, setSpeed] = useState(30)
  const [running, setRunning] = useState(false)
  const [stats, setStats] = useState({ count: 0, mean: null, sd: null })
  const [tooltip, setTooltip] = useState(null)

  const distRef = useRef(DISTS[0])
  const nRef = useRef(n)
  const mRef = useRef(m)
  const speedRef = useRef(speed)
  const runningRef = useRef(false)
  const generatedRef = useRef(false)
  const hoverBinRef = useRef(-1)
  // 抽样数据与动画状态,全部绕开 React 渲染
  const data = useRef({ means: [], sum: 0, sumSq: 0, carry: 0, last: 0, raf: 0 })

  distRef.current = DISTS.find((d) => d.id === distId)
  nRef.current = n
  mRef.current = m
  speedRef.current = speed
  runningRef.current = running

  const dist = distRef.current
  const se = Math.sqrt(dist.variance / n) // 理论标准误 σ/√n

  const pushStats = useCallback(() => {
    const d = data.current
    const M = d.means.length
    const mean = M > 0 ? d.sum / M : null
    const sd = M > 1 ? Math.sqrt((d.sumSq - (d.sum * d.sum) / M) / (M - 1)) : null
    setStats({ count: M, mean, sd })
  }, [])

  // 左图:总体分布形状
  const drawPop = useCallback(() => {
    const ctx = popCtxRef.current
    if (!ctx) return
    const dst = distRef.current
    const [x0, x1] = dst.range
    const w = POP_W
    const h = POP_H
    const plotW = w - PAD.l - PAD.r
    const plotH = h - PAD.t - PAD.b
    const X = (x) => PAD.l + ((x - x0) / (x1 - x0)) * plotW

    ctx.fillStyle = C.surface
    ctx.fillRect(0, 0, w, h)

    let ymax
    if (dst.kind === 'pmf') {
      ymax = Math.max(...dst.pmf.map(([, p]) => p)) * 1.2
    } else {
      ymax = 0
      for (let i = 0; i <= 200; i++) {
        ymax = Math.max(ymax, dst.pdf(x0 + ((x1 - x0) * i) / 200))
      }
      ymax *= 1.15
    }
    const Y = (v) => PAD.t + (1 - v / ymax) * plotH

    // 基线与 x 刻度
    ctx.strokeStyle = C.axis
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(PAD.l, h - PAD.b + 0.5)
    ctx.lineTo(w - PAD.r, h - PAD.b + 0.5)
    ctx.stroke()
    ctx.font = '11px "Segoe UI", system-ui, sans-serif'
    ctx.fillStyle = C.tick
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText(String(x0), PAD.l, h - PAD.b + 7)
    ctx.textAlign = 'right'
    ctx.fillText(String(x1), w - PAD.r, h - PAD.b + 7)

    if (dst.kind === 'pmf') {
      const bw = plotW * 0.06
      for (const [x, p] of dst.pmf) {
        const bx = X(x) - bw / 2
        const by = Y(p)
        ctx.fillStyle = C.barFill
        ctx.fillRect(bx, by, bw, h - PAD.b - by)
        ctx.fillStyle = C.tick
        ctx.textAlign = 'center'
        ctx.textBaseline = 'bottom'
        ctx.fillText(p.toFixed(1), X(x), by - 3)
      }
    } else {
      ctx.beginPath()
      ctx.moveTo(X(x0), h - PAD.b)
      for (let i = 0; i <= 200; i++) {
        const x = x0 + ((x1 - x0) * i) / 200
        ctx.lineTo(X(x), Y(dst.pdf(x)))
      }
      ctx.lineTo(X(x1), h - PAD.b)
      ctx.closePath()
      ctx.fillStyle = C.popFill
      ctx.fill()
      ctx.beginPath()
      for (let i = 0; i <= 200; i++) {
        const x = x0 + ((x1 - x0) * i) / 200
        const y = Y(dst.pdf(x))
        if (i === 0) ctx.moveTo(X(x), y)
        else ctx.lineTo(X(x), y)
      }
      ctx.strokeStyle = C.bar
      ctx.lineWidth = 2
      ctx.lineJoin = 'round'
      ctx.stroke()
    }

    // μ 参考线
    const xm = X(dst.mu)
    ctx.strokeStyle = C.ref
    ctx.lineWidth = 1
    ctx.setLineDash([4, 4])
    ctx.beginPath()
    ctx.moveTo(xm, PAD.t)
    ctx.lineTo(xm, h - PAD.b)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = C.ref
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    ctx.fillText(`μ = ${dst.mu}`, xm, PAD.t + 1)
  }, [])

  // 右图:样本均值直方图 + 理论正态曲线
  const drawHist = useCallback(() => {
    const ctx = histCtxRef.current
    if (!ctx) return
    const dst = distRef.current
    const nn = nRef.current
    const seNow = Math.sqrt(dst.variance / nn)
    const lo = dst.mu - 4 * seNow
    const hi = dst.mu + 4 * seNow
    const w = HIST_W
    const h = HIST_H
    const plotW = w - PAD.l - PAD.r
    const plotH = h - PAD.t - PAD.b
    const X = (x) => PAD.l + ((x - lo) / (hi - lo)) * plotW

    ctx.fillStyle = C.surface
    ctx.fillRect(0, 0, w, h)

    // 分箱(密度归一,面积 = 1,和理论密度同一量纲)
    const means = data.current.means
    const M = means.length
    const binW = (hi - lo) / BINS
    const counts = new Array(BINS).fill(0)
    for (let i = 0; i < M; i++) {
      let b = Math.floor((means[i] - lo) / binW)
      if (b < 0) b = 0
      else if (b >= BINS) b = BINS - 1
      counts[b]++
    }
    const density = counts.map((c) => (M > 0 ? c / (M * binW) : 0))
    const peak = phi(dst.mu, dst.mu, seNow)
    const ymax = Math.max(peak, ...density) * 1.15
    const Y = (v) => PAD.t + (1 - v / ymax) * plotH

    // 网格 + y 刻度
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
      ctx.fillText(v.toFixed(1), PAD.l - 8, y)
    }

    // x 刻度:lo / μ / hi
    const dec = seNow < 0.005 ? 4 : 3
    ctx.fillStyle = C.tick
    ctx.textBaseline = 'top'
    ctx.textAlign = 'left'
    ctx.fillText(lo.toFixed(dec), PAD.l, h - PAD.b + 8)
    ctx.textAlign = 'center'
    ctx.fillText(`μ = ${dst.mu}`, X(dst.mu), h - PAD.b + 8)
    ctx.textAlign = 'right'
    ctx.fillText(hi.toFixed(dec), w - PAD.r, h - PAD.b + 8)

    // 直方图
    const hov = hoverBinRef.current
    for (let b = 0; b < BINS; b++) {
      if (!counts[b]) continue
      const bx = X(lo + b * binW)
      const bw = plotW / BINS
      const by = Y(density[b])
      ctx.fillStyle = b === hov ? C.bar : C.barFill
      ctx.fillRect(bx + 0.5, by, bw - 1, h - PAD.b - by)
    }

    if (M === 0) {
      ctx.fillStyle = C.hint
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('点「极速生成」或「开始动画」查看样本均值分布', w / 2, h / 2)
      return
    }

    // 理论正态曲线 N(μ, σ²/n)
    ctx.strokeStyle = C.curve
    ctx.lineWidth = 2
    ctx.lineJoin = 'round'
    ctx.beginPath()
    for (let i = 0; i <= 160; i++) {
      const x = lo + ((hi - lo) * i) / 160
      const y = Y(phi(x, dst.mu, seNow))
      if (i === 0) ctx.moveTo(X(x), y)
      else ctx.lineTo(X(x), y)
    }
    ctx.stroke()
    ctx.fillStyle = C.curve
    ctx.textAlign = 'right'
    ctx.textBaseline = 'top'
    ctx.fillText('N(μ, σ²/n)', w - PAD.r - 4, PAD.t + 2)
  }, [])

  // 初始化画布
  useEffect(() => {
    popCtxRef.current = setupCanvas(popCanvasRef.current, POP_W, POP_H)
    histCtxRef.current = setupCanvas(histCanvasRef.current, HIST_W, HIST_H)
    drawPop()
    drawHist()
  }, [drawPop, drawHist])

  const generateAll = useCallback(() => {
    const dst = distRef.current
    const nn = nRef.current
    const d = data.current
    d.means = []
    d.sum = 0
    d.sumSq = 0
    for (let j = 0; j < mRef.current; j++) {
      let s = 0
      for (let i = 0; i < nn; i++) s += dst.sample()
      const mean = s / nn
      d.means.push(mean)
      d.sum += mean
      d.sumSq += mean * mean
    }
    generatedRef.current = true
    drawHist()
    pushStats()
  }, [drawHist, pushStats])

  const clearData = useCallback(() => {
    const d = data.current
    d.means = []
    d.sum = 0
    d.sumSq = 0
    d.carry = 0
    d.last = 0
  }, [])

  // 分布 / n 变化:清空旧均值(旧 n 下的均值失去意义)。
  // 非动画且此前生成过 → 立即按新参数重新生成,拖滑块即可实时看形状变化。
  const firstRun = useRef(true)
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false
      return
    }
    drawPop()
    clearData()
    if (generatedRef.current && !runningRef.current) {
      generateAll()
    } else {
      drawHist()
      pushStats()
    }
  }, [distId, n, drawPop, drawHist, clearData, generateAll, pushStats])

  // 动画模式:每帧按速度抽若干次,直方图逐渐堆起
  useEffect(() => {
    if (!running) return
    const d = data.current
    d.last = 0

    const tick = (t) => {
      if (!d.last) d.last = t
      const dt = Math.min((t - d.last) / 1000, 0.1)
      d.last = t

      const want = speedRef.current * dt + d.carry
      let k = Math.floor(want)
      d.carry = want - k
      k = Math.max(0, Math.min(k, mRef.current - d.means.length))

      if (k > 0) {
        const dst = distRef.current
        const nn = nRef.current
        for (let j = 0; j < k; j++) {
          let s = 0
          for (let i = 0; i < nn; i++) s += dst.sample()
          const mean = s / nn
          d.means.push(mean)
          d.sum += mean
          d.sumSq += mean * mean
        }
        generatedRef.current = true
        drawHist()
        pushStats()
      }

      if (d.means.length >= mRef.current) {
        setRunning(false)
        return
      }
      d.raf = requestAnimationFrame(tick)
    }

    d.raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(d.raf)
  }, [running, drawHist, pushStats])

  const reset = () => {
    setRunning(false)
    cancelAnimationFrame(data.current.raf)
    clearData()
    generatedRef.current = false
    hoverBinRef.current = -1
    setTooltip(null)
    drawHist()
    pushStats()
  }

  const onInstant = () => {
    setRunning(false)
    cancelAnimationFrame(data.current.raf)
    generateAll()
  }

  const onHistMove = (e) => {
    if (!data.current.means.length) return
    const rect = histCanvasRef.current.getBoundingClientRect()
    const px = e.clientX - rect.left
    const plotW = HIST_W - PAD.l - PAD.r
    const b = Math.floor(((px - PAD.l) / plotW) * BINS)
    if (b < 0 || b >= BINS) {
      onHistLeave()
      return
    }
    const dst = distRef.current
    const seNow = Math.sqrt(dst.variance / nRef.current)
    const lo = dst.mu - 4 * seNow
    const binW = (8 * seNow) / BINS
    let count = 0
    for (const v of data.current.means) {
      if (v >= lo + b * binW && v < lo + (b + 1) * binW) count++
    }
    hoverBinRef.current = b
    const dec = seNow < 0.005 ? 4 : 3
    setTooltip({
      x: PAD.l + ((b + 0.5) / BINS) * plotW,
      y: PAD.t,
      text: `[${(lo + b * binW).toFixed(dec)}, ${(lo + (b + 1) * binW).toFixed(dec)}) · ${count} 次`,
    })
    if (!runningRef.current) drawHist()
  }

  const onHistLeave = () => {
    hoverBinRef.current = -1
    setTooltip(null)
    if (!runningRef.current) drawHist()
  }

  const count = stats.count
  const done = count >= m

  return (
    <div className="experiment">
      {/* 控制面板 */}
      <aside className="panel">
        <h2>控制面板</h2>

        <div className="control">
          <label>总体分布</label>
          <div className="dist-grid">
            {DISTS.map((d) => (
              <button
                key={d.id}
                className={`dist-btn${d.id === distId ? ' active' : ''}`}
                onClick={() => setDistId(d.id)}
              >
                {d.name}
              </button>
            ))}
          </div>
        </div>

        <div className="control">
          <label>
            样本容量 n <b>{n}</b>
          </label>
          <input
            type="range"
            min={1}
            max={100}
            step={1}
            value={n}
            onChange={(e) => setN(Number(e.target.value))}
          />
          <div className="hint">拖动实时重抽,n 越大越接近正态</div>
        </div>

        <div className="control">
          <label>抽样次数 m</label>
          <NumField value={m} min={M_MIN} max={M_MAX} step={100} onCommit={setM} ariaLabel="抽样次数" />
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
                  generatedRef.current = true // 触发参数 effect 立即按新参数重抽
                  setRunning(false)
                  setDistId(p.dist)
                  setN(p.n)
                  setM(p.m)
                }}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        <div className="control">
          <label>
            动画速度 <b>{speed} 次/秒</b>
          </label>
          <input
            type="range"
            min={1}
            max={500}
            step={1}
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          />
        </div>

        <div className="buttons">
          <button className="btn primary" onClick={onInstant}>
            极速生成
          </button>
          <button
            className="btn"
            disabled={done && !running}
            onClick={() => setRunning((r) => !r)}
          >
            {running ? '暂停动画' : count > 0 && !done ? '继续动画' : '开始动画'}
          </button>
          <button className="btn" onClick={reset}>
            重置
          </button>
        </div>

        <div className="legend">
          <span>
            <i className="swatch" style={{ background: C.bar }} /> 样本均值直方图
          </span>
          <span>
            <i className="swatch" style={{ background: C.curve }} /> 理论正态
          </span>
        </div>
      </aside>

      {/* 可视化区:左总体分布,右均值直方图 */}
      <section className="viz">
        <div className="charts-row">
          <div className="chart-box">
            <h3>总体分布 · {dist.name}</h3>
            <canvas ref={popCanvasRef} aria-label={`总体分布形状:${dist.name}`} />
          </div>
          <div className="chart-box">
            <h3>
              样本均值分布(n = {n},已抽 {count.toLocaleString('zh-CN')} 次)
            </h3>
            <div className="chart-wrap">
              <canvas
                ref={histCanvasRef}
                onMouseMove={onHistMove}
                onMouseLeave={onHistLeave}
                aria-label="样本均值直方图,叠加理论正态曲线"
              />
              {tooltip && (
                <div className="chart-tooltip" style={{ left: tooltip.x, top: tooltip.y - 6 }}>
                  {tooltip.text}
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="progress-track" aria-hidden="true">
          <div
            className="progress-fill"
            style={{ width: `${Math.min(1, count / Math.max(m, 1)) * 100}%` }}
          />
        </div>
      </section>

      {/* 统计结果区 */}
      <section className="stats">
        <div className="stat-tile">
          <div className="stat-label">已抽样次数</div>
          <div className="stat-value">{count.toLocaleString('zh-CN')}</div>
          <div className="stat-sub">目标 {m.toLocaleString('zh-CN')} 次,每次 n = {n}</div>
        </div>
        <div className="stat-tile">
          <div className="stat-label">样本均值的均值</div>
          <div className="stat-value">{stats.mean !== null ? stats.mean.toFixed(4) : '—'}</div>
          <div className="stat-sub">理论 μ = {dist.mu}</div>
        </div>
        <div className="stat-tile">
          <div className="stat-label">样本均值的标准差</div>
          <div className="stat-value">{stats.sd !== null ? stats.sd.toFixed(4) : '—'}</div>
          <div className="stat-sub">理论 σ/√n = {se.toFixed(4)}</div>
        </div>
        <div className="stat-tile">
          <div className="stat-label">总体参数</div>
          <div className="stat-value">
            σ² = {dist.variance.toFixed(4)}
          </div>
          <div className="stat-sub">μ = {dist.mu},σ = {Math.sqrt(dist.variance).toFixed(4)}</div>
        </div>
      </section>

      <MathCard>
        <p>
          <strong>中心极限定理(Lindeberg–Lévy)</strong>:设{' '}
          <Tex tex="X_1, X_2, \ldots" /> 独立同分布,<Tex tex="E[X_i] = \mu" />,
          <Tex tex="\mathrm{Var}(X_i) = \sigma^2 < \infty" />,则样本均值标准化后依分布收敛于标准正态:
        </p>
        <Tex
          block
          tex="\frac{\bar{X}_n - \mu}{\sigma / \sqrt{n}} \xrightarrow{d} N(0, 1), \qquad \bar{X}_n = \frac{1}{n}\sum_{i=1}^{n} X_i"
        />
        <p>等价地,n 足够大时样本均值近似服从:</p>
        <Tex block tex="\bar{X}_n \;\overset{\text{approx}}{\sim}\; N\!\left(\mu,\; \frac{\sigma^2}{n}\right)" />
        <p>
          关键点:<strong>无论总体是什么形状</strong>(均匀、指数偏态、离散伯努利、双峰),均值分布都趋向同一个正态;直方图宽度按{' '}
          <Tex tex="\sigma/\sqrt{n}" /> 收窄 —— n 变 4 倍,宽度减半。右图橙色曲线正是{' '}
          <Tex tex="N(\mu, \sigma^2/n)" /> 的密度。
        </p>
      </MathCard>
    </div>
  )
}
