import { useEffect, useMemo, useRef, useState } from 'react'
import { setupCanvas } from '../lib/canvas.js'
import { THEME as T } from '../lib/theme.js'
import { CATALOG, GROUPS, defaultParams } from '../distributions/catalog.js'
import MathCard, { Tex } from '../components/MathCard.jsx'

const CHART_W = 380
const CHART_H = 240
const PAD = { l: 50, r: 14, t: 16, b: 28 }
const GRID_N = 240

const C = {
  data: T.blue,
  fill: 'rgba(57, 135, 229, 0.22)',
  ref: T.ref,
  grid: T.grid,
  axis: T.axis,
  tick: T.tick,
  surface: T.surface,
}

function fmtTick(v) {
  const a = Math.abs(v)
  if (a >= 100) return v.toFixed(0)
  if (a >= 10) return v.toFixed(1)
  return v.toFixed(2)
}

// 计算密度数据:离散 → {ks, ps};连续 → {xs, ys, lo, hi}
function computeDensity(dist, p) {
  if (dist.type === 'discrete') {
    const { kMin, kMax } = dist.support(p)
    const ks = []
    const ps = []
    for (let k = kMin; k <= kMax; k++) {
      ks.push(k)
      ps.push(dist.pmf(k, p))
    }
    return { ks, ps, kMin, kMax }
  }
  const [lo, hi] = dist.range(p)
  const dx = (hi - lo) / GRID_N
  const xs = []
  const ys = []
  for (let i = 0; i <= GRID_N; i++) {
    const x = lo + dx * (i === 0 ? 0.25 : i === GRID_N ? i - 0.25 : i) // 端点内缩避开 0 处发散
    xs.push(x)
    ys.push(dist.pdf(x, p))
  }
  return { xs, ys, lo, hi, dx }
}

// 连续 CDF:从显示区左侧再向外延伸一段做梯形积分,吸收左尾
function computeCDF(dist, p, dens) {
  if (dist.type === 'discrete') {
    let c = 0
    return dens.ps.map((v) => (c += v))
  }
  const { lo, hi } = dens
  const ext = hi - lo
  const start = lo - ext
  const n = GRID_N * 2
  const dx = (hi - start) / n
  const cdf = []
  let acc = 0
  let prev = dist.pdf(start, p)
  for (let i = 1; i <= n; i++) {
    const x = start + dx * i
    const cur = dist.pdf(x, p)
    acc += ((prev + cur) / 2) * dx
    prev = cur
    if (x >= lo - 1e-9) cdf.push({ x, F: Math.min(1, acc) })
  }
  return cdf
}

function drawFrame(ctx, w, h, yMax, yTicks, xLabels) {
  ctx.fillStyle = C.surface
  ctx.fillRect(0, 0, w, h)
  ctx.font = '11px "Segoe UI", system-ui, sans-serif'
  const plotH = h - PAD.t - PAD.b
  const Y = (v) => PAD.t + (1 - v / yMax) * plotH
  for (const v of yTicks) {
    ctx.strokeStyle = C.grid
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(PAD.l, Y(v))
    ctx.lineTo(w - PAD.r, Y(v))
    ctx.stroke()
    ctx.fillStyle = C.tick
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillText(fmtTick(v), PAD.l - 8, Y(v))
  }
  ctx.fillStyle = C.tick
  ctx.textBaseline = 'top'
  const [x0, xm, x1] = xLabels
  ctx.textAlign = 'left'
  ctx.fillText(x0, PAD.l, h - PAD.b + 8)
  ctx.textAlign = 'center'
  ctx.fillText(xm, PAD.l + (w - PAD.l - PAD.r) / 2, h - PAD.b + 8)
  ctx.textAlign = 'right'
  ctx.fillText(x1, w - PAD.r, h - PAD.b + 8)
  return Y
}

