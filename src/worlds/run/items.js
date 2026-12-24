import * as T from 'three'
import { group, box, put, batch, halo, finish } from '../../engine/mesh.js'
import { laneWidth } from '../../rules/race.js'

function barrier(type) {
  const g = group(),
    frame = group(g)
  const high = type === 'high',
    wall = type === 'wall'
  const h = wall ? 2.66 : high ? 1.48 : 0.91
  const y = high ? 1.06 : 0.04
  const red = 0xff143c
  box(frame, 0x150e26, 0, h / 2 + y, 0, 2.64, h, 0.87)
  box(frame, 0x64112d, 0, h / 2 + y, 0.451, 2.46, h - 0.16, 0.055)
  box(frame, 0x370e24, 0, h / 2 + y, 0.502, 2.19, h - 0.35, 0.06)
  for (const s of [-1, 1]) {
    box(frame, red, 1.201 * s, h / 2 + y, 0.5, 0.096, h - 0.12, 0.059)
    box(frame, 0xffb197, 1.201 * s, h / 2 + y, 0.54, 0.028, h - 0.12, 0.027)
    box(frame, red, 0, h / 2 + y + s * (h / 2 - 0.109), 0.534, 2.49, 0.094, 0.029)
    box(frame, 0xffdbc9, 0, h / 2 + y + s * (h / 2 - 0.109), 0.56, 2.41, 0.027, 0.032)
    box(frame, 0x483347, s * 1.31, h / 2 + y, 0, 0.14, h, 0.89)
    if (high) box(frame, 0x332d48, 1.27 * s, 0.6, 0, 0.122, 1.19, 0.49)
    if (wall) {
      box(frame, red, 0, h / 2 + y, 0.58, 0.143, 1.93, 0.068, s * 0.785)
      box(frame, 0xffcec0, 0, h / 2 + y, 0.624, 0.048, 1.93, 0.04, s * 0.785)
    } else {
      for (let i = -1; i <= 1; i++) {
        box(
          frame,
          0xff9a83,
          i * 0.649 + s * 0.131,
          h / 2 + y,
          0.56,
          0.338,
          0.107,
          0.05,
          (high ? 1 : -1) * s * 0.62,
        )
      }
    }
  }
  batch(frame)
  halo(g, red, 0, y + h * 0.5, 0.681, 4.43, h * 1.71, 0.6)
  halo(g, red, 0, 0.036, 0.3, 4.44, 5.95, 0.83, true)
  return g
}
function gem() {
  const g = group()
  const crystal = group(g)
  put(crystal, new T.TorusGeometry(0.329, 0.049, 6, 6), 0xff9b0d).rotation.z = Math.PI / 6
  put(crystal, new T.TorusGeometry(0.325, 0.019, 5, 6), 0xfff4ae, 0, 0, 0.049).rotation.z = Math.PI / 6
  put(crystal, new T.OctahedronGeometry(0.173), finish(0xffaa0a, true)).scale.set(0.87, 1.41, 0.84)
  put(crystal, new T.OctahedronGeometry(0.107), 0xfff692, 0, 0, 0.092).scale.y = 1.63
  batch(crystal)
  halo(g, 0xff7100, 0, 0, 0.184, 1.58, 1.73, 0.47)
  halo(g, 0xff9200, 0, -0.906, 0, 0.89, 2.44, 0.32, true)
  return g
}
export function objects(scene) {
  const pool = {}
  for (const type of ['gem', 'high', 'low', 'wall'])
    pool[type] = { template: type === 'gem' ? gem() : barrier(type), list: [] }
  const field = group(scene)
  const band = new T.TorusGeometry(0.8, 0.019, 4, 44, 2.34)
  for (const s of [-1, 1]) {
    const loop = put(field, band, 0xffe581)
    loop.rotation.z = (s * Math.PI) / 2
  }
  halo(field, 0xffc11a, 0, 0, 0, 3.2, 3.2, 0.64)
  const burst = group(scene)
  for (let i = 0; i < 15; i++) box(burst, i % 3 ? 0xffc629 : 0xffffff, 0, 0, 0, 0.035, 0.065, 0.045, i)
  let lastRace,
    lastEnergy = 0,
    start = -1
  return (race, time) => {
    if (lastRace !== race) {
      lastRace = race
      lastEnergy = 0
      start = -1
    }
    field.visible = !!race.magnet
    if (field.visible) {
      field.position.set(race.x, race.y + (race.slide ? 0.53 : 1.02), 0)
      field.rotation.set(1.05, time * 3.5, time * 5)
      field.scale.setScalar((1.05 + 0.14 * Math.sin(time * 8)) * Math.min(1, race.magnet * 3))
    }
    for (const data of Object.values(pool)) data.used = 0
    for (const item of race.items) {
      const data = pool[item.type]
      const i = data.used++
      if (!data.list[i]) {
        const o = data.template.clone()
        data.list.push(o)
        scene.add(o)
      }
      const o = data.list[i]
      o.visible = true
      o.position.set(item.lane * laneWidth, 0, race.distance - item.at)
      if (item.type === 'gem') {
        o.position.y = 0.965 + 0.039 * Math.sin(time * 2.9 + item.at * 0.32)
        if (race.magnet > 0 && race.magnet * race.speed > -o.position.z - 0.8) {
          const amount = T.MathUtils.smoothstep(o.position.z, -9, -0.75)
          o.position.x += (race.x - o.position.x) * amount
          o.position.y += amount * race.y + Math.sin(Math.PI * amount) * 0.88
        }
        o.children[0].rotation.y = 0.49 * Math.sin(time * 2 + item.at * 0.13)
      }
    }
    for (const data of Object.values(pool)) {
      for (let i = data.used; i < data.list.length; i++) data.list[i].visible = false
    }
    if (race.energy > lastEnergy) {
      start = time
      burst.position.set(race.x, 1, 0)
    }
    lastEnergy = race.energy
    const t = (time - start) * 3
    burst.visible = t >= 0 && t < 1
    if (burst.visible)
      burst.children.forEach((o, i) => {
        o.position.set(Math.cos(i * 7) * t, Math.sin(i * 7) * t, t * 2)
        o.scale.set(0.04 * (1 - t), 0.12 * (1 - t), 0.09)
      })
  }
}
