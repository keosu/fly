/* Adapted from libraz/tokyo-nightflight, src/tokyo-tower.ts
MIT License

Copyright (c) 2026 libraz

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const HEIGHT = 333
const ORIENTATION = THREE.MathUtils.degToRad(-12.5)
const CORNER_ANGLES = [0, 1, 2, 3].map((i) => ORIENTATION + (i * Math.PI) / 2)
const FOOT_HEIGHT = 4
const FOOT_RADIUS = 60
const PLINTH_CENTRE = FOOT_RADIUS - 2
const PODIUM_RADIUS = 48
const CORNER_CUT = 0.12
const UP = new THREE.Vector3(0, 1, 0)
function pointAt(radius, angle, y) {
  return new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
}
function chamferedPrism(radius, height, y, topRadius = radius) {
  const corners = CORNER_ANGLES.map((angle) => pointAt(radius, angle, 0))
  const outline = new THREE.Shape()
  const cut = CORNER_CUT
  const points = corners.flatMap((corner, i) => {
    const before = corner.clone().lerp(corners[(i + 3) % 4], cut)
    const after = corner.clone().lerp(corners[(i + 1) % 4], cut)
    return [before, after]
  })
  outline.moveTo(points[0].x, -points[0].z)
  for (let i = 1; i < points.length; i++) outline.lineTo(points[i].x, -points[i].z)
  outline.closePath()
  const geometry = new THREE.ExtrudeGeometry(outline, {
    depth: height,
    bevelEnabled: false,
  })
    .rotateX(-Math.PI / 2)
    .translate(0, y, 0)
  if (topRadius !== radius) {
    const position = geometry.getAttribute('position')
    const scale = topRadius / radius
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) > y + height / 2) {
        position.setX(i, position.getX(i) * scale)
        position.setZ(i, position.getZ(i) * scale)
      }
    }
    geometry.computeVertexNormals()
  }
  return geometry
}
function taperedShaft(bottom, top, height, y) {
  return new THREE.CylinderGeometry(top, bottom, height, 12, 1, false)
    .rotateY(ORIENTATION)
    .translate(0, y + height / 2, 0)
}
function towerRadius(y) {
  const profile = [
    [FOOT_HEIGHT, FOOT_RADIUS],
    [12, 51],
    [24, 44],
    [42, 37],
    [60, 26],
    [78, 19],
    [100, 15],
    [120, 13],
    [145, 10.5],
    [165, 9],
    [195, 7.2],
    [225, 5.6],
    [250, 4],
    [258, 2.7],
  ]
  for (let i = 1; i < profile.length; i++) {
    const [yb, rb] = profile[i]
    if (y <= yb) {
      const [ya, ra] = profile[i - 1]
      const t = (y - ya) / (yb - ya)
      const smooth = t * t * (3 - 2 * t)
      return THREE.MathUtils.lerp(ra, rb, smooth)
    }
  }
  return 2.7
}
function addBeam(beamSets, type, a, b, radius) {
  if (a.distanceToSquared(b) < 0.001) return
  beamSets[type].push({
    a,
    b,
    radius,
  })
}
function addSquareRing(beamSets, y, radius, member) {
  const corners = CORNER_ANGLES.map((angle) => pointAt(radius, angle, y))
  for (let i = 0; i < 4; i++)
    addBeam(beamSets, member, corners[i], corners[(i + 1) % 4], member === 0 ? 0.55 : 0.25)
}
function buildFrame(beamSets) {
  const ys = [FOOT_HEIGHT]
  for (let y = 10; y <= 250; y += 10) ys.push(y)
  ys.push(258)
  for (const angle of CORNER_ANGLES) {
    const crossSection = (y) => {
      const r = towerRadius(y)
      const width = THREE.MathUtils.lerp(5.1, 1.15, (y - FOOT_HEIGHT) / (140 - FOOT_HEIGHT))
      const centre = pointAt(r - width, angle, y)
      const offset = pointAt(width * 0.83, angle + Math.PI / 2, 0)
      return [pointAt(r, angle, y), centre.clone().add(offset), centre.clone().sub(offset)]
    }
    let lower = crossSection(FOOT_HEIGHT)
    for (let i = 1; i < ys.length; i++) {
      const y = ys[i]
      const radius = THREE.MathUtils.lerp(1.18, 0.26, ys[i - 1] / 258)
      if (y > 140) {
        addBeam(
          beamSets,
          0,
          pointAt(towerRadius(ys[i - 1]), angle, ys[i - 1]),
          pointAt(towerRadius(y), angle, y),
          radius,
        )
        continue
      }
      const upper = crossSection(y)
      for (let j = 0; j < 3; j++) {
        const next = (j + 1) % 3
        addBeam(beamSets, j === 0 ? 0 : 1, lower[j], upper[j], j === 0 ? radius : 0.46 * radius)
        addBeam(beamSets, 2, upper[j], upper[next], 0.21)
        addBeam(beamSets, 2, lower[j], upper[next], 0.22)
        if (y <= 60) addBeam(beamSets, 2, lower[next], upper[j], 0.19)
      }
      lower = upper
    }
  }
  for (let i = 0; i < ys.length - 1; i++) {
    const y0 = ys[i]
    const y1 = ys[i + 1]
    const r0 = towerRadius(y0)
    const r1 = towerRadius(y1)
    if (y0 < 40) continue
    addSquareRing(beamSets, y0, r0, 1)
    if (i === ys.length - 2) addSquareRing(beamSets, y1, r1, 1)
    for (let side = 0; side < 4; side++) {
      const a0 = pointAt(r0, CORNER_ANGLES[side], y0)
      const b0 = pointAt(r0, CORNER_ANGLES[(side + 1) % 4], y0)
      const a1 = pointAt(r1, CORNER_ANGLES[side], y1)
      const b1 = pointAt(r1, CORNER_ANGLES[(side + 1) % 4], y1)
      const mid0 = a0.clone().lerp(b0, 0.5)
      const mid1 = a1.clone().lerp(b1, 0.5)
      addBeam(beamSets, 1, a0, mid1, 0.29)
      addBeam(beamSets, 1, b0, mid1, 0.29)
      addBeam(beamSets, 1, mid0, a1, 0.24)
      addBeam(beamSets, 1, mid0, b1, 0.24)
      addBeam(beamSets, 2, mid0, mid1, 0.13)
    }
  }
  for (let side = 0; side < 4; side++) {
    const a = CORNER_ANGLES[side]
    const b = CORNER_ANGLES[(side + 1) % 4]
    const section = (t, y) => pointAt(towerRadius(y), a, y).lerp(pointAt(towerRadius(y), b, y), t)
    let previous = section(0, 10)
    for (let j = 1; j <= 16; j++) {
      const t = j / 16
      const arch = section(t, 10 + 26 * Math.sqrt(4 * t * (1 - t)))
      const top = section(t, 40)
      addBeam(beamSets, 0, previous, arch, 0.63)
      addBeam(beamSets, 1, previous, top, 0.29)
      addBeam(beamSets, 2, arch, top, 0.22)
      previous = arch
    }
  }
  for (const y of [52, 70, 88, 108, 130, 145, 166, 190, 215, 238, 250]) {
    const r = towerRadius(y)
    const inset = y < 80 ? 4.2 : 1.3
    for (let i = 0; i < 4; i++) {
      const p = pointAt(r - inset, CORNER_ANGLES[i], y)
      const q = pointAt(r - inset, CORNER_ANGLES[(i + 1) % 4], y)
      addBeam(beamSets, 2, p, pointAt(r, CORNER_ANGLES[i], y), 0.21)
      addBeam(beamSets, 2, p, q, y < 80 ? 0.21 : 0.12)
    }
  }
}
function makeInstancedBeams(beams, material, geometry) {
  if (beams.length === 0) return null
  const mesh = new THREE.InstancedMesh(geometry, material, beams.length)
  const matrix = new THREE.Matrix4()
  const quaternion = new THREE.Quaternion()
  const midpoint = new THREE.Vector3()
  const direction = new THREE.Vector3()
  const scale = new THREE.Vector3()
  for (let i = 0; i < beams.length; i++) {
    const { a, b, radius } = beams[i]
    direction.subVectors(b, a)
    midpoint.addVectors(a, b).multiplyScalar(0.5)
    quaternion.setFromUnitVectors(UP, direction.clone().normalize())
    scale.set(radius * 1.6, direction.length(), radius * 1.6)
    matrix.compose(midpoint, quaternion, scale)
    mesh.setMatrixAt(i, matrix)
  }
  mesh.instanceMatrix.needsUpdate = true
  mesh.computeBoundingSphere()
  return mesh
}
function material(part, gain = 1) {
  const colors = {
    CORE: 0x722643,
    STEEL: gain > 1.5 ? 0xffbc64 : gain > 1 ? 0xff6210 : 0xff3809,
    BASE: 0x3e2136,
    DECK: 0xff9126,
    BEACON: 0xffffec,
  }
  return new THREE.MeshBasicMaterial({
    color: colors[part],
  })
}
export function createTokyoTower() {
  const group = new THREE.Group()
  const beams = [[], [], []]
  buildFrame(beams)
  for (const [ringY, deckY, radius] of [
    [130, 142.5, 20.5],
    [230, 242.5, 8.5],
  ]) {
    const bearing = radius * (1 - CORNER_CUT) - 0.5
    for (const angle of CORNER_ANGLES) {
      const start = pointAt(towerRadius(ringY), angle, ringY)
      const end = pointAt(bearing, angle, deckY)
      addBeam(beams, 0, start, end, 0.58)
      for (const side of [-1, 1]) {
        const neighbour = pointAt(bearing, angle + (side * Math.PI) / 2, deckY)
        addBeam(beams, 1, start, end.clone().lerp(neighbour, 0.36), 0.32)
      }
    }
  }
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(3.8, 229, 3.8).translate(0, 130.5, 0), material('CORE'))
  group.add(shaft)
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 6)
  for (const [i, gain] of [1.85, 1.15, 0.64].entries()) {
    const mesh = makeInstancedBeams(beams[i], material('STEEL', gain), cylinder)
    if (mesh) group.add(mesh)
  }
  const antenna = [
    taperedShaft(2.8, 2.35, 22, 258),
    taperedShaft(2.35, 1.42, 20, 280),
    taperedShaft(1.42, 0.78, 17, 300),
    taperedShaft(0.78, 0.16, 16, 317),
  ]
  for (const [height, radius] of [
    [271, 2.55],
    [286, 2.03],
    [300, 1.42],
    [309, 1.05],
    [317, 0.78],
    [326, 0.42],
  ]) {
    antenna.push(new THREE.TorusGeometry(radius, 0.13, 5, 16).rotateX(Math.PI / 2).translate(0, height, 0))
  }
  const antennaMesh = new THREE.Mesh(mergeGeometries(antenna), material('STEEL', 0.78))
  group.add(antennaMesh)
  const base = [chamferedPrism(PODIUM_RADIUS, 11, 0), chamferedPrism(36, 5, 11)]
  for (const angle of CORNER_ANGLES) {
    const p = pointAt(PLINTH_CENTRE, angle, 0)
    base.push(
      new THREE.BoxGeometry(14, 3, 14).toNonIndexed().rotateY(-angle).translate(p.x, 1.5, p.z),
      new THREE.BoxGeometry(11, FOOT_HEIGHT - 3, 11)
        .toNonIndexed()
        .rotateY(-angle)
        .translate(p.x, (FOOT_HEIGHT + 3) / 2, p.z),
    )
  }
  group.add(new THREE.Mesh(mergeGeometries(base), material('BASE')))
  const decks = [
    chamferedPrism(20.5, 2.5, 142.5, 23),
    chamferedPrism(23, 8, 145),
    chamferedPrism(23.55, 0.38, 148.81),
    chamferedPrism(25, 0.75, 153),
    chamferedPrism(19.5, 3.5, 153.75),
    chamferedPrism(21.5, 0.7, 157.25),
    chamferedPrism(8.5, 2.5, 242.5, 10.5),
    chamferedPrism(10.5, 5.5, 245),
    chamferedPrism(10.85, 0.3, 247.6),
    chamferedPrism(12.2, 0.75, 250.5),
    chamferedPrism(9, 2, 251.25),
    chamferedPrism(9.8, 0.7, 253.25),
  ]
  group.add(new THREE.Mesh(mergeGeometries(decks), material('DECK')))
  const beacons = []
  for (const [height, radius, size] of [
    [190, 7.8, 0.48],
    [258, 2.8, 0.52],
    [300, 1.42, 0.46],
  ]) {
    for (const angle of CORNER_ANGLES) {
      const p = pointAt(radius, angle, height)
      beacons.push(new THREE.SphereGeometry(size, 7, 5).translate(p.x, p.y, p.z))
    }
  }
  beacons.push(new THREE.SphereGeometry(0.75, 8, 6).translate(0, HEIGHT - 0.75, 0))
  group.add(new THREE.Mesh(mergeGeometries(beacons), material('BEACON')))
  return group
}
