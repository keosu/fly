import * as T from 'three'
import { group, put, batch, finish, halo, texture } from './mesh.js'

const V = T.Vector3
async function shipwreck(scene) {
  const load = new T.TextureLoader()
  const [hull, deck, res] = await Promise.all([
    load.loadAsync('./hull.webp'),
    load.loadAsync('./deck.webp'),
    fetch('./wreck.gz'),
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
function shoal(scene, rng) {
  const geo = new T.SphereGeometry(1, 12, 8)
  const fishes = []
  for (let j = 0; j < 3; j++) {
    const fish = group()
    const color = finish([0xffae28, 0x46e2ff, 0xe00966][j], true)
    const body = put(fish, geo, color)
    body.scale.set(1, 0.48, 0.22)
    const tail = put(fish, new T.ConeGeometry(0.48, 0.72, 3), finish(0xffda65, true), -1, 0, 0)
    tail.rotation.z = -Math.PI / 2
    tail.scale.x = 0.28
    put(fish, geo, finish(0x091124), 0.58, 0.09, 0.14).scale.setScalar(0.082)
    put(fish, geo, finish(0x091124), 0.58, 0.09, -0.14).scale.setScalar(0.082)
    batch(fish)
    const data = fish.children[0]
    const swarm = new T.InstancedMesh(data.geometry, data.material, 106)
    swarm.frustumCulled = false
    scene.add(swarm)
    const seeds = Array.from({ length: swarm.count }, () => [
      rng() * 70 - 35,
      rng() * 24 - 9,
      rng() * 620 - 485,
      0.24 + rng() * 0.52,
    ])
    fishes.push({ seeds, swarm })
  }
  const dummy = new T.Object3D()
  return (t) =>
    fishes.forEach(({ seeds, swarm }, j) => {
      seeds.forEach(([x, y, z, size], i) => {
        const a = t * 0.22 + i
        dummy.position.set(x + Math.sin(a) * 18, y + Math.cos(a * 0.9) * 1.1, z + Math.sin(a) * 2)
        dummy.rotation.y = Math.cos(a) < 0 ? Math.PI : 0
        dummy.rotation.y += Math.sin(t * 7.2 + i) * 0.24
        dummy.rotation.z = Math.cos(t * 3 + i) * 0.12
        dummy.scale.setScalar(size * (j === 2 ? 1.2 : 1))
        dummy.updateMatrix()
        swarm.setMatrixAt(i, dummy.matrix)
      })
      swarm.instanceMatrix.needsUpdate = true
    })
}
function reef(scene, rng, wreck) {
  const rock = new T.DodecahedronGeometry(1, 1)
  const coords = rock.attributes.position
  for (let i = 0; i < coords.count; i++) {
    const p = new V().fromBufferAttribute(coords, i)
    p.multiplyScalar(0.95 + 0.19 * Math.sin(p.x * 7 + p.y * 4) * Math.cos(p.z * 9))
    coords.setXYZ(i, p.x, p.y, p.z)
  }
  rock.computeVertexNormals()
  const bottom = new T.PlaneGeometry(390, 970, 128, 246).rotateX(-Math.PI / 2)
  const pos = bottom.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i)
    pos.setY(i, Math.sin(x * 0.37) * Math.sin(z * 0.4) * 0.46 + Math.cos(z * 0.12) * 0.38 + rng() * 0.26)
  }
  bottom.computeVertexNormals()
  const floor = new T.MeshPhongMaterial({ color: wreck ? 0x324967 : 0x4699a1 })
  const wave = { value: 0 }
  floor.onBeforeCompile = (s) => {
    s.uniforms.wave = wave
    s.vertexShader =
      'varying vec3 point;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npoint=position;')
    s.fragmentShader =
      'varying vec3 point;uniform float wave;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
   vec2 p=point.xz;
   float f=sin(p.x*1.43+cos(p.y*1.26+wave)+wave*.6)+sin(p.y*1.54+sin(p.x*.78-wave)+wave*.84);
   float b=sin(p.y*.81+sin(p.x*.54+wave))*.25;
   diffuseColor.rgb*=.72+b+(.55+.4*sin(p.x*.25+p.y*.57))*pow(1.-abs(f)*.5,8.);
   `,
      )
  }
  put(scene, bottom, floor, 0, -13, -190)
  const range = wreck ? 260 : 640
  const low = wreck ? -130 : -515
  const formations = group(scene)
  for (let i = 0; i < 440; i++) {
    const z = low + range * rng(),
      x = (i % 2 ? 1 : -1) * ((wreck ? 54 : 21) + rng() * 63)
    const radius = 2 + rng() * 8
    const o = put(
      formations,
      rock,
      finish(wreck ? 0x16334a : [0x207480, 0x256479, 0x205773][i % 3], true),
      x,
      -11,
      z,
    )
    o.rotation.y = rng() * 6
    o.scale.set(radius, 2 + rng() * 16, radius)
  }
  batch(formations)
  const palette = wreck
    ? [0x50647b, 0x0bb69e, 0x397d8d, 0x5dbbf3]
    : [0xff4977, 0xfd8935, 0x9f53ff, 0x15ecd9, 0xffcb33]
  const axis = new V(0, 1, 0)
  for (let k = 0; k < palette.length; k++) {
    const colony = group()
    const cylinder = new T.CylinderGeometry(0.72, 1, 1, 6)
    function grow(a, dir, size, step) {
      const b = a.clone().addScaledVector(dir, size)
      const limb = put(colony, cylinder, finish(palette[k], true))
      limb.position.lerpVectors(a, b, 0.5)
      limb.scale.set(size * 0.135, size * 1.15, size * 0.135)
      limb.quaternion.setFromUnitVectors(axis, dir)
      if (step > 0)
        for (const s of [-1, 1]) {
          const v = dir
            .clone()
            .add(new V(s * (0.25 + rng() * 0.65), 0.23, rng() - 0.5))
            .normalize()
          grow(b, v, size * 0.74, step - 1)
        }
      else put(colony, rock, palette[k], ...b.toArray()).scale.setScalar(size * 0.22)
    }
    grow(new V(), axis, 0.73, 4)
    batch(colony)
    const temp = new T.Object3D()
    const points = Array.from({ length: wreck ? 27 : 59 }, (_, i) => {
      const z = low + range * rng()
      const x = (i % 2 ? 1 : -1) * ((wreck ? 31 : 11) + rng() * 21)
      temp.position.set(x, -13, z)
      temp.rotation.y = rng() * 4
      temp.scale.setScalar((wreck ? 0.42 : 1) * (1 + rng() * 4.9))
      temp.updateMatrix()
      return temp.matrix.clone()
    })
    for (const part of colony.children) {
      const instances = new T.InstancedMesh(part.geometry, part.material, points.length)
      points.forEach((m, i) => instances.setMatrixAt(i, m))
      scene.add(instances)
    }
  }
  if (!wreck) {
    // Table corals, anemone clusters and low fans occupy the foreground.
    const temp = new T.Object3D()
    const lumps = new T.InstancedMesh(
      rock,
      new T.MeshPhongMaterial({ shininess: 9, flatShading: true }),
      1920,
    )
    const colors = [0xff4697, 0xe7803f, 0xffc54a, 0xaf53e8, 0x22cdaa, 0xe64c45, 0x7268ff]
    let n = 0
    for (let i = 0; i < 160; i++) {
      const x = (12 + rng() * 14) * (i % 2 ? 1 : -1),
        z = low + rng() * range
      for (let j = 0; j < 12; j++) {
        const a = j * 2.4
        temp.position.set(x + Math.cos(a) * 2.4, -13 + rng() * 3.4, z + Math.sin(a) * 2.4)
        const r = 0.54 + rng() * 1.95
        temp.scale.set(r, (i % 2 ? 0.26 : 1.2) * r, r)
        temp.rotation.set(0.2 * Math.sin(a), a, 0.21 * Math.sin(i))
        temp.updateMatrix()
        lumps.setMatrixAt(n, temp.matrix)
        lumps.setColorAt(n++, new T.Color(colors[i % 7]).multiplyScalar(0.44 + rng() * 0.64))
      }
    }
    scene.add(lumps)
  }
  return wave
}
export async function ocean(scene, id) {
  const wreck = id === 'wreck'
  let seed = 5
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const background = texture(512, 1024, (c, w, h) => {
    const grad = c.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, wreck ? '#197e99' : '#78faff')
    grad.addColorStop(0.4, wreck ? '#023458' : '#0082a5')
    grad.addColorStop(0.7, wreck ? '#010826' : '#082d54')
    c.fillStyle = grad
    c.fillRect(0, 0, w, h)
  })
  scene.background = background
  scene.fog = new T.FogExp2(wreck ? 0x07416b : 0x0183a2, wreck ? 0.015 : 0.018)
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
  if (wreck) await shipwreck(scene)
  const wave = reef(scene, rng, wreck)
  const swim = shoal(scene, rng)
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
    opacity: wreck ? 0.083 : 0.16,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  for (let i = 0; i < 90; i++) {
    const beam = put(shafts, ray, material, rng() * 115 - 57, 12, rng() * 700 - 534)
    beam.rotation.z = -0.47
  }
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
  const search = new T.SpotLight(0x90ffff, 4400, 65, 0.56, 0.89, 1.75)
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
      wave.value = t * 0.56
      swim(t)
      dust.position.copy(camera.position)
      dust.rotation.y = t * 0.012
      shafts.position.x = Math.sin(t * 0.4) * 2.5
      search.position.copy(flyer.position)
      search.target.position.copy(flyer.localToWorld(new V(0, -7, -19)))
      jelly.forEach(({ g, y, bell, aura }, i) => {
        g.position.y = y + Math.sin(t * 0.85 + i) * 1.33
        bell.scale.y = 0.8 + Math.sin(t * 2 + i) * 0.21
        aura.quaternion.copy(camera.quaternion)
      })
    },
  }
}
