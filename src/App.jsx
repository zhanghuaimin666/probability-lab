import { useState } from 'react'
import MonteCarloPi from './experiments/MonteCarloPi.jsx'
import CentralLimit from './experiments/CentralLimit.jsx'
import RandomWalk from './experiments/RandomWalk.jsx'
import ClassicProblems from './experiments/ClassicProblems.jsx'
import DistributionGallery from './experiments/DistributionGallery.jsx'
import IntuitionZone from './experiments/IntuitionZone.jsx'

const EXPERIMENTS = [
  { id: 'pi', name: '蒙特卡洛估算 π', component: MonteCarloPi },
  { id: 'walk', name: '随机游走', component: RandomWalk },
  { id: 'clt', name: '中心极限定理', component: CentralLimit },
  { id: 'classic', name: '经典问题', component: ClassicProblems },
  { id: 'intuition', name: '反直觉专区', component: IntuitionZone },
  { id: 'dists', name: '分布图鉴', component: DistributionGallery },
]

export default function App() {
  const [active, setActive] = useState('pi')
  const current = EXPERIMENTS.find((e) => e.id === active)
  const Body = current.component

  return (
    <div className="app">
      <header className="app-header">
        <h1>概率论模拟实验室</h1>
        <p>用随机模拟直观理解概率论中的经典结论</p>
      </header>

      <nav className="tabs" role="tablist">
        {EXPERIMENTS.map((e) => (
          <button
            key={e.id}
            role="tab"
            aria-selected={active === e.id}
            className={`tab${active === e.id ? ' active' : ''}`}
            onClick={() => setActive(e.id)}
          >
            {e.name}
          </button>
        ))}
      </nav>

      {Body ? (
        <Body />
      ) : (
        <div className="placeholder">「{current.name}」实验开发中,敬请期待。</div>
      )}
    </div>
  )
}
