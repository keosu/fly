import * as T from 'three'
import { group, put, box, batch, halo, texture, finish } from '../../engine/mesh.js'
const cyan = 0x1cecff,
  white = 0xcbffff,
  steel = 0x334977,
  ink = 0x0a1533,
  blue = 0x197cff
let seed = 481
function rand() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}

function roadMap() {
  return texture(1536, 2048, (c, w, h) => {
    const fill = (color, ...rect) => {
      c.fillStyle = color
      c.fillRect(...rect)
    }
    fill('#1c2e55', 0, 0, w, h)
    for (let lane = 0; lane < 3; lane++) {
      const x = lane * 512
      for (let i = 0; i < 4; i++) {
        const y = i * 512
        fill('#090f26', x, y, 512, 512)
        const g = c.createLinearGradient(x, y, x + 512, y + 180)
        g.addColorStop(0, '#263957')
        g.addColorStop(0.46, lane === 1 ? '#192a4e' : '#182342')
        g.addColorStop(1, '#293854')
        c.fillStyle = g
        c.beginPath()
        c.moveTo(x + 4, y + 24)
        for (const [a, b] of [
          [24, 4],
          [488, 4],
          [508, 24],
          [508, 488],
          [488, 508],
          [24, 508],
          [4, 488],
        ])
          c.lineTo(x + a, y + b)
        c.fill()
        fill('#455579', x + 25, y + 5, 462, 2)
        for (const sx of [x + 28, x + 464]) {
          fill('#0f2039', sx, y + 36, 20, 440)
          fill('#3d4d6f', sx, y + 36, 2, 440)
          for (const dy of [45, 456]) fill('#6483a3', sx + 6, y + dy, 8, 9)
          for (let j = 0; j < 5; j++) fill('#334662', sx + 5, y + 170 + j * 10, 11, 4)
        }
        for (let j = 0; j < 12; j++) {
          fill('#0e1b36', x + rand() * 512, y, rand() * 2, 512)
        }
        for (let j = 0; j < 330; j++)
          fill('rgba(175,213,255,.08)', x + rand() * 512, y + rand() * 512, 1, rand() * 120)
      }
    }
    for (let i = 0; i < 170; i++) {
      const x = rand() * w,
        l = rand() * 92
      const g = c.createLinearGradient(x - l, 0, x + l, 0)
      g.addColorStop(0, '#477dff00')
      g.addColorStop(0.5, rand() < 0.5 ? '#00dfff0b' : '#8778ff14')
      g.addColorStop(1, '#477dff00')
      fill(g, x - l, 0, l * 2, h)
    }
    for (const x of [512, 1024]) {
      fill('#0c1630', x - 17, 0, 34, h)
      fill('#3982d6', x - 5, 0, 10, h)
      c.shadowColor = '#08cfff'
      c.shadowBlur = 26
      for (let i = 0; i < 4; i++) fill('#77f7ff', x - 6, i * 512 + 50, 12, 318)
      c.shadowBlur = 0
    }
    for (const x of [105, w - 105]) {
      fill('#0a1736', x - 35, 0, 70, h)
      for (let i = 0; i < 32; i++) fill('#4785b7', x - 25, i * 64, 50, 13)
      fill('#69efff', x - 43, 0, 6, h)
      fill('#69efff', x + 37, 0, 6, h)
    }
    for (const x of [0, 1536]) {
      const g = c.createLinearGradient(x, 0, x === 0 ? 350 : x - 350, 0)
      g.addColorStop(0, '#00bfffaa')
      g.addColorStop(0.5, '#007fff44')
      g.addColorStop(1, '#038aff00')
      fill(g, 0, 0, w, h)
    }
  })
}
function track() {
  const g = group()
  const road = put(g, new T.PlaneGeometry(9.02, 12.01), new T.MeshBasicMaterial({ map: roadMap() }))
  road.rotation.x = -Math.PI / 2
  for (const s of [-1, 1]) {
    const side = group(g)
    side.scale.x = s
    box(side, ink, 4.76, -0.34, 0, 0.68, 1, 12)
    box(side, steel, 4.71, 0.15, 0, 0.52, 0.14, 12)
    box(side, white, 4.485, 0.233, 0, 0.185, 0.045, 12)
    box(side, cyan, 4.426, 0.114, 0, 0.054, 0.11, 12)
    box(side, blue, 4.936, 0.226, 0, 0.07, 0.026, 12)
    box(side, ink, 4.96, 0.68, 0, 0.129, 0.115, 12)
    box(side, cyan, 4.88, 0.687, 0, 0.03, 0.051, 12)
    for (let i = -5; i < 6; i += 3) {
      box(side, steel, 4.918, 0.449, i, 0.214, 0.691, 0.156, -0.25)
      box(side, white, 4.813, 0.619, i, 0.047, 0.218, 0.115, -0.25)
    }
    for (let i = 0; i < 8; i++) box(side, 0x5b759e, 4.689, 0.23, i * 1.5 - 5.5, 0.165, 0.027, 0.21)
  }
  return batch(g)
}

