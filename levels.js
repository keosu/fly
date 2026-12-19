import { Race } from './game.js'

export const levels = [
  { id: 'orbit', name: '星环都市', kind: 'run', length: 400, detail: '霓虹高架' },
  { id: 'tokyo', name: '东京暮光', kind: 'run', length: 600, detail: '新宿天际线' },
  { id: 'canyon', name: '赤岩峡谷', kind: 'air', length: 920, speed: 23, detail: '科罗拉多河' },
  { id: 'reef', name: '珊瑚花园', kind: 'sea', length: 240, speed: 5, detail: '热带浅海' },
  { id: 'alps', name: '雪峰之巅', kind: 'air', length: 1100, speed: 25, detail: '勃朗峰山群' },
  { id: 'wreck', name: '幽蓝沉船', kind: 'sea', length: 200, speed: 4, detail: '罗伯特·加斯金号' },
  { id: 'isle', name: '翡翠环礁', kind: 'air', length: 1050, speed: 24, detail: '波拉波拉岛' },
  { id: 'station', name: '近地轨道', kind: 'space', length: 1350, speed: 30, detail: '国际空间站' },
  { id: 'saturn', name: '土星之环', kind: 'space', length: 1600, speed: 32, detail: '卡西尼号' },
]
export const types = { run: '跑酷', air: '飞行', sea: '潜航', space: '星际' }
const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
export class Voyage {
  constructor(level, tour = false) {
    this.level = level
    this.tour = tour
    this.speed = level.speed * (tour ? 0.58 : 1)
    this.distance = this.energy = this.x = this.y = this.tx = this.ty = 0
    this.reason = ''
    this.gates = []
    const pattern = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 0],
      [-1, -1],
      [0, -1],
      [1, 0],
      [2, 1],
      [1, 2],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [0, 0],
    ]
    if (['alps', 'wreck', 'saturn'].includes(level.id)) pattern.reverse()
    if (['isle', 'saturn'].includes(level.id)) pattern.forEach((pair) => pair.reverse())
    if (!tour)
      pattern.forEach(([x, y], i) =>
        this.gates.push({
          x: x * 3 * (level.kind === 'sea' ? -1 : 1),
          y: y * 2.4 * (level.kind === 'space' ? -1 : 1),
          progress: (i + 0.72) / pattern.length,
          passed: false,
        }),
      )
  }
  get progress() {
    return Math.min(1, this.distance / this.level.length)
  }
  input(key) {
    if (key === 'left') this.tx = clamp(this.tx - 3, -6, 6)
    if (key === 'right') this.tx = clamp(this.tx + 3, -6, 6)
    if (key === 'up') this.ty = clamp(this.ty + 2.4, -4.8, 4.8)
    if (key === 'down') this.ty = clamp(this.ty - 2.4, -4.8, 4.8)
  }
  step(dt) {
    this.x += (this.tx - this.x) * (1 - Math.exp(-dt * 6))
    this.y += (this.ty - this.y) * (1 - Math.exp(-dt * 6))
    this.distance = Math.min(this.distance + this.speed * dt, this.level.length)
    for (const gate of this.gates) {
      if (!gate.passed && gate.progress <= this.progress) {
        gate.passed = true
        gate.hit = Math.hypot(this.x - gate.x, this.y - gate.y) < 2.1
        if (gate.hit) this.energy++
      }
    }
  }
}
export function newGame(level, tour) {
  return level.kind === 'run' ? new Race() : new Voyage(level, tour)
}
