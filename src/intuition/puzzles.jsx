import { Tex } from '../components/MathCard.jsx'
import { MontySim, BirthdaySim, birthdayTheory } from './sims.jsx'

const pct = (w, t) => (t > 0 ? `${((w / t) * 100).toFixed(1)}%` : '—')

// 每题结构:
// guess: { type:'choice', options, correct } 或 { type:'percent', min, max, def, unit, judge }
// revealRows({ record, stats }) → [{ label, value }] 揭晓页对比表
// analysis:KaTeX 数学解析(JSX)
export const PUZZLES = [
  {
    id: 'monty',
    title: '三门问题',
    tagline: '换门还是不换?全世界吵了三十年的题',
    question: (
      <>
        <p>
          游戏节目里有三扇门:一扇后面是<strong>汽车</strong>,另外两扇后面是<strong>羊</strong>。
          你先选一扇门(不打开)。主持人<strong>知道车在哪</strong>
          ,他从剩下两扇中打开一扇有羊的门,然后问你:要不要把你的选择换到另一扇没开的门?
        </p>
        <p>凭直觉,你认为哪种策略胜率更高?</p>
      </>
    ),
    guess: {
      type: 'choice',
      options: [
        { id: 'switch', label: '换门更好' },
        { id: 'stay', label: '不换更好' },
        { id: 'same', label: '一样,剩两扇门各 50%' },
      ],
      correct: 'switch',
    },
    Sim: MontySim,
    simHint: '亲手玩几局感受一下,再一键模拟一万次看两种策略的长期胜率。',
    revealRows: ({ record, stats }) => [
      {
        label: '你的直觉',
        value:
          { switch: '换门更好', stay: '不换更好', same: '一样,各 50%' }[record.guess] ?? '—',
      },
      {
        label: '模拟结果',
        value: stats
          ? `换门胜率 ${pct(stats.sw.w, stats.sw.t)}(${stats.sw.t.toLocaleString(
              'zh-CN',
            )} 局) · 不换 ${pct(stats.stay.w, stats.stay.t)}(${stats.stay.t.toLocaleString(
              'zh-CN',
            )} 局)`
          : '你还没模拟,回上一步跑几局',
      },
      { label: '理论值', value: '换门 2/3 ≈ 66.7%,不换 1/3 ≈ 33.3%' },
    ],
    analysis: (
      <>
        <p>
          不换门时,赢当且仅当初选就选中了车:
          <Tex tex="\;P(\text{赢} \mid \text{不换}) = \tfrac{1}{3}" />。
        </p>
        <p>换门时,赢当且仅当初选选中了羊(主持人会替你排除另一只羊,换过去必是车):</p>
        <Tex block tex="P(\text{赢} \mid \text{换门}) = P(\text{初选是羊}) = \frac{2}{3}" />
        <p>
          "剩两扇门各 50%"错在忽略了主持人<strong>带着信息</strong>开门:他知道车在哪、永远只开羊门。这个动作把初始 2/3 的概率整体转移到了另一扇未开的门上。若主持人是随机开门(可能开出车),50% 直觉才成立 —— 条件不同,答案不同。
        </p>
      </>
    ),
  },
  {
    id: 'birthday',
    title: '生日悖论',
    tagline: '23 个人的班级,同生日的概率有多大?',
    question: (
      <>
        <p>
          一个 <strong>23 人</strong>的班级,假设生日在 365 天中均匀分布(不考虑闰年、双胞胎)。
          <strong>至少有两人同一天生日</strong>的概率大约是多少?
        </p>
        <p>拖动滑块,提交你的直觉估计。</p>
      </>
    ),
    guess: {
      type: 'percent',
      min: 1,
      max: 99,
      def: 5,
      unit: '%',
      // 猜测落在真值 50.7% 的 ±10 个百分点内算"直觉靠谱"
      judge: (v) => Math.abs(v / 100 - birthdayTheory(23)) <= 0.1,
      tolerance: '±10 个百分点',
    },
    Sim: BirthdaySim,
    simHint: '在 n = 23 处多跑几轮,也可以拖动 n 看概率随人数的爬升曲线。',
    revealRows: ({ record, stats }) => [
      { label: '你的直觉', value: `${record.guess}%` },
      {
        label: '模拟结果 (n = 23)',
        value:
          stats?.n23 && stats.n23.t > 0
            ? `${((stats.n23.s / stats.n23.t) * 100).toFixed(1)}%(${stats.n23.t.toLocaleString(
                'zh-CN',
              )} 局)`
            : '你还没在 n = 23 模拟,回上一步跑几轮',
      },
      { label: '理论值', value: `${(birthdayTheory(23) * 100).toFixed(1)}%(判定容差 ±10 个百分点)` },
    ],
    analysis: (
      <>
        <p>n 个人生日全不相同的概率是逐人相乘的条件概率,取补即得:</p>
        <Tex
          block
          tex="P(n) = 1 - \prod_{k=0}^{n-1} \frac{365-k}{365} = 1 - \frac{365!}{(365-n)!\,\cdot\,365^n}"
        />
        <p>
          用 <Tex tex="1-x \approx e^{-x}" /> 可得近似,能看出概率由 <Tex tex="n^2" /> 驱动:
        </p>
        <Tex block tex="P(n) \approx 1 - \exp\!\left(-\frac{n(n-1)}{730}\right)" />
        <p>
          直觉出错的根源:人脑默认想的是"<strong>有人和我同生日</strong>"(23 人时只约 6%),而题目问的是
          <strong>任意两人</strong>配对 —— 23 人有 <Tex tex="\binom{23}{2} = 253" />{' '}
          对组合,每一对都是一次"碰撞机会"。代入 n = 23 得{' '}
          <Tex tex="P \approx 0.507" />;n = 50 时已达 0.970,n = 70 时 0.9992。
        </p>
      </>
    ),
  },
]
