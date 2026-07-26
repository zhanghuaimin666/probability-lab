import { useCallback, useEffect, useRef, useState } from 'react'
import { setupCanvas } from '../lib/canvas.js'
import { THEME as T } from '../lib/theme.js'

const FONT = '11px "Segoe UI", system-ui, sans-serif'

const C = {
  hit: T.blue,
  bar: 'rgba(57, 135, 229, 0.85)',
  theory: T.orange,
  ref: T.ref,
  grid: T.grid,
  tick: T.tick,
  surface: T.surface,
  hint: T.hint,
  ink: T.ink,
}

/* ---------------- 三门问题模拟 ---------------- */

const MONTY_W = 320
const MONTY_H = 220

export function MontySim({ onStats }) {
  const canvasRef = useRef(null)
  const ctxRef = useRef(null)
  const [tally, setTally] = useState({ sw: { w: 0, t: 0 }, stay: { w: 0, t: 0 } })
  const [phase, setPhase] = useState('pick')
  const [picked, setPicked] = useState(-1)
  const [car, setCar] = useState(-1)
  const [opened, setOpened] = useState(-1)
  const [result, setResult] = useState(null)

  useEffect(() => {
    onStats?.(tally)
  }, [tally, onStats])

  const drawBars = useCallback((tl) => {
    const ctx = ctxRef.current
    if (!ctx) return
    const w = MONTY_W
    const h = MONTY_H
    const padL = 40
    const padB = 30
    const padT = 20
    const plotH = h - padT - padB
    const Y = (v) => padT + (1 - v) * plotH

    ctx.fillStyle = C.surface
    ctx.fillRect(0, 0, w, h)
    ctx.font = FONT

    for (const v of [0, 0.5, 1]) {
      ctx.strokeStyle = C.grid
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(padL, Y(v))
      ctx.lineTo(w - 10, Y(v))
      ctx.stroke()
      ctx.fillStyle = C.tick
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(v.toFixed(1), padL - 6, Y(v))
    }
    for (const [v, label] of [
      [1 / 3, '1/3'],
      [2 / 3, '2/3'],
    ]) {
      ctx.strokeStyle = C.ref
      ctx.setLineDash([4, 4])
      ctx.beginPath()
      ctx.moveTo(padL, Y(v))
      ctx.lineTo(w - 10, Y(v))
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = C.ref
      ctx.textAlign = 'left'
      ctx.fillText(label, w - 32, Y(v) - 7)
    }

    const items = [
      ['换门', tl.sw],
      ['不换门', tl.stay],
    ]
    const bw = 64
    const gap = 56
    const x0 = padL + (w - padL - 10 - (bw * 2 + gap)) / 2
    items.forEach(([name, s], i) => {
      const x = x0 + i * (bw + gap)
      ctx.fillStyle = C.tick
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      ctx.fillText(name, x + bw / 2, h - padB + 8)
      if (s.t > 0) {
        const rate = s.w / s.t
        const y = Y(rate)
        ctx.fillStyle = C.bar
        ctx.fillRect(x, y, bw, h - padB - y)
        ctx.fillStyle = C.ink
        ctx.textBaseline = 'bottom'
        ctx.fillText(`${(rate * 100).toFixed(1)}%`, x + bw / 2, y - 3)
      } else {
        ctx.fillStyle = C.hint
        ctx.textBaseline = 'bottom'
        ctx.fillText('—', x + bw / 2, Y(0) - 3)
      }
    })
  }, [])

  useEffect(() => {
    ctxRef.current = setupCanvas(canvasRef.current, MONTY_W, MONTY_H)
    drawBars(tally)
  }, [drawBars]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    drawBars(tally)
  }, [tally, drawBars])

  const record = (switched, win) => {
    setTally((tl) => {
      const key = switched ? 'sw' : 'stay'
      return { ...tl, [key]: { w: tl[key].w + (win ? 1 : 0), t: tl[key].t + 1 } }
    })
  }

  const pick = (i) => {
    if (phase !== 'pick') return
    const c = (Math.random() * 3) | 0
    const goats = [0, 1, 2].filter((d) => d !== i && d !== c)
    const o = goats[(Math.random() * goats.length) | 0]
    setPicked(i)
    setCar(c)
    setOpened(o)
    setPhase('decide')
  }

  const decide = (switchYes) => {
    const final = switchYes ? [0, 1, 2].find((d) => d !== picked && d !== opened) : picked
    const win = final === car
    record(switchYes, win)
    setResult({ switched: switchYes, win, final })
    setPhase('result')
  }

  const again = () => {
    setPhase('pick')
    setPicked(-1)
    setCar(-1)
    setOpened(-1)
    setResult(null)
  }

  const simulate = (times) => {
    let swW = 0
    let stayW = 0
    for (let j = 0; j < times; j++) {
      const c = (Math.random() * 3) | 0
      const p = (Math.random() * 3) | 0
      if (p === c) stayW++
      else swW++
    }
    setTally((tl) => ({
      sw: { w: tl.sw.w + swW, t: tl.sw.t + times },
      stay: { w: tl.stay.w + stayW, t: tl.stay.t + times },
    }))
  }

  const doorFace = (i) => {
    if (phase === 'result') return i === car ? '车' : '羊'
    if (i === opened) return '羊'
    return `门 ${i + 1}`
  }

  return (
    <div className="classic-grid">
      <div>
        <div className="doors">
          {[0, 1, 2].map((i) => (
            <button
              key={i}
              className={[
                'door',
                i === picked ? 'sel' : '',
                (phase !== 'pick' && i === opened) || phase === 'result' ? 'open' : '',
                phase === 'result' && i === car ? 'car' : '',
              ].join(' ')}
              disabled={phase !== 'pick'}
              onClick={() => pick(i)}
            >
              {doorFace(i)}
            </button>
          ))}
        </div>

        <div className="monty-msg">
          {phase === 'pick' && '点一扇门,亲手玩几局'}
          {phase === 'decide' &&
            `你选了门 ${picked + 1},主持人打开了门 ${opened + 1}(羊)。换吗?`}
          {phase === 'result' &&
            `${result.switched ? '换到' : '坚持'}门 ${result.final + 1} — ${
              result.win ? '中车,赢了!' : '是羊,输了。'
            }`}
        </div>

        <div className="buttons">
          {phase === 'decide' ? (
            <>
              <button className="btn primary" onClick={() => decide(true)}>
                换门
              </button>
              <button className="btn" onClick={() => decide(false)}>
                不换
              </button>
            </>
          ) : phase === 'result' ? (
            <button className="btn primary" onClick={again}>
              再来一局
            </button>
          ) : (
            <button className="btn primary" onClick={() => simulate(10000)}>
              一键模拟一万次
            </button>
          )}
          <button
            className="btn"
            onClick={() => {
              setTally({ sw: { w: 0, t: 0 }, stay: { w: 0, t: 0 } })
              again()
            }}
          >
            清零
          </button>
        </div>

        <div className="mini-stats">
          <div className="mini-stat">
            <span>换门</span>
            <b>{tally.sw.t > 0 ? `${((tally.sw.w / tally.sw.t) * 100).toFixed(1)}%` : '—'}</b>
            <span>
              {tally.sw.w.toLocaleString('zh-CN')} / {tally.sw.t.toLocaleString('zh-CN')}
            </span>
          </div>
          <div className="mini-stat">
            <span>不换门</span>
            <b>
              {tally.stay.t > 0 ? `${((tally.stay.w / tally.stay.t) * 100).toFixed(1)}%` : '—'}
            </b>
            <span>
              {tally.stay.w.toLocaleString('zh-CN')} / {tally.stay.t.toLocaleString('zh-CN')}
            </span>
          </div>
        </div>
      </div>
      <div className="classic-viz">
        <canvas ref={canvasRef} aria-label="换门与不换门胜率柱状图,含 1/3 与 2/3 参考线" />
      </div>
    </div>
  )
}