export default function DistributionGallery() {
  const [distId, setDistId] = useState('normal')
  const [raw, setRaw] = useState(() => ({ __id: 'normal', ...defaultParams(CATALOG[7]) }))
  const densCanvasRef = useRef(null)
  const cdfCanvasRef = useRef(null)
  const densCtxRef = useRef(null)
  const cdfCtxRef = useRef(null)

  const dist = CATALOG.find((d) => d.id === distId)
  // 切换分布后 raw 尚未重置时,先用默认参数,避免键不匹配
  const params = useMemo(() => {
    const base = raw.__id === distId ? raw : { __id: distId, ...defaultParams(dist) }
    return dist.fix ? dist.fix(base) : base
  }, [raw, distId, dist])

  const selectDist = (id) => {
    setDistId(id)
    const d = CATALOG.find((x) => x.id === id)
    setRaw({ __id: id, ...defaultParams(d) })
  }

  useEffect(() => {
    densCtxRef.current = setupCanvas(densCanvasRef.current, CHART_W, CHART_H)
    cdfCtxRef.current = setupCanvas(cdfCanvasRef.current, CHART_W, CHART_H)
  }, [])

  // 参数或分布变化 → 重画 PMF/PDF 与 CDF
  useEffect(() => {
    const ctxD = densCtxRef.current
    const ctxC = cdfCtxRef.current
    if (!ctxD || !ctxC) return
    const w = CHART_W
    const h = CHART_H
    const plotW = w - PAD.l - PAD.r
    const dens = computeDensity(dist, params)
    const cdf = computeCDF(dist, params, dens)

    if (dist.type === 'discrete') {
      const { ks, ps, kMin, kMax } = dens
      const span = Math.max(1, kMax - kMin)
      const X = (k) => PAD.l + ((k - kMin) / span) * plotW * 0.94 + plotW * 0.03
      const yMax = Math.max(...ps) * 1.15 || 1
      const Y = drawFrame(ctxD, w, h, yMax, [0, yMax / 2, yMax], [
        String(kMin),
        `k(${dist.short})`,
        String(kMax),
      ])
      // PMF:竖线 + 端点圆点
      const bw = Math.max(2, Math.min(10, (plotW / (ks.length || 1)) * 0.4))
      ctxD.fillStyle = C.data
      for (let i = 0; i < ks.length; i++) {
        if (ps[i] <= 0) continue
        const x = X(ks[i])
        ctxD.fillRect(x - bw / 2, Y(ps[i]), bw, h - PAD.b - Y(ps[i]))
      }

      // CDF:阶梯函数
      const Yc = drawFrame(ctxC, w, h, 1.08, [0, 0.5, 1], [String(kMin), 'F(k)', String(kMax)])
      ctxC.strokeStyle = C.data
      ctxC.lineWidth = 2
      ctxC.lineJoin = 'round'
      ctxC.beginPath()
      let prevF = 0
      ctxC.moveTo(PAD.l, Yc(0))
      for (let i = 0; i < ks.length; i++) {
        const x = X(ks[i])
        ctxC.lineTo(x, Yc(prevF))
        ctxC.lineTo(x, Yc(cdf[i]))
        prevF = cdf[i]
      }
      ctxC.lineTo(w - PAD.r, Yc(prevF))
      ctxC.stroke()
    } else {
      const { xs, ys, lo, hi } = dens
      const X = (x) => PAD.l + ((x - lo) / (hi - lo)) * plotW
      // y 上限:98 分位截断,避免 Gamma/Beta 在 0 处发散拉爆纵轴
      const sorted = [...ys].sort((a, b) => a - b)
      const p98 = sorted[Math.floor(sorted.length * 0.98)]
      const yMax = Math.min(Math.max(...ys), p98 * 1.6) * 1.15 || 1
      const Y = drawFrame(ctxD, w, h, yMax, [0, yMax / 2, yMax], [
        fmtTick(lo),
        `x(${dist.short})`,
        fmtTick(hi),
      ])
      // PDF 曲线 + 填充(裁剪到绘图区)
      ctxD.save()
      ctxD.beginPath()
      ctxD.rect(PAD.l, PAD.t, plotW, h - PAD.t - PAD.b)
      ctxD.clip()
      ctxD.beginPath()
      ctxD.moveTo(X(xs[0]), Y(0))
      for (let i = 0; i < xs.length; i++) ctxD.lineTo(X(xs[i]), Y(Math.min(ys[i], yMax * 2)))
      ctxD.lineTo(X(xs[xs.length - 1]), Y(0))
      ctxD.closePath()
      ctxD.fillStyle = C.fill
      ctxD.fill()
      ctxD.beginPath()
      for (let i = 0; i < xs.length; i++) {
        const px = X(xs[i])
        const py = Y(Math.min(ys[i], yMax * 2))
        if (i === 0) ctxD.moveTo(px, py)
        else ctxD.lineTo(px, py)
      }
      ctxD.strokeStyle = C.data
      ctxD.lineWidth = 2
      ctxD.lineJoin = 'round'
      ctxD.stroke()
      ctxD.restore()

      // CDF
      const Yc = drawFrame(ctxC, w, h, 1.08, [0, 0.5, 1], [fmtTick(lo), 'F(x)', fmtTick(hi)])
      ctxC.strokeStyle = C.data
      ctxC.lineWidth = 2
      ctxC.lineJoin = 'round'
      ctxC.beginPath()
      for (let i = 0; i < cdf.length; i++) {
        const px = X(cdf[i].x)
        const py = Yc(cdf[i].F)
        if (i === 0) ctxC.moveTo(px, py)
        else ctxC.lineTo(px, py)
      }
      ctxC.stroke()
    }

    // 均值参考线(两图共用,存在时)
    const mu = dist.mean(params)
    if (mu !== null && Number.isFinite(mu)) {
      for (const ctx of [ctxD, ctxC]) {
        let px
        if (dist.type === 'discrete') {
          const { kMin, kMax } = dens
          const span = Math.max(1, kMax - kMin)
          px = PAD.l + ((mu - kMin) / span) * plotW * 0.94 + plotW * 0.03
        } else {
          px = PAD.l + ((mu - dens.lo) / (dens.hi - dens.lo)) * plotW
        }
        if (px < PAD.l || px > w - PAD.r) continue
        ctx.strokeStyle = C.ref
        ctx.lineWidth = 1
        ctx.setLineDash([4, 4])
        ctx.beginPath()
        ctx.moveTo(px, PAD.t)
        ctx.lineTo(px, h - PAD.b)
        ctx.stroke()
        ctx.setLineDash([])
        ctx.fillStyle = C.ref
        ctx.textAlign = 'center'
        ctx.textBaseline = 'bottom'
        ctx.fillText('E[X]', px, PAD.t + 1)
      }
    }
  }, [dist, params])

  const mean = dist.mean(params)
  const variance = dist.variance(params)

  return (
    <div className="gallery">
      {/* 左侧分布列表 */}
      <aside className="panel dist-list">
        {GROUPS.map((g) => (
          <div key={g.type}>
            <h2>{g.title}</h2>
            {CATALOG.filter((d) => d.type === g.type).map((d) => (
              <button
                key={d.id}
                className={`dist-item${d.id === distId ? ' active' : ''}`}
                onClick={() => selectDist(d.id)}
              >
                <span>{d.name}</span>
                <span className="dist-item-short">{d.short}</span>
              </button>
            ))}
          </div>
        ))}
      </aside>

      {/* 右侧详情 */}
      <div className="gallery-detail">
        <header className="gallery-header">
          <h2>
            {dist.name} <span className="badge">{dist.type === 'discrete' ? '离散型' : '连续型'}</span>
          </h2>
          <p className="classic-desc">{dist.scenario}</p>
        </header>

        {/* 参数滑块 */}
        <div className="panel">
          <div className="slider-grid">
            {dist.params.map((pd) => (
              <div className="control" key={pd.key}>
                <label>
                  {pd.label}{' '}
                  <b>{pd.step >= 1 ? params[pd.key] : Number(params[pd.key]).toFixed(2)}</b>
                </label>
                <input
                  type="range"
                  min={pd.min}
                  max={pd.max}
                  step={pd.step}
                  value={raw.__id === distId ? raw[pd.key] : pd.def}
                  onChange={(e) =>
                    setRaw((r) => ({
                      ...(r.__id === distId ? r : { __id: distId, ...defaultParams(dist) }),
                      [pd.key]: Number(e.target.value),
                    }))
                  }
                />
              </div>
            ))}
          </div>
          {dist.id === 'hypergeom' && (
            <div className="hint">K 与 n 自动限制不超过 N</div>
          )}
          {dist.id === 'uniform' && <div className="hint">b 自动保持大于 a</div>}
        </div>

        {/* 图像:密度 + CDF */}
        <div className="charts-row">
          <div className="chart-box">
            <h3>{dist.type === 'discrete' ? 'PMF 概率质量函数' : 'PDF 概率密度函数'}</h3>
            <canvas ref={densCanvasRef} aria-label={`${dist.name}的${dist.type === 'discrete' ? 'PMF' : 'PDF'}图像`} />
          </div>
          <div className="chart-box">
            <h3>CDF 累积分布函数</h3>
            <canvas ref={cdfCanvasRef} aria-label={`${dist.name}的 CDF 图像`} />
          </div>
        </div>

        {/* 数字特征 */}
        <section className="stats gallery-stats">
          <div className="stat-tile">
            <div className="stat-label">期望 E[X]</div>
            <div className="stat-value">
              {mean !== null && Number.isFinite(mean) ? mean.toFixed(4) : '不存在'}
            </div>
          </div>
          <div className="stat-tile">
            <div className="stat-label">方差 Var(X)</div>
            <div className="stat-value">
              {variance !== null && Number.isFinite(variance) ? variance.toFixed(4) : '不存在'}
            </div>
          </div>
          <div className="stat-tile">
            <div className="stat-label">标准差</div>
            <div className="stat-value">
              {variance !== null && Number.isFinite(variance)
                ? Math.sqrt(variance).toFixed(4)
                : '不存在'}
            </div>
          </div>
        </section>

        {/* 公式卡片 */}
        <MathCard title="公式与矩母函数" defaultOpen>
          <p>{dist.type === 'discrete' ? '概率质量函数:' : '概率密度函数:'}</p>
          <Tex block tex={dist.tex.pdf} />
          <p>期望与方差:</p>
          <Tex block tex={`${dist.tex.mean} \\qquad ${dist.tex.variance}`} />
          <p>矩母函数:</p>
          {dist.tex.mgf ? <Tex block tex={dist.tex.mgf} /> : <p>{dist.tex.mgfNote}</p>}
        </MathCard>
      </div>
    </div>
  )
}
