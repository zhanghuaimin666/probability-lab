# 概率论模拟实验室 · Probability Lab

一个纯前端的交互式概率论教学应用:用随机模拟把大数定律、中心极限定理、随机游走这些抽象结论"跑"给你看。所有计算都在浏览器里完成,无需后端,适合课堂演示与自学。

## 功能

### 🎯 蒙特卡洛估算 π
在单位正方形内随机撒点,统计落入内切圆的比例,实时反推 π ≈ 4 × (圆内点数 / 总点数)。

- 可调撒点速度(100 ~ 50,000 点/秒)与总点数(最多 100 万),开始 / 暂停 / 极速 / 重置
- Canvas 增量绘制,几十万点依然流畅
- 估算值收敛曲线 + π 真值参考线,悬停查看任意时刻的估算值
- 折叠的"数学原理"卡片:大数定律与 O(1/√N) 收敛速率(KaTeX 渲染)

### 🚶 随机游走
- **一维多路径**:最多 200 条轨迹半透明叠画,±√t 包络线展示扩散规律
- **二维游走**:粒子平面游走动画,轨迹颜色随时间暗 → 亮渐变,视野自动缩放
- **统计视图**:大量游走在时刻 t 的位置直方图,对比理论 N(0, t)
- 步长分布可切换:±1 等概率 / 正态 N(0,1)

### 🔔 中心极限定理
选一个总体分布(均匀 / 指数 / 伯努利 / 双峰混合),反复抽 n 个样本取均值,看均值直方图逼近正态。

- 样本容量 n 滑块实时重抽,直观感受 n 越大越"钟形"
- 直方图密度归一,叠加理论曲线 N(μ, σ²/n)
- 动画模式逐次堆积,或极速一键出全量结果

### 🎲 经典概率问题
- **Buffon 投针**:可视化针与平行线,相交频率反推 π(含积分推导)
- **三门问题**:可手动玩,也可一键模拟一万次,换门 / 不换门胜率柱状图对比 1/3 与 2/3
- **生日悖论**:滑块调人数 n,模拟频率散点自动描出理论曲线

### 📚 分布图鉴
12 个常用分布的交互式手册,离散型(伯努利、二项、几何、泊松、超几何)与连续型(均匀、指数、正态、Gamma、Beta、卡方、t)。

- 所有参数做成滑块,PMF/PDF 与 CDF 实时联动
- KaTeX 渲染公式、期望、方差、矩母函数
- 每个分布附典型应用场景与分布间关系

### 通用设计
- 深色主题,数据用亮色;蓝 / 红、蓝 / 橙配色经色觉缺陷(CVD)可达性验证
- 每个实验:控制面板 + 可视化区 + 统计结果区,附参数预设与重置
- 所有模拟支持"极速模式"(跳过动画直接出结果)
- 输入自动校验与边界夹取

## 技术栈

| 层 | 选型 |
|---|---|
| 框架 | React 18 |
| 构建 | Vite 5 |
| 绘图 | 原生 Canvas 2D(增量绘制,无图表库依赖) |
| 公式 | KaTeX |
| 语言 | JavaScript (ESM) |

无任何后端与数据依赖,构建产物为纯静态文件,可托管在任意静态服务(GitHub Pages / Vercel / Netlify)。

## 本地运行

```bash
npm install
npm run dev
```

打开 http://localhost:5173 即可。

生产构建:

```bash
npm run build
npm run preview
```

## 截图

> TODO: 补充截图

| 蒙特卡洛估算 π | 中心极限定理 |
|---|---|
| ![蒙特卡洛估算 π](docs/screenshots/monte-carlo-pi.png) | ![中心极限定理](docs/screenshots/central-limit.png) |

| 随机游走 | 分布图鉴 |
|---|---|
| ![随机游走](docs/screenshots/random-walk.png) | ![分布图鉴](docs/screenshots/distribution-gallery.png) |

## 项目结构

```
src/
├── App.jsx                    # 标签页框架
├── components/
│   ├── MathCard.jsx           # 折叠式 KaTeX 数学卡片
│   └── NumField.jsx           # 带校验的数字输入
├── lib/
│   ├── canvas.js              # 高 DPI Canvas 初始化
│   ├── random.js              # Box-Muller 正态随机数
│   ├── mathfns.js             # lgamma / logChoose(Lanczos)
│   └── theme.js               # 统一图表配色
├── distributions/
│   └── catalog.js             # 12 个分布的数据目录(公式/参数/场景)
└── experiments/
    ├── MonteCarloPi.jsx
    ├── RandomWalk.jsx
    ├── CentralLimit.jsx
    ├── ClassicProblems.jsx    # Buffon / 三门 / 生日悖论
    └── DistributionGallery.jsx
```

## License

MIT
