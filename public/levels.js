import { Race } from './game.js'
import { Surf } from './surf-game.js'

const flight = (id, name, kind, speed, detail) => ({
  id,
  name,
  kind,
  speed,
  length: 46 * speed,
  seconds: 46,
  detail,
  target: 7,
  total: 14,
})
const track = (id, name, detail, offset) => ({
  id,
  name,
  detail,
  offset,
  kind: 'ride',
  seconds: 90,
  length: [3930, 3949, 4370][offset],
  target: 9,
  total: 18,
})
export const levels = [
  { id: 'shanghai', name: '上海夜航', kind: 'run', city: true, length: 400, detail: '陆家嘴 · 黄浦江' },
  { id: 'shenzhen', name: '深圳光潮', kind: 'run', city: true, length: 600, detail: '福田中心区' },
  flight('canyon', '赤岩峡谷', 'air', 23, '科罗拉多河'),
  flight('reef', '珊瑚花园', 'sea', 5, '热带浅海'),
  flight('alps', '雪峰之巅', 'air', 25, '勃朗峰山群'),
  flight('wreck', '幽蓝沉船', 'sea', 4, '罗伯特·加斯金号'),
  flight('isle', '翡翠环礁', 'air', 24, '波拉波拉岛'),
  flight('station', '近地轨道', 'space', 30, '国际空间站'),
  flight('saturn', '土星之环', 'space', 32, '卡西尼号'),
  track('ember', '熔金飞索', '落日峡湾 · 垂直环', 0),
  track('aurora', '极光回旋', '冰原夜幕 · 螺旋翻滚', 1),
  track('nova', '星核风暴', '轨道城 · 连续倒悬', 2),
  { id: 'beijing', name: '北京金穹', kind: 'run', city: true, length: 520, detail: '国贸 · 中国尊' },
  { id: 'orbit', name: '星环都市', kind: 'run', length: 400, detail: '霓虹高架' },
  { id: 'tokyo', name: '东京暮光', kind: 'run', length: 600, detail: '新宿天际线' },
  { id: 'surf', name: '碧海狂澜', kind: 'surf', length: 2400, seconds: 100, detail: '四重天色 · 开放海域' },
]
export const types = { run: '跑酷', air: '飞行', sea: '潜航', space: '星际', ride: '过山车', surf: '冲浪' }
const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
export const arrows = { left: '←', right: '→', up: '↑', down: '↓' }
// Lane coordinates. Leave time between paired moves for a tilt and return.
const routes = {
  canyon: [
    [0, 0],
    [-1, 0],
    [-1, 1],
    [0, 1],
    [1, 0],
    [1, -1],
    [0, -1],
    [-1, 0],
    [-2, 1],
    [-1, 2],
    [0, 1],
    [1, 1],
    [1, 0],
    [0, 0],
  ],
  reef: [
    [0, 0],
    [0, -1],
    [1, -1],
    [1, 0],
    [0, 0],
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -2],
    [2, -1],
    [1, 0],
    [0, 1],
    [-1, 1],
    [0, 0],
  ],
  alps: [
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 2],
    [0, 2],
    [-1, 1],
    [-1, 0],
    [0, 1],
    [1, 0],
    [1, -1],
    [0, -1],
    [-1, 0],
    [0, 1],
    [0, 0],
  ],
  wreck: [
    [0, 0],
    [-1, 0],
    [-1, -1],
    [0, -1],
    [0, -2],
    [1, -2],
    [1, -1],
    [1, 0],
    [0, 1],
    [-1, 1],
    [-2, 0],
    [-1, -1],
    [0, -1],
    [0, 0],
  ],
  isle: [
    [0, 0],
    [1, 0],
    [2, 0],
    [1, -1],
    [0, -1],
    [-1, -1],
    [-2, 0],
    [-1, 0],
    [0, 1],
    [1, 1],
    [2, 0],
    [1, 0],
    [0, 1],
    [0, 0],
  ],
  station: [
    [0, 0],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [0, -1],
    [1, -1],
    [1, 0],
    [0, 0],
    [0, 1],
    [1, 2],
    [2, 1],
    [1, 0],
    [0, -1],
    [0, 0],
  ],
  saturn: [
    [0, 0],
    [1, 0],
    [1, -1],
    [0, -2],
    [-1, -1],
    [-1, 0],
    [0, 1],
    [1, 1],
    [2, 0],
    [1, -1],
    [0, 0],
    [-1, 1],
    [0, 1],
    [0, 0],
  ],
}