/* ---------------- 辛普森悖论模拟 ---------------- */

const SP_W = 560
const SP_H = 300
const SP_PAD = { l: 40, r: 10, t: 26, b: 46 }
// 各学院录取率固定:甲两个学院都更高
export const SIMPSON_RATES = {
  A: { sci: 0.85, art: 0.35 },
  B: { sci: 0.82, art: 0.3 },
}
const SP_TOTAL = 1000

export function SimpsonSim({ onStats }) {
  const canvasRef = useRef(null)
  const ctxRef = useRef(null)
  const [wA, setWA] = useState(10) // 甲:申请理学院的占比 %
  const [wB, setWB] = useState(90) // 乙:申请理学院的占比 %

  const overallA = (wA / 100) * SIMPSON_RATES.A.sci + (1 - wA / 100) * SIMPSON_RATES.A.art
  const overallB = (wB / 100) * SIMPSON_RATES.B.sci + (1 - wB / 100) * SIMPSON_RATES.B.art

  useEffect(() => {
    onStats?.({ wA, wB, overallA, overallB })
  }, [wA, wB, overallA, overallB, onStats])

  const draw = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    const w = SP_W
    const h = SP_H
    const plotH = h - SP_PAD.t - SP_PAD.b
    const Y = (v) => SP_PAD.t + (1 - v) * plotH
    const baseY = h - SP_PAD.b

    ctx.fillStyle = C.surface
    ctx.fillRect(0, 0, w, h)
    ctx.font = FONT

    // y 网格 0 / 50% / 100%
    for (const v of [0, 0.5, 1]) {
      ctx.strokeStyle = C.grid
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(SP_PAD.l, Y(v))
      ctx.lineTo(w - SP_PAD.r, Y(v))
      ctx.stroke()
      ctx.fillStyle = C.tick
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(`${v * 100}%`, SP_PAD.l - 6, Y(v))
    }

    // 三个区:理学院 / 文学院(柱宽 ∝ 申请人数)、整体(定宽,实时加权)
    const zones = [
      {
        title: '理学院',
        x0: 56,
        bars: [
          { rate: SIMPSON_RATES.A.sci, share: wA / 100, color: C.hit, name: '甲' },
          { rate: SIMPSON_RATES.B.sci, share: wB / 100, color: C.theory, name: '乙' },
        ],
      },
      {
        title: '文学院',
        x0: 240,
        bars: [
          { rate: SIMPSON_RATES.A.art, share: 1 - wA / 100, color: C.hit, name: '甲' },
          { rate: SIMPSON_RATES.B.art, share: 1 - wB / 100, color: C.theory, name: '乙' },
        ],
      },
      {
        title: '整体(加权平均)',
        x0: 428,
        bars: [
          { rate: overallA, share: null, color: C.hit, name: '甲' },
          { rate: overallB, share: null, color: C.theory, name: '乙' },
        ],
      },
    ]

    for (const zone of zones) {
      let x = zone.x0
      for (const bar of zone.bars) {
        const bw = bar.share === null ? 42 : 10 + bar.share * 62
        const y = Y(bar.rate)
        ctx.fillStyle = bar.color
        ctx.fillRect(x, y, bw, baseY - y)
        // 柱顶:录取率
        ctx.fillStyle = C.ink
        ctx.textAlign = 'center'
        ctx.textBaseline = 'bottom'
        ctx.fillText(`${(bar.rate * 100).toFixed(1)}%`, x + bw / 2, y - 3)
        // 柱底:人数(仅分科区)
        if (bar.share !== null) {
          ctx.fillStyle = C.tick
          ctx.textBaseline = 'top'
          ctx.fillText(`${Math.round(bar.share * SP_TOTAL)}人`, x + bw / 2, baseY + 6)
        }
        x += bw + 12
      }
      ctx.fillStyle = C.tick
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      ctx.fillText(zone.title, (zone.x0 + x - 12) / 2, baseY + 20)
    }

    // 区隔线
    for (const sx of [222, 410]) {
      ctx.strokeStyle = C.grid
      ctx.beginPath()
      ctx.moveTo(sx, SP_PAD.t)
      ctx.lineTo(sx, baseY)
      ctx.stroke()
    }
  }, [wA, wB, overallA, overallB])

  useEffect(() => {
    ctxRef.current = setupCanvas(canvasRef.current, SP_W, SP_H)
    draw()
  }, [draw])

  useEffect(() => {
    draw()
  }, [draw, wA, wB])

  const flipped = overallA > overallB

  return (
    <div className="classic-grid">
      <div>
        <div className="control">
          <label>
            甲大学:申请理学院占比 <b>{wA}%</b>
          </label>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={wA}
            onChange={(e) => setWA(Number(e.target.value))}
          />
          <div className="hint">其余 {100 - wA}% 申请文学院(共 1,000 人)</div>
        </div>
        <div className="control">
          <label>
            乙大学:申请理学院占比 <b>{wB}%</b>
          </label>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={wB}
            onChange={(e) => setWB(Number(e.target.value))}
          />
          <div className="hint">其余 {100 - wB}% 申请文学院(共 1,000 人)</div>
        </div>
        <div className="control">
          <label>试试这些分布</label>
          <div className="preset-row">
            <button className="chip" onClick={() => { setWA(10); setWB(90) }}>
              经典 10 / 90
            </button>
            <button className="chip" onClick={() => { setWA(50); setWB(50) }}>
              两校同分布 50 / 50
            </button>
            <button className="chip" onClick={() => { setWA(90); setWB(10) }}>
              交换 90 / 10
            </button>
          </div>
        </div>

        <div className="legend">
          <span>
            <i className="swatch" style={{ background: C.hit }} /> 甲大学
          </span>
          <span>
            <i className="swatch" style={{ background: C.theory }} /> 乙大学
          </span>
        </div>

        <div className="mini-stats">
          <div className="mini-stat">
            <span>甲整体录取率</span>
            <b>{(overallA * 100).toFixed(1)}%</b>
          </div>
          <div className="mini-stat">
            <span>乙整体录取率</span>
            <b>{(overallB * 100).toFixed(1)}%</b>
          </div>
          <div className="mini-stat">
            <span>整体胜者</span>
            <b style={{ color: flipped ? '#67d48b' : undefined }}>
              {flipped ? '甲(分科与整体一致)' : '乙(甲分科全胜却整体落败)'}
            </b>
          </div>
        </div>
      </div>
      <div className="classic-viz">
        <canvas
          ref={canvasRef}
          aria-label="辛普森悖论:分学院录取率(柱宽为申请人数)与整体加权录取率对比"
        />
      </div>
    </div>
  )
}

