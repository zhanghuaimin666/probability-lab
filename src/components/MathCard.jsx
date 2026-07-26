import { useMemo, useState } from 'react'
import katex from 'katex'
import 'katex/dist/katex.min.css'

// 行内 / 块级公式
export function Tex({ tex, block = false }) {
  const html = useMemo(
    () => katex.renderToString(tex, { displayMode: block, throwOnError: false }),
    [tex, block],
  )
  return (
    <span
      className={block ? 'tex-block' : undefined}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

// 折叠式"数学原理"卡片
export default function MathCard({ title = '数学原理', defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="math-card">
      <button
        type="button"
        className="math-toggle"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span>{title}</span>
        <span>{open ? '收起 ▴' : '展开 ▾'}</span>
      </button>
      {open && <div className="math-body">{children}</div>}
    </section>
  )
}