// A moving hazard stays on the far side of its lane from the safe ring.
// Both the renderer and the collision test use the same position function.
export function hazardPosition(o, seconds) {
  const sway = Math.sin(seconds * 1.68 + o.phase) * o.motion
  return { x: o.x + (o.vertical ? 0 : sway), y: o.y + (o.vertical ? sway : 0) }
}
function gateAt(level, i) {
  const leg = Math.floor(i / 4),
    variant = levels.indexOf(level)
  const [u, v] = routes[level.id][i]
  const x = u * 3,
    y = v * 2.4
  const hazards = []
  function block(dx, dy) {
    const bx = x + dx,
      by = y + dy
    if (Math.abs(bx) > 6.1 || Math.abs(by) > 4.9) return
    hazards.push({
      x: bx,
      y: by,
      vertical: dx !== 0,
      phase: i * 0.7 + hazards.length * 2,
      motion: leg === 0 ? 0 : 0.36 * leg,
    })
  }
  if (i > 0) {
    // The first hazard cuts off a direct line down the centre. Later legs close more lanes.
    const side = x === 0 ? (i % 2 ? 1 : -1) : -Math.sign(x)
    const vert = y === 0 ? (i % 2 ? -1 : 1) : -Math.sign(y)
    if (x !== 0 || y === 0) block(side * 3, 0)
    if (y !== 0 || leg >= 1) block(0, vert * 2.4)
    if (leg >= 1) block(side * 3, vert * 2.4)
    if (leg >= 2) block(-side * 3, 0)
    if (leg >= 3) block(0, -vert * 2.4)
  }
  const offset =
    i === 0 || i === level.total - 1 || i === 6 || i === 7 ? 0 : 0.128 * Math.sin(i * 1.47 + variant)
  return { x, y, hazards, progress: (i + 0.72 + offset) / level.total, passed: false }
}
export class Voyage {
  constructor(level, tour = false) {
    this.level = level
    this.tour = tour
    this.speed = level.speed * (tour ? 0.58 : 1)
    this.distance =
      this.energy =
      this.x =
      this.y =
      this.tx =
      this.ty =
      this.elapsed =
      this.streak =
      this.hits =
        0
    this.shield = 3
    this.reason = ''
    this.gates = tour ? [] : Array.from({ length: level.total }, (_, i) => gateAt(level, i))
    this.cursor = 0
  }
  get progress() {
    return this.distance / this.level.length
  }
  get next() {
    return this.gates[this.cursor]
  }
  input(key) {
    if (key === 'left') this.tx = clamp(this.tx - 3, -6, 6)
    if (key === 'right') this.tx = clamp(this.tx + 3, -6, 6)
    if (key === 'up') this.ty = clamp(this.ty + 2.4, -4.8, 4.8)
    if (key === 'down') this.ty = clamp(this.ty - 2.4, -4.8, 4.8)
  }
  step(dt) {
    if (this.reason || this.progress >= 1) return
    this.x += (this.tx - this.x) * (1 - Math.exp(-dt * 6))
    this.y += (this.ty - this.y) * (1 - Math.exp(-dt * 6))
    this.elapsed += dt
    this.distance = Math.min(this.distance + this.speed * dt, this.level.length)
    while (this.next && this.next.progress <= this.progress) {
      const gate = this.next
      this.cursor++
      gate.passed = true
      gate.crash = gate.hazards.some((o) => {
        const { x, y } = hazardPosition(o, this.elapsed)
        return Math.hypot(this.x - x, this.y - y) < 1.68
      })
      gate.hit = !gate.crash && Math.hypot(this.x - gate.x, this.y - gate.y) < 1.76
      if (gate.hit) {
        this.energy++
        if (++this.streak % 5 === 0) this.shield = Math.min(3, this.shield + 1)
      } else this.streak = 0
      if (gate.crash) {
        this.hits++
        if (--this.shield === 0) this.reason = '护盾耗尽，避开红色障碍，连续穿过 5 环恢复 1 格'
      }
    }
  }
}
// Authored at the peak bank, ascent or drop of each five-second track section.
const cues = ['ddllrldrdurduulrlu', 'durrlldululduurllu', 'ddlrrlrudlurldldru']
export class Ride {
  constructor(level, tour = false) {
    this.level = level
    this.tour = tour
    this.reason = ''
    this.elapsed = this.distance = this.energy = this.cursor = this.lean = this.pitch = 0
    this.speed = (level.length / level.seconds) * (tour ? 0.64 : 1)
    this.gates = tour
      ? []
      : Array.from({ length: level.total }, (_, i) => ({
          key: { l: 'left', r: 'right', u: 'up', d: 'down' }[cues[level.offset][i]],
          at: 4.25 + i * 5,
          passed: false,
        }))
  }
  get progress() {
    return this.distance / this.level.length
  }
  get next() {
    return this.gates[this.cursor]
  }
  get cue() {
    return this.next && this.next.at - this.elapsed <= 2.6 ? this.next : null
  }
  input(key) {
    this.lean = key === 'left' ? 1 : key === 'right' ? -1 : 0
    this.pitch = key === 'up' ? 1 : key === 'down' ? -1 : 0
    if (this.cue && !this.cue.answered) {
      this.cue.answered = true
      this.cue.hit = key === this.cue.key
      if (this.cue.hit) this.energy++
    }
  }
  step(dt) {
    this.elapsed = Math.min(this.level.seconds, this.elapsed + dt * (this.tour ? 0.64 : 1))
    this.distance = this.level.length * (this.elapsed / this.level.seconds)
    this.lean *= Math.exp(-dt * 2.4)
    this.pitch *= Math.exp(-dt * 2.4)
    while (this.next && this.elapsed >= this.next.at) {
      this.next.passed = true
      this.cursor++
    }
  }
}
export function newGame(level, tour) {
  return level.kind === 'run'
    ? new Race(tour ? Infinity : level.length, level.id)
    : level.kind === 'surf'
      ? new Surf(tour ? Infinity : level.length)
      : level.kind === 'ride'
        ? new Ride(level, tour)
        : new Voyage(level, tour)
}
export function checkpoint(game, level) {
  if (!(game instanceof Voyage) || game.tour || game.progress < 0.5) return null
  const next = new Voyage(level)
  next.cursor = level.total / 2
  next.distance = level.length / 2
  next.elapsed = level.seconds / 2
  for (let i = 0; i < next.cursor; i++) {
    next.gates[i] = { ...game.gates[i] }
    if (game.gates[i].hit) next.energy++
  }
  return next.energy + level.total - next.cursor >= level.target ? next : null
}