function facade(color) {
  const map = texture(512, 1024, (c, w, h) => {
    c.fillStyle = '#0a1029'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 32; i++) {
      const x = 16 * i
      c.fillStyle = ['#14214a', '#101936', '#1c2a4a', '#0b1531'][Math.floor(rand() * 4)]
      c.fillRect(x, 0, 15, h)
    }
    for (let y = 0; y < h; y += 16) {
      c.fillStyle = '#080e22'
      c.fillRect(0, y, w, 3)
      const on = rand() < 0.36
      for (let x = 3; x < w; x += 16) {
        if (rand() < (on ? 0.54 : 0.14)) {
          c.globalAlpha = 0.13 + rand() * 0.87
          c.fillStyle = rand() < 0.12 ? '#ffae86' : color
          c.fillRect(x, y + 4, 12, rand() > 0.45 ? 6 : 2)
        }
      }
      c.globalAlpha = 1
    }
    for (let i = 0; i < 7; i++) {
      c.fillStyle = '#111a38'
      c.fillRect(i * 80, 0, 7, h)
    }
    c.fillStyle = color
    c.fillRect(0, 6, w, 5)
    c.fillRect(12, 4, 4, 342)
    c.fillRect(23, 3, 2, 600)
  })
  return new T.MeshBasicMaterial({ map })
}
function skyline() {
  const city = group()
  const faces = ['#39caff', '#8da5ff', '#b768ff', '#ff72a4'].map(facade)
  const accents = [cyan, 0x4487ff, 0xac5aff, 0xff316f]
  for (const s of [-1, 1]) {
    for (let i = 0; i < 32; i++) {
      const near = i < 12
      const x = s * (near ? 11 + rand() * 8 : 22 + rand() * 39)
      const z = near ? 54 - i * 9 : 54 - rand() * 108
      const w = 3 + rand() * 6,
        d = 3 + rand() * 5
      let top = near ? -3 + rand() * 14 : 5 + rand() * 37
      if (s > 0) top = Math.min(top, 1 + Math.abs(x) * 0.32)
      else if (!near) top *= 0.79
      const height = top + 28
      const id = Math.floor(rand() * 4)
      const color = accents[id]
      const block = group(city, x, top, z)

      box(block, faces[id], 0, -height / 2, 0, w, height, d)
      box(block, ink, 0, 0.54, 0, w * 0.78, 1.09, d * 0.79)
      box(block, steel, 0, 1.1, 0, w * 0.73, 0.14, d * 0.73)
      box(block, ink, w * 0.23, 2, 0, 0.106, 4, 0.1)
      box(block, 0xff3654, w * 0.23, 4, 0, 0.15, 0.21, 0.16)
      for (let j = 0; j < 3; j++) {
        const h = rand() * height
        box(block, color, s * (w * 0.5 - 0.14 * j), -h * 0.5, d * 0.51, 0.046, h, 0.048)
      }
      for (let j = 0; j < 4; j++) {
        const y = -rand() * height
        box(block, ink, 0, y, 0, w + 0.17, 0.6, d + 0.17)
        box(block, color, 0, y + 0.14, 0, w + 0.21, 0.061, d + 0.21)
      }
    }
    for (let j = 0; j < 3; j++) {
      const y = -2.9 - j * 3
      box(city, ink, 10 * s, y, 0, 0.95, 0.59, 108)
      box(city, j === 0 ? 0xff4b9e : blue, 9.5 * s, y + 0.18, 0, 0.11, 0.107, 108)
    }
  }
  return batch(city)
}