/* ---------------- 生日悖论模拟 ---------------- */

const BD_W = 520
const BD_H = 260
const BD_MAX_N = 80
const BD_PAD = { l: 46, r: 16, t: 16, b: 30 }

export function birthdayTheory(n) {
  let p = 1
  for (let k = 0; k < n; k++) p *= (365 - k) / 365
  return 1 - p
}

export function BirthdaySim({ onStats }) {
  const canvasRef = useRef(null)
  const ctxRef = useRef(null)
  const [n, setN] = useState(23)
  const [tick, setTick] = useState(0)
  const results = useRef(new Map())
  const nRef = useRef(n)
  nRef.current = n

  useEffect(() => {
    const cur = results.current.get(n)
    const n23 = results.current.get(23)
    onStats?.({ n, cur, n23 })
  }, [tick, n, onStats])

  const runTrials = useCallback((nn, times) => {
    const seen = new Uint8Array(366)
    let s = 0
    for (let j = 0; j < times; j++) {
      seen.fill(0)
      let dup = false
      for (let i = 0; i < nn; i++) {
        const d = 1 + ((Math.random() * 365) | 0)
        if (seen[d]) {
          dup = true
          break
        }
        seen[d] = 1
      }
      if (dup) s++
    }
    const cur = results.current.get(nn) || { t: 0, s: 0 }
    results.current.set(nn, { t: cur.t + times, s: cur.s + s })
    setTick((v) => v + 1)
  }, [])

  const draw = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    const w = BD_W
    const h = BD_H
    const plotW = w - BD_PAD.l - BD_PAD.r
    const plotH = h - BD_PAD.t - BD_PAD.b
    const X = (v) => BD_PAD.l + (v / BD_MAX_N) * plotW
    const Y = (p) => BD_PAD.t + (1 - p) * plotH

    ctx.fillStyle = C.surface
    ctx.fillRect(0, 0, w, h)
    ctx.font = FONT

    for (const p of [0, 0.25, 0.5, 0.75, 1]) {
      ctx.strokeStyle = C.grid
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(BD_PAD.l, Y(p))
      ctx.lineTo(w - BD_PAD.r, Y(p))
      ctx.stroke()
      ctx.fillStyle = C.tick
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(p.toFixed(2), BD_PAD.l - 8, Y(p))
    }
    ctx.textBaseline = 'top'
    ctx.textAlign = 'center'
    for (const v of [0, 20, 40, 60, 80]) {
      ctx.fillText(String(v), X(v), h - BD_PAD.b + 8)
    }

    ctx.strokeStyle = C.ref
    ctx.setLineDash([4, 4])
    ctx.beginPath()
    ctx.moveTo(X(nRef.current), BD_PAD.t)
    ctx.lineTo(X(nRef.current), h - BD_PAD.b)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = C.ref
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    ctx.fillText(`n = ${nRef.current}`, X(nRef.current), BD_PAD.t + 1)

    ctx.strokeStyle = C.theory
    ctx.lineWidth = 2
    ctx.lineJoin = 'round'
    ctx.beginPath()
    for (let v = 2; v <= BD_MAX_N; v++) {
      const x = X(v)
      const y = Y(birthdayTheory(v))
      if (v === 2) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()

    for (const [nn, r] of results.current) {
      const x = X(nn)
      const y = Y(r.s / r.t)
      ctx.fillStyle = C.hit
      ctx.beginPath()
      ctx.arc(x, y, 4, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = C.surface
      ctx.lineWidth = 2
      ctx.stroke()
    }
  }, [])

  useEffect(() => {
    ctxRef.current = setupCanvas(canvasRef.current, BD_W, BD_H)
    runTrials(nRef.current, 2000)
  }, [runTrials])

  useEffect(() => {
    if (!results.current.has(n)) runTrials(n, 2000)
    else setTick((v) => v + 1)
  }, [n, runTrials])

  useEffect(() => {
    draw()
  }, [tick, draw])

  const cur = results.current.get(n)
  const theory = birthdayTheory(n)

  return (
    <div className="classic-grid">
      <div>
        <div className="control">
          <label>
            人数 n <b>{n}</b>
          </label>
          <input
            type="range"
            min={2}
            max={BD_MAX_N}
            step={1}
            value={n}
            onChange={(e) => setN(Number(e.target.value))}
          />
          <div className="hint">新 n 自动先模拟 2,000 局;蓝点 = 模拟频率,橙线 = 理论</div>
        </div>
        <div className="control">
          <label>常用人数</label>
          <div className="preset-row">
            {[23, 41, 50, 70].map((v) => (
              <button key={v} className="chip" onClick={() => setN(v)}>
                n = {v}
              </button>
            ))}
          </div>
        </div>
        <div className="buttons">
          <button className="btn primary" onClick={() => runTrials(n, 10000)}>
            一键模拟一万次
          </button>
          <button
            className="btn"
            onClick={() => {
              results.current.clear()
              runTrials(nRef.current, 2000)
            }}
          >
            清空
          </button>
        </div>
        <div className="mini-stats">
          <div className="mini-stat">
            <span>已模拟</span>
            <b>{cur ? cur.t.toLocaleString('zh-CN') : 0} 局</b>
          </div>
          <div className="mini-stat">
            <span>出现同生日</span>
            <b>{cur ? cur.s.toLocaleString('zh-CN') : 0} 局</b>
          </div>
          <div className="mini-stat">
            <span>模拟频率</span>
            <b>{cur ? (cur.s / cur.t).toFixed(4) : '—'}</b>
          </div>
          <div className="mini-stat">
            <span>理论值</span>
            <b>{theory.toFixed(4)}</b>
          </div>
        </div>
      </div>
      <div className="classic-viz">
        <canvas ref={canvasRef} aria-label="生日悖论:模拟频率散点与理论概率曲线对比" />
      </div>
    </div>
  )
}
