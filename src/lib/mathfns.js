// Lanczos 近似的 log Γ(x),供离散/连续分布 PMF、PDF 数值稳定计算
const COF = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
  -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
  1.5056327351493116e-7,
]
const G = 7

export function lgamma(x) {
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x)
  x -= 1
  let a = COF[0]
  const t = x + G + 0.5
  for (let i = 1; i < G + 2; i++) a += COF[i] / (x + i)
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a)
}

export const logChoose = (n, k) => {
  if (k < 0 || k > n) return -Infinity
  return lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1)
}
