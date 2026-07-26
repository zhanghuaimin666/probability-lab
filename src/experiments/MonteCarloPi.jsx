import { useCallback, useEffect, useRef, useState } from 'react'
import { setupCanvas } from '../lib/canvas.js'
import { THEME as T } from '../lib/theme.js'
import MathCard, { Tex } from '../components/MathCard.jsx'
import NumField from '../components/NumField.jsx'

const PI = Math.PI
const TARGET_MIN = 1000
const TARGET_MAX = 1000000
const CANVAS_SIZE = 480 // 撒点画布 CSS 尺寸(正方形)
const CHART_HEIGHT = 240
const PAD = { l: 56, r: 20, t: 14, b: 30 }

const C = {
  inside: T.blue,
  outside: T.red,
  curve: T.blue,
  ref: T.ref,
  grid: T.grid,
  axis: T.axis,
  tick: T.tick,
  surface: T.surface,
}

const PRESETS = [
  { name: '课堂演示', speed: 1000, target: 20000 },
  { name: '慢动作', speed: 100, target: 5000 },
  { name: '高精度', speed: 50000, target: 500000 },
]

function fmtCount(n) {
  if (n >= 10000 && n % 1000 === 0) return `${n / 10000} 万`
  return n.toLocaleString('zh-CN')
}

