import * as T from 'three'
import { group, put, box, finish, batch, halo } from '../../engine/mesh.js'
import { laneWidth } from '../../rules/race.js'

const white = finish(0xd2e3ff, true),
  metal = finish(0x475475, true),
  black = finish(0x090f20, true)
const cyan = 0x04edff,
  ice = 0xcaffff
// Tapered octagonal plates with bevelled ends.
function armor(g, c, x, y, z, w, h, d, taper = 0.8) {
  const points = []
  for (const [height, r] of [
    [-0.5, taper * 0.78],
    [-0.37, taper],
    [0.29, 1],
    [0.5, 0.75],
  ]) {
    for (let j = 0; j < 8; j++) {
      const a = ((j + 0.5) * Math.PI) / 4
      points.push(Math.cos(a) * w * 0.54 * r, height * h, Math.sin(a) * d * 0.54 * r)
    }
  }
  const indices = []
  for (let i = 0; i < 24; i++) {
    const j = i % 8 === 7 ? i - 7 : i + 1
    indices.push(i, i + 8, j, j, i + 8, j + 8)
  }
  for (let i = 1; i < 7; i++) indices.push(0, i, i + 1, 24, 25 + i, 24 + i)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return put(g, geo, c, x, y, z)
}

export function runner(scene) {
  const root = group(scene),
    hips = group(root),
    body = group(hips)
  armor(body, black, 0, 0.09, 0, 0.42, 0.38, 0.29)
  armor(body, metal, 0, 0.35, 0, 0.55, 0.42, 0.32, 0.6)
  armor(body, black, 0, 0.47, 0, 0.57, 0.26, 0.34)
  armor(body, black, 0, 0.62, 0, 0.19, 0.22, 0.17)
  armor(body, black, 0, 0.785, -0.038, 0.332, 0.39, 0.34)
  armor(body, white, 0, 0.826, -0.04, 0.354, 0.302, 0.37, 0.87)
  armor(body, black, 0, 0.84, -0.032, 0.202, 0.316, 0.408)
  armor(body, metal, 0, 0.863, -0.03, 0.132, 0.28, 0.42)
  box(body, cyan, 0, 0.86, 0.183, 0.036, 0.18, 0.015)
  box(body, ice, 0, 0.756, 0.166, 0.114, 0.023, 0.018)
  armor(body, black, 0, 0.36, 0.16, 0.295, 0.51, 0.127, 0.45)
  armor(body, metal, 0, 0.38, 0.201, 0.2, 0.39, 0.068, 0.5)
  box(body, black, 0, 0.38, 0.234, 0.118, 0.292, 0.03)
  box(body, cyan, 0, 0.39, 0.253, 0.065, 0.236, 0.017)
  box(body, ice, 0, 0.39, 0.265, 0.027, 0.191, 0.012)
  for (const s of [-1, 1]) {
    armor(body, black, 0.17 * s, 0.777, -0.043, 0.058, 0.178, 0.195)
    armor(body, cyan, 0.179 * s, 0.779, -0.035, 0.057, 0.089, 0.161)
    armor(body, white, 0.16 * s, 0.44, 0.147, 0.188, 0.273, 0.112, 0.46).rotation.z = -s * 0.46
    box(body, cyan, 0.158 * s, 0.431, 0.21, 0.163, 0.043, 0.026, s * 0.56)
    box(body, ice, 0.158 * s, 0.436, 0.225, 0.118, 0.016, 0.013, s * 0.56)
    for (let j = 0; j < 3; j++)
      box(body, metal, s * 0.139, 0.217 - j * 0.051, 0.133, 0.114, 0.032, 0.048, s * 0.38)
    box(body, white, s * 0.174, 0.051, 0.092, 0.116, 0.09, 0.099, -s * 0.26)
  }
  batch(body)
  halo(body, cyan, 0, 0.402, 0.278, 0.67, 0.67, 0.53)
  root.scale.setScalar(1.12)
  const legs = [],
    arms = []
  for (const s of [-1, 1]) {
    const leg = group(hips, 0.137 * s, 0, 0)
    armor(leg, black, 0, -0.188, 0, 0.241, 0.503, 0.262, 0.78)
    armor(leg, white, 0.052 * s, -0.174, 0, 0.175, 0.31, 0.286, 0.69)
    armor(leg, metal, 0, -0.234, 0.087, 0.158, 0.316, 0.126, 0.62)
    box(leg, cyan, s * 0.109, -0.21, 0.121, 0.029, 0.159, 0.022, -s * 0.185)
    armor(leg, black, 0, -0.448, 0, 0.168, 0.203, 0.176)
    batch(leg)
    const shin = group(leg, 0, -0.457, 0)
    armor(shin, black, 0, -0.219, 0, 0.165, 0.457, 0.17)
    armor(shin, white, 0, -0.19, 0.005, 0.203, 0.36, 0.217, 0.55)
    armor(shin, black, 0, -0.18, 0.073, 0.115, 0.31, 0.108, 0.49)
    box(shin, cyan, 0, -0.161, 0.132, 0.038, 0.162, 0.009)
    armor(shin, metal, 0, -0.404, 0, 0.167, 0.207, 0.158)
    armor(shin, black, 0, -0.473, -0.059, 0.195, 0.156, 0.33, 1.1)
    box(shin, white, 0, -0.517, -0.062, 0.189, 0.048, 0.328)
    box(shin, cyan, 0, -0.545, -0.061, 0.183, 0.021, 0.316)
    box(shin, cyan, 0, -0.454, 0.108, 0.109, 0.05, 0.013)
    batch(shin)
    halo(shin, cyan, 0, -0.478, 0.14, 0.39, 0.27, 0.71)
    legs.push({ leg, shin, s })
    const arm = group(body, 0.317 * s, 0.463, 0)
    armor(arm, black, 0, -0.137, 0, 0.186, 0.406, 0.202)
    armor(arm, white, 0, -0.023, 0, 0.241, 0.231, 0.274, 1.07)
    box(arm, black, 0, -0.046, 0.139, 0.151, 0.054, 0.012)
    box(arm, cyan, 0, -0.046, 0.148, 0.107, 0.022, 0.01)
    armor(arm, metal, 0, -0.324, 0, 0.146, 0.163, 0.162)
    batch(arm)
    const forearm = group(arm, 0, -0.326, 0)
    armor(forearm, white, 0, -0.149, 0, 0.169, 0.313, 0.192, 0.65)
    armor(forearm, black, 0, -0.269, 0, 0.13, 0.124, 0.144)
    armor(forearm, cyan, 0, -0.277, 0, 0.138, 0.034, 0.152)
    armor(forearm, black, 0, -0.372, -0.02, 0.139, 0.189, 0.16)
    batch(forearm)
    arms.push({ arm, forearm, s })
  }
  const shadow = halo(scene, 0, 0, 0.036, 0, 2.25, 2.68, 0.98, true)
  const exhaust = halo(scene, 0x00cfff, 0, 0.04, 0.24, 1.24, 2.57, 0.42, true)
  const lines = []
  for (const s of [-1, 1]) {
    const t = box(root, cyan, s * 0.24, 0.058, 0.95, 0.021, 0.013, 1.85)
    t.rotation.y = s * 0.067
    lines.push(t)
  }
  return (race, phase) => {
    const tilt = (race.lane * laneWidth - race.x) / laneWidth
    const sliding = race.slide > 0,
      flying = race.jump > 0
    const cycle = Math.sin(phase)
    root.position.set(race.x, race.y, 0)
    root.rotation.z = -tilt * 0.22
    hips.position.y = sliding ? 0.37 : flying ? 1 : 0.999 + 0.052 * Math.cos(phase * 2)
    body.rotation.x = sliding ? -1.05 : -0.235 + cycle * 0.037
    body.rotation.y = cycle * 0.21 - tilt * 0.25
    body.rotation.z = cycle * 0.045
    for (const { leg, shin, s } of legs) {
      const a = cycle * s
      leg.rotation.x = sliding ? 1.52 : flying ? 0.52 + s * 0.72 : 0.26 + a * 0.93
      leg.rotation.z = s * (sliding ? 0.22 : 0.081) - tilt * 0.1
      shin.rotation.x = sliding ? -0.26 : flying ? -1.14 : -0.71 - 0.49 * Math.cos(phase) * s + 0.24 * a
    }
    for (const { arm, forearm, s } of arms) {
      arm.rotation.x = sliding ? -0.44 : flying ? -0.58 - s * 0.65 : -0.19 - cycle * s * 1.01
      arm.rotation.z = s * (flying ? 0.99 : 0.44 + cycle * s * 0.17)
      forearm.rotation.x = sliding ? 0.3 : flying ? 0.37 : 1.33 - cycle * s * 0.31
      forearm.rotation.z = -s * 0.29
    }
    exhaust.position.x = shadow.position.x = race.x
    shadow.material.opacity = 0.99 - race.y * 0.28
    for (const l of lines) l.visible = !flying
  }
}
