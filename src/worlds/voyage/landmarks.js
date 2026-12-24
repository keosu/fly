import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { asset } from '../../engine/assets.js'
import { group, put, finish, box, batch } from '../../engine/mesh.js'

const V = T.Vector3
const cell = (x, z) => Math.round((x + 511) * 0.5) + 512 * Math.round((z + 511) * 0.5)
// Remove spurious relief on lagoon pixels from the coarser elevation data.
export function flattenLagoon(heights, albedo) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')
  c.drawImage(albedo.image, 0, 0, 512, 512)
  const pixels = c.getImageData(0, 0, 512, 512).data
  const mask = new Float32Array(heights.length)
  for (let i = 0; i < heights.length; i++) {
    const r = pixels[i * 4],
      g = pixels[i * 4 + 1],
      b = pixels[i * 4 + 2]
    const sea = b > g * 0.91 && b > r * 1.28
    mask[i] = sea ? 0 : 1
  }
  const original = heights.slice()
  for (let i = 1539; i < heights.length - 1539; i++) {
    let sum = 0,
      land = 0
    for (let j = -3; j <= 3; j++)
      for (let k = -3; k <= 3; k++) {
        const a = i + j * 512 + k
        land += mask[a]
        sum += original[a]
      }
    const mean = sum / 49
    const edge = T.MathUtils.smoothstep(land, 16, 49)
    const terrain = original[i] > 0.82 * mean ? original[i] : mean
    heights[i] = terrain > 14 * 256 ? terrain : (terrain * 0.66 + mean * 0.34) * edge
    if (!mask[i] && land < 38) heights[i] = 0
  }
}
// Ray-march the elevation grid once at load for soft valley shadows.
export function relief(heights, warm) {
  const light = new Float32Array(heights.length)
  for (let z = 0; z < 512; z++) {
    for (let x = 0; x < 512; x++) {
      const i = z * 512 + x
      const base = heights[i]
      let shade = 0
      const end = Math.min(104, 511 - z, x)
      for (let d = 2; d < end; d += 2) {
        const rise = heights[i + d * 511] - base - d * (warm ? 181 : 509)
        if (rise > 0) shade = Math.max(shade, Math.min(1, rise / (1600 + d * 74)))
        if (shade >= 1) break
      }
      light[i] = 1 - shade * (warm ? 0.67 : 0.49)
    }
  }
  return new T.BufferAttribute(light, 1)
}
function palms() {
  const tree = group()
  const stem = put(tree, new T.CylinderGeometry(0.052, 0.095, 1.6, 5), finish(0x92633a, true), 0, 0.8, 0)
  stem.rotation.z = -0.16
  const leaves = []
  for (let j = 0; j < 10; j++) {
    const a = j * 2.4
    const l = 0.62 + (j % 4) * 0.12
    const h = 0.24 - (j % 5) * 0.14
    const p = (u, v, y) => [
      0.12 + u * l * Math.cos(a) - v * Math.sin(a),
      1.6 + y + u * h,
      u * l * Math.sin(a) + v * Math.cos(a),
    ]
    const tip = p(1, 0, -0.09),
      left = p(0.48, 0.13, 0.07),
      right = p(0.48, -0.13, 0.07),
      start = p(0, 0, 0),
      mid = p(0.5, 0, 0.2)
    leaves.push(
      ...start,
      ...left,
      ...mid,
      ...mid,
      ...left,
      ...tip,
      ...mid,
      ...right,
      ...start,
      ...tip,
      ...right,
      ...mid,
    )
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(leaves, 3))
  geo.computeVertexNormals()
  put(tree, geo, finish(0x449d32, true))
  batch(tree)
  tree.children[0].material = tree.children[0].material.clone()
  tree.children[0].material.side = T.DoubleSide
  return tree.children[0]
}
function lodge() {
  const g = group()
  const wood = finish(0x956440, true)
  box(g, wood, 0, 0.52, 0, 2.84, 0.21, 3.35)
  box(g, finish(0xf3d9ab, true), 0, 1.18, -0.21, 2.35, 1.35, 2.25)
  box(g, finish(0x125167, true), 0, 1.18, 0.92, 1.74, 1.01, 0.08)
  put(g, new T.ConeGeometry(2.16, 1.21, 4), finish(0xb56537, true), 0, 2.36, -0.21).rotation.y =
    Math.PI * 0.25
  for (const x of [-1, 1]) for (const z of [-1, 1]) box(g, wood, x, 0.23, z, 0.13, 0.75, 0.13)
  batch(g)
  return g.children[0]
}
function scatter(scene, src, placements) {
  if (!placements.length) return
  const mesh = new T.InstancedMesh(src.geometry, src.material, placements.length)
  const tmp = new T.Object3D()
  placements.forEach(([x, y, z, scale, angle, tint], i) => {
    tmp.position.set(x, y, z)
    tmp.rotation.y = angle
    tmp.scale.setScalar(scale)
    tmp.updateMatrix()
    mesh.setMatrixAt(i, tmp.matrix)
    if (tint) mesh.setColorAt(i, tint)
  })
  scene.add(mesh)
}
function lagoon(scene, heights, random) {
  const trees = [],
    homes = []
  for (let i = 0; i < 27000; i++) {
    const x = random() * 575 - 279,
      z = random() * 548 - 273
    const y = heights[cell(x, z)] / 256
    if (y < 0.54 || y > 29) continue
    const color = new T.Color().setHSL(0.23 + random() * 0.12, 0.58, 0.38 + random() * 0.41)
    trees.push([x, y - 0.43, z, 0.61 + random() * 0.88, random() * 6.28, color])
  }
  scatter(scene, palms(), trees)
  const wood = finish(0x987f5f, true)
  const boardwalk = group(scene)
  for (const [x, z] of [
    [-142, 179],
    [21, 189],
    [176, 95],
    [113, -158],
    [-75, -187],
  ]) {
    const side = x < 0 ? -1 : 1
    const row = group(boardwalk, x, 0, z)
    box(row, wood, 0, 0.36, 0, 0.96, 0.18, 51)
    for (let i = -4; i <= 4; i++) {
      const alpha = i % 2 ? side : -side
      const pos = new V(4 * alpha, 0, i * 5.8)
      if (heights[cell(x + pos.x, z + pos.z)] > 100) continue
      homes.push([x + pos.x, 0, z + pos.z, 1, (-alpha * Math.PI) / 2])
      box(row, wood, alpha * 1.43, 0.38, pos.z, 2.89, 0.16, 0.89)
    }
  }
  batch(boardwalk)
  scatter(scene, lodge(), homes)
}
export async function landmarks(scene, id, heights, path) {
  let seed = 616
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const island = id === 'isle',
    warm = id === 'canyon'
  if (island) lagoon(scene, heights, random)
  const model = await new GLTFLoader().loadAsync(asset('models/' + (island ? 'rock_moss_set_01' : 'rock_07') + '.glb'))
  const meshes = model.scene.children
  for (const item of meshes) {
    item.geometry.center()
    item.geometry.computeBoundingSphere()
    const r = item.geometry.boundingSphere.radius
    item.geometry.scale(1 / r, 1 / r, 1 / r)
    item.material.side = T.FrontSide
    item.material.color.setHex(island ? 0x90b981 : warm ? 0xffc198 : 0xb9d8ff)
    if (warm) item.material.emissive.setHex(0x712e1b)
    if (!island && !warm)
      item.material.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        float top=inverseTransformDirection(normal,viewMatrix).y;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.81,.97),smoothstep(.04,.64,top));
      `,
        )
      }
  }
  const samples = path.getSpacedPoints(96)
  const out = []
  const up = new V(0, 1, 0)
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i]
    const right = path
      .getTangentAt(i / 96)
      .cross(up)
      .normalize()
    for (const s of [-1, 1]) {
      const distance = 16 + random() * 54
      const point = p.clone().addScaledVector(right, distance * s)
      const h = heights[cell(point.x, point.z)] / 256
      if (!h || h < (island ? 5 : warm ? 10 : 38)) continue
      const r = (island ? 2 : 4) + random() * Math.min(distance * 0.18, 8)
      // Sink each outcrop into the hillside even on steep slopes.
      const a = cell(point.x, point.z)
      const w = Math.ceil(r * 0.16)
      const low = Math.min(heights[a - w], heights[a + w], heights[a - 512 * w], heights[a + 512 * w]) / 256
      point.y = Math.min(h - 0.34 * r, low - 0.13 * r)
      if (samples.some((pt) => pt.distanceToSquared(point) < (15 + r) ** 2)) continue
      const mesh = meshes[i % meshes.length].clone()
      mesh.position.copy(point)
      mesh.rotation.y = random() * Math.PI * 2
      if (warm) mesh.rotation.z = random() * 0.35
      mesh.scale.set(r, warm ? r * (0.82 + random() * 0.52) : r * (0.63 + random() * 0.68), r)
      scene.add(mesh)
      out.push(mesh)
    }
  }
  return (camera) => {
    for (const item of out) item.visible = camera.position.distanceToSquared(item.position) < 47500
  }
}
