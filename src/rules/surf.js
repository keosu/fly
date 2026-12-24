// Rules for the open-sea surf run. Distances are metres, x grows to the right.
export const zoneLength = 600
export const zoneNames = ['碧海晴空', '金色夕阳', '雷暴巨浪', '荧光夜海']
const loop = zoneLength * 4
const horizon = 250
const cellX = 25,
  cellZ = 23
export const notchAngle = Math.PI / 9
const gravity = 14.5
const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
const smooth = (t) => t * t * (3 - 2 * t)

// Radius, height that a jump has to clear and half length for long shapes.
export const shapes = {
  rock: { r: 2.5, h: 3.1 },
  stack: { r: 4.7, h: 30 },
  buoy: { r: 0.95, h: 3.2 },
  marker: { r: 1.4, h: 6 },
  barrel: { r: 0.62, h: 0.8 },
  trunk: { r: 0.46, h: 0.55, l: 2.5 },
  turtle: { r: 1.05, h: 0.65 },
  jelly: { r: 1.25, h: 0.6 },
  shark: { r: 1.05, h: 1.05 },
  ship: { r: 2.7, h: 30, l: 8.2 },
  whale: { r: 5.2, h: 30 },
}
const mixes = [
  { rock: 40, turtle: 15, buoy: 14, trunk: 17, barrel: 8, marker: 6 },
  { rock: 38, trunk: 17, buoy: 13, marker: 9, barrel: 10, shark: 13 },
  { stack: 24, rock: 30, shark: 18, trunk: 12, barrel: 9, marker: 7 },
  { rock: 33, jelly: 31, buoy: 14, marker: 9, shark: 13 },
]
// Set pieces inside one 2400 metre circuit of the four skies.
const schedule = [
  [96, 'dolphins'],
  [178, 'kicker'],
  [262, 'ship'],
  [322, 'dolphins'],
  [420, 'kicker'],
  [540, 'tube'],
  [742, 'pelicans'],
  [812, 'whale'],
  [890, 'fish'],
  [952, 'kicker'],
  [1036, 'whale'],
  [1112, 'fish'],
  [1168, 'ship'],
  [1262, 'orcas'],
  [1352, 'kicker'],
  [1440, 'ship'],
  [1512, 'orcas'],
  [1604, 'kicker'],
  [1682, 'orcas'],
  [1740, 'tube'],
  [1948, 'mantas'],
  [2022, 'kicker'],
  [2098, 'dolphins'],
  [2172, 'whale'],
  [2250, 'mantas'],
]
// Seconds between the first warning and a whale hitting the water.
export const whaleTiming = { rise: 1.35, land: 3.95, end: 4.75 }

// Blend weights of the four skies. They cross-fade around every boundary.
export function zoneWeights(distance, length = Infinity) {
  const d = ((distance % loop) + loop) % loop
  const index = Math.floor(d / zoneLength)
  const local = d - index * zoneLength
  const weights = [0, 0, 0, 0]
  const final = length - distance <= zoneLength && length < Infinity
  const next = local > zoneLength - 75 && !final ? smooth((local - zoneLength + 75) / 150) : 0
  const previous = local < 75 && distance >= zoneLength ? 1 - smooth((local + 75) / 150) : 0
  weights[(index + 1) % 4] += next
  weights[(index + 3) % 4] += previous
  weights[index] += 1 - next - previous
  return weights
}
export const zoneIndex = (distance) => Math.floor((((distance % loop) + loop) % loop) / zoneLength)