function gateway() {
  const g = group()
  function arc(radius, width, depth, z, material, thetaStart = 0, thetaLength = Math.PI * 2) {
    const count = Math.ceil(36 * thetaLength)
    put(
      g,
      new T.RingGeometry(radius - width / 2, radius + width / 2, count, 1, thetaStart, thetaLength),
      material,
      0,
      0,
      z + depth / 2,
    )
    if (depth > 0) {
      const cylinder = new T.CylinderGeometry(
        radius - width / 2,
        radius - width / 2,
        depth,
        count,
        1,
        true,
        thetaStart,
        thetaLength,
      )
      cylinder.index.array.reverse()
      put(g, cylinder, material, 0, 0, z).rotation.x = Math.PI / 2
    }
  }
  arc(7.4, 1.04, 1.32, 0, ink)
  arc(7.3, 0.74, 0, 0.675, steel)
  arc(6.95, 0.15, 0, 0.69, cyan)
  arc(6.95, 0.064, 0, 0.71, white)
  arc(7.78, 0.058, 0, 0.7, blue)
  arc(8.2, 0.053, 0, 0.03, cyan)
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18
    arc(7.4, 0.485, 0, 0.71, ink, a + 0.007, 0.16)
    arc(7.39, 0.099, 0, 0.73, i % 3 === 0 ? white : blue, a + 0.029, 0.108)
    if (i % 3 === 0) {
      const lug = group(g, Math.cos(a) * 7.91, Math.sin(a) * 7.91, 0)
      lug.rotation.z = a
      box(lug, ink, 0, 0, 0, 1.12, 0.83, 1.91)
      box(lug, steel, 0.1, 0, 1, 0.575, 0.63, 0.122)
      box(lug, cyan, 0.1, 0, 1.08, 0.11, 0.48, 0.05)
    }
  }
  for (const s of [-1, 1]) {
    box(g, ink, 7.6 * s, -6.5, 0, 1.8, 15, 2.12)
    box(g, steel, 7.65 * s, -6.5, 1.13, 1.13, 14, 0.26)
    box(g, cyan, 7.37 * s, -6.6, 1.31, 0.097, 13, 0.08)
    box(g, blue, 7.62 * s, -6.6, 1.31, 0.035, 13, 0.08)
  }
  return batch(g)
}
function ship() {
  const g = group()
  box(g, ink, 0, 0, 0, 1.08, 0.35, 0.49)
  box(g, steel, 0, 0.21, 0, 0.74, 0.12, 0.345)
  for (const s of [-1, 1]) {
    box(g, steel, s * 0.76, 0, 0, 0.82, 0.106, 0.36, s * 0.16)
    box(g, white, s * 0.88, 0, 0.19, 0.215, 0.071, 0.1)
    halo(g, cyan, s * 0.88, 0, 0.3, 1.5, 0.51)
  }
  return g
}
export function world(scene) {
  const road = track(),
    city = skyline(),
    ring = gateway()
  function repeat(template, count) {
    return Array.from({ length: count }, () => {
      const o = template.clone()
      scene.add(o)
      return o
    })
  }
  const roads = repeat(road, 15),
    cities = repeat(city, 3),
    rings = repeat(ring, 3)
  const ships = repeat(ship(), 8)
  ships.forEach((o, i) => {
    o.position.y = 6 + rand() * 11
    o.position.z = -16 - rand() * 25
    o.rotation.z = i % 2 ? 0.1 : -0.1
  })
  return (distance, time, alternate) => {
    cities.forEach((o) => (o.visible = !alternate))
    rings.forEach((o) => (o.visible = !alternate))
    roads.forEach((o, i) => (o.position.z = (distance % 12) - i * 12))
    cities.forEach((o, i) => (o.position.z = ((distance + 25) % 108) - 63 - i * 108))
    rings.forEach((o, i) => o.position.set(0, 4.2, ((distance + 45) % 72) - 69 - i * 72))
    ships.forEach((o, i) => (o.position.x = ((time * (i % 2 ? 3 : -4) + i * 37 + 100000) % 96) - 48))
  }
}
