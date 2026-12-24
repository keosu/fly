import { weather } from '../shared/encounters.js'
import * as T from 'three'
import { makeTrack } from './track.js'
import { asset } from '../../engine/assets.js'
import { environment, disposeScene, imageMap } from '../../engine/environment.js'
import { group, put, box, finish, batch, texture, halo } from '../../engine/mesh.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const V = T.Vector3
const tau = Math.PI * 2
const offset = (frame, x, y, z = 0) => new V(x, y, z).applyQuaternion(frame.q).add(frame.p)
function instances(scene, geo, mat, matrices) {
  if (!matrices.length) return
  const o = new T.InstancedMesh(geo, mat, matrices.length)
  matrices.forEach((m, i) => o.setMatrixAt(i, m))
  scene.add(o)
  return o
}
// All rail profiles are swept in the same moving frame as the car. Split
// the long mesh into sections so that the frustum discards distant rails.
function rails(scene, track, style) {
  const metal = finish(0x8bacc2, true),
    steel = finish(0x23334c, true)
  const primary = finish([0xff6426, 0x15d5f7, 0xde197b][style])
  const beam = finish([0xffeea3, 0x99ffed, 0x57faff][style])
  const supports = []
  const unit = new T.BoxGeometry()
  const sleeper = group()
  box(sleeper, steel, 0, -0.26, 0, 3.3, 0.22, 0.3)
  box(sleeper, metal, 0, -0.17, 0, 2.94, 0.075, 0.33)
  for (const s of [-1, 1]) {
    box(sleeper, metal, s * 0.75, -0.51, 0, 1.47, 0.13, 0.16, s * 0.33)
    box(sleeper, steel, s * 1.23, -0.08, 0, 0.48, 0.23, 0.47)
    box(sleeper, primary, s * 1.62, -0.19, 0, 0.16, 0.23, 0.35)
    box(sleeper, beam, s * 1.62, -0.06, 0, 0.14, 0.05, 0.19)
  }
  batch(sleeper)
  const ring = group()
  for (const [r, t, m] of [
    [4.98, 0.32, steel],
    [4.68, 0.07, beam],
    [5.3, 0.08, primary],
  ]) {
    put(ring, new T.TorusGeometry(r, t, 6, 24), m)
  }
  for (let i = 0; i < 12; i++) {
    const g = group(ring)
    g.rotation.z = (tau * i) / 12
    box(g, steel, 0, 5, 0, 0.67, 1.2, 0.85)
    box(g, metal, 0, 5, 0.44, 0.47, 0.72, 0.09)
    box(g, primary, 0, 4.54, 0.51, 0.32, 0.3, 0.07)
    box(g, beam, 0, 4.32, 0, 0.45, 0.18, 0.84)
  }
  batch(ring)
  const hoops = []
  // Leave a lit runout beyond the finish, so the track never drops out of view.
  const last = track.frames.at(-1)
  const frames = track.frames.concat(
    Array.from({ length: 56 }, (_, i) => ({
      q: last.q,
      p: offset(last, 0, 0, -(i + 1) * 1.4),
    })),
  )
  for (let start = 0; start < frames.length - 1; start += 200) {
    const section = frames.slice(start, start + 201)
    function pipe(x, y, r, n, m) {
      const vertices = [],
        normals = [],
        indices = []
      for (const [i, f] of section.entries()) {
        const center = offset(f, x, y)
        for (let j = 0; j < n; j++) {
          const a = (tau * j) / n
          const normal = new V(Math.cos(a), Math.sin(a), 0).applyQuaternion(f.q)
          const v = center.clone().addScaledVector(normal, r)
          vertices.push(v.x, v.y, v.z)
          normals.push(normal.x, normal.y, normal.z)
          if (i) {
            const t = i * n + j,
              b = i * n + ((j + 1) % n)
            indices.push(t - n, t, b, b, b - n, t - n)
          }
        }
      }
      const geo = new T.BufferGeometry()
      geo.setIndex(indices)
      geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
      geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
      put(scene, geo, m)
    }
    pipe(0, -0.75, 0.36, 7, steel)
    pipe(0, -0.39, 0.042, 4, primary)
    for (const s of [-1, 1]) {
      pipe(s * 1.23, 0.08, 0.15, 10, metal)
      pipe(s * 1.23, 0.217, 0.048, 6, beam)
      pipe(s * 1.58, -0.24, 0.086, 5, primary)
    }
    const ties = []
    section.slice(0, -1).forEach((f, j) => {
      const k = start + j
      const m = new T.Matrix4().makeRotationFromQuaternion(f.q).setPosition(f.p)
      if (k % 2 === 0) ties.push(m)
      const up = new V(0, 1, 0).applyQuaternion(f.q)
      const z = -f.p.z
      const tunnel = (z > 526 && z < 616) || (z > 1480 && z < 1550) || (z > 2130 && z < 2200)
      if ((tunnel && k % 4 === 0) || k % 126 === 23 || (k > 2760 && k % 7 === 0)) {
        hoops.push(m.clone().setPosition(offset(f, 0, 1.52)))
      }
      if (k % 15 !== 0 || up.y < 0.47) return
      const onLoop =
        Math.abs(z - 212) < 43 || Math.abs(z - 1760) < 43 || (style === 2 && Math.abs(z - 1020) < 99)
      if (onLoop && f.p.y > 22) return
      const h = f.p.y - 0.81
      const p = offset(f, 0, -0.72)
      const matrix = new T.Matrix4().makeScale(0.94, h + 1, 0.94)
      supports.push(matrix.setPosition(p.x, h / 2 - 0.5, p.z))
    })
    for (const part of sleeper.children) instances(scene, part.geometry, part.material, ties)
  }
  instances(scene, unit, steel, supports)
  for (const part of ring.children) instances(scene, part.geometry, part.material, hoops)
}
function car(camera, style) {
  const g = group(camera)
  const shell = finish(0x172339, true),
    chrome = finish(0x69778a, true),
    carbon = finish(0x060e1b, true)
  const color = [0xff7823, 0x4dfcdd, 0xff249b][style]
  const path = [
    [-1.36, -0.1, -0.73],
    [-1.03, -0.4, -1.22],
    [-0.64, -0.6, -1.33],
    [0, -0.71, -1.4],
    [0.64, -0.6, -1.33],
    [1.03, -0.4, -1.22],
    [1.36, -0.1, -0.73],
  ]
  for (const [y, r, c] of [
    [-0.11, 0.117, shell],
    [0, 0.034, chrome],
    [0.024, 0.014, color],
    [-0.045, 0.009, 0x77faff],
  ]) {
    put(
      g,
      new T.TubeGeometry(new T.CatmullRomCurve3(path.map(([x, b, z]) => new V(x, b + y, z))), 60, r, 8),
      c,
    )
  }
  for (const s of [-1, 1]) {
    box(g, carbon, s * 0.83, -0.632, -1.19, 0.28, 0.24, 0.28, s * 0.47)
    box(g, shell, s * 0.83, -0.592, -1.19, 0.26, 0.22, 0.27, s * 0.47)
    for (let i = 0; i < 4; i++)
      box(
        g,
        i === 3 ? color : 0x79ffff,
        s * (0.77 + i * 0.035),
        -0.495 + i * 0.017,
        -1.14,
        0.022,
        0.028,
        0.08,
        s * 0.47,
      )
    box(g, chrome, s * 0.47, -0.7, -1.3, 0.15, 0.22, 0.18, s * 0.2)
    box(g, carbon, s * 0.47, -0.69, -1.3, 0.1, 0.24, 0.19, s * 0.2)
    box(g, color, s * 0.47, -0.584, -1.3, 0.082, 0.024, 0.2, s * 0.2)
  }
  batch(g)
  const lamps = [-1, 1].map((s) => {
    const light = halo(g, color, s * 0.6, -0.565, -1.12, 0.66, 0.35)
    light.rotation.z = s * 0.32
    return light
  })
  return {
    cab: g,
    signal(game) {
      const prompt = game.cue
      lamps.forEach((o, i) => {
        const wrongSide = prompt?.key === (i === 0 ? 'right' : 'left')
        o.material.color.setHex(
          !prompt ? color : prompt.answered ? (prompt.hit ? 0x57ffc9 : 0xff3434) : 0xffc241,
        )
        o.material.opacity =
          !prompt?.answered && (!prompt || wrongSide)
            ? 0.11
            : prompt.answered
              ? 0.83
              : 0.52 + 0.41 * Math.sin(game.elapsed * 9)
      })
    },
  }
}

