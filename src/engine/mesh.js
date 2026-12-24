import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  parent?.add(g)
  g.position.set(x, y, z)
  return g
}
const materials = new Map()
export function finish(color, lit = false) {
  const key = color + ':' + lit
  if (!materials.has(key))
    materials.set(
      key,
      lit
        ? new T.MeshPhongMaterial({ color, specular: 0x6988ac, shininess: 26, flatShading: true })
        : new T.MeshBasicMaterial({ color }),
    )
  return materials.get(key)
}
export function put(parent, geometry, material, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(geometry, material.isMaterial ? material : finish(material))
  o.position.set(x, y, z)
  parent?.add(o)
  return o
}
const unit = new T.BoxGeometry()
export function box(g, c, x, y, z, w, h, d, rot = 0) {
  const b = put(g, unit, c, x, y, z)
  b.scale.set(w, h, d)
  b.rotation.z = rot
  return b
}
// Collapse rigid details into one draw call per material, baking colors into vertices.
const unlit = new T.MeshBasicMaterial({ vertexColors: true })
const lit = new T.MeshPhongMaterial({
  vertexColors: true,
  specular: 0x617695,
  shininess: 24,
  flatShading: true,
})
export function batch(g) {
  const groups = new Map()
  g.updateWorldMatrix(true, true)
  const inverse = g.matrixWorld.clone().invert()
  g.traverse((o) => {
    if (!o.isMesh) return
    const m = o.material
    const key = m.map || m.transparent ? m : m.isMeshPhongMaterial ? lit : unlit
    if (!groups.has(key)) groups.set(key, [])
    const geom = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    geom.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, o.matrixWorld))
    if (key.vertexColors) {
      geom.deleteAttribute('uv')
      const count = geom.attributes.position.count
      const a = new Float32Array(count * 3)
      for (let i = 0; i < count; i++) m.color.toArray(a, i * 3)
      geom.setAttribute('color', new T.BufferAttribute(a, 3))
    }
    groups.get(key).push(geom)
  })
  g.clear()
  for (const [m, gs] of groups) put(g, mergeGeometries(gs), m)
  return g
}
export function texture(width, height, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d'), width, height)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}
const glowMap = texture(128, 128, (c) => {
  const grad = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [t, a] of [
    [0, 1],
    [0.18, 0.55],
    [0.45, 0.14],
    [1, 0],
  ])
    grad.addColorStop(t, 'rgba(255,255,255,' + a + ')')
  c.fillStyle = grad
  c.fillRect(0, 0, 128, 128)
})
const plane = new T.PlaneGeometry()
export function halo(g, color, x, y, z, w, h, opacity = 1, floor = false) {
  const m = new T.MeshBasicMaterial({
    map: glowMap,
    transparent: true,
    depthWrite: false,
    blending: color ? T.AdditiveBlending : T.NormalBlending,
    color,
    opacity,
  })
  const p = put(g, plane, m, x, y, z)
  p.scale.set(w, h, 1)
  if (floor) p.rotation.x = -Math.PI / 2
  return p
}
