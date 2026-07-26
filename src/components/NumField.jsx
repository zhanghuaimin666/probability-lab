import { useEffect, useState } from 'react'

// 带校验的整数输入:失焦 / 回车时取整并夹到 [min, max],非法输入回退旧值
export default function NumField({ value, min, max, step = 1, onCommit, ariaLabel }) {
  const [text, setText] = useState(String(value))

  useEffect(() => {
    setText(String(value))
  }, [value])

  const commit = () => {
    let v = Math.floor(Number(text))
    if (!Number.isFinite(v)) v = value
    v = Math.min(max, Math.max(min, v))
    setText(String(v))
    if (v !== value) onCommit(v)
  }

  return (
    <input
      type="number"
      min={min}
      max={max}
      step={step}
      value={text}
      aria-label={ariaLabel}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          commit()
          e.currentTarget.blur()
        }
      }}
    />
  )
}
