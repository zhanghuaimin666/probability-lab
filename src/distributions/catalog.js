import { lgamma, logChoose } from '../lib/mathfns.js'

// 分布目录:每项含参数定义、PMF/PDF、支撑/显示范围、期望方差、KaTeX 公式与应用场景。
// mean/variance 返回 null 表示该参数下不存在。
// fix(p) 用于参数联动约束(如超几何 K ≤ N、均匀 b > a)。

const R = String.raw

export const CATALOG = [
  /* ---------- 离散型 ---------- */
  {
    id: 'bernoulli',
    name: '伯努利分布',
    short: 'Bernoulli(p)',
    type: 'discrete',
    params: [{ key: 'p', label: 'p(成功概率)', min: 0.01, max: 0.99, step: 0.01, def: 0.3 }],
    support: () => ({ kMin: 0, kMax: 1 }),
    pmf: (k, { p }) => (k === 1 ? p : 1 - p),
    mean: ({ p }) => p,
    variance: ({ p }) => p * (1 - p),
    tex: {
      pdf: R`P(X=k) = p^k (1-p)^{1-k}, \qquad k \in \{0, 1\}`,
      mean: R`E[X] = p`,
      variance: R`\mathrm{Var}(X) = p(1-p)`,
      mgf: R`M_X(t) = 1 - p + p e^t`,
    },
    scenario:
      '一次"是/否"试验的原子模型:抛一次硬币、一次点击是否转化、检一件产品是否合格。所有 0-1 事件的起点,二项分布就是它的 n 次叠加。',
  },
  {
    id: 'binomial',
    name: '二项分布',
    short: 'B(n, p)',
    type: 'discrete',
    params: [
      { key: 'n', label: 'n(试验次数)', min: 1, max: 50, step: 1, def: 10 },
      { key: 'p', label: 'p(成功概率)', min: 0.01, max: 0.99, step: 0.01, def: 0.5 },
    ],
    support: ({ n }) => ({ kMin: 0, kMax: n }),
    pmf: (k, { n, p }) =>
      Math.exp(logChoose(n, k) + k * Math.log(p) + (n - k) * Math.log(1 - p)),
    mean: ({ n, p }) => n * p,
    variance: ({ n, p }) => n * p * (1 - p),
    tex: {
      pdf: R`P(X=k) = \binom{n}{k} p^k (1-p)^{n-k}, \qquad k = 0, 1, \ldots, n`,
      mean: R`E[X] = np`,
      variance: R`\mathrm{Var}(X) = np(1-p)`,
      mgf: R`M_X(t) = \left(1 - p + p e^t\right)^n`,
    },
    scenario:
      'n 次独立重复试验的成功次数:100 次投篮的命中数、抽检 50 件中的次品数、A/B 测试里转化的人数。p 固定、n 变大时逐渐钟形化 —— 中心极限定理的最早案例。',
  },
  {
    id: 'geometric',
    name: '几何分布',
    short: 'Geo(p)',
    type: 'discrete',
    params: [{ key: 'p', label: 'p(成功概率)', min: 0.05, max: 0.95, step: 0.01, def: 0.3 }],
    support: ({ p }) => ({
      kMin: 1,
      kMax: Math.max(8, Math.min(60, Math.ceil(Math.log(0.002) / Math.log(1 - p)))),
    }),
    pmf: (k, { p }) => Math.pow(1 - p, k - 1) * p,
    mean: ({ p }) => 1 / p,
    variance: ({ p }) => (1 - p) / (p * p),
    tex: {
      pdf: R`P(X=k) = (1-p)^{k-1} p, \qquad k = 1, 2, 3, \ldots`,
      mean: R`E[X] = \frac{1}{p}`,
      variance: R`\mathrm{Var}(X) = \frac{1-p}{p^2}`,
      mgf: R`M_X(t) = \frac{p e^t}{1 - (1-p)e^t}, \qquad t < -\ln(1-p)`,
    },
    scenario:
      '首次成功所需的试验次数:第一次抽中稀有卡要抽几次、第一次掷出 6 点在第几掷。关键性质是无记忆性 —— 前面失败多少次都不影响后面的分布。',
  },
  {
    id: 'poisson',
    name: '泊松分布',
    short: 'Poisson(λ)',
    type: 'discrete',
    params: [{ key: 'lambda', label: 'λ(平均发生率)', min: 0.1, max: 20, step: 0.1, def: 4 }],
    support: ({ lambda }) => ({
      kMin: 0,
      kMax: Math.min(60, Math.max(12, Math.ceil(lambda + 4.5 * Math.sqrt(lambda)))),
    }),
    pmf: (k, { lambda }) => Math.exp(-lambda + k * Math.log(lambda) - lgamma(k + 1)),
    mean: ({ lambda }) => lambda,
    variance: ({ lambda }) => lambda,
    tex: {
      pdf: R`P(X=k) = \frac{\lambda^k e^{-\lambda}}{k!}, \qquad k = 0, 1, 2, \ldots`,
      mean: R`E[X] = \lambda`,
      variance: R`\mathrm{Var}(X) = \lambda`,
      mgf: R`M_X(t) = e^{\lambda (e^t - 1)}`,
    },
    scenario:
      '单位时间/面积内稀有事件的计数:每小时进店人数、每页书的错别字数、放射性衰变次数。它是二项分布在 n→∞、np→λ 时的极限,期望与方差相等是其指纹。',
  },
  {
    id: 'hypergeom',
    name: '超几何分布',
    short: 'H(N, K, n)',
    type: 'discrete',
    params: [
      { key: 'N', label: 'N(总体数)', min: 10, max: 100, step: 1, def: 50 },
      { key: 'K', label: 'K(其中"成功"数)', min: 0, max: 100, step: 1, def: 20 },
      { key: 'n', label: 'n(抽取数)', min: 1, max: 100, step: 1, def: 10 },
    ],
    fix: (p) => ({ ...p, K: Math.min(p.K, p.N), n: Math.min(p.n, p.N) }),
    support: ({ N, K, n }) => ({ kMin: Math.max(0, n + K - N), kMax: Math.min(n, K) }),
    pmf: (k, { N, K, n }) =>
      Math.exp(logChoose(K, k) + logChoose(N - K, n - k) - logChoose(N, n)),
    mean: ({ N, K, n }) => (n * K) / N,
    variance: ({ N, K, n }) =>
      N > 1 ? n * (K / N) * (1 - K / N) * ((N - n) / (N - 1)) : 0,
    tex: {
      pdf: R`P(X=k) = \frac{\binom{K}{k}\binom{N-K}{n-k}}{\binom{N}{n}}`,
      mean: R`E[X] = n\frac{K}{N}`,
      variance: R`\mathrm{Var}(X) = n\frac{K}{N}\left(1-\frac{K}{N}\right)\frac{N-n}{N-1}`,
      mgfNote: '无简洁闭式,可用高斯超几何函数 ₂F₁ 表示。',
    },
    scenario:
      '不放回抽样的成功计数:52 张牌摸 5 张里的红桃数、质检抽样中的次品数。与二项的区别就在"不放回"—— N 很大时二者趋同。',
  },

  /* ---------- 连续型 ---------- */
  {
    id: 'uniform',
    name: '均匀分布',
    short: 'U(a, b)',
    type: 'continuous',
    params: [
      { key: 'a', label: 'a(下界)', min: -5, max: 4.5, step: 0.1, def: 0 },
      { key: 'b', label: 'b(上界)', min: -4.5, max: 5, step: 0.1, def: 1 },
    ],
    fix: (p) => ({ ...p, b: Math.max(p.b, p.a + 0.2) }),
    range: ({ a, b }) => [a - 0.6 * (b - a) - 0.2, b + 0.6 * (b - a) + 0.2],
    pdf: (x, { a, b }) => (x >= a && x <= b ? 1 / (b - a) : 0),
    mean: ({ a, b }) => (a + b) / 2,
    variance: ({ a, b }) => ((b - a) * (b - a)) / 12,
    tex: {
      pdf: R`f(x) = \frac{1}{b-a}, \qquad a \le x \le b`,
      mean: R`E[X] = \frac{a+b}{2}`,
      variance: R`\mathrm{Var}(X) = \frac{(b-a)^2}{12}`,
      mgf: R`M_X(t) = \frac{e^{tb} - e^{ta}}{t(b-a)} \quad (t \ne 0)`,
    },
    scenario:
      '"完全不知道偏向哪里"的等可能模型:随机数生成器的原料、四舍五入的舍入误差、已知均匀发车时的候车时间。也是逆变换法生成其他分布的起点。',
  },
  {
    id: 'exponential',
    name: '指数分布',
    short: 'Exp(λ)',
    type: 'continuous',
    params: [{ key: 'lambda', label: 'λ(速率)', min: 0.1, max: 5, step: 0.05, def: 1 }],
    range: ({ lambda }) => [0, 5.5 / lambda],
    pdf: (x, { lambda }) => (x >= 0 ? lambda * Math.exp(-lambda * x) : 0),
    mean: ({ lambda }) => 1 / lambda,
    variance: ({ lambda }) => 1 / (lambda * lambda),
    tex: {
      pdf: R`f(x) = \lambda e^{-\lambda x}, \qquad x \ge 0`,
      mean: R`E[X] = \frac{1}{\lambda}`,
      variance: R`\mathrm{Var}(X) = \frac{1}{\lambda^2}`,
      mgf: R`M_X(t) = \frac{\lambda}{\lambda - t}, \qquad t < \lambda`,
    },
    scenario:
      '泊松事件之间的等待时间:下一通客服来电、下一次元件失效、下一次地震的间隔。连续版的无记忆性 —— "已经等了多久"不改变还要等多久的分布。',
  },
  {
    id: 'normal',
    name: '正态分布',
    short: 'N(μ, σ²)',
    type: 'continuous',
    params: [
      { key: 'mu', label: 'μ(均值)', min: -5, max: 5, step: 0.1, def: 0 },
      { key: 'sigma', label: 'σ(标准差)', min: 0.2, max: 3, step: 0.05, def: 1 },
    ],
    range: ({ mu, sigma }) => [mu - 4 * sigma, mu + 4 * sigma],
    pdf: (x, { mu, sigma }) =>
      Math.exp(-0.5 * ((x - mu) / sigma) ** 2) / (sigma * Math.sqrt(2 * Math.PI)),
    mean: ({ mu }) => mu,
    variance: ({ sigma }) => sigma * sigma,
    tex: {
      pdf: R`f(x) = \frac{1}{\sigma\sqrt{2\pi}} \exp\!\left(-\frac{(x-\mu)^2}{2\sigma^2}\right)`,
      mean: R`E[X] = \mu`,
      variance: R`\mathrm{Var}(X) = \sigma^2`,
      mgf: R`M_X(t) = e^{\mu t + \sigma^2 t^2 / 2}`,
    },
    scenario:
      '大量微小独立因素叠加的产物:测量误差、身高、电子噪声。中心极限定理保证它无处不在;本应用的 CLT 实验就是它的"出生现场"。',
  },
  {
    id: 'gamma',
    name: 'Gamma 分布',
    short: 'Gamma(α, β)',
    type: 'continuous',
    params: [
      { key: 'alpha', label: 'α(形状)', min: 0.5, max: 10, step: 0.1, def: 2 },
      { key: 'beta', label: 'β(速率)', min: 0.1, max: 3, step: 0.05, def: 1 },
    ],
    range: ({ alpha, beta }) => [0, alpha / beta + (4.5 * Math.sqrt(alpha)) / beta],
    pdf: (x, { alpha, beta }) =>
      x > 0
        ? Math.exp(alpha * Math.log(beta) + (alpha - 1) * Math.log(x) - beta * x - lgamma(alpha))
        : 0,
    mean: ({ alpha, beta }) => alpha / beta,
    variance: ({ alpha, beta }) => alpha / (beta * beta),
    tex: {
      pdf: R`f(x) = \frac{\beta^\alpha}{\Gamma(\alpha)} x^{\alpha-1} e^{-\beta x}, \qquad x > 0`,
      mean: R`E[X] = \frac{\alpha}{\beta}`,
      variance: R`\mathrm{Var}(X) = \frac{\alpha}{\beta^2}`,
      mgf: R`M_X(t) = \left(1 - \frac{t}{\beta}\right)^{-\alpha}, \qquad t < \beta`,
    },
    scenario:
      '第 α 个泊松事件的总等待时间(α 个指数分布之和);也是降雨量、保险理赔额等右偏正数数据的常用模型。α=1 退化为指数分布,α=k/2、β=1/2 就是卡方。',
  },
  {
    id: 'beta',
    name: 'Beta 分布',
    short: 'Beta(α, β)',
    type: 'continuous',
    params: [
      { key: 'alpha', label: 'α', min: 0.5, max: 10, step: 0.1, def: 2 },
      { key: 'beta', label: 'β', min: 0.5, max: 10, step: 0.1, def: 5 },
    ],
    range: () => [0, 1],
    pdf: (x, { alpha, beta }) =>
      x > 0 && x < 1
        ? Math.exp(
            (alpha - 1) * Math.log(x) +
              (beta - 1) * Math.log(1 - x) -
              (lgamma(alpha) + lgamma(beta) - lgamma(alpha + beta)),
          )
        : 0,
    mean: ({ alpha, beta }) => alpha / (alpha + beta),
    variance: ({ alpha, beta }) =>
      (alpha * beta) / ((alpha + beta) ** 2 * (alpha + beta + 1)),
    tex: {
      pdf: R`f(x) = \frac{x^{\alpha-1}(1-x)^{\beta-1}}{B(\alpha, \beta)}, \qquad 0 < x < 1`,
      mean: R`E[X] = \frac{\alpha}{\alpha+\beta}`,
      variance: R`\mathrm{Var}(X) = \frac{\alpha\beta}{(\alpha+\beta)^2(\alpha+\beta+1)}`,
      mgfNote: '无初等闭式,可写为合流超几何函数 ₁F₁(α; α+β; t)。',
    },
    scenario:
      '"概率本身"的分布:贝叶斯统计中转化率、胜率的先验与后验(与二项共轭),A/B 测试的核心工具。定义在 [0,1] 上,α、β 可摆出平、钟、U、J 各种形状。',
  },
  {
    id: 'chi2',
    name: '卡方分布',
    short: 'χ²(k)',
    type: 'continuous',
    params: [{ key: 'k', label: 'k(自由度)', min: 1, max: 30, step: 1, def: 4 }],
    range: ({ k }) => [0, Math.max(8, k + 4.5 * Math.sqrt(2 * k))],
    pdf: (x, { k }) =>
      x > 0
        ? Math.exp(
            (k / 2 - 1) * Math.log(x) - x / 2 - (k / 2) * Math.log(2) - lgamma(k / 2),
          )
        : 0,
    mean: ({ k }) => k,
    variance: ({ k }) => 2 * k,
    tex: {
      pdf: R`f(x) = \frac{1}{2^{k/2}\,\Gamma(k/2)} x^{k/2 - 1} e^{-x/2}, \qquad x > 0`,
      mean: R`E[X] = k`,
      variance: R`\mathrm{Var}(X) = 2k`,
      mgf: R`M_X(t) = (1 - 2t)^{-k/2}, \qquad t < \tfrac{1}{2}`,
    },
    scenario:
      'k 个独立标准正态变量的平方和:样本方差的抽样分布、拟合优度检验、列联表独立性检验都以它为参照。是 Gamma(k/2, 1/2) 的特例。',
  },
  {
    id: 'student',
    name: 't 分布',
    short: 't(ν)',
    type: 'continuous',
    params: [{ key: 'nu', label: 'ν(自由度)', min: 1, max: 30, step: 1, def: 3 }],
    range: () => [-8, 8],
    pdf: (x, { nu }) =>
      Math.exp(
        lgamma((nu + 1) / 2) -
          lgamma(nu / 2) -
          0.5 * Math.log(nu * Math.PI) -
          ((nu + 1) / 2) * Math.log(1 + (x * x) / nu),
      ),
    mean: ({ nu }) => (nu > 1 ? 0 : null),
    variance: ({ nu }) => (nu > 2 ? nu / (nu - 2) : null),
    tex: {
      pdf: R`f(x) = \frac{\Gamma\!\left(\frac{\nu+1}{2}\right)}{\sqrt{\nu\pi}\;\Gamma\!\left(\frac{\nu}{2}\right)} \left(1 + \frac{x^2}{\nu}\right)^{-\frac{\nu+1}{2}}`,
      mean: R`E[X] = 0 \quad (\nu > 1)`,
      variance: R`\mathrm{Var}(X) = \frac{\nu}{\nu-2} \quad (\nu > 2)`,
      mgfNote: '矩母函数不存在(重尾分布,矩只存在到 ν−1 阶);ν ≤ 1 时期望也不存在。',
    },
    scenario:
      '小样本、方差未知时样本均值标准化后的分布:t 检验与置信区间的基石。ν 小时尾巴显著比正态厚(ν=1 即柯西分布),ν→∞ 收敛到标准正态。',
  },
]

export const GROUPS = [
  { type: 'discrete', title: '离散型' },
  { type: 'continuous', title: '连续型' },
]

export function defaultParams(dist) {
  const o = {}
  for (const p of dist.params) o[p.key] = p.def
  return o
}
