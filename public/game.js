export const laneWidth = 3
export const jumpTime = 0.8
export class Race {
  constructor(length = Infinity, city = 'shanghai') {
    this.length = length
    this.distance = 0
    this.energy = 0
    this.charge = this.magnet = 0
    this.speed = 16
    this.x = this.lane = this.jump = this.slide = this.y = 0
    this.items = []
    this.next = 60
    this.reason = ''
    this.add('wall', -1, 9)
    const first = { shanghai: 1, shenzhen: 0, beijing: -1, tokyo: 0, orbit: -1 }[city]
    const jumpFirst = ['shanghai', 'beijing', 'tokyo'].includes(city)
    this.add(jumpFirst ? 'low' : 'high', first, 28)
    this.add(jumpFirst ? 'high' : 'low', first === 1 ? -1 : 1, 47)
    this.path(1, 3, 6)
    this.path(first === 0 ? -1 : 0, 17, 6)
    this.path(-1, 32, 4)
    this.fill()
  }
  add(type, lane, at) {
    this.items.push({ type, lane, at })
  }
  path(lane, start, count) {
    for (let i = 0; i < count && start + 2.3 * i < this.length; i++) this.add('gem', lane, start + 2.3 * i)
  }
  fill() {
    while (this.next < Math.min(this.distance + 165, this.length - 9)) {
      const row = this.next
      const safe = Math.floor(Math.random() * 3) - 1
      const type = Math.random() < 0.5 ? 'low' : 'high'
      const all = row > 230 && Math.random() < 0.22
      for (let lane = -1; lane <= 1; lane++) {
        if (all) this.add(type, lane, row)
        else if (lane !== safe && Math.random() < 0.84) {
          // Always allow a single gesture from any lane, even on a fast run.
          const near = Math.abs(lane - safe) === 1
          this.add(near && Math.random() < 0.59 ? 'wall' : type, lane, row)
        }
      }
      this.path(safe, row + 3, 5)
      this.next += 21 + Math.random() * 5 + Math.min(9, row / 110)
    }
  }
  get hint() {
    // Do not turn into an occupied lane while still passing the previous row.
    const row = this.items.find((o) => o.type !== 'gem' && o.at > this.distance - 0.55)
    if (!row || row.at < this.distance || row.at > this.length) return
    const obstacle = this.items.find((o) => o.type !== 'gem' && o.lane === this.lane && o.at === row.at)
    if (!obstacle) return
    const seconds = (obstacle.at - this.distance) / this.speed
    if (seconds > 1.25) return
    if (obstacle.type === 'wall') {
      const side = this.lane === 1 ? -1 : 1
      const blocked = (lane) =>
        this.items.some((o) => o.at === obstacle.at && o.lane === lane && o.type !== 'gem')
      if (this.lane === 0 && blocked(1)) return 'left'
      return side === 1 ? 'right' : 'left'
    }
    if (seconds > 0.64) return
    if (obstacle.type === 'low' && !this.jump) return 'up'
    if (obstacle.type === 'high' && !this.slide) return 'down'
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
    this.magnet = Math.max(0, this.magnet - dt)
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
        if (Math.abs(d) < 0.8 && (this.magnet > 0 || (offset < 1.1 && this.y < 1.3)) && !item.collected) {
          item.collected = true
          this.energy++
          if (!this.magnet && ++this.charge === 5) {
            this.magnet = 4
            this.charge = 0
          }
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