export default function MonteCarloPi() {
  const pointCanvasRef = useRef(null)
  const chartCanvasRef = useRef(null)
  const chartWrapRef = useRef(null)

  const pointCtxRef = useRef(null)
  const chartCtxRef = useRef(null)
  const chartSizeRef = useRef({ w: 0, h: CHART_HEIGHT })

  const [running, setRunning] = useState(false)
  const [speed, setSpeed] = useState(2000)
  const [target, setTarget] = useState(50000)
  const [stats, setStats] = useState({ total: 0, inside: 0 })
  const [tooltip, setTooltip] = useState(null)

  const speedRef = useRef(speed)
  const targetRef = useRef(target)
  const hoverRef = useRef(null)
  // 模拟状态放 ref,动画循环里不走 React 渲染
  const sim = useRef({ total: 0, inside: 0, carry: 0, last: 0, raf: 0, history: [] })

  speedRef.current = speed
  targetRef.current = target

  const drawGuide = useCallback(() => {
    const ctx = pointCtxRef.current
    if (!ctx) return
    const s = CANVAS_SIZE
    ctx.fillStyle = C.surface
    ctx.fillRect(0, 0, s, s)
    ctx.strokeStyle = C.axis
    ctx.lineWidth = 1
    ctx.strokeRect(0.5, 0.5, s - 1, s - 1)
    ctx.beginPath()
    ctx.arc(s / 2, s / 2, s / 2 - 0.5, 0, PI * 2)
    ctx.stroke()
  }, [])

  const drawChart = useCallback(() => {
    const ctx = chartCtxRef.current
    if (!ctx) return
    const { w, h } = chartSizeRef.current
    const hist = sim.current.history
    const plotW = w - PAD.l - PAD.r
    const plotH = h - PAD.t - PAD.b

    ctx.clearRect(0, 0, w, h)

    // y 轴范围:围绕 π 自适应,忽略前 50 个点的剧烈波动,并做硬性截断
    let lo = PI - 0.1
    let hi = PI + 0.1
    for (const p of hist) {
      if (p.n >= 50) {
        if (p.est < lo) lo = p.est
        if (p.est > hi) hi = p.est
      }
    }
    lo = Math.max(2.4, lo - 0.06)
    hi = Math.min(4.0, hi + 0.06)

    const xmax = Math.max(sim.current.total, 100)
    const X = (n) => PAD.l + (n / xmax) * plotW
    const Y = (v) => PAD.t + (1 - (v - lo) / (hi - lo)) * plotH

    // 网格 + y 刻度(弱化)
    ctx.font = '11px "Segoe UI", system-ui, sans-serif'
    ctx.fillStyle = C.tick
    const ySteps = 4
    for (let i = 0; i <= ySteps; i++) {
      const v = lo + ((hi - lo) * i) / ySteps
      const y = Y(v)
      ctx.strokeStyle = C.grid
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(PAD.l, y)
      ctx.lineTo(w - PAD.r, y)
      ctx.stroke()
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(v.toFixed(2), PAD.l - 8, y)
    }

    // x 刻度:0 与当前最大点数
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText('0', PAD.l, h - PAD.b + 8)
    ctx.textAlign = 'right'
    ctx.fillText(`${xmax.toLocaleString('zh-CN')} 点`, w - PAD.r, h - PAD.b + 8)

    // π 真值参考线(虚线,中性色)
    const yPi = Y(PI)
    ctx.strokeStyle = C.ref
    ctx.lineWidth = 1
    ctx.setLineDash([5, 4])
    ctx.beginPath()
    ctx.moveTo(PAD.l, yPi)
    ctx.lineTo(w - PAD.r, yPi)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = C.ref
    ctx.textAlign = 'right'
    ctx.textBaseline = 'bottom'
    ctx.fillText('π = 3.14159', w - PAD.r, yPi - 3)

    // 收敛曲线(裁剪到绘图区,早期估值可能超出 y 范围)
    if (hist.length >= 2) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(PAD.l, PAD.t, plotW, plotH)
      ctx.clip()
      ctx.strokeStyle = C.curve
      ctx.lineWidth = 2
      ctx.lineJoin = 'round'
      ctx.beginPath()
      hist.forEach((p, i) => {
        const x = X(p.n)
        const y = Y(p.est)
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      })
      ctx.stroke()
      ctx.restore()
    }

    // 悬停十字线 + 采样点
    const hov = hoverRef.current
    if (hov) {
      const x = X(hov.n)
      const y = Y(hov.est)
      ctx.strokeStyle = C.ref
      ctx.lineWidth = 1
      ctx.setLineDash([3, 3])
      ctx.beginPath()
      ctx.moveTo(x, PAD.t)
      ctx.lineTo(x, h - PAD.b)
      ctx.stroke()
      ctx.setLineDash([])
      if (y >= PAD.t && y <= h - PAD.b) {
        ctx.fillStyle = C.curve
        ctx.beginPath()
        ctx.arc(x, y, 4, 0, PI * 2)
        ctx.fill()
        ctx.strokeStyle = C.surface
        ctx.lineWidth = 2
        ctx.stroke()
      }
    }
  }, [])

  // 初始化两块画布
  useEffect(() => {
    pointCtxRef.current = setupCanvas(pointCanvasRef.current, CANVAS_SIZE, CANVAS_SIZE)
    drawGuide()

    const resizeChart = () => {
      const w = chartWrapRef.current.clientWidth
      chartSizeRef.current = { w, h: CHART_HEIGHT }
      chartCtxRef.current = setupCanvas(chartCanvasRef.current, w, CHART_HEIGHT)
      drawChart()
    }
    resizeChart()
    const ro = new ResizeObserver(resizeChart)
    ro.observe(chartWrapRef.current)
    return () => ro.disconnect()
  }, [drawGuide, drawChart])

  // 动画主循环:按速度分批撒点,增量绘制,不重绘旧点
  useEffect(() => {
    if (!running) return
    const s = sim.current
    s.last = 0

    const tick = (t) => {
      if (!s.last) s.last = t
      const dt = Math.min((t - s.last) / 1000, 0.1)
      s.last = t

      const want = speedRef.current * dt + s.carry
      let n = Math.floor(want)
      s.carry = want - n
      n = Math.max(0, Math.min(n, targetRef.current - s.total))

      if (n > 0) {
        const ctx = pointCtxRef.current
        const size = CANVAS_SIZE
        const ins = []
        const outs = []
        for (let i = 0; i < n; i++) {
          const x = Math.random()
          const y = Math.random()
          const dx = x - 0.5
          const dy = y - 0.5
          if (dx * dx + dy * dy <= 0.25) {
            s.inside++
            ins.push(x, y)
          } else {
            outs.push(x, y)
          }
        }
        s.total += n

        ctx.fillStyle = C.inside
        for (let i = 0; i < ins.length; i += 2) {
          ctx.fillRect(ins[i] * size - 1, ins[i + 1] * size - 1, 2, 2)
        }
        ctx.fillStyle = C.outside
        for (let i = 0; i < outs.length; i += 2) {
          ctx.fillRect(outs[i] * size - 1, outs[i + 1] * size - 1, 2, 2)
        }

        // 记录收敛历史,超长时隔点抽稀,始终保留末样本
        s.history.push({ n: s.total, est: (4 * s.inside) / s.total })
        if (s.history.length > 3000) {
          s.history = s.history.filter((_, i) => i % 2 === 0 || i === s.history.length - 1)
        }

        drawChart()
        setStats({ total: s.total, inside: s.inside })
      }

      if (s.total >= targetRef.current) {
        setRunning(false)
        return
      }
      s.raf = requestAnimationFrame(tick)
    }

    s.raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(s.raf)
  }, [running, drawChart])

  // 极速模式:同步跑完剩余点数,不做动画
  const fastRun = () => {
    setRunning(false)
    const s = sim.current
    cancelAnimationFrame(s.raf)
    const ctx = pointCtxRef.current
    const size = CANVAS_SIZE
    let remain = targetRef.current - s.total
    if (remain <= 0) return
    const CHUNK = 20000
    while (remain > 0) {
      const n = Math.min(CHUNK, remain)
      const ins = []
      const outs = []
      for (let i = 0; i < n; i++) {
        const x = Math.random()
        const y = Math.random()
        const dx = x - 0.5
        const dy = y - 0.5
        if (dx * dx + dy * dy <= 0.25) {
          s.inside++
          ins.push(x, y)
        } else {
          outs.push(x, y)
        }
      }
      s.total += n
      remain -= n
      ctx.fillStyle = C.inside
      for (let i = 0; i < ins.length; i += 2) {
        ctx.fillRect(ins[i] * size - 1, ins[i + 1] * size - 1, 2, 2)
      }
      ctx.fillStyle = C.outside
      for (let i = 0; i < outs.length; i += 2) {
        ctx.fillRect(outs[i] * size - 1, outs[i + 1] * size - 1, 2, 2)
      }
      s.history.push({ n: s.total, est: (4 * s.inside) / s.total })
    }
    if (s.history.length > 3000) {
      s.history = s.history.filter((_, i) => i % 2 === 0 || i === s.history.length - 1)
    }
    drawChart()
    setStats({ total: s.total, inside: s.inside })
  }

  const reset = () => {
    setRunning(false)
    const s = sim.current
    cancelAnimationFrame(s.raf)
    s.total = 0
    s.inside = 0
    s.carry = 0
    s.last = 0
    s.history = []
    hoverRef.current = null
    setTooltip(null)
    setStats({ total: 0, inside: 0 })
    drawGuide()
    drawChart()
  }

  const onChartMove = (e) => {
    const hist = sim.current.history
    if (!hist.length) return
    const rect = chartCanvasRef.current.getBoundingClientRect()
    const px = e.clientX - rect.left
    const { w } = chartSizeRef.current
    const xmax = Math.max(sim.current.total, 100)
    const nAt = ((px - PAD.l) / (w - PAD.l - PAD.r)) * xmax
    // 历史按点数递增,二分找最近样本
    let a = 0
    let b = hist.length - 1
    while (a < b) {
      const m = (a + b) >> 1
      if (hist[m].n < nAt) a = m + 1
      else b = m
    }
    const cand = hist[a]
    const prev = hist[a - 1]
    const best = prev && nAt - prev.n < cand.n - nAt ? prev : cand
    hoverRef.current = best
    const x = PAD.l + (best.n / xmax) * (w - PAD.l - PAD.r)
    setTooltip({ x, y: PAD.t, n: best.n, est: best.est })
    if (!running) drawChart()
  }

  const onChartLeave = () => {
    hoverRef.current = null
    setTooltip(null)
    if (!running) drawChart()
  }

  const est = stats.total > 0 ? (4 * stats.inside) / stats.total : null
  const err = est !== null ? Math.abs(est - PI) : null
  const done = stats.total >= target
  const progress = Math.min(1, stats.total / Math.max(target, 1))

  return (
    <div className="experiment">
      {/* 控制面板 */}
      <aside className="panel">
        <h2>控制面板</h2>

        <div className="control">
          <label>
            撒点速度 <b>{fmtCount(speed)} 点/秒</b>
          </label>
          <input
            type="range"
            min={100}
            max={50000}
            step={100}
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          />
          <div className="hint">运行中可实时调整</div>
        </div>

        <div className="control">
          <label>总点数</label>
          <NumField
            value={target}
            min={TARGET_MIN}
            max={TARGET_MAX}
            step={1000}
            onCommit={setTarget}
            ariaLabel="总点数"
          />
          <div className="hint">范围 1,000 ~ 1,000,000</div>
        </div>

        <div className="control">
          <label>参数预设</label>
          <div className="preset-row">
            {PRESETS.map((p) => (
              <button
                key={p.name}
                className="chip"
                onClick={() => {
                  setSpeed(p.speed)
                  setTarget(p.target)
                  reset()
                }}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        <div className="buttons">
          <button
            className="btn primary"
            disabled={done && !running}
            onClick={() => setRunning((r) => !r)}
          >
            {running ? '暂停' : stats.total > 0 ? '继续' : '开始'}
          </button>
          <button className="btn" disabled={done} onClick={fastRun}>
            极速
          </button>
          <button className="btn" onClick={reset}>
            重置
          </button>
        </div>

        <div className="legend">
          <span>
            <i className="swatch" style={{ background: C.inside }} /> 圆内
          </span>
          <span>
            <i className="swatch" style={{ background: C.outside }} /> 圆外
          </span>
        </div>
      </aside>

      {/* 可视化区 */}
      <section className="viz">
        <canvas ref={pointCanvasRef} aria-label="蒙特卡洛撒点画布:单位正方形与内切圆" />
        <div className="progress-track" aria-hidden="true">
          <div className="progress-fill" style={{ width: `${progress * 100}%` }} />
        </div>
      </section>

      {/* 统计结果区 */}
      <section className="stats">
        <div className="stat-tile">
          <div className="stat-label">总点数</div>
          <div className="stat-value">{stats.total.toLocaleString('zh-CN')}</div>
          <div className="stat-sub">目标 {fmtCount(target)}</div>
        </div>
        <div className="stat-tile">
          <div className="stat-label">圆内点数</div>
          <div className="stat-value">{stats.inside.toLocaleString('zh-CN')}</div>
          <div className="stat-sub">
            占比 {stats.total > 0 ? ((stats.inside / stats.total) * 100).toFixed(2) : '—'}%
          </div>
        </div>
        <div className="stat-tile">
          <div className="stat-label">π 估算值</div>
          <div className="stat-value">{est !== null ? est.toFixed(5) : '—'}</div>
          <div className="stat-sub">4 × 圆内 / 总数</div>
        </div>
        <div className="stat-tile">
          <div className="stat-label">绝对误差</div>
          <div className="stat-value">{err !== null ? err.toFixed(5) : '—'}</div>
          <div className="stat-sub">
            相对误差 {err !== null ? ((err / PI) * 100).toFixed(3) : '—'}%
          </div>
        </div>
      </section>

      {/* 收敛曲线 */}
      <section className="chart-card">
        <h2>π 估算值收敛曲线</h2>
        <div className="chart-wrap" ref={chartWrapRef}>
          <canvas
            ref={chartCanvasRef}
            onMouseMove={onChartMove}
            onMouseLeave={onChartLeave}
            aria-label="估算值随点数变化的收敛曲线,含 π 真值参考线"
          />
          {tooltip && (
            <div className="chart-tooltip" style={{ left: tooltip.x, top: tooltip.y - 6 }}>
              <span className="tt-muted">第 {tooltip.n.toLocaleString('zh-CN')} 点</span>
              {'  '}π ≈ {tooltip.est.toFixed(5)}
            </div>
          )}
        </div>
      </section>

      <MathCard>
        <p>
          在单位正方形内均匀撒点,点落入内切圆(半径 1/2)的概率等于面积之比:
        </p>
        <Tex
          block
          tex="P(\text{圆内}) = \frac{\pi (1/2)^2}{1^2} = \frac{\pi}{4}"
        />
        <p>
          由<strong>强大数定律</strong>,设第 <Tex tex="i" /> 个点是否落入圆内为{' '}
          <Tex tex="X_i \sim \mathrm{Bernoulli}(\pi/4)" />,则频率几乎必然收敛:
        </p>
        <Tex
          block
          tex="\hat{p}_N = \frac{1}{N}\sum_{i=1}^{N} X_i \xrightarrow{\text{a.s.}} \frac{\pi}{4}, \qquad \hat{\pi}_N = 4\hat{p}_N \to \pi"
        />
        <p>估计量的标准差决定收敛速度(这就是曲线越来越"稳"的原因):</p>
        <Tex
          block
          tex="\mathrm{sd}(\hat{\pi}_N) = 4\sqrt{\frac{p(1-p)}{N}} = \sqrt{\frac{\pi(4-\pi)}{N}} \approx \frac{1.64}{\sqrt{N}}"
        />
        <p>
          点数放大 100 倍,误差只缩小 10 倍 —— 蒙特卡洛方法典型的{' '}
          <Tex tex="O(1/\sqrt{N})" /> 收敛。
        </p>
      </MathCard>
    </div>
  )
}
