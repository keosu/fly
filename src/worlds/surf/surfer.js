import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { group, texture } from '../../engine/mesh.js'
import { surface } from './sky.js'

const V = (x, y, z) => new T.Vector3(x, y, z)
const clamp = T.MathUtils.clamp
// Smooth loft through elliptical rings: [height, half width, half depth, z offset].
function loft(rings, sides = 18, cap = true) {
  const curve = (k, t) => {
    const x = t * (rings.length - 1),
      i = Math.min(rings.length - 2, Math.floor(x)),
      f = x - i
    const p = [
      rings[Math.max(0, i - 1)][k] || 0,
      rings[i][k] || 0,
      rings[i + 1][k] || 0,
      rings[Math.min(rings.length - 1, i + 2)][k] || 0,
    ]
    return (
      0.5 *
      (2 * p[1] +
        (p[2] - p[0]) * f +
        (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * f * f +
        (3 * p[1] - p[0] - 3 * p[2] + p[3]) * f * f * f)
    )
  }
  const steps = (rings.length - 1) * 4
  const positions = [],
    uvs = [],
    index = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2
      const end = cap && (i === 0 || i === steps) ? 0.001 : 1
      positions.push(
        Math.cos(a) * Math.max(0.002, curve(1, t)) * end,
        curve(0, t),
        Math.sin(a) * Math.max(0.002, curve(2, t)) * end + curve(3, t),
      )
      uvs.push(j / sides, t)
      if (i < steps && j < sides) {
        const p = i * (sides + 1) + j
        index.push(p, p + sides + 1, p + 1, p + 1, p + sides + 1, p + sides + 2)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  // Close the shading seam where the ring wraps.
  const n = g.attributes.normal
  for (let i = 0; i <= steps; i++) {
    const a = i * (sides + 1),
      b = a + sides
    const m = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize()
    n.setXYZ(a, m.x, m.y, m.z)
    n.setXYZ(b, m.x, m.y, m.z)
  }
  return g
}
const ellipsoid = (x, y, z, w, h, d, tilt = 0) =>
  new T.SphereGeometry(1, 18, 14).scale(w, h, d).rotateX(tilt).translate(x, y, z)
const paint = (g, color) => {
  const c = new T.Color(color)
  const a = new Float32Array(g.attributes.position.count * 3)
  for (let i = 0; i < a.length; i += 3) c.toArray(a, i)
  g.setAttribute('color', new T.BufferAttribute(a, 3))
  return g
}
const join = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)))