// The renderer and the collision test share the position of every moving object.
export function surfPosition(o, seconds) {
  if (o.type === 'shark') return { x: o.x + Math.sin(seconds * 0.62 + o.phase) * 6.5, at: o.at }
  if (o.type === 'ship') return { x: o.x + o.side * 1.5 * (seconds - o.born), at: o.at }
  return { x: o.x, at: o.at }
}
// The curling wave snakes gently, so the rider has to follow it.
export function tubeCenter(tube, at) {
  const t = clamp((at - tube.at) / tube.length, 0, 1)
  return tube.x + Math.sin(t * Math.PI * 2) * 7 * Math.sin(t * Math.PI)
}
function hash(a, b, c) {
  let h =
    Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^
    Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^
    Math.imul(c + 1, 0x27d4eb2f)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return (h ^ (h >>> 15)) >>> 0
}
function stream(seed) {
  let s = seed || 1
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export class Surf {
  constructor(length = Infinity, seed = (Math.random() * 2 ** 31) | 0) {
    this.length = length
    this.seed = seed
    this.random = stream(hash(seed, 7, 11))
    this.distance = this.x = this.elapsed = 0
    this.energy = this.charge = this.magnet = 0
    this.notch = 0
    this.angle = 0
    this.y = this.vy = 0
    this.air = 0
    this.shield = 3
    this.hits = 0
    this.safe = this.slow = 0
    this.speed = 18
    this.reason = ''
    this.items = []
    this.gems = []
    this.events = []
    this.cells = new Set()
    this.cursor = 0
    this.round = 0
    this.nextTrail = 34
    this.tube = null
    this.fill()
  }
  get airborne() {
    return this.air > 0
  }
  get progress() {
    return this.length === Infinity ? 0 : this.distance / this.length
  }
  get inTube() {
    const t = this.tube
    return !!t && this.distance > t.at && this.distance < t.at + t.length
  }
  input(key) {
    if (key === 'left') this.notch = Math.max(-2, this.notch - 1)
    if (key === 'right') this.notch = Math.min(2, this.notch + 1)
    if (key === 'down') this.notch = 0
    if (key === 'up' && !this.air) {
      this.vy = 6.9
      this.air = 1e-4
      this.trick = false
    }
  }
  // Expected x when the rider reaches a given distance on the current heading.
  aim(at) {
    return this.x + Math.tan(this.angle) * clamp(at - this.distance, 0, 90) * 0.5
  }
  open(x, from, to, half) {
    return !this.items.some((o) => {
      const reach = half + o.r + (o.l || 0) + (o.type === 'shark' ? 6.5 : 0)
      return o.at + o.r > from && o.at - o.r < to && Math.abs(o.x - x) < reach
    })
  }
  // Find room for a set piece as close to the rider's line as possible.
  spot(x, from, to, half) {
    for (let i = 0; i < 27; i++) {
      const offset = Math.ceil(i / 2) * 2.5 * (i % 2 ? 1 : -1)
      if (this.open(x + offset, from, to, half)) return x + offset
    }
    return null
  }
  add(type, x, at, extra = {}) {
    const base = shapes[type]
    const scale = extra.scale ?? 1
    const o = {
      type,
      x,
      at,
      r: base.r * scale,
      h: base.h * scale,
      l: base.l || 0,
      yaw: 0,
      phase: 0,
      variant: 0,
      scale: 1,
      born: this.elapsed,
      ...extra,
    }
    this.items.push(o)
    return o
  }
  cell(i, j) {
    const key = i + ':' + j
    if (this.cells.has(key)) return
    this.cells.add(key)
    const rnd = stream(hash(this.seed, i, j))
    const at = j * cellZ + (rnd() - 0.5) * 8
    const x = (i + (j % 2) * 0.5) * cellX + (rnd() - 0.5) * 10
    if (at < 52 || at > this.length - 26) return
    const density = 0.4 + 0.27 * Math.min(1, at / loop)
    if (rnd() > density || this.reserved(x, at)) return
    const mix = mixes[zoneIndex(at)]
    let pick = rnd() * Object.values(mix).reduce((a, b) => a + b)
    let type
    for (const [name, weight] of Object.entries(mix)) {
      type = name
      if ((pick -= weight) < 0) break
    }
    const scale = type === 'rock' ? 0.74 + rnd() * 0.5 : type === 'stack' ? 0.8 + rnd() * 0.35 : 1
    this.add(type, x, at, {
      scale,
      variant: Math.floor(rnd() * 12),
      yaw: type === 'trunk' ? (rnd() - 0.5) * 0.7 : rnd() * Math.PI * 2,
      phase: rnd() * Math.PI * 2,
    })
  }
  reserved(x, at) {
    return this.events.some((e) => {
      if (e.type === 'tube') return at > e.at - 42 && at < e.at + e.length + 30
      if (e.type === 'ship') return Math.abs(at - e.at) < 17 && Math.abs(x - e.x) < 33
      return false
    })
  }
  schedule() {
    for (;;) {
      const [offset, type] = schedule[this.cursor]
      const at = offset + this.round * loop
      const lead = type === 'tube' || type === 'ship' ? horizon + 34 : type === 'kicker' ? 128 : 0
      // Animals leap on a timer so that the encounter meets a rider at any speed.
      const seconds = type === 'whale' ? whaleTiming.land + 0.15 : 3.1
      if (this.distance < at - (lead || this.speed * seconds)) return
      if (++this.cursor === schedule.length) {
        this.cursor = 0
        this.round++
      }
      if (this.distance > at - 12 || at > this.length - 70) continue
      this.stage(type, at)
    }
  }
  stage(type, at) {
    const side = this.random() < 0.5 ? -1 : 1
    const event = { type, at, side, begin: this.elapsed, x: this.aim(at), seed: this.random() }
    if (type === 'tube') {
      event.length = 128
      event.x = this.x
      this.tube = event
      this.items = this.items.filter((o) => o.at < at - 42 || o.at > at + event.length + 30)
      for (let i = 0; i < 13; i++)
        this.gems.push({ tube: event, x: 0, at: at + 16 + i * 8, y: 0.9, sway: Math.sin(i * 0.55) * 1.7 })
    } else if (type === 'ship') {
      event.x = this.x + side * -(10 + this.random() * 16)
      this.items = this.items.filter((o) => Math.abs(o.at - at) > 17 || Math.abs(o.x - event.x) > 33)
      event.item = this.add('ship', event.x, at, { side, yaw: (this.random() - 0.5) * 0.5 })
    } else if (type === 'kicker') {
      const x = this.spot(event.x, at - 12, at + 54, 3.6)
      if (x === null) return
      event.x = x
      const lift = 9
      for (let i = 0; i < 4; i++) {
        const t = 0.18 + i * 0.27
        const forward = this.cruise(at) * t
        this.gems.push({ x, at: at + 1 + forward, y: 2.35 + lift * t - 0.5 * gravity * t * t })
      }
    } else if (type === 'whale') {
      const x = this.spot(event.x, at - 7, at + 7, 6)
      if (x === null) return
      event.x = x
      event.item = this.add('whale', x, at, { begin: this.elapsed, side })
    }
    this.events.push(event)
  }
  cruise(at) {
    return 18 + 14 * Math.min(1, at / loop)
  }
  trail() {
    while (this.nextTrail < this.distance + 150) {
      const start = this.nextTrail
      this.nextTrail += 92 + this.random() * 34
      if (start > this.length - 30) continue
      if (this.events.some((e) => e.type === 'tube' && start > e.at - 30 && start < e.at + e.length + 12))
        continue
      const slope = (this.random() - 0.5) * 0.62
      const x = this.spot(this.aim(start) + (this.random() - 0.5) * 16, start - 4, start + 22, 1.8)
      if (x === null) continue
      for (let i = 0; i < 5; i++) this.gems.push({ x: x + slope * i * 1.4, at: start + i * 3.3, y: 0.95 })
    }
  }
  fill() {
    this.schedule()
    const last = Math.floor((this.distance + horizon) / cellZ)
    const middle = Math.round(this.x / cellX)
    if (last !== this.lastRow || middle !== this.lastColumn) {
      this.lastRow = last
      this.lastColumn = middle
      for (let j = Math.floor((this.distance - 12) / cellZ); j <= last; j++)
        for (let i = middle - 9; i <= middle + 9; i++) this.cell(i, j)
    }
    this.trail()
  }
  touches(o, x, at, margin = 0.42) {
    const p = surfPosition(o, this.elapsed)
    let dx = x - p.x,
      dz = at - p.at
    if (o.l) {
      const c = Math.cos(o.yaw),
        s = Math.sin(o.yaw)
      const along = dx * c + dz * s
      const rest = clamp(along, -o.l, o.l)
      dx -= c * rest
      dz -= s * rest
    }
    return dx * dx + dz * dz < (o.r + margin) ** 2
  }
  // Seconds until a collision when holding one heading. Used by the guidance arrow.
  clear(notch, limit = 1.9) {
    const angle = notch * notchAngle
    let t = limit
    for (const o of this.items) {
      const ahead = o.at - this.distance
      if (o.done || ahead < -o.r || ahead > this.speed * limit + o.r + o.l) continue
      const reach = 48 + o.l
      if (Math.abs(o.x - this.x) > reach) continue
      for (let s = 0.05; s < t; s += 0.06) {
        const blend = 1 - Math.exp(-s * 6)
        const a = this.angle + (angle - this.angle) * blend
        if (
          this.touches(
            o,
            this.x + Math.sin(a) * this.speed * s,
            this.distance + Math.cos(a) * this.speed * s,
            0.85,
          )
        ) {
          t = s
          break
        }
      }
    }
    return t
  }
  get hint() {
    if (this.hinted !== this.elapsed) {
      this.hinted = this.elapsed
      this.advice = this.advise()
    }
    return this.advice
  }
  advise() {
    if (this.airborne || this.magnet > 0.6 || this.inTube) return
    const now = this.clear(this.notch)
    if (now >= 1.5) return
    const left = this.notch > -2 ? this.clear(this.notch - 1) : 0,
      right = this.notch < 2 ? this.clear(this.notch + 1) : 0
    if (Math.max(left, right) <= now + 0.1) {
      const low = this.items.find(
        (o) => o.h < 1.2 && o.at > this.distance && this.touches(o, this.x, o.at, 1),
      )
      return low && now < 0.42 ? 'up' : this.notch > 0 ? 'left' : 'right'
    }
    if (left === right)
      return this.notch > 0 ? 'left' : this.notch < 0 ? 'right' : this.seed % 2 ? 'left' : 'right'
    return left > right ? 'left' : 'right'
  }
  strike(o) {
    o.done = true
    if (this.magnet > 0 || this.safe > 0) return
    this.hits++
    this.shield--
    this.safe = 1.9
    this.slow = 1
    this.notch = 0
    if (this.shield <= 0) this.reason = '护盾耗尽，提前转向绕开礁石和海兽'
  }
  step(dt) {
    if (this.reason) return
    this.elapsed += dt
    this.magnet = Math.max(0, this.magnet - dt)
    this.safe = Math.max(0, this.safe - dt)
    this.slow = Math.max(0, this.slow - dt * 0.75)
    this.angle += (this.notch * notchAngle - this.angle) * (1 - Math.exp(-dt * (this.air ? 3.6 : 6.4)))
    const boost = this.magnet > 0 ? 1.32 : this.inTube ? 1.12 : 1
    const target = this.cruise(this.distance) * boost * (1 - 0.46 * smooth(this.slow))
    this.speed += (target - this.speed) * (1 - Math.exp(-dt * 4.2))
    this.distance = Math.min(this.length, this.distance + Math.cos(this.angle) * this.speed * dt)
    this.x += Math.sin(this.angle) * this.speed * dt
    this.ride(dt)
    this.lifted = false
    for (const e of this.events) if (e.type === 'kicker') this.ramp(e)
    if (!this.air && this.y > 0 && !this.lifted) this.air = 1e-4
    if (this.air) {
      this.air += dt
      this.vy -= gravity * dt
      this.y += this.vy * dt
      if (this.y <= 0) {
        this.landing = this.elapsed
        this.force = Math.min(1.6, -this.vy / 9)
        this.y = this.vy = this.air = 0
      }
    }
    for (const o of this.items) {
      if (o.done || Math.abs(o.at - this.distance) > o.r + o.l + 1) continue
      if (o.type === 'whale') {
        const t = this.elapsed - o.begin
        if (t < whaleTiming.land - 0.55 || t > whaleTiming.end) continue
      }
      if (this.y < o.h && this.touches(o, this.x, this.distance)) this.strike(o)
    }
    for (const g of this.gems) {
      if (g.tube) g.x = tubeCenter(g.tube, g.at) + g.sway
      const d = g.at - this.distance
      if (d > 14 || d < -3) continue
      const dx = g.x - this.x
      const wide = this.magnet > 0 ? 9 : 1.5
      if (
        Math.abs(d) < (this.magnet > 0 ? 5 : 1.1) &&
        Math.abs(dx) < wide &&
        Math.abs(g.y - this.y - 0.9) < (this.magnet > 0 ? 5 : 1.7)
      ) {
        g.taken = true
        this.energy++
        if (!this.magnet && ++this.charge === 5) {
          this.magnet = 4
          this.charge = 0
        }
      }
    }
    this.sweep()
    this.fill()
  }
  // The wave front keeps peeling towards the rider, then the walls carry the board.
  ride(dt) {
    const t = this.tube
    if (!t) return
    const ahead = t.at - this.distance
    if (ahead > 24) t.x += (this.aim(t.at) - t.x) * (1 - Math.exp(-dt * (ahead < 90 ? 3.4 : 1.2)))
    if (ahead > 24 || ahead < -t.length) return
    const center = tubeCenter(t, this.distance)
    const room = 3.2 + clamp(ahead, 0, 24) * 0.7
    if (Math.abs(this.x - center) > room) {
      this.x = center + Math.sign(this.x - center) * room
      const slope = (tubeCenter(t, this.distance + 2) - center) / 2
      this.angle += (Math.atan(slope) - this.angle) * (1 - Math.exp(-dt * 14))
      if (Math.sign(this.notch) === Math.sign(this.x - center)) this.notch = 0
      this.scrape = this.elapsed
    }
  }
  ramp(e) {
    const d = this.distance - (e.at - 8)
    if (e.used || d < 0 || Math.abs(this.x - e.x) > 3.3) return
    if (d < 8) {
      const lip = 2.1 * (d / 8) ** 1.7
      if (this.y <= lip + 0.05) {
        this.y = lip
        this.lifted = true
        this.vy = 0
        this.air = 0
      }
    } else if (d < 10 && this.y > 1.2) {
      e.used = true
      this.vy = 9.4
      this.air = 1e-4
      this.trick = true
      this.launched = this.elapsed
    }
  }
  sweep() {
    const back = this.distance - 30
    this.items = this.items.filter((o) => o.at > back)
    this.gems = this.gems.filter((g) => !g.taken && g.at > this.distance - 6)
    this.events = this.events.filter((e) => e.at + (e.length || 0) > back || this.elapsed - e.begin < 7)
    if (this.tube && !this.events.includes(this.tube)) this.tube = null
    if (this.cells.size > 1400) {
      const row = Math.floor(this.distance / cellZ) - 2
      for (const key of this.cells) if (+key.split(':')[1] < row) this.cells.delete(key)
    }
  }
}
