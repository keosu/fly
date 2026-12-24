import * as T from 'three'
import { group, box, batch, put, finish, halo, texture } from '../../engine/mesh.js'

const steel = finish(0x49617f, true),
  night = finish(0x122540, true),
  gold = 0xffbd55,
  ice = 0x9afbff
function beam(g, color, a, b, w, d = w) {
  const start = new T.Vector3(...a),
    end = new T.Vector3(...b)
  const mid = start.clone().lerp(end, 0.5)
  const line = box(g, color, ...mid.toArray(), w, d, start.distanceTo(end))
  line.lookAt(end)
}
// Each section is built once and travels with the road. The opening stays
// clear above all three lanes, including the runner's full jump arc.
function bridge(g, style) {
  for (const s of [-1, 1]) {
    const x = 7.25 * s
    box(g, night, x, -2.2, 0, 2.4, 7, 3.2)
    beam(g, steel, [x, 0, 0], [x * 0.69, 19, 0], 1.35, 1.95)
    beam(g, night, [x, 0.4, 1], [x * 0.69, 19, 1], 0.83, 0.12)
    for (const t of [-1, 1]) {
      beam(g, style.color, [x + t * 0.43, 0.4, 1.12], [x * 0.69 + t * 0.43, 19, 1.12], 0.092)
      for (let i = 0; i < 13; i++) {
        const y = 10 + i * 0.65
        const start = [x * (1 - (0.31 * y) / 19), y, t * 0.76]
        const end = [s * 5.6, 0.42, t * (6 + i * 2.6)]
        beam(g, i % 3 === 0 ? style.accent : ice, start, end, i % 3 === 0 ? 0.079 : 0.045)
        box(g, night, ...end, 0.69, 0.85, 0.58)
        box(g, style.color, end[0], 0.9, end[2], 0.38, 0.18, 0.44)
      }
    }
    box(g, style.accent, x * 0.69, 19.16, 0, 1.44, 0.32, 2)
    for (let i = 0; i < 4; i++) box(g, ice, x * 0.69, 17.5 + i * 0.32, 1.1, 0.92, 0.095, 0.13)
  }
  for (const y of [9, 16.7]) {
    box(g, steel, 0, y, 0, 11.6, 0.88, 1.4)
    box(g, night, 0, y, 0.72, 11.35, 0.64, 0.1)
    box(g, style.color, 0, y - 0.4, 0.86, 11.7, 0.094, 0.12)
    for (let x = -5; x <= 5; x++) box(g, ice, x, y, 0.81, 0.49, 0.11, 0.06)
  }
  batch(g)
  for (const s of [-1, 1]) halo(g, style.accent, 5 * s, 19, 1.2, 5, 4)
}
function arcade(g, style) {
  const light = group(g)
  for (let j = -7; j <= 7; j++) {
    const z = j * 4.2,
      h = 8.9 + 1.24 * Math.sin(j * 0.7)
    for (const s of [-1, 1]) {
      const edge = [
        [5.8 * s, -0.8, z],
        [6.8 * s, 3.9, z],
        [3.9 * s, h, z],
        [0, h + 0.42, z],
      ]
      for (let a = 1; a < edge.length; a++) {
        const p = edge[a - 1],
          q = edge[a]
        beam(g, night, p, q, 0.43, 0.91)
        beam(g, steel, [p[0], p[1], z + 0.43], [q[0], q[1], z + 0.43], 0.36, 0.076)
        beam(
          light,
          j % 3 === 0 ? ice : j % 2 === 0 ? style.color : style.accent,
          [p[0], p[1], z + 0.69],
          [q[0], q[1], z + 0.69],
          0.17,
          0.15,
        )
      }
      for (let k = 0; k < 8; k++)
        box(g, k % 4 ? 0x25639b : style.color, s * 6.86, 1.4 + 0.34 * k, z, 0.18, 0.085, 4.21)
      box(g, night, 5.86 * s, 0.16, z, 0.69, 1.74, 1.47)
      box(g, ice, 5.86 * s, 0.86, z + 0.76, 0.47, 0.12, 0.08)
    }
  }
  batch(light)
  const tubes = light.children[0]
  g.remove(light)
  batch(g)
  g.add(tubes)
  const clock = { value: 0 }
  tubes.material = tubes.material.clone()
  tubes.material.onBeforeCompile = (shader) => {
    shader.uniforms.pulse = clock
    shader.vertexShader =
      'uniform float pulse;\n' +
      shader.vertexShader.replace(
        '#include <color_vertex>',
        `
   #include <color_vertex>
   float wave=.5+.5*cos(position.z*.28-pulse*3.);
   vColor.rgb*=.24+1.9*pow(wave,3.);
  `,
      )
  }
  return (t) => (clock.value = t)
}
function pavilion(g) {
  const lacquer = finish(0xb5251c, true),
    jade = finish(0x08706b, true)
  const lantern = new T.SphereGeometry(0.46, 16, 10)
  for (const s of [-1, 1]) {
    const x = s * 6.38
    put(g, new T.CylinderGeometry(0.41, 0.54, 9.2, 12), lacquer, x, 3.5, 0)
    for (const h of [1, 6.44, 7.33]) box(g, gold, x, h, 0, 1.07, 0.17, 1.07)
    box(g, night, x, 0.13, 0, 1.57, 1.48, 1.57)
    for (let j = 0; j < 3; j++) box(g, lacquer, x, 6.6 + 0.29 * j, 0, 1.3 + j * 0.64, 0.23, 1.52)
    for (const u of [4.66, 8.11]) {
      const px = u * s
      box(g, gold, px, 6.43, 0.57, 0.05, 1.65, 0.05)
      put(g, lantern, 0xff3516, px, 5.61, 0.57).scale.y = 1.29
      for (const h of [5.04, 6.18]) box(g, gold, px, h, 0.57, 0.48, 0.14, 0.48)
      box(g, 0xff8a1f, px, 4.69, 0.57, 0.095, 0.64, 0.095)
      for (let k = -1; k <= 1; k++)
        box(g, 0xffac42, px + k * 0.16, 5.61, 1.025 - k * k * 0.027, 0.038, 0.69, 0.036)
    }
  }
  box(g, lacquer, 0, 7.07, 0, 17.8, 0.78, 1.33)
  box(g, jade, 0, 7.11, 0.69, 17.55, 0.44, 0.17)
  for (let i = -14; i <= 14; i++) box(g, gold, i * 0.58, 7.11, 0.8, 0.18, 0.18, 0.11, Math.PI / 4)
  for (let j = 0; j < 2; j++) {
    const span = j ? 5 : 9.8
    for (let i = -24; i <= 24; i++) {
      const t = i / 24,
        h = 7.62 + j * 1.37 + Math.pow(t, 6) * 0.95
      const x = span * t
      for (const s of [-1, 1]) {
        beam(g, jade, [x, h, 1.6 * s], [x, h + 1.02, 0], span / 23, 0.24)
        beam(g, 0xde8a32, [x, h + 0.14, 1.6 * s], [x, h + 1.16, 0], 0.085)
        box(g, gold, x, h, 1.62 * s, span / 23, 0.18, 0.19)
      }
      box(g, gold, x, h + 1.27, 0, span / 23, 0.22, 0.28)
    }
  }
  batch(g)
  for (const s of [-1, 1]) halo(g, 0xff6421, s * 4.66, 5.61, 1.11, 2.45, 2.5, 0.81)
}
export function landmarks(root, id, style) {
  const set = group(root)
  const animate = { shanghai: bridge, shenzhen: arcade, beijing: pavilion }[id](set, style)
  const spacing = { shanghai: 157, shenzhen: 186, beijing: 143 }[id]
  const second = set.clone()
  root.add(second)
  return (distance, time) => {
    const z = ((distance + spacing - 112 + 53) % spacing) - 53
    set.position.z = z
    second.position.z = z - spacing
    animate?.(time)
  }
}
export function finishLine(scene) {
  const g = group(scene)
  for (const s of [-1, 1]) {
    box(g, night, s * 5.36, 3, 0, 0.63, 7, 0.92)
    box(g, gold, s * 5.36, 3, 0.49, 0.12, 7, 0.07)
  }
  box(g, night, 0, 6.35, 0, 11.4, 1.62, 1.12)
  for (const s of [-1, 1]) {
    box(g, gold, 0, 6.35 + s * 0.74, 0.59, 11.4, 0.081, 0.08)
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 4; j++) {
        if ((i + j) % 2) box(g, ice, s * (2.81 + i * 0.32), 5.87 + j * 0.32, 0.61, 0.32, 0.32, 0.06)
      }
  }
  for (let j = 0; j < 3; j++) box(g, 0xffffff, 0, 0.019, j * 0.23, 9.2, 0.024, 0.12)
  batch(g)
  const sign = texture(512, 128, (c, w, h) => {
    c.fillStyle = '#fff4ac'
    c.font = 'italic 900 102px Arial'
    c.textAlign = 'center'
    c.fillText('FINISH', w / 2, h * 0.79)
  })
  put(
    g,
    new T.PlaneGeometry(4.88, 1.25),
    new T.MeshBasicMaterial({ map: sign, transparent: true }),
    0,
    6.35,
    0.65,
  )
  halo(g, gold, 0, 5.65, 0.69, 12, 1.11, 0.5)
  return (race) => {
    g.visible = race.length - race.distance < 105
    if (g.visible) g.position.z = race.distance - race.length
  }
}