function boardGeometry() {
  const length = 2.06,
    rows = 46,
    columns = 14
  const template = new T.SplineCurve(
    [
      [0, 0.004],
      [0.012, 0.045],
      [0.06, 0.112],
      [0.16, 0.192],
      [0.32, 0.255],
      [0.5, 0.276],
      [0.7, 0.257],
      [0.87, 0.204],
      [0.965, 0.15],
      [1, 0.085],
    ].map((p) => new T.Vector2(...p)),
  ).getPoints(300)
  const outline = (t) => {
    const i = Math.max(
      1,
      template.findIndex((p) => p.x >= Math.min(t, 0.9999)),
    )
    const a = template[i - 1],
      b = template[i]
    return a.y + ((b.y - a.y) * (t - a.x)) / Math.max(1e-6, b.x - a.x)
  }
  const rocker = (t) => 0.15 * Math.max(0, 0.42 - t) ** 2 * 5 + 0.035 * Math.max(0, t - 0.7) ** 2 * 8
  const make = (top) => {
    const p = [],
      uv = [],
      index = []
    for (let i = 0; i <= rows; i++) {
      const t = i / rows
      const w = outline(t),
        thick = 0.036 * Math.sin(Math.PI * clamp(t, 0.03, 0.97)) ** 0.4
      for (let j = 0; j <= columns; j++) {
        const s = (j / columns) * 2 - 1
        const crown = Math.sqrt(Math.max(0, 1 - Math.abs(s) ** 3.2))
        p.push(s * w, rocker(t) + (top ? thick * crown : -thick * crown * 0.8), (t - 0.5) * length)
        uv.push(s * 0.5 + 0.5, 1 - t)
        if (i < rows && j < columns) {
          const k = i * (columns + 1) + j
          const tri = [k, k + columns + 1, k + 1, k + 1, k + columns + 1, k + columns + 2]
          index.push(...(top ? tri : tri.reverse()))
        }
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(index)
    g.computeVertexNormals()
    return g
  }
  const rail = [-1, 1].map((s) => {
    const points = []
    for (let i = 1; i < 44; i++) {
      const t = i / 44
      points.push(V(s * outline(t) * 1.004, rocker(t), (t - 0.5) * length))
    }
    return new T.TubeGeometry(new T.CatmullRomCurve3(points), 90, 0.0085, 6)
  })
  return { top: make(true), bottom: make(false), rail: join(rail) }
}
const deckArt = () =>
  texture(512, 2048, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#f7fbff')
    g.addColorStop(0.34, '#eaf4fb')
    g.addColorStop(0.62, '#0e2b4d')
    g.addColorStop(1, '#07162c')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
    c.lineWidth = 26
    for (let i = 0; i < 9; i++) {
      c.strokeStyle = ['#ff7a1c', '#ffb02e', '#19c8e6', '#0d6fae'][i % 4]
      c.beginPath()
      c.moveTo(-40, 520 + i * 50)
      c.bezierCurveTo(w * 0.3, 380 + i * 52, w * 0.62, 940 + i * 30, w + 40, 700 + i * 44)
      c.stroke()
    }
    c.fillStyle = '#ffffff30'
    c.fillRect(w / 2 - 2, 0, 4, h)
    c.save()
    c.translate(w / 2, 1210)
    c.fillStyle = '#e9f8ff'
    c.font = '900 130px Orbitron, sans-serif'
    c.textAlign = 'center'
    c.fillText('NR·16', 0, 0)
    c.restore()
    c.fillStyle = '#0a101a'
    c.fillRect(70, 1590, w - 140, 330)
    c.fillStyle = '#1b2735'
    for (let y = 1600; y < 1910; y += 26) for (let x = 84; x < w - 90; x += 26) c.fillRect(x, y, 17, 17)
  })

// Joint positions are solved in board space, so both feet stay planted.
export function createSurfer(scene, sky, spray) {
  const air = sky.uniforms
  const root = group(scene),
    board = group(root),
    rider = group(board)
  const suit = surface(air, { vertexColors: true, rough: 0.34, wet: 0.75, rimGlow: 0.55 })
  const neon = surface(air, { color: 0x021016, emissive: 0x000000, rough: 0.3 })
  const shell = surface(air, { vertexColors: true, rough: 0.14, wet: 1, rimGlow: 0.35 })
  const deck = surface(air, { map: deckArt(), rough: 0.16, wet: 1, rimGlow: 0.3 })
  const add = (parent, geometry, material) => {
    const m = new T.Mesh(geometry, material)
    m.frustumCulled = false
    parent.add(m)
    return m
  }
  const { top, bottom, rail } = boardGeometry()
  add(board, top, deck)
  const fins = [-0.13, 0, 0.13].map((x, i) => {
    const shape = new T.Shape([
      new T.Vector2(0, 0),
      new T.Vector2(0.17, 0),
      new T.Vector2(0.23, -0.15),
      new T.Vector2(0.12, -0.1),
    ])
    return new T.ExtrudeGeometry(shape, {
      depth: 0.008,
      bevelSize: 0.003,
      bevelThickness: 0.003,
      bevelSegments: 1,
    })
      .rotateY(-Math.PI / 2)
      .translate(x, -0.01, i === 1 ? 0.68 : 0.52)
  })
  add(board, join([paint(bottom, 0x0b3557), ...fins.map((f) => paint(f, 0xff8a24))]), shell)
  add(board, rail, neon)

  const black = 0x0b1119,
    navy = 0x12314d,
    orange = 0xff6a13,
    skin = 0xb5744f
  const segments = {
    thigh: [
      [-0.02, 0.07, 0.075],
      [0.05, 0.088, 0.096],
      [0.2, 0.083, 0.09],
      [0.36, 0.062, 0.066],
      [0.45, 0.054, 0.058],
      [0.475, 0.04, 0.04],
    ],
    calf: [
      [-0.02, 0.04, 0.044],
      [0.04, 0.054, 0.058],
      [0.13, 0.061, 0.069],
      [0.28, 0.045, 0.05],
      [0.4, 0.034, 0.038],
      [0.43, 0.03, 0.032],
    ],
    upper: [
      [-0.03, 0.04, 0.04],
      [0.03, 0.058, 0.06],
      [0.13, 0.052, 0.054],
      [0.27, 0.04, 0.042],
      [0.3, 0.03, 0.032],
    ],
    fore: [
      [-0.02, 0.03, 0.032],
      [0.05, 0.044, 0.046],
      [0.12, 0.041, 0.043],
      [0.24, 0.028, 0.03],
      [0.265, 0.022, 0.024],
    ],
  }
  const stripe = (rings, side) =>
    new T.TubeGeometry(
      new T.CatmullRomCurve3(rings.slice(1, -1).map(([y, w]) => V(side * (w + 0.002), y, 0))),
      14,
      0.006,
      5,
    )
  const limb = (name, a, b, side) => {
    const rings = segments[name]
    const g = group(rider)
    const body = loft(rings, 16)
    paint(body, a)
    const colors = body.attributes.color,
      pos = body.attributes.position
    const accent = new T.Color(b)
    // A tapered colour panel on the outside of every limb.
    for (let i = 0; i < pos.count; i++)
      if (pos.getX(i) * side > 0.62 * rings[2][1]) accent.toArray(colors.array, i * 3)
    add(g, body, suit)
    add(g, stripe(rings, side), neon)
    return g
  }
  const legs = [1, -1].map((s) => ({
    s,
    thigh: limb('thigh', black, navy, s),
    calf: limb('calf', black, orange, s),
    foot: add(
      rider,
      join([
        paint(ellipsoid(0, 0.035, -0.05, 0.047, 0.04, 0.125), 0x10151d),
        paint(ellipsoid(0, 0.075, 0.03, 0.044, 0.06, 0.055), black),
      ]),
      suit,
    ),
  }))
  const arms = [1, -1].map((s) => {
    const hand = add(
      rider,
      join([
        paint(ellipsoid(0, 0.05, 0, 0.018, 0.055, 0.04), skin),
        ...[-0.024, -0.008, 0.009, 0.025].map((z, i) =>
          paint(ellipsoid(0, 0.118 - Math.abs(i - 1.4) * 0.008, z, 0.0085, 0.043, 0.0085), skin),
        ),
        paint(ellipsoid(0.004, 0.06, -0.045, 0.01, 0.036, 0.011, -0.6), skin),
      ]),
      suit,
    )
    return { s, upper: limb('upper', navy, orange, s), fore: limb('fore', black, navy, s), hand }
  })
  const torso = group(rider)
  const chest = loft(
    [
      [-0.1, 0.1, 0.085],
      [-0.06, 0.152, 0.118, 0.012],
      [0.03, 0.163, 0.12, 0.016],
      [0.13, 0.132, 0.096],
      [0.25, 0.15, 0.106, -0.006],
      [0.37, 0.184, 0.118, -0.004],
      [0.45, 0.176, 0.1, 0.008],
      [0.51, 0.098, 0.074, 0.01],
      [0.55, 0.054, 0.056, 0.004],
      [0.61, 0.049, 0.052, -0.006],
    ],
    26,
  )
  paint(chest, black)
  {
    const colors = chest.attributes.color,
      pos = chest.attributes.position
    const yoke = new T.Color(navy),
      flank = new T.Color(orange)
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i),
        x = Math.abs(pos.getX(i))
      if (y > 0.36 - x * 0.45) yoke.toArray(colors.array, i * 3)
      if (x > 0.108 && y > 0.05 && y < 0.3) flank.toArray(colors.array, i * 3)
    }
  }
  add(torso, chest, suit)
  const spine = new T.CatmullRomCurve3([
    V(0, 0.0, 0.142),
    V(0, 0.12, 0.101),
    V(0, 0.25, 0.106),
    V(0, 0.37, 0.12),
    V(0, 0.46, 0.106),
  ])
  const yoke = [-1, 1].map(
    (s) =>
      new T.TubeGeometry(
        new T.CatmullRomCurve3([V(0, 0.33, 0.117), V(s * 0.075, 0.4, 0.112), V(s * 0.145, 0.44, 0.072)]),
        14,
        0.0065,
        5,
      ),
  )
  add(torso, join([new T.TubeGeometry(spine, 26, 0.0085, 6), ...yoke]), neon)
  const head = group(torso, 0, 0.6, 0)
  add(
    head,
    join([
      paint(ellipsoid(0, 0.09, -0.012, 0.074, 0.105, 0.09), skin),
      paint(ellipsoid(0, 0.05, -0.05, 0.05, 0.05, 0.05), skin),
    ]),
    suit,
  )
  const helmet = new T.SphereGeometry(1, 30, 22, 0, Math.PI * 2, 0, 1.92)
    .rotateX(0.42)
    .scale(0.1, 0.112, 0.121)
    .translate(0, 0.115, 0.002)
  const ears = [-1, 1].map((s) => paint(ellipsoid(s * 0.091, 0.075, 0.012, 0.016, 0.047, 0.04), 0x101722))
  add(head, join([paint(helmet, 0xf3f7fb), ...ears]), shell)
  add(
    head,
    new T.SphereGeometry(1, 24, 10, Math.PI + 0.5, Math.PI - 1, 1.17, 0.55)
      .scale(0.104, 0.112, 0.122)
      .translate(0, 0.115, -0.002),
    surface(air, { color: 0x05121f, rough: 0.06, wet: 1, side: T.DoubleSide }),
  )
  const crest = new T.CatmullRomCurve3([
    V(0, 0.2, -0.082),
    V(0, 0.231, -0.01),
    V(0, 0.199, 0.084),
    V(0, 0.115, 0.129),
    V(0, 0.05, 0.119),
  ])
  add(
    head,
    join([
      new T.TubeGeometry(crest, 26, 0.007, 6),
      ...[-1, 1].map((s) =>
        new T.TorusGeometry(0.03, 0.005, 5, 20).rotateY(Math.PI / 2).translate(s * 0.106, 0.075, 0.012),
      ),
    ]),
    neon,
  )

  const up = V(0, 1, 0),
    tmp = V(0, 0, 0),
    basis = new T.Matrix4()
  // Place a limb between two joints. Its +y axis runs away from the first joint.
  function span(g, a, b, forward) {
    const y = tmp.subVectors(b, a).normalize().clone()
    const z = forward.clone().addScaledVector(y, -forward.dot(y)).normalize()
    const x = V(0, 0, 0).crossVectors(y, z)
    basis.makeBasis(x, y, z)
    g.position.copy(a)
    g.quaternion.setFromRotationMatrix(basis)
  }
  function bendJoint(a, b, upper, lower, pole) {
    const d = V(0, 0, 0).subVectors(b, a)
    const length = Math.min(d.length(), (upper + lower) * 0.998)
    d.normalize()
    const along = (upper * upper - lower * lower + length * length) / (2 * length)
    const out = Math.sqrt(Math.max(0, upper * upper - along * along))
    const side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize()
    return a.clone().addScaledVector(d, along).addScaledVector(side, out)
  }

  let last = 0,
    lean = 0,
    crouch = 0,
    air0 = 0,
    spin = 0,
    pitch = 0,
    roll = 0,
    hitAt = -9
  const normal = V(0, 1, 0),
    lifted = V(0, 1, 0)
  const cyan = new T.Color(0.05, 1.15, 1.5),
    amber = new T.Color(2.4, 1.15, 0.16),
    red = new T.Color(2.6, 0.12, 0.06)
  function update(game, time, height, slope) {
    const dt = clamp(time - last, 0, 0.1)
    last = time
    const ease = (rate) => 1 - Math.exp(-dt * rate)
    const turning = game.notch * (Math.PI / 9) - game.angle
    const flying = game.airborne
    lean += (clamp(turning * 1.7 + game.angle * 0.42, -0.85, 0.85) - lean) * ease(8)
    air0 += ((flying ? 1 : 0) - air0) * ease(flying ? 9 : 14)
    const landing = game.landing === undefined ? 9 : game.elapsed - game.landing
    const squash =
      landing < 0.6
        ? Math.sin(Math.min(1, landing * 5) * Math.PI) * 0.17 * (game.force || 0) +
          Math.exp(-landing * 6) * 0.09
        : 0
    const tucked = game.inTube ? 0.16 : game.magnet > 0 ? 0.1 : 0
    crouch += (0.05 + Math.abs(lean) * 0.13 + tucked - air0 * 0.02 - crouch) * ease(7)
    // The deck follows the surface under it and levels out in the air.
    lifted.set(-slope.x * 0.8, 1, -slope.z * 0.8).normalize()
    normal.lerp(flying ? up : lifted, ease(flying ? 3 : 9)).normalize()
    const trick = flying && game.trick ? clamp((game.elapsed - game.launched) / 1.22, 0, 1) : 0
    spin = trick * trick * (3 - 2 * trick) * Math.PI * 2 * ((game.launched * 7) % 2 > 1 ? 1 : -1)
    pitch +=
      ((flying
        ? clamp(game.vy * 0.05, -0.32, 0.5)
        : game.lifted
          ? 0.36
          : 0.06 + (game.magnet > 0 ? 0.08 : 0)) -
        pitch) *
      ease(9)
    if (game.hits && game.safe > 1.85) hitAt = game.elapsed
    const shock = Math.exp(-(game.elapsed - hitAt) * 3.2) * (hitAt > 0 && game.elapsed >= hitAt ? 1 : 0)
    roll += (-lean * (flying ? 0.35 : 0.72) + Math.sin(game.elapsed * 19) * shock * 0.42 - roll) * ease(11)

    root.position.set(0, height + game.y - 0.005, 0)
    root.quaternion.setFromUnitVectors(up, normal)
    board.rotation.set(0, 0, 0)
    board.rotateY(-game.angle * 1.06 - turning * 0.3 + spin)
    board.rotateX(pitch)
    board.rotateZ(roll)

    const t = game.elapsed
    const breathe = Math.sin(t * 2.3) * 0.008
    const low = clamp(crouch + squash, 0, 0.42)
    // Regular stance: left foot forward, chest open to the right.
    const feet = [V(0.015, 0.05, -0.36), V(-0.01, 0.045, 0.42)]
    const hips = V(-0.09 + lean * 0.2, 0.72 - low - shock * 0.1 + breathe, 0.06)
    const facing = -0.93 + lean * 0.35
    const forward = V(-Math.sin(facing), 0, -Math.cos(facing))
    const right = V(-forward.z, 0, forward.x)
    torso.position.copy(hips)
    torso.rotation.set(0, 0, 0)
    torso.rotateY(facing)
    torso.rotateX(-0.5 - low * 0.95 - air0 * 0.12 + shock * 0.5)
    torso.rotateZ(-lean * 0.42 - 0.1)
    torso.updateMatrix()
    head.rotation.set(0, 0, 0)
    head.rotateX(0.46 + low * 0.8)
    head.rotateY(-facing * 0.82)
    legs.forEach((leg, i) => {
      const front = i === 0
      const hip = hips
        .clone()
        .addScaledVector(right, front ? -0.088 : 0.088)
        .add(V(0, -0.03, 0))
      const ankle = feet[i].clone().add(V(front ? 0.0 : -0.02, 0.075, 0))
      const pole = forward
        .clone()
        .multiplyScalar(0.9)
        .add(V(0.15, 0.1, front ? -0.55 : 0.5))
      const knee = bendJoint(hip, ankle, 0.44, 0.415, pole)
      span(leg.thigh, hip, knee, forward)
      span(leg.calf, knee, ankle, forward)
      leg.foot.position.copy(feet[i])
      leg.foot.rotation.set(0, front ? -0.95 : -1.32, 0)
    })
    const raise = air0 * 0.35 + Math.abs(lean) * 0.12
    arms.forEach((arm, i) => {
      const front = i === 0
      const shoulder = V(front ? -0.172 : 0.172, 0.425, 0.004).applyMatrix4(torso.matrix)
      const sway = Math.sin(t * 3.1 + i * 2.1) * 0.03
      const reach = front
        ? V(0.13 + lean * 0.2, -0.13 + raise + sway - low * 0.2, -0.46)
        : V(-0.05 - lean * 0.24, 0.02 + raise * 0.9 - sway, 0.47)
      if (game.inTube && !front) reach.set(-0.34, 0.08, 0.3)
      if (trick > 0.12 && trick < 0.86 && !front) reach.set(0.1, -0.42, 0.13)
      if (shock > 0.05) reach.y += shock * 0.4
      const wrist = shoulder.clone().add(reach.multiplyScalar(1.04))
      const elbow = bendJoint(shoulder, wrist, 0.275, 0.25, V(-0.25, -0.75, front ? 0.35 : -0.3))
      span(arm.upper, shoulder, elbow, forward)
      span(arm.fore, elbow, wrist, forward)
      span(
        arm.hand,
        wrist,
        wrist
          .clone()
          .add(wrist.clone().sub(elbow))
          .add(V(0, 0.03, 0)),
        up,
      )
    })
    const pulse = 0.82 + 0.18 * Math.sin(t * 5)
    neon.uniforms.emission.value
      .copy(game.magnet > 0 ? amber : cyan)
      .multiplyScalar((game.magnet > 0 ? 1.35 : 0.8 + sky.state.glow * 0.4) * pulse)
    if (game.safe > 0) neon.uniforms.emission.value.lerp(red, 0.5 + 0.5 * Math.sin(t * 26))

    // Water thrown by the tail and the loaded rail.
    if (dt > 0 && !flying && height > -50) {
      const speed = game.speed,
        s = Math.sin(game.angle),
        c = Math.cos(game.angle)
      const power = clamp(speed / 26, 0.4, 1.5) * (game.magnet > 0 ? 1.4 : 1)
      const carve = Math.abs(lean)
      const n = Math.min(26, (34 + carve * 260) * power * dt * 1.6)
      for (let i = Math.random(); i < n; i++) {
        const outer = -Math.sign(lean || 1)
        const back = 0.35 + Math.random() * 0.7
        const across = (Math.random() - 0.5) * 0.22 - outer * -0.2 * Math.min(1, carve * 3)
        const px = game.x - s * back + c * across,
          pz = game.distance - c * back - s * across
        const throwOut = outer * (0.8 + carve * 7.5) * (0.35 + Math.random() * 0.8)
        const rise = (1 + Math.random() * 1.7 + carve * 5.2 * Math.random()) * power
        spray.emit(
          time,
          px,
          height + 0.05,
          pz,
          c * throwOut + s * speed * 0.42,
          rise,
          -s * throwOut + c * speed * 0.42,
          0.45 + Math.random() * 0.6,
          0.025 + Math.random() * 0.05,
        )
        if (i % 4 < 1)
          spray.emit(
            time,
            px,
            height + 0.1,
            pz,
            c * throwOut * 0.8 + s * speed * 0.5,
            rise * 0.72,
            c * speed * 0.5,
            0.55 + Math.random() * 0.6,
            0.24 + carve * 0.5 + Math.random() * 0.3,
            1,
            0.5,
          )
      }
      if (game.magnet > 0)
        for (let i = 0; i < 3; i++)
          spray.emit(
            time,
            game.x + spray.rnd(0.3),
            height + 0.15 + Math.random() * 0.9,
            game.distance - 0.6,
            spray.rnd(1),
            Math.random() * 1.6,
            speed * 0.25,
            0.5,
            0.09,
            2,
            0.1,
          )
    }
    return { lean, shock, root }
  }
  return { update, root }
}
