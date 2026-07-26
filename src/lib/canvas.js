// 按 devicePixelRatio 初始化画布,返回已缩放到 CSS 像素坐标系的 2D 上下文
export function setupCanvas(canvas, cssW, cssH) {
  const dpr = window.devicePixelRatio || 1
  canvas.width = Math.round(cssW * dpr)
  canvas.height = Math.round(cssH * dpr)
  canvas.style.width = `${cssW}px`
  canvas.style.height = `${cssH}px`
  const ctx = canvas.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return ctx
}