async function gorge(scene, ice, track, random) {
  const loader = new GLTFLoader()
  const [a, b] = await Promise.all(
    ['rock_face_01', ice ? 'rock_face_02' : 'rock_07'].map((key) => loader.loadAsync(asset('models/' + key + '.glb'))),
  )
  const parts = [a, b].map(({ scene }) => {
    const o = scene.children[0]
    o.geometry.center()
    o.geometry.computeBoundingBox()
    const d = o.geometry.boundingBox.getSize(new V())
    o.geometry.scale(1 / d.x, 1 / d.y, 1 / d.z)
    o.material.side = T.FrontSide
    o.material.color.setHex(ice ? 0xa2d3ff : 0xef9c61)
    if (ice)
      o.material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        float snow=smoothstep(.14,.71,inverseTransformDirection(normal,viewMatrix).y);
        diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.24,.64,.98),vec3(.77,.91,1.),snow);
      `,
        )
      }
    return o
  })
  const rocks = []
  for (let z = 165; z > -3000; z -= 42 + random() * 25) {
    for (const s of [-1, 1]) {
      const nearby = track.frames.filter((f) => Math.abs(f.p.z - z) < 111)
      const edge = Math.max(-120, ...nearby.map((f) => f.p.x * s))
      const x = edge + 84 + random() * 54
      const height = (ice ? 125 : 101) * (random() + 0.55)
      const o = parts[random() < 0.54 ? 0 : 1].clone()
      o.position.set(x * s, height * 0.41, z)
      o.rotation.y = -s * Math.PI * 0.5 + random() * 0.61 - 0.31
      o.scale.set(136 + random() * 65, height, 80 + random() * 38)
      scene.add(o)
      rocks.push(o)
      const far = parts[1].clone()
      far.scale.set(237, 165 + random() * 193, 152)
      far.position.set((265 + random() * 125) * s, far.scale.y * 0.34, z - 45)
      far.rotation.y = random() * tau
      scene.add(far)
      rocks.push(far)
      if (random() > 0.43) {
        const low = parts[1].clone()
        low.position.set((edge + 41) * s, -3, z - 9)
        low.rotation.y = random() * tau
        low.scale.set(57, 14 + random() * 46, 36)
        scene.add(low)
        rocks.push(low)
      }
    }
  }
  return (camera) => {
    for (const o of rocks) o.visible = Math.abs(o.position.z - camera.position.z) < 690
  }
}

async function metropolis(scene, random, track) {
  const windows = texture(512, 1024, (c, w, h) => {
    c.fillStyle = '#101329'
    c.fillRect(0, 0, w, h)
    for (let floor = 0; floor < 96; floor++) {
      const y = floor * 11
      c.fillStyle = '#222250'
      c.fillRect(0, y, w, 8)
      for (let i = 0; i < 32; i++) {
        const r = random()
        c.fillStyle =
          r < 0.56
            ? '#0c1022'
            : r < 0.75
              ? '#35497a'
              : r < 0.92
                ? '#24c4fc'
                : r < 0.97
                  ? '#ff9254'
                  : '#dbc8ff'
        c.fillRect(i * 16 + 2, y + 1, 12, 6)
      }
    }
  })
  const skin = new T.MeshBasicMaterial({ map: windows })
  const dark = finish(0x161627, true),
    pink = finish(0xfe2484),
    cyan = finish(0x2ae9fa)
  const walls = [],
    roof = [],
    signs = [[], []]
  const rect = (dst, x, y, z, w, h, d) => dst.push(new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z))
  for (let z = 180; z >= -3020; z -= 36) {
    const nearby = track.frames.filter((f) => Math.abs(f.p.z - z) < 41)
    for (const s of [-1, 1]) {
      const edge = Math.max(-120, ...nearby.map((f) => f.p.x * s))
      for (let j = 0; j < 6; j++) {
        const x = s * (edge + 40 + j * 47)
        const w = 19 + random() * 18
        const h = 48 + random() ** 2 * 179 + j * 21
        const alt = h - 30
        const leds = signs[random() > 0.54 ? 0 : 1]
        rect(walls, x, h / 2 - 30, z, w, h, 31)
        rect(roof, x, alt, z, w + 2, 4, 32)
        rect(roof, x, alt + 4, z, w * 0.76, 7, 27)
        rect(leds, x, alt + 1, z, w + 2.4, 0.91, 32.5)
        rect(leds, x - w * 0.5 * s, alt - h * 0.23, z - 13, 0.88, h * 0.46, 1)
        if (h > 140) {
          rect(roof, x, alt + 26, z, 2, 47, 2)
          rect(leds, x, alt + 48, z, 1.3, 5, 1.3)
        }
      }
    }
  }
  const unit = new T.BoxGeometry()
  instances(scene, unit, skin, walls)
  instances(scene, unit, dark, roof)
  instances(scene, unit, pink, signs[0])
  instances(scene, unit, cyan, signs[1])
  const earth = await imageMap('textures/earth')
  const planet = put(
    scene,
    new T.SphereGeometry(477, 96, 64),
    new T.MeshPhongMaterial({ map: earth, fog: false, emissive: 0x180c33 }),
  )
  planet.rotation.z = 0.41
  const glow = halo(scene, 0x637cff, 0, 0, 0, 1600, 1600, 0.88)
  glow.material.fog = false
  const grid = new T.GridHelper(3200, 340, 0xff40b3, 0x4062c8)
  grid.position.set(0, 0, -1300)
  scene.add(grid)
  put(scene, new T.PlaneGeometry(3200, 3400).rotateX(-Math.PI / 2), 0x06071b, 0, -0.18, -1300)
  return (camera, time) => {
    planet.position.set(180, 358, camera.position.z - 1060)
    planet.rotation.y = time * 0.037
    glow.position.copy(planet.position)
  }
}

export async function prepare(level) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(70, 1, 0.05, 2600)
  scene.add(camera)
  const variant = level.offset
  const night = variant !== 0,
    city = variant === 2
  scene.fog = new T.FogExp2([0xf5a26a, 0x366586, 0x351956][variant], city ? 0.0036 : 0.0033)
  scene.userData.bloom = night ? 0.47 : 0.21
  const main = new T.DirectionalLight(night ? 0x94caff : 0xffd298, night ? 1.75 : 2.81)
  main.position.set(80, 95, -110)
  scene.add(
    new T.HemisphereLight(night ? 0x9bcaff : 0xffebd6, night ? 0x2d236e : 0x6585b2, night ? 1.03 : 1.64),
    main,
  )
  const track = makeTrack(variant)
  let seed = 79
  const rng = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
  const [sky, update] = await Promise.all([
    environment(scene, ['gold', 'polar', 'space'][variant], undefined, !city),
    city ? metropolis(scene, rng, track) : gorge(scene, night, track, rng),
  ])
  rails(scene, track, variant)
  const { cab, signal } = car(camera, variant)
  const skyEffect = weather(scene, level.id)
  return {
    draw(game, time, aspect) {
      const f = track.sample(game.progress)
      game.meters = game.progress >= 1 ? level.length : f.distance
      game.speed = f.speed * (game.tour ? 0.64 : 1)
      const motion = game.speed / 60
      camera.position.copy(offset(f, -game.lean * 0.29, 1.47 + game.pitch * 0.16))
      camera.quaternion.copy(f.q)
      camera.rotateX(-0.12 + game.pitch * 0.081)
      camera.rotateZ(game.lean * 0.145)
      camera.aspect = aspect
      camera.fov = 62 + motion * 13
      camera.updateProjectionMatrix()
      signal(game)
      cab.scale.set(Math.min(1, aspect * 0.89), Math.tan((camera.fov * Math.PI) / 360) / 0.69, 1)
      skyEffect?.(time, game.progress)
      sky(time)
      update(camera, time)
      return { scene, camera }
    },
    dispose() {
      disposeScene(scene)
    },
  }
}
