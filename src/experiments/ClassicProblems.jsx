import { useCallback, useEffect, useRef, useState } from 'react'
import { setupCanvas } from '../lib/canvas.js'
import { THEME as T } from '../lib/theme.js'
import MathCard, { Tex } from '../components/MathCard.jsx'

const C = {
  hit: T.blue,
  miss: T.red,
  bar: 'rgba(57, 135, 229, 0.85)',
  theory: T.orange,
  ref: T.ref,
  grid: T.grid,
  axis: T.axis,
  tick: T.tick,
  surface: T.surface,
  hint: T.hint,
  ink: T.ink,
}

const FONT = '11px "Segoe UI", system-ui, sans-serif'

/* ---------------- 1) Buffon 投针 ---------------- */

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

  const drawGuide = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    ctx.fillStyle = C.surface
    ctx.fillRect(0, 0, BUF_W, BUF_H)
    strokeLines(ctx)
  }, [])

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

  useEffect(() => {
    ctxRef.current = setupCanvas(canvasRef.current, BUF_W, BUF_H)
    drawGuide()
  }, [drawGuide])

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
          const cross = Math.abs(dy) >= dist
          if (cross) {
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
        setStats({ n: s.n, hits: s.hits })
      }
      s.raf = requestAnimationFrame(tick)
    }

    s.raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(s.raf)
  }, [running])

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
    const s = sim.current
    const ctx = ctxRef.current
    const TOTAL = 50000
    const CHUNK = 10000
    let left = TOTAL
    while (left > 0) {
      const k = Math.min(CHUNK, left)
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
      left -= k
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
    }
    strokeLines(ctxRef.current)
    setStats({ n: s.n, hits: s.hits })
  }

  const freq = stats.n > 0 ? stats.hits / stats.n : null
  const piEst = stats.hits > 0 ? (2 * (BUF_L / BUF_D) * stats.n) / stats.hits : null

  return (
    <section className="classic-card">
      <h2>Buffon 投针</h2>
      <p className="classic-desc">
        向间距 d 的平行线随机投长度 l = 0.8d 的针,P(相交) = 2(l/d)/π,故 π ≈ 1.6 ×
        总针数 / 相交数。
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

/* ---------------- 2) 三门问题 ---------------- */

const MONTY_W = 320
const MONTY_H = 220

function MontyCard() {
  const canvasRef = useRef(null)
  const ctxRef = useRef(null)
  // 换门 / 不换门 各自累计(手动 + 自动共用)
  const [tally, setTally] = useState({ sw: { w: 0, t: 0 }, stay: { w: 0, t: 0 } })
  const [phase, setPhase] = useState('pick') // pick | decide | result
  const [picked, setPicked] = useState(-1)
  const [car, setCar] = useState(-1)
  const [opened, setOpened] = useState(-1)
  const [result, setResult] = useState(null) // { switched, win, final }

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

    // y 网格 0 / 0.5 / 1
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
    // 理论参考线 1/3、2/3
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
    const x0 = padL + ((w - padL - 10) - (bw * 2 + gap)) / 2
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
      else swW++ // 初选错则换门必胜
    }
    setTally((tl) => ({
      sw: { w: tl.sw.w + swW, t: tl.sw.t + times },
      stay: { w: tl.stay.w + stayW, t: tl.stay.t + times },
    }))
  }

  const resetAll = () => {
    setTally({ sw: { w: 0, t: 0 }, stay: { w: 0, t: 0 } })
    again()
  }

  const doorFace = (i) => {
    if (phase === 'result') return i === car ? '车' : '羊'
    if (i === opened) return '羊'
    return `门 ${i + 1}`
  }

  return (
    <section className="classic-card">
      <h2>三门问题(Monty Hall)</h2>
      <p className="classic-desc">
        三扇门后一辆车两只羊。选一扇后,主持人打开另一扇有羊的门,问你换不换。理论:换门胜率
        2/3,不换 1/3。
      </p>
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
            {phase === 'pick' && '点一扇门开始'}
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
            <button className="btn" onClick={resetAll}>
              清零
            </button>
          </div>

          <div className="mini-stats">
            <div className="mini-stat">
              <span>换门</span>
              <b>
                {tally.sw.t > 0 ? `${((tally.sw.w / tally.sw.t) * 100).toFixed(1)}%` : '—'}
              </b>
              <span>{tally.sw.w.toLocaleString('zh-CN')} / {tally.sw.t.toLocaleString('zh-CN')}</span>
            </div>
            <div className="mini-stat">
              <span>不换门</span>
              <b>
                {tally.stay.t > 0
                  ? `${((tally.stay.w / tally.stay.t) * 100).toFixed(1)}%`
                  : '—'}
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

      <MathCard>
        <p>
          不换门时,赢当且仅当初选就选中了车:
          <Tex tex="\;P(\text{赢} \mid \text{不换}) = \tfrac{1}{3}" />。
        </p>
        <p>
          换门时,赢当且仅当初选选中了羊(主持人会替你排除另一只羊,换过去必是车):
        </p>
        <Tex block tex="P(\text{赢} \mid \text{换门}) = P(\text{初选是羊}) = \frac{2}{3}" />
        <p>
          直觉误区在于以为"剩两扇门各 50%"。但主持人<strong>知道车在哪</strong>且只开羊门,他的动作把 2/3 的概率整体转移到了另一扇未开的门上;用贝叶斯公式逐门计算可得同样结论。
        </p>
      </MathCard>
    </section>
  )
}

