import { useCallback, useState } from 'react'
import { PUZZLES } from '../intuition/puzzles.jsx'
import MathCard from '../components/MathCard.jsx'

const STORAGE_KEY = 'intuition-records-v1'

function loadRecords() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}
  } catch {
    return {}
  }
}

const PHASES = [
  { id: 'guess', name: '① 猜测' },
  { id: 'sim', name: '② 模拟' },
  { id: 'reveal', name: '③ 揭晓' },
]

export default function IntuitionZone() {
  const [records, setRecords] = useState(loadRecords)
  const [activeId, setActiveId] = useState(null)

  const saveRecord = useCallback((id, rec) => {
    setRecords((prev) => {
      const next = { ...prev }
      if (rec === null) delete next[id]
      else next[id] = rec
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      return next
    })
  }, [])

  if (activeId) {
    const puzzle = PUZZLES.find((p) => p.id === activeId)
    return (
      <PuzzleShell
        key={activeId}
        puzzle={puzzle}
        record={records[activeId]}
        onRecord={(rec) => saveRecord(activeId, rec)}
        onBack={() => setActiveId(null)}
      />
    )
  }

  const answered = PUZZLES.filter((p) => records[p.id])
  const correct = answered.filter((p) => records[p.id].correct)

  return (
    <div className="intuition-hub">
      <div className="score-banner">
        <div>
          <div className="score-label">直觉正确率</div>
          <div className="score-value">
            {correct.length} / {PUZZLES.length}
          </div>
        </div>
        <p>
          先凭直觉作答,再用模拟验证,最后看数学解析。已挑战 {answered.length} 题,猜对{' '}
          {correct.length} 题 —— 概率论最有趣的地方,就是直觉常常是错的。
        </p>
      </div>

      <div className="puzzle-grid">
        {PUZZLES.map((p) => {
          const rec = records[p.id]
          return (
            <button key={p.id} className="puzzle-card" onClick={() => setActiveId(p.id)}>
              <div className="puzzle-card-top">
                <h3>{p.title}</h3>
                <span
                  className={`puzzle-status ${
                    rec ? (rec.correct ? 'ok' : 'bad') : 'todo'
                  }`}
                >
                  {rec ? (rec.correct ? '猜对了' : '猜错了') : '未挑战'}
                </span>
              </div>
              <p>{p.tagline}</p>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function PuzzleShell({ puzzle, record, onRecord, onBack }) {
  // 已有记录的题,回来直接进模拟阶段(可再跳揭晓);未作答从猜测开始
  const [phase, setPhase] = useState(record ? 'sim' : 'guess')
  const [guessVal, setGuessVal] = useState(
    puzzle.guess.type === 'choice' ? null : puzzle.guess.def,
  )
  const [stats, setStats] = useState(null)
  const submitted = !!record

  const submitGuess = () => {
    const g = puzzle.guess
    const correct = g.type === 'choice' ? guessVal === g.correct : g.judge(guessVal)
    onRecord({ guess: guessVal, correct })
    setPhase('sim')
  }

  const retry = () => {
    onRecord(null)
    setGuessVal(puzzle.guess.type === 'choice' ? null : puzzle.guess.def)
    setStats(null)
    setPhase('guess')
  }

  const canEnter = (pid) => (pid === 'guess' ? !submitted : submitted)
  const Sim = puzzle.Sim

  return (
    <div className="puzzle-shell">
      <div className="puzzle-head">
        <button className="btn back-btn" onClick={onBack}>
          ← 返回专区
        </button>
        <h2>{puzzle.title}</h2>
      </div>

      <div className="stepper">
        {PHASES.map((ph) => (
          <button
            key={ph.id}
            className={`step${phase === ph.id ? ' active' : ''}${
              canEnter(ph.id) ? '' : ' locked'
            }`}
            disabled={!canEnter(ph.id)}
            onClick={() => setPhase(ph.id)}
          >
            {ph.name}
          </button>
        ))}
      </div>

      {phase === 'guess' && (
        <section className="classic-card">
          <div className="puzzle-question">{puzzle.question}</div>

          {puzzle.guess.type === 'choice' ? (
            <div className="guess-options">
              {puzzle.guess.options.map((o) => (
                <button
                  key={o.id}
                  className={`guess-option${guessVal === o.id ? ' sel' : ''}`}
                  onClick={() => setGuessVal(o.id)}
                >
                  {o.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="control guess-slider">
              <label>
                我的估计 <b>{guessVal}{puzzle.guess.unit}</b>
              </label>
              <input
                type="range"
                min={puzzle.guess.min}
                max={puzzle.guess.max}
                step={1}
                value={guessVal}
                onChange={(e) => setGuessVal(Number(e.target.value))}
              />
            </div>
          )}

          <div className="buttons guess-submit">
            <button
              className="btn primary"
              disabled={guessVal === null}
              onClick={submitGuess}
            >
              提交我的直觉
            </button>
          </div>
          <div className="hint">提交后锁定,进入模拟阶段验证。</div>
        </section>
      )}

      {phase === 'sim' && (
        <section className="classic-card">
          <div className="phase-banner">
            你的直觉已锁定。{puzzle.simHint}亲眼看到频率后,再进入揭晓。
          </div>
          <Sim onStats={setStats} />
          <div className="buttons" style={{ marginTop: 16, maxWidth: 220 }}>
            <button className="btn primary" onClick={() => setPhase('reveal')}>
              进入揭晓 →
            </button>
          </div>
        </section>
      )}

      {phase === 'reveal' && record && (
        <section className="classic-card">
          <div className={`verdict-badge ${record.correct ? 'ok' : 'bad'}`}>
            {record.correct ? '🎯 你的直觉是对的!' : '💥 直觉翻车了 —— 这正是它反直觉的地方'}
          </div>

          <div className="verdict-grid">
            {puzzle.revealRows({ record, stats }).map((row) => (
              <div className="verdict-row" key={row.label}>
                <span>{row.label}</span>
                <b>{row.value}</b>
              </div>
            ))}
          </div>

          <MathCard title="数学解析" defaultOpen>
            {puzzle.analysis}
          </MathCard>

          <div className="buttons" style={{ marginTop: 16, maxWidth: 300 }}>
            <button className="btn" onClick={retry}>
              清除记录,重新挑战
            </button>
            <button className="btn primary" onClick={onBack}>
              返回专区
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
