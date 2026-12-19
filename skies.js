import * as T from 'three'
import { DRACOLoader } from './DRACOLoader.js'
import { GLTFLoader } from './gltf.js'
import { put, texture, group, halo } from './mesh.js'
const decoder = new DRACOLoader().setDecoderPath('./').setWorkerLimit(3)
const gltf = new GLTFLoader().setDRACOLoader(decoder)
const V = T.Vector3
const loader = new T.TextureLoader()
async function map(id) {
  const tex = await loader.loadAsync('./' + id + '.webp')
  tex.colorSpace = T.SRGBColorSpace
  return tex
}
// Control points in the 512 x 512 elevation tiles. Altitude follows local relief.
const routes = {
  canyon: [
    [403, 359],
    [358, 344],
    [310, 307],
    [264, 279],
    [221, 257],
    [175, 266],
    [114, 252],
    [69, 261],
  ],
  alps: [
    [205, 278],
    [250, 299],
    [306, 307],
    [331, 340],
    [279, 387],
    [229, 412],
    [180, 399],
    [137, 357],
    [149, 314],
  ],
  isle: [
    [224, 315],
    [253, 277],
    [215, 239],
    [191, 189],
    [241, 167],
    [304, 181],
    [338, 236],
    [325, 298],
    [283, 331],
    [231, 315],
  ],
}
function daylight(scene, id) {
  const warm = id === 'canyon'
  const sky = texture(2048, 1024, (c, w, h) => {
    const grad = c.createLinearGradient(0, 0, 0, h * 0.66)
    grad.addColorStop(0, warm ? '#2b325f' : '#134387')
    grad.addColorStop(0.38, warm ? '#95507b' : '#2485d5')
    grad.addColorStop(0.68, warm ? '#f2995b' : '#65bcf4')
    grad.addColorStop(0.8, warm ? '#ffdeac' : '#ceeafa')
    c.fillStyle = grad
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 86; i++) {
      const x = 150 + Math.random() * (w - 300),
        y = 260 + Math.random() * 208
      for (let j = 0; j < 32; j++) {
        const r = 4 + Math.random() * 23
        const dx = x + (Math.random() - 0.5) * 205
        const dy = y + (Math.random() - 0.5) * 26
        const shade = c.createRadialGradient(dx, dy, 0, dx, dy, r)
        shade.addColorStop(0, warm ? '#ffe6ba12' : '#ffffff1e')
        shade.addColorStop(1, '#ffffff00')
        c.fillStyle = shade
        c.fillRect(dx - r, dy - r, r * 2, r * 2)
      }
    }
  })
  sky.mapping = T.EquirectangularReflectionMapping
  scene.background = sky
  scene.fog = new T.FogExp2(warm ? 0xffb38a : 0xaddcf5, id === 'alps' ? 0.0035 : 0.0041)
}
export async function landscape(scene, id) {
  const [albedo, raw] = await Promise.all([map(id), fetch('./' + id + '.bin').then((r) => r.arrayBuffer())])
  daylight(scene, id)
  scene.userData.bloom = 0.125
  const heights = new Uint16Array(raw)
  const geo = new T.PlaneGeometry(1022, 1022, 511, 511).rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  for (let i = 0; i < heights.length; i++) pos.setY(i, heights[i] / 256)
  albedo.anisotropy = 8
  const land = new T.MeshBasicMaterial({ map: albedo })
  const grain = texture(256, 256, (c) => {
    for (let i = 0; i < 65536; i++) {
      const g = 65 + Math.random() * 175
      c.fillStyle = 'rgb(' + g + ',' + g + ',' + g + ')'
      c.fillRect(i % 256, Math.floor(i / 256), 1, 1)
    }
  })
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  land.onBeforeCompile = (s) => {
    s.uniforms.grain = { value: grain }
    s.fragmentShader =
      'uniform sampler2D grain;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
     float detail = texture2D(grain,vMapUv*9.).r + texture2D(grain,vMapUv*27.).r;
     diffuseColor.rgb *= .77 + .31*detail;
   `,
      )
  }
  land.addEventListener('dispose', () => grain.dispose())
  put(scene, geo, land)
  const ground = new T.CatmullRomCurve3(routes[id].map(([x, z]) => new V(x * 2 - 511, 0, z * 2 - 511)))
  const waypoints = ground.getSpacedPoints(140)
  const h = waypoints.map((p) => {
    let max = 0
    const x = Math.round((p.x + 511) * 0.5),
      z = Math.round((p.z + 511) * 0.5)
    for (let a = -6; a <= 6; a++)
      for (let b = -6; b <= 6; b++) max = Math.max(max, heights[(z + b) * 512 + x + a] / 256)
    return max
  })
  waypoints.forEach((p, i) => {
    const envelope = h.reduce((m, v, j) => Math.max(m, v - Math.abs(i - j) * 1.6), 0)
    p.y = envelope + (id === 'alps' ? 36 : 12) + Math.sin(i * 0.15) * 2.5
  })
  const smooth = waypoints.map((p, i) => {
    const near = waypoints.slice(Math.max(0, i - 6), i + 7)
    const average = near.reduce((sum, n) => sum + n.y, 0) / near.length
    return new V(p.x, Math.max(average, p.y - 3) + 2, p.z)
  })
  const path = new T.CatmullRomCurve3(smooth)
  const flares = group(scene)
  const sun = put(
    flares,
    new T.SphereGeometry(id === 'canyon' ? 23 : 11, 36, 24),
    new T.MeshBasicMaterial({ color: 0xfffbdc, fog: false }),
  )
  const glow = halo(flares, 0xffcb79, 0, 0, 0, 186, 186, 1)
  glow.material.fog = false
  const sunDir = path.getTangentAt(0)
  sunDir.y = 0.14
  sunDir.applyAxisAngle(new V(0, 1, 0), -0.34)
  return {
    path,
    update(t, camera) {
      flares.position.copy(camera.position).addScaledVector(sunDir, 350)
      glow.lookAt(camera.position)
    },
  }
}
async function artifact(scene, name, size, x, y, z) {
  const model = (await gltf.loadAsync('./' + name + '.glb')).scene
  const bounds = new T.Box3().setFromObject(model)
  const dims = bounds.getSize(new V())
  const center = bounds.getCenter(new V())
  model.position.sub(center)
  const obj = group(scene, x, y, z)
  obj.add(model)
  obj.scale.setScalar(size / Math.max(...dims.toArray()))
  model.traverse((o) => {
    if (o.isMesh) {
      for (const m of [o.material].flat()) {
        if (m.metalness !== undefined) m.metalness = Math.min(0.45, m.metalness)
      }
    }
  })
  return obj
}
function saturn(scene) {
  const atlas = texture(512, 1024, (c, w, h) => {
    for (let j = 0; j < h; j++) {
      const y = j / h
      const f = Math.sin(y * 96) * 0.13 + Math.sin(y * 26) * 0.17 + Math.random() * 0.07
      c.fillStyle = 'hsl(' + (34 + f * 13) + ',64%,' + (66 + f * 51) + '%)'
      c.fillRect(0, j, w, 1)
    }
  })
  const planet = put(
    scene,
    new T.SphereGeometry(426, 96, 64),
    new T.MeshPhongMaterial({ map: atlas }),
    240,
    -177,
    -1090,
  )
  planet.rotation.z = 0.26
  const geo = new T.RingGeometry(509, 822, 180)
  const attr = geo.attributes.position
  for (let i = 0; i < attr.count; i++)
    geo.attributes.uv.setXY(i, (Math.hypot(attr.getX(i), attr.getY(i)) - 509) / 313, 0.5)
  const rings = texture(1024, 8, (c, w, h) => {
    for (let i = 0; i < w; i++) {
      const t = i / w
      if ((t > 0.58 && t < 0.67) || Math.abs(t - 0.87) < 0.006) continue
      c.fillStyle = 'rgba(249,202,141,' + (0.3 + Math.random() * 0.55 + 0.17 * Math.sin(t * 85)) + ')'
      c.fillRect(i, 0, 1, h)
    }
  })
  put(
    planet,
    geo,
    new T.MeshBasicMaterial({ map: rings, transparent: true, side: T.DoubleSide }),
  ).rotation.x = 1.28
  return planet
}
export async function orbit(scene, id) {
  scene.userData.bloom = 0.26
  const earth = id === 'station'
  const stars = texture(4096, 2048, (c, w, h) => {
    c.fillStyle = earth ? '#02071a' : '#120922'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 370; i++) {
      const x = Math.random() * w,
        y = h * 0.5 + Math.sin(x * 0.004) * 205 + (Math.random() - 0.5) * 225
      const g = c.createRadialGradient(x, y, 0, x, y, 109)
      g.addColorStop(0, earth ? '#354b970b' : '#80348b14')
      g.addColorStop(1, '#18278000')
      c.fillStyle = g
      c.fillRect(x - 109, y - 109, 218, 218)
    }
    for (let i = 0; i < 23200; i++) {
      c.fillStyle = ['#ffffff', '#f8e6c4', '#97b5ff'][i % 3]
      const s = Math.random() ** 5 * 2 + 0.6
      c.fillRect(Math.random() * w, Math.random() * h, s, s)
    }
  })
  stars.mapping = T.EquirectangularReflectionMapping
  scene.background = stars
  const path = new T.CatmullRomCurve3([
    new V(0, 0, 0),
    new V(-25, 2, -185),
    new V(18, -6, -357),
    new V(-14, 17, -498),
    new V(10, 3, -710),
  ])
  let bodies = [],
    planet
  if (earth) {
    const [surface, clouds, ...hardware] = await Promise.all([
      map('earth'),
      map('clouds'),
      artifact(scene, 'station', 85, 34, 13, -119),
      artifact(scene, 'hubble', 56, -56, 9, -310),
      artifact(scene, 'webb', 59, 43, 17, -475),
      artifact(scene, 'station', 118, -54, 14, -680),
    ])
    bodies = hardware
    planet = put(
      scene,
      new T.SphereGeometry(1000, 112, 72),
      new T.MeshPhongMaterial({ map: surface }),
      0,
      -1094,
      -670,
    )
    put(
      planet,
      new T.SphereGeometry(1005, 96, 64),
      new T.MeshLambertMaterial({ map: clouds, transparent: true, opacity: 0.76 }),
    )
    put(
      planet,
      new T.SphereGeometry(1018, 96, 64),
      new T.ShaderMaterial({
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        vertexShader:
          'varying float edge;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);edge=1.-max(0.,dot(normalMatrix*normal,normalize(-mv.xyz)));gl_Position=projectionMatrix*mv;}',
        fragmentShader: 'varying float edge;void main(){gl_FragColor=vec4(.05,.42,1.,.78*pow(edge,2.8));}',
      }),
    )
    planet.rotation.x = 0.75
  } else {
    planet = saturn(scene)
    bodies.push(await artifact(scene, 'cassini', 48, -42, 11, -132))
    const rock = await artifact(scene, 'rock', 1, 0, 0, 0)
    rock.visible = false
    const part = rock.getObjectByProperty('isMesh', true)
    const geo = part.geometry.clone()
    geo.center()
    geo.computeBoundingSphere()
    geo.scale(...Array(3).fill(1 / geo.boundingSphere.radius))
    const debris = new T.InstancedMesh(
      geo,
      new T.MeshStandardMaterial({ color: 0x937c8e, roughness: 0.85, flatShading: true }),
      270,
    )
    const tmp = new T.Object3D()
    for (let i = 0; i < debris.count; i++) {
      const p = path.getPointAt(Math.random()),
        angle = Math.random() * Math.PI * 2
      const radius = 25 + Math.random() * 128
      tmp.position.copy(p).add(new V(Math.cos(angle) * radius, Math.sin(angle) * radius * 0.76, 0))
      tmp.rotation.set(i * 0.14, i * 2.7, i * 1.2)
      tmp.scale.setScalar(Math.min(radius * 0.25, Math.random() ** 2 * 13 + 1))
      tmp.updateMatrix()
      debris.setMatrixAt(i, tmp.matrix)
    }
    scene.add(debris)
  }
  return {
    path,
    update(t, camera) {
      planet.rotation.y = t * 0.006
      planet.position.z = camera.position.z - (earth ? 610 : 1090)
      bodies.forEach((o, i) =>
        o.rotation.set(0.28 * Math.sin(t * 0.18 + i), t * 0.047 + i * 0.65, 0.37 + i * 0.22),
      )
    },
  }
}