/* ---------------- 3) 生日悖论 ---------------- */

const BD_W = 520
const BD_H = 260
const BD_MAX_N = 80
const BD_PAD = { l: 46, r: 16, t: 16, b: 30 }

function birthdayTheory(n) {
  let p = 1
  for (let k = 0; k < n; k++) p *= (365 - k) / 365
  return 1 - p
}

function BirthdayCard() {
  const canvasRef = useRef(null)
  const ctxRef = useRef(null)
  const [n, setN] = useState(23)
  const [tick, setTick] = useState(0) // 数据变化触发重画
  const results = useRef(new Map()) // n -> { t, s }
  const nRef = useRef(n)
  nRef.current = n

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

    // 网格 + 刻度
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

    // 当前 n 参考线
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

    // 理论曲线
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

    // 模拟频率点(带底色描边,避免压在曲线上难分辨)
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

  // n 变化:该 n 没数据则自动补 2000 局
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
    <section className="classic-card">
      <h2>生日悖论</h2>
      <p className="classic-desc">
        n 个人中至少两人同生日的概率。n = 23 时理论值已过 50%,远超直觉。拖滑块换人数,蓝点为模拟频率,橙线为理论值。
      </p>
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
            <div className="hint">新 n 自动先模拟 2,000 局</div>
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
            <button className="btn primary" onClick={() => runTrials(n, 5000)}>
              再模拟 5,000 局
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
          <div className="legend">
            <span>
              <i className="swatch" style={{ background: C.hit }} /> 模拟频率
            </span>
            <span>
              <i className="swatch" style={{ background: C.theory }} /> 理论值
            </span>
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

      <MathCard>
        <p>n 个人生日全不相同的概率是逐人相乘的条件概率,取补即得:</p>
        <Tex
          block
          tex="P(n) = 1 - \prod_{k=0}^{n-1} \frac{365-k}{365} = 1 - \frac{365!}{(365-n)!\,\cdot\,365^n}"
        />
        <p>
          用 <Tex tex="1-x \approx e^{-x}" /> 可得常用近似,能看出概率由{' '}
          <Tex tex="n^2" /> 驱动 —— 两两配对共 <Tex tex="\binom{n}{2}" /> 对,这正是反直觉的来源:
        </p>
        <Tex block tex="P(n) \approx 1 - \exp\!\left(-\frac{n(n-1)}{730}\right)" />
        <p>
          代入 n = 23:<Tex tex="P \approx 0.507" />;n = 50 时已达{' '}
          <Tex tex="0.970" />;n = 70 时 <Tex tex="0.9992" />。
        </p>
      </MathCard>
    </section>
  )
}

export default function ClassicProblems() {
  return (
    <div className="classic-stack">
      <BuffonCard />
      <MontyCard />
      <BirthdayCard />
    </div>
  )
}
