export const laneWidth = 3
export const jumpTime = 0.8
export class Race {
  constructor() {
    this.distance = 0
    this.energy = 0
    this.speed = 16
    this.x = this.lane = this.jump = this.slide = this.y = 0
    this.items = []
    this.next = 60
    this.reason = ''
    this.add('wall', -1, 9)
    this.add('low', 1, 28)
    this.add('high', -1, 47)
    this.path(1, 3, 6)
    this.path(0, 17, 6)
    this.path(-1, 32, 4)
    this.fill()
  }
  add(type, lane, at) {
    this.items.push({ type, lane, at })
  }
  path(lane, start, count) {
    for (let i = 0; i < count; i++) this.add('gem', lane, start + 2.3 * i)
  }
  fill() {
    while (this.next < this.distance + 165) {
      const row = this.next
      const safe = Math.floor(Math.random() * 3) - 1
      const type = Math.random() < 0.5 ? 'low' : 'high'
      const all = row > 230 && Math.random() < 0.22
      for (let lane = -1; lane <= 1; lane++) {
        if (all) this.add(type, lane, row)
        else if (lane !== safe && Math.random() < 0.82)
          this.add(Math.random() < 0.48 ? 'wall' : type, lane, row)
      }
      this.path(safe, row + 3, 5)
      this.next += 21 + Math.random() * 5 + Math.min(9, row / 110)
    }
  }
  input(key) {
    if (key === 'left') this.lane = Math.max(-1, this.lane - 1)
    if (key === 'right') this.lane = Math.min(1, this.lane + 1)
    if (key === 'up' && !this.jump) {
      this.jump = jumpTime
      this.slide = 0
    }
    if (key === 'down') {
      this.slide = 0.74
      this.jump = this.y = 0
    }
  }
  step(dt) {
    this.speed = Math.min(30, 16 + this.distance * 0.011)
    this.distance += dt * this.speed
    this.x +=
      Math.sign(this.lane * laneWidth - this.x) * Math.min(18 * dt, Math.abs(this.lane * laneWidth - this.x))
    this.jump = Math.max(0, this.jump - dt)
    this.slide = Math.max(0, this.slide - dt)
    const t = this.jump / jumpTime
    this.y = 8 * t * (1 - t)
    for (const item of this.items) {
      const d = item.at - this.distance
      const offset = Math.abs(this.x - item.lane * laneWidth)
      if (item.type === 'gem') {
        if (Math.abs(d) < 0.8 && offset < 1.1 && this.y < 1.3 && !item.collected) {
          item.collected = true
          this.energy++
        }
      } else if (Math.abs(d) < 0.54 && offset < 1.27) {
        if (item.type === 'wall') this.reason = '左右变道，避开红色路障'
        if (item.type === 'low' && this.y < 0.86) this.reason = '向上跳跃，越过低栏'
        if (item.type === 'high' && !this.slide) this.reason = '向下滑铲，穿过悬空闸门'
      }
    }
    this.items = this.items.filter((item) => item.at > this.distance - 7 && !item.collected)
    this.fill()
  }
}
