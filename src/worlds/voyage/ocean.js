import * as T from 'three'
import { garden } from './reef.js'
import { asset } from '../../engine/assets.js'
import { group, put, batch, halo, texture } from '../../engine/mesh.js'

const V = T.Vector3
async function shipwreck(scene) {
  const load = new T.TextureLoader()
  const [hull, deck, res] = await Promise.all([
    load.loadAsync(asset('textures/hull.webp')),
    load.loadAsync(asset('textures/deck.webp')),
    fetch(asset('models/wreck.gz')),
  ])
  const data = new DataView(
    await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
  )
  let offset = 0
  for (const map of [hull, deck]) {
    map.colorSpace = T.SRGBColorSpace
    const count = data.getUint32(offset, true)
    offset += 4
    const coords = new Float32Array(count * 3),
      uv = new Float32Array(count * 2)
    for (let i = 0; i < count; i++, offset += 10) {
      for (let j = 0; j < 3; j++) coords[i * 3 + j] = data.getInt16(offset + j * 2, true) * 0.0024
      uv[i * 2] = data.getUint16(offset + 6, true) / 65535
      uv[i * 2 + 1] = data.getUint16(offset + 8, true) / 65535
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(coords, 3))
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
    geo.computeVertexNormals()
    put(scene, geo, new T.MeshLambertMaterial({ map, side: T.DoubleSide, color: 0x97b6ca }), 2, -13, 0)
  }
}
export async function ocean(scene, id) {
  const wreck = id === 'wreck'
  let seed = 5
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  scene.fog = new T.FogExp2(wreck ? 0x07416b : 0x066982, wreck ? 0.014 : 0.019)
  scene.background = scene.fog.color
  const path = new T.CatmullRomCurve3(
    (wreck
      ? [
          [18, 8, 108],
          [33, 1, 67],
          [33, 1, 15],
          [38, 6, -42],
          [21, 13, -87],
          [-23, 17, -83],
          [-40, 7, -39],
          [-38, 2, 24],
          [-32, 9, 82],
          [0, 22, 90],
          [0, 24, 22],
          [0, 22, -62],
        ]
      : [
          [0, 0, 80],
          [4, 1, 0],
          [-3, 5, -80],
          [3, 0, -154],
          [-4, -2, -219],
          [4, 5, -290],
          [0, 0, -380],
          [-4, 1, -465],
        ]
    ).map((p) => new V(...p)),
  )
  const [update] = await Promise.all([garden(scene, rng, wreck), wreck && shipwreck(scene)])
  scene.userData.bloom = wreck ? 0.31 : 0.22
  const rays = texture(64, 256, (c, w, h) => {
    const grad = c.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, '#ffffff73')
    grad.addColorStop(1, '#98fcff00')
    c.fillStyle = grad
    c.fillRect(0, 0, w, h)
    c.globalCompositeOperation = 'destination-in'
    const fade = c.createLinearGradient(0, 0, w, 0)
    fade.addColorStop(0, 'transparent')
    fade.addColorStop(0.5, 'white')
    fade.addColorStop(1, 'transparent')
    c.fillStyle = fade
    c.fillRect(0, 0, w, h)
  })
  const shafts = group(scene)
  const ray = new T.CylinderGeometry(1, 5, 65, 14, 1, true)
  const material = new T.MeshBasicMaterial({
    map: rays,
    transparent: true,
    opacity: wreck ? 0.081 : 0.18,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  for (let i = 0; i < 90; i++) {
    const beam = put(shafts, ray, material, rng() * 115 - 57, 12, rng() * 700 - 534)
    beam.rotation.z = -0.47 + (rng() - 0.5) * 0.105
    beam.scale.x = 0.38 + rng() * 0.93
  }
  batch(shafts)
  const bubbles = new T.BufferGeometry()
  bubbles.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      Array.from({ length: 3900 }, () => rng() * 90 - 45),
      3,
    ),
  )
  const dust = new T.Points(
    bubbles,
    new T.PointsMaterial({
      color: 0xd6ffff,
      size: 0.065,
      transparent: true,
      opacity: 0.54,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  scene.add(dust)
  const search = new T.SpotLight(0xa5f6ff, 1520, 65, 0.56, 0.89, 1.75)
  scene.add(search, search.target)
  const jelly = []
  for (let i = 0; i < (wreck ? 13 : 38); i++) {
    const g = group(scene, (i % 2 ? 1 : -1) * (9 + rng() * 25), rng() * 18, 105 - rng() * (wreck ? 210 : 596))
    const c = i % 2 ? 0xff7ad6 : 0x67ebff
    const bell = put(
      g,
      new T.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, 1.72),
      new T.MeshPhongMaterial({
        color: c,
        emissive: c,
        emissiveIntensity: 0.6,
        transparent: true,
        opacity: 0.68,
        side: T.DoubleSide,
      }),
    )
    for (let j = 0; j < 7; j++) {
      const points = Array.from(
        { length: 9 },
        (_, a) => new V(Math.sin(j) * 0.6 + Math.sin(a) * 0.14, -a * 0.31, Math.cos(j) * 0.6),
      )
      put(g, new T.TubeGeometry(new T.CatmullRomCurve3(points), 12, 0.026, 4), c)
    }
    const aura = halo(g, c, 0, 0.24, 0, 6, 6, 0.54)
    g.scale.setScalar(0.6 + rng() * 1.1)
    jelly.push({ g, y: g.position.y, bell, aura })
  }
  return {
    path,
    update(t, camera, flyer) {
      update(t, camera)
      dust.position.copy(camera.position)
      dust.rotation.y = t * 0.012
      shafts.position.x = Math.sin(t * 0.4) * 2.5
      search.position.copy(flyer.position)
      search.target.position.copy(flyer.localToWorld(new V(0, -7, -19)))
      jelly.forEach(({ g, y, bell, aura }, i) => {
        g.visible = g.position.distanceToSquared(camera.position) < 10500
        if (!g.visible) return
        g.position.y = y + Math.sin(t * 0.85 + i) * 1.33
        bell.scale.y = 0.8 + Math.sin(t * 2 + i) * 0.21
        aura.quaternion.copy(camera.quaternion)
      })
    },
  }
}
