// 标准正态随机数(Box-Muller)
export function normal01() {
  return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random())
}
