import { weather, crossings } from '../shared/encounters.js'
import { disposeScene } from '../../engine/environment.js'
import { course, wake } from './effects.js'
import * as T from 'three'
import { halo, group, put, box, batch, finish, texture } from '../../engine/mesh.js'
import { landscape, orbit } from './skies.js'
import { ocean } from './ocean.js'

function vehicle(kind) {
  const body = group()
  const ivory = finish(0xe0edf4, true),
    black = finish(0x162138, true),
    gold = finish(0xff8b06, true),
    blue = finish(0x2258a4, true)
  const cyan = 0x38faff
  const sea = kind === 'sea'
  function pod(x, y, z, w, h, d, color) {
    const o = put(body, new T.SphereGeometry(1, 20, 12), color, x, y, z)
    o.scale.set(w, h, d)
    return o
  }
  function fin(points, color, width) {
    const shape = new T.Shape(points.map(([x, z]) => new T.Vector2(x, z)))
    const geo = new T.ExtrudeGeometry(shape, {
      depth: width,
      bevelSize: 0.023,
      bevelThickness: 0.02,
      bevelSegments: 1,
    })
    return put(body, geo.rotateX(Math.PI / 2), color)
  }
  const engines = []
  if (sea) {
    pod(0, 0, 0, 1, 0.83, 1.52, gold)
    pod(0, 0.16, -0.57, 0.93, 0.77, 1.12, black)
    pod(0, 0.16, -0.76, 0.9, 0.72, 1.03, blue)
    pod(0, 0.71, -0.03, 0.53, 0.32, 0.69, ivory)
    pod(0, 0.9, 0.07, 0.32, 0.18, 0.4, black)
    box(body, black, 0.26, 1.12, 0.31, 0.05, 0.73, 0.05)
    pod(0.26, 1.5, 0.31, 0.074, 0.074, 0.074, 0xff6731)
    for (const s of [-1, 1]) {
      box(body, black, 0.77 * s, -0.23, 0, 0.87, 0.15, 1.36)
      pod(s * 1.03, -0.14, 0.15, 0.32, 0.34, 1.11, ivory)
      pod(s * 0.55, -0.67, 0, 0.16, 0.15, 1.09, black)
      box(body, cyan, 0.53 * s, 0.27, 1.15, 0.29, 0.068, 0.11)
      engines.push([s * 1.03, -0.14, 1.15, 0.28])
    }
    engines.push([0, -0.01, 1.39, 0.4])
  } else {
    const paint = kind === 'space' ? blue : gold
    pod(0, 0.05, -0.56, 0.44, 0.39, 2.23, ivory)
    pod(0, 0.29, -0.48, 0.325, 0.35, 1.1, black)
    pod(0, 0.32, -0.53, 0.31, 0.34, 0.96, blue)
    for (const s of [-1, 1]) {
      const wing = group(body)
      wing.scale.x = s
      for (const [pts, mat] of [
        [
          [
            [0.14, -1.29],
            [2.95, 0.87],
            [2.99, 1.19],
            [0.22, 0.72],
          ],
          ivory,
        ],
        [
          [
            [2.04, 0.19],
            [2.51, 0.55],
            [2.54, 1.13],
            [2.12, 1.063],
          ],
          paint,
        ],
        [
          [
            [0.56, 0.5],
            [2.93, 1.04],
            [2.93, 1.16],
            [0.56, 0.77],
          ],
          black,
        ],
        [
          [
            [0.17, 1.01],
            [1.52, 1.72],
            [1.51, 1.89],
            [0.28, 1.75],
          ],
          paint,
        ],
      ]) {
        wing.add(fin(pts, mat, 0.064))
      }
      const tail = fin(
        [
          [0, 0.32],
          [0.19, 0.52],
          [0.91, 1.6],
          [0.05, 1.55],
        ],
        black,
        0.074,
      )
      tail.rotation.z = 1.14
      tail.position.set(0.49, 0.16, 0.02)
      wing.add(tail)
      const stripe = fin(
        [
          [0.68, 1.31],
          [0.89, 1.58],
          [0.63, 1.57],
          [0.46, 1.28],
        ],
        paint,
        0.104,
      )
      stripe.rotation.z = 1.14
      stripe.position.copy(tail.position)
      wing.add(stripe)
      pod(s * 0.49, 0, 0.17, 0.315, 0.317, 1.46, black)
      pod(s * 0.5, 0.1, -0.12, 0.315, 0.31, 1.24, ivory)
      pod(s * 2.94, 0.01, 0.99, 0.087, 0.083, 0.31, cyan)
      engines.push([s * 0.49, 0, 1.56, 0.28])
    }
  }
  for (const [x, y, z, r] of engines) {
    put(body, new T.CylinderGeometry(r, r * 1.18, 0.31, 18), black, x, y, z).rotation.x = Math.PI / 2
    put(body, new T.TorusGeometry(r * 0.82, 0.039, 6, 24), cyan, x, y, z + 0.16)
    pod(x, y, z + 0.167, r * 0.58, r * 0.58, 0.035, sea ? black : 0xbaffff)
  }
  for (const s of [-1, 1]) {
    if (sea) {
      for (let i = 0; i < 4; i++) box(body, black, 0.82 * s, -0.01, 0.56 + i * 0.105, 0.11, 0.16, 0.045)
      put(body, new T.TorusGeometry(0.73, 0.052, 6, 28), ivory, 0, 0.04, 0.98)
      box(body, black, 0.38 * s, 0.7, 0.42, 0.12, 0.18, 0.41)
      box(body, cyan, 0.38 * s, 0.72, 0.634, 0.071, 0.05, 0.02)
    } else {
      for (let i = 0; i < 4; i++)
        box(body, black, s * (0.84 + i * 0.096), 0.022, 0.23 + i * 0.052, 0.036, 0.044, 0.32)
      box(body, 0xdbebff, s * 0.49, 0.25, 0.72, 0.115, 0.082, 0.36)
      box(body, cyan, s * 0.49, 0.27, 0.76, 0.053, 0.06, 0.26)
      put(body, new T.TorusGeometry(0.298, 0.028, 5, 20), ivory, s * 0.49, 0, 1.17)
      box(body, 0xffaa5d, s * 0.91, 0.84, 1.48, 0.066, 0.052, 0.12)
    }
  }
  for (const [x, y, z, r] of engines) {
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI) / 7
      const fin = box(
        body,
        i % 2 === 0 ? black : finish(0x647890, true),
        x + Math.cos(a) * r * 0.998,
        y + Math.sin(a) * r * 0.998,
        z + 0.065,
        r * 0.13,
        r * 0.31,
        0.245,
        a,
      )
      fin.rotateY(0.118)
    }
    put(body, new T.TorusGeometry(r * 0.98, r * 0.056, 6, 32), ivory, x, y, z + 0.174)
  }
  if (sea) {
    for (let j = 0; j < 18; j++) {
      const a = (j * Math.PI) / 9
      pod(0.743 * Math.sin(a), 0.03 + 0.74 * Math.cos(a), 1.026, 0.023, 0.023, 0.027, black)
    }
    for (const side of [-1, 1]) {
      box(body, black, side * 0.95, 0.284, 0.31, 0.19, 0.29, 0.62)
      box(body, ivory, side * 0.95, 0.46, 0.31, 0.26, 0.082, 0.72)
      box(body, side === 1 ? 0x36ff98 : 0xff5049, side * 0.95, 0.45, 0.68, 0.19, 0.068, 0.07)
    }
  } else {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        box(body, black, side * 0.64, 0.316, 0.22 + i * 0.126, 0.134, 0.035, 0.044)
      }
      box(body, black, 0.28 * side, 0.22, 1.17, 0.075, 0.077, 0.45)
      box(body, cyan, 0.27 * side, 0.265, 1.22, 0.052, 0.013, 0.19)
    }
  }
  batch(body)
  for (const part of body.children) {
    if (part.material.isMeshPhongMaterial) {
      part.material = part.material.clone()
      part.material.flatShading = false
      part.material.shininess = 49
      part.material.specular.setHex(0x688aa5)
    }
  }
  if (sea) {
    const rotors = group(body)
    for (let j = 0; j < 6; j++) {
      const a = (j * Math.PI) / 3
      box(
        rotors,
        finish(0xb5c2ca, true),
        0.155 * Math.sin(a),
        0.155 * Math.cos(a),
        0.011,
        0.081,
        0.28,
        0.042,
        -a + 0.32,
      )
    }
    put(rotors, new T.SphereGeometry(0.103, 12, 8), gold, 0, 0, 0.043)
    batch(rotors)
    rotors.position.set(0, -0.01, 1.57)
    body.userData.propeller = rotors
  } else {
    const decal = texture(512, 128, (c, w, h) => {
      c.fillStyle = '#112539'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#f68a0d'
      for (let i = 0; i < 4; i++) {
        c.beginPath()
        c.moveTo(i * 43, 127)
        c.lineTo(i * 43 + 60, 0)
        c.lineTo(i * 43 + 86, 0)
        c.lineTo(i * 43 + 26, 127)
        c.fill()
      }
      c.fillStyle = 'white'
      c.font = 'bold 90px sans-serif'
      c.fillText(kind === 'space' ? 'XR 09' : 'NR 03', 207, 97)
    })
    for (const side of [-1, 1]) {
      put(
        body,
        new T.PlaneGeometry(0.76, 0.205).rotateX(-Math.PI / 2),
        new T.MeshBasicMaterial({ map: decal }),
        1.576 * side,
        0.033,
        0.546,
      )
    }
  }
  for (const [x, y, z, r] of engines) halo(body, cyan, x, y, z + 0.24, r * 6, r * 6, sea ? 0.38 : 0.92)
  return body
}
function portal() {
  const g = group()
  put(g, new T.TorusGeometry(2.12, 0.113, 8, 64), 0x093748)
  put(g, new T.TorusGeometry(2.12, 0.056, 8, 64), 0x53ffdf, 0, 0, 0.103)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    const lug = group(g, 2.12 * Math.cos(a), 2.12 * Math.sin(a), 0.12)
    lug.rotation.z = a
    box(lug, 0xffb121, 0, 0, 0, 0.39, 0.16, 0.135)
    box(lug, 0xfffdda, 0, 0, 0.08, 0.225, 0.105, 0.091)
  }
  batch(g)
  put(g, new T.OctahedronGeometry(0.231), 0xffc034).scale.y = 1.6
  halo(g, 0xff9b21, 0, 0, 0.26, 1.66, 1.66)
  return g
}
export async function prepare(level) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(61, 1, 0.08, 2800)
  const sun = new T.DirectionalLight(0xffeee0, 2.15)
  sun.position.set(40, 65, 21)
  scene.add(sun, new T.HemisphereLight(0xd8f6ff, 0x87a0e1, 1.44))
  const sea = level.kind === 'sea'
  const stage = await (sea ? ocean : level.kind === 'air' ? landscape : orbit)(scene, level.id)
  const { path } = stage
  const flyer = vehicle(level.kind)
  scene.add(flyer)
  const right = new T.Vector3(),
    up = new T.Vector3(),
    vertical = new T.Vector3(0, 1, 0)
  function frame(t) {
    const pos = path.getPointAt(t)
    const dir = path.getTangentAt(t)
    right.crossVectors(dir, vertical).normalize()
    up.crossVectors(right, dir).normalize()
    return { pos, dir }
  }
  const skyEffect = weather(scene, level.id)
  const wildlife = crossings(scene, path, level)
  const drawCourse = course(scene, level.kind, portal(), path, frame)
  const drawWake = wake(scene, flyer, sea)
  function draw(game, time, aspect) {
    drawCourse(game, time)
    drawWake(time, game)
    if (sea) flyer.userData.propeller.rotation.z = time * 18
    const t = game.progress
    const { pos, dir } = frame(t)
    const ahead = path.getTangentAt(Math.min(1, t + 0.007))
    const bank = T.MathUtils.clamp(-ahead.dot(right) * 0.84, -0.45, 0.45)
    const turn = (game.tx - game.x) * 0.14
    const pitch = (game.ty - game.y) * 0.085
    flyer.position
      .copy(pos)
      .addScaledVector(right, game.x)
      .addScaledVector(up, game.y + Math.sin(time * 1.96) * 0.075)
    flyer.lookAt(flyer.position.clone().sub(dir))
    flyer.rotateZ((bank - turn) * (sea ? 0.56 : 1))
    flyer.rotateX(pitch)
    flyer.rotateY(-turn * 0.29)
    camera.position
      .copy(pos)
      .addScaledVector(right, game.x * 0.76)
      .addScaledVector(up, game.y * 0.81 + 3.4)
      .addScaledVector(dir, -8.6)
    camera.lookAt(
      pos
        .clone()
        .addScaledVector(dir, 14)
        .addScaledVector(up, game.y * 0.67 - 0.58)
        .addScaledVector(right, game.x * 0.49),
    )
    camera.rotateZ(bank * 0.27 - turn * 0.046)
    if (game.impact && game.elapsed - game.impact < 0.46) {
      const force = 0.46 + game.impact - game.elapsed
      camera.rotateZ(Math.sin(time * 43) * force * 0.08)
      camera.position.y += Math.sin(time * 65) * force * 0.54
    }
    if (camera.aspect !== aspect) {
      camera.aspect = aspect
      camera.updateProjectionMatrix()
    }
    skyEffect?.(time, t)
    wildlife?.(time, t)
    stage.update(time, camera, flyer, t)
    return { scene, camera }
  }
  return {
    draw,
    dispose() {
      disposeScene(scene)
    },
  }
}
