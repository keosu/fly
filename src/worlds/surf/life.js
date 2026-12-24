import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { loadPack, pool } from './props.js'
import { surface } from './sky.js'
import { stampKind } from './water.js'
import { surfPosition, whaleTiming } from '../../rules/surf.js'

const V = T.Vector3
const { smoothstep: smooth, clamp } = T.MathUtils
const noise = (n) => {
  const s = Math.sin(n * 91.7 + 3.1) * 43758.5453
  return s - Math.floor(s)
}
// Models face +z with a body length near two. info.x is the beat, info.y the static
// arch of the back, info.z scales the stroke.
const cetacean = `
  float tail=smoothstep(.45,-1.,p.z);
  float stroke=sin(info.x+p.z*2.1)*tail*tail*.17*info.z;
  float arch=info.y*p.z*p.z;
  float lean=cos(info.x+p.z*2.1)*tail*.32*info.z+2.*info.y*p.z;
  p.y+=stroke-arch;
  n=normalize(n-vec3(0.,0.,n.y*(lean-4.*info.y*p.z)));`
const fish = `
  float tail=smoothstep(.5,-1.,p.z);
  float stroke=sin(info.x+p.z*3.)*tail*tail*.2*info.z;
  p.x+=stroke;
  n=normalize(n-vec3(0.,0.,n.x*cos(info.x+p.z*3.)*tail*.5*info.z));`
const manta = `
  float wing=abs(p.x);
  float beat=sin(info.x-wing*1.5)*info.z;
  float slope=(beat*.95)*wing*sign(p.x);
  p.y+=beat*.52*wing*wing-info.y*p.z*p.z;
  n=normalize(n-vec3(n.y*slope,0.,0.));`
const flippers = `
  float limb=smoothstep(.42,1.,abs(p.x));
  p.y+=sin(info.x)*limb*.34*info.z;p.z+=cos(info.x)*limb*.14*info.z;`
const glider = `
  p.y+=abs(p.x)*(.12+.05*sin(info.x*3.));`

// A seabird with an arm and a hand section per wing. info: beat, amplitude, glide, fold.
const flap = `
  attribute float wing;
  vec2 fold(float s,float up,float hand){
    float inner=min(s,.46),outer=max(0.,s-.46);
    return vec2(cos(up)*inner+cos(up+hand)*outer,sin(up)*inner+sin(up+hand)*outer);
  }`
const flapBend = `
  float s=abs(p.x)*wing;
  if(wing>.5){
    float up=sin(info.x)*info.y+.16+info.z*.12;
    float hand=sin(info.x-1.15)*info.y*.85-.2-info.z*.1;
    float reach=max(0.,s-.05);
    vec2 q=fold(reach,up,hand);
    float side=sign(p.x);
    float a=reach<.46?up:up+hand;
    p.x=side*(.05+q.x);
    p.y+=q.y;
    p.z+=max(0.,-cos(info.x))*info.y*.1*s;
    n=vec3(n.x*cos(a)-side*n.y*sin(a),side*n.x*sin(a)+n.y*cos(a),n.z);
  }else p.y-=sin(info.x)*info.y*.05;`
function bird({ back, pale, tip, bill, long = 1, billLength = 0.12, chord = 1 }) {
  const color = (g, fn) => {
    const p = g.attributes.position
    const a = new Float32Array(p.count * 3),
      c = new T.Color()
    for (let i = 0; i < p.count; i++) c.set(fn(p.getX(i), p.getY(i), p.getZ(i))).toArray(a, i * 3)
    g.setAttribute('color', new T.BufferAttribute(a, 3))
    return g
  }
  const flat = (g, w) => {
    const out = g.index ? g.toNonIndexed() : g
    out.setAttribute(
      'wing',
      new T.BufferAttribute(new Float32Array(out.attributes.position.count).fill(w), 1),
    )
    return out
  }
  const profile = [
    [-0.36, 0.004],
    [-0.27, 0.03],
    [-0.12, 0.068],
    [0.03, 0.087],
    [0.15, 0.074],
    [0.24, 0.052],
    [0.3, 0.05],
    [0.355, 0.042],
    [0.39, 0.012],
    [0.4, 0.001],
  ].map(([z, r]) => new T.Vector2(r, z))
  const body = new T.LatheGeometry(new T.SplineCurve(profile).getPoints(30), 14).rotateX(Math.PI / 2)
  body.scale(1, 0.92, 1)
  color(body, (x, y, z) => (z > 0.2 ? pale : y > 0.028 ? back : pale))
  const beak = new T.ConeGeometry(0.016, billLength, 7)
    .rotateX(Math.PI / 2)
    .translate(0, -0.006, 0.385 + billLength / 2)
  color(beak, () => bill)
  const eyes = [-1, 1].map((s) =>
    color(new T.SphereGeometry(0.008, 6, 5).translate(s * 0.038, 0.014, 0.337), () => 0x05070a),
  )
  const tail = new T.PlaneGeometry(0.17, 0.16, 6, 3).rotateX(-Math.PI / 2)
  {
    const p = tail.attributes.position
    for (let i = 0; i < p.count; i++) {
      const k = 0.5 - p.getZ(i) / 0.16
      p.setXYZ(
        i,
        p.getX(i) * (0.35 + (1 - k) * 1.1),
        0.012 - Math.abs(p.getX(i)) * 0.14,
        -0.36 + p.getZ(i) - 0.02,
      )
    }
  }
  color(tail, () => pale)
  const wings = [-1, 1].map((side) => {
    const nx = 26,
      nz = 7
    const g = new T.PlaneGeometry(1, 1, nx, nz)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5,
        v = 0.5 - p.getY(i)
      // Leading edge sweeps forward to the wrist, then back to a pointed hand.
      const lead =
        0.1 + 0.115 * Math.sin(Math.min(1, u / 0.46) * Math.PI * 0.5) - 0.44 * Math.max(0, u - 0.44) ** 1.45
      const width = chord * (0.215 * (1 - 0.18 * u) * (1 - smooth(u, 0.52, 1.04) * 0.96) + 0.004)
      const feather = v > 0.72 ? Math.abs(((u * 17) % 1) - 0.5) * 0.04 * smooth(u, 0.12, 0.6) : 0
      const camber = 0.055 * Math.sin(Math.PI * Math.min(1, v * 1.15)) * (1 - 0.65 * u)
      p.setXYZ(i, side * u * long, camber + 0.02, lead - v * width - feather)
    }
    if (side < 0) {
      const id = g.index.array
      for (let i = 0; i < id.length; i += 3) [id[i], id[i + 1]] = [id[i + 1], id[i]]
    }
    g.computeVertexNormals()
    return color(g, (x, y, z) => {
      const u = Math.abs(x) / long
      return u > 0.8 ? tip : z < -0.075 + 0.06 * u ? pale : back
    })
  })
  const strip = (g) => {
    g.deleteAttribute('uv')
    return g
  }
  const merged = mergeGeometries([
    ...[body, beak, tail, ...eyes].map((g) => strip(flat(g, 0))),
    ...wings.map((g) => strip(flat(g, 1))),
  ])
  merged.setAttribute('uv', new T.BufferAttribute(new Float32Array(merged.attributes.position.count * 2), 2))
  return merged
}

export async function createLife(scene, sky, sea, spray, { small }) {
  const air = sky.uniforms
  const pack = await loadPack('surf-life')
  const kinds = {}
  const swimmer = (name, bend, options, max) => {
    const { geometry, map, normalMap } = pack[name]
    kinds[name] = pool(
      scene,
      geometry,
      surface(air, { map, normalMap, bend, rough: 0.2, wet: 1, ...options }),
      max,
    )
  }
  swimmer('Dolphin', cetacean, { color: 0xe8f1fa, rimGlow: 1.3 }, 14)
  swimmer('Whale', cetacean, { color: 0xdfe9f2, rough: 0.24, normalScale: 1.7, rimGlow: 1.5 }, 3)
  swimmer('Orca', cetacean, { rough: 0.17, rimGlow: 1 }, 8)
  swimmer('Shark', fish, { rough: 0.24, rimGlow: 1.1 }, 24)
  swimmer('Manta', manta, { color: 0xffffff, rimGlow: 3 }, 8)
  swimmer('FlyingFish', glider, { rough: 0.16, through: 0.7, side: T.DoubleSide, rimGlow: 1.4 }, 40)
  swimmer('Turtle', flippers, { rough: 0.26, rimGlow: 0.8 }, 24)
  const flock = (name, look, max) => {
    kinds[name] = pool(
      scene,
      bird(look),
      surface(air, {
        vertexColors: true,
        vertex: flap,
        bend: flapBend,
        side: T.DoubleSide,
        rough: 0.75,
        wet: 0.12,
        through: 0.28,
      }),
      max,
    )
  }
  flock('Gull', { back: 0x8f9aa5, pale: 0xf7f8f6, tip: 0x15181c, bill: 0xf0a01e }, 34)
  flock(
    'Pelican',
    { back: 0x6e5c4c, pale: 0x8d7a66, tip: 0x241d1a, bill: 0xc99a55, billLength: 0.3, chord: 1.32 },
    14,
  )
  flock('Petrel', { back: 0x24272c, pale: 0x3c4046, tip: 0x101114, bill: 0x1b1b1d, chord: 0.86 }, 22)

  const o = new T.Object3D(),
    forward = new V(),
    side = new V(),
    top = new V(),
    basis = new T.Matrix4(),
    roller = new T.Quaternion()
  const crossed = new Map()
  // Orient +z along a velocity and roll around it.
  function heading(x, y, z, roll = 0) {
    forward.set(x, y, z).normalize()
    side.set(forward.z, 0, -forward.x)
    if (side.lengthSq() < 1e-5) side.set(1, 0, 0)
    side.normalize()
    top.crossVectors(forward, side)
    basis.makeBasis(side, top, forward)
    o.quaternion.setFromRotationMatrix(basis)
    if (roll) o.quaternion.multiply(roller.setFromAxisAngle(top.set(0, 0, 1), roll))
  }
  const push = (kind, scale, ...info) => {
    o.scale.setScalar(scale)
    o.updateMatrix()
    kinds[kind].push(o.matrix, ...info)
  }
  // Splash once whenever a tracked body crosses the surface.
  function crossing(key, above, time, x, at, power, vx, vz) {
    const before = crossed.get(key)
    crossed.set(key, above)
    if (before === undefined || before === above) return
    spray.splash(time, x, sea.swell.height(x, at) + 0.05, at, above ? power * 0.75 : power * 1.15, vx, vz)
    rings.push({ x, at, born: time, power: above ? power * 0.8 : power * 1.25, seed: Math.random() })
  }
  let rings = []

  const pods = {
    dolphins: {
      kind: 'Dolphin',
      count: small ? 6 : 9,
      scale: 1.36,
      high: 3.5,
      long: 7.6,
      period: 2.35,
      air: 0.62,
      across: 7.4,
      ahead: 0.72,
      reach: 1.4,
      stroke: 5.2,
      power: 1.05,
    },
    orcas: {
      kind: 'Orca',
      count: small ? 3 : 5,
      scale: 3.3,
      high: 4.6,
      long: 12,
      period: 3.5,
      air: 0.54,
      across: 7,
      ahead: 0.72,
      reach: 5.5,
      stroke: 3.1,
      power: 2.6,
    },
    mantas: {
      kind: 'Manta',
      count: small ? 4 : 6,
      scale: 2.5,
      high: 4,
      long: 6,
      period: 3.1,
      air: 0.55,
      across: 5.6,
      ahead: 0.76,
      reach: 4,
      stroke: 4.2,
      power: 1.9,
    },
  }
  function pod(event, game, time) {
    const c = pods[event.type]
    const t = game.elapsed - event.begin
    if (t > 11) return
    for (let i = 0; i < c.count; i++) {
      const s = noise(event.seed * 31 + i * 1.7),
        q = noise(event.seed * 17 + i * 3.3)
      // The lead animal is at the top of its arc when the rider passes below.
      const meet = 3.1 + (i ? (i % 3) * 0.42 + s * 0.5 : 0)
      const local = t - meet + (c.period * c.air) / 2
      const cycle = Math.floor(local / c.period),
        phase = local - cycle * c.period
      const span = c.period * c.air
      const vx = event.side * c.across * (0.85 + q * 0.3),
        vz = 20 * c.ahead * (0.95 + s * 0.08)
      let x = event.x + vx * (t - meet) + (i ? (q - 0.5) * 11 : 0)
      const at = event.at + vz * (t - meet) + (i ? 3 + i * c.reach * 0.75 + s * 4 : 1.5)
      const ahead = at - game.distance
      if (ahead < -26 || ahead > 190) continue
      const h = sea.swell.height(x, at)
      const flying = phase < span
      const k = phase / span
      const high = c.high * (0.82 + s * 0.36)
      let y, vy
      if (flying) {
        y = 4 * high * k * (1 - k) - 0.35 * c.scale * (1 - Math.sin(Math.PI * k))
        vy = (4 * high * (1 - 2 * k)) / span
      } else {
        const d = (phase - span) / (c.period - span)
        y = -c.scale * (0.35 + 0.85 * Math.sin(Math.PI * d))
        vy = -Math.cos(Math.PI * d) * high * 1.6
      }
      // Animals never swim through the rider. High leaps may still pass overhead.
      const beside = x - game.x,
        room = 0.8 + c.scale * 0.85
      if (y < 1.7 + c.scale * 0.4 + game.y && Math.abs(beside) < room) {
        const close = 1 - smooth(Math.abs(ahead), c.scale * 1.1, c.scale * 2.4 + 2)
        x += (beside < 0 ? -1 : 1) * (room - Math.abs(beside)) * close
      }
      const speed = Math.hypot(vx, vz * 0.62)
      o.position.set(x - game.x, h + y, -ahead)
      const twist =
        event.type === 'mantas' && flying
          ? (i % 2 ? 1 : -1) * k * 5
          : event.type === 'orcas' && flying
            ? smooth(k, 0.3, 1) * 1.1 * (i % 2 ? 1 : -1)
            : (s - 0.5) * 0.5
      heading(vx, vy * (event.type === 'dolphins' ? 0.95 : 0.8), -speed, twist)
      const arch = flying ? 0.02 + 0.16 * Math.sin(Math.PI * k) : -0.04
      push(c.kind, c.scale, time * c.stroke + i * 2, arch, flying ? 0.55 : 1)
      crossing(event.at + ':' + i, y > 0, time, x, at, c.power * (0.8 + s * 0.3), vx, vz)
      if (flying && Math.random() < 0.55) {
        // Water keeps streaming off the tail.
        spray.emit(
          time,
          x - vx * 0.06 + spray.rnd(0.3),
          h + y + spray.rnd(0.2),
          at - 0.9 * c.scale * 0.6,
          vx * 0.6,
          vy * 0.45,
          vz * 0.6,
          0.7,
          0.05 + Math.random() * 0.05,
        )
      }
      if (sky.state.glow > 0.2 && !flying && y > -2.4)
        sea.fx.add(stampKind.splash, x, at, 2.2 * c.scale ** 0.6, 0.7, 0.3, s)
    }
  }
  // A humpback clears the surface, rolls on its side and falls across the course.
  function breach(item, game, time) {
    const t = game.elapsed - item.begin
    if (t < 0 || t > 8) return
    const { rise, land } = whaleTiming
    const k = (t - rise) / (land - rise)
    const h = sea.swell.height(item.x, item.at)
    const body = 6.9
    if (t < land + 0.1) {
      const warn = smooth(t, 0, rise) * (1 - smooth(t, land - 0.25, land))
      sea.fx.add(stampKind.alert, item.x, item.at, item.r * 1.35, warn, smooth(t, 0, land), 0.4)
      sea.fx.add(
        stampKind.shadow,
        item.x - item.side * 8.5 * (1 - Math.max(0, k)),
        item.at + 2,
        8,
        smooth(t, 0, 1),
        0,
        0,
      )
    }
    const x0 = item.x - item.side * 11
    let x, y, pitch, roll
    if (k < 0) {
      const d = smooth(t, 0.1, rise)
      x = x0 - item.side * (1 - d) * 2.4
      y = -9.5 + d * 3.4
      pitch = 1.22
      roll = 0
    } else if (k <= 1) {
      const u = k
      x = x0 + item.side * u ** 1.15 * 10.5
      y = -6.1 + 14.6 * Math.sin(Math.PI * Math.min(1, u * 0.93 + 0.05)) ** 0.85 - 1.2 * u
      pitch = 1.22 - 1.42 * smooth(u, 0.32, 1.05)
      roll = item.side * 2.2 * smooth(u, 0.18, 0.95)
    } else {
      const d = t - land
      x = item.x - item.side * 0.5 + item.side * d * 1.5
      y = -1.3 - d * d * 1.6 - d * 1.9
      pitch = -0.2 - d * 0.16
      roll = item.side * 2.2
    }
    if (y > -14) {
      o.position.set(x - game.x, h * 0.6 + y, -(item.at + 1.5 - game.distance))
      heading(item.side * Math.cos(pitch), Math.sin(pitch), -0.22 * Math.cos(pitch), roll)
      push('Whale', body, time * 1.9, k > 0 && k < 1 ? 0.05 + 0.08 * k : 0.02, 0.5)
    }
    const key = 'whale' + item.at
    const stage = t < rise + 0.12 ? 0 : t < land - 0.05 ? 1 : 2
    if (crossed.get(key) !== stage) {
      crossed.set(key, stage)
      if (stage) {
        const cx = stage === 1 ? x0 : item.x
        for (let i = 0; i < (stage === 1 ? 4 : 11); i++) {
          const dx = (noise(i * 3 + t) - 0.5) * (stage === 1 ? 4 : 12),
            dz = (noise(i * 5 + t) - 0.5) * (stage === 1 ? 4 : 6)
          spray.splash(time, cx + dx, h + 0.2, item.at + 1.5 + dz, stage === 1 ? 2.6 : 4.6)
        }
        rings.push({ x: cx, at: item.at + 1.5, born: time, power: stage === 1 ? 4.5 : 8.5, seed: 0.3 })
      }
    }
    if (k > 0.02 && k < 1)
      for (let i = 0; i < (small ? 2 : 7); i++) {
        const along = (Math.random() - 0.6) * body * 1.5
        spray.emit(
          time,
          x + item.side * Math.cos(pitch) * along,
          Math.max(h, y + Math.sin(pitch) * along),
          item.at + 1.5 + spray.rnd(1.6),
          item.side * 2 + spray.rnd(1),
          spray.rnd(1.5),
          spray.rnd(1.2),
          0.9 + Math.random() * 0.6,
          0.07 + Math.random() * 0.12,
        )
        if (i < 3)
          spray.emit(
            time,
            x + item.side * Math.cos(pitch) * along,
            Math.max(h, y + Math.sin(pitch) * along),
            item.at + 1.5,
            item.side * 2,
            -0.6,
            spray.rnd(1),
            1,
            0.8 + Math.random() * 0.8,
            1,
            0.7,
          )
      }
  }
  function flyingFish(event, game, time) {
    const t = game.elapsed - event.begin
    if (t > 8) return
    for (let i = 0; i < (small ? 16 : 32); i++) {
      const s = noise(event.seed * 13 + i),
        q = noise(event.seed * 7 + i * 2.7)
      const start = 0.4 + s * 2.2
      const k = (t - start) / (2.5 + q)
      const key = event.at + 'f' + i
      if (k < 0 || k > 1) {
        if (k > 1 && crossed.get(key)) {
          crossed.set(key, false)
          rings.push({ x: event.x + event.side * 14, at: event.at, born: -9, power: 0.1, seed: 0 })
        }
        continue
      }
      const flight = t - start
      const x = event.x - event.side * (17 - flight * (8 + s * 3)) + (q - 0.5) * 9
      const at = event.at - 26 + flight * (17 + q * 4) + (s - 0.5) * 30
      const ahead = at - game.distance
      if (ahead < -12 || ahead > 140) continue
      const h = sea.swell.height(x, at)
      const y = 0.25 + (1.2 + q * 1.3) * Math.sin(Math.PI * Math.min(1, k * 1.06)) ** 0.7
      o.position.set(x - game.x, h + y, -ahead)
      heading(event.side * 8, Math.cos(Math.PI * k) * 2.6, -14, Math.sin(time * 7 + i) * 0.2)
      push('FlyingFish', 0.34 + q * 0.12, time * 9 + i, 0, 1)
      if (crossed.get(key) === undefined) {
        crossed.set(key, true)
        spray.splash(time, x, h, at, 0.35, 0, 6)
      }
      if (k < 0.12) sea.fx.add(stampKind.splash, x, at, 0.8, 0.8, 0.4, s)
    }
  }
  function birds(game, time, weights) {
    // Gulls and petrels wheel in front of the rider for as long as their sky lasts.
    const wheel = (kind, count, weight, size, height, speed) => {
      if (weight < 0.03) return
      for (let i = 0; i < count; i++) {
        const s = noise(i * 1.3 + size),
          q = noise(i * 2.9 + size),
          r = noise(i * 5.3 + size)
        const radius = 9 + s * 24
        const a = time * (0.24 + q * 0.2) * (i % 2 ? 1 : -1) * speed + i * 2.4
        const cx = Math.sin(time * 0.11 + i) * 16 + (q - 0.5) * 52,
          cz = 34 + r * 66 + Math.sin(time * 0.17 + i * 2) * 12
        const x = cx + Math.cos(a) * radius,
          z = -(cz + Math.sin(a) * radius * 0.7)
        const y =
          height * (0.55 + s * 0.75) +
          Math.sin(time * 0.5 + i * 1.7) * 1.7 +
          (1 - Math.min(1, weight * 3)) * 26
        const dir = (i % 2 ? 1 : -1) * speed
        o.position.set(x, y, z)
        heading(
          -Math.sin(a) * dir * radius,
          Math.cos(time * 0.5 + i * 1.7) * 1.4,
          -Math.cos(a) * dir * radius * 0.7 - 7,
          dir * -0.42,
        )
        // Bursts of wing beats alternate with long glides.
        const work = smooth(Math.sin(time * 0.62 + i * 2.1), -0.35, 0.35)
        push(kind, size * (0.9 + q * 0.25), time * (7.6 + s * 1.6) + i * 1.9, 0.08 + 0.62 * work, 1 - work)
      }
    }
    wheel('Gull', small ? 13 : 24, weights[0] + weights[1] * 0.7, 1.06, 9, 1)
    wheel('Petrel', small ? 8 : 15, weights[2], 0.92, 8, 1.5)
    for (const event of game.events) {
      if (event.type !== 'pelicans') continue
      const t = game.elapsed - event.begin
      for (let i = 0; i < (small ? 7 : 11); i++) {
        const row = Math.ceil(i / 2),
          arm = i % 2 ? 1 : -1
        const at = event.at + 26 + (t - 3.1) * 14.5 - row * 2.7
        const x = event.x + event.side * (-13 + t * 2.7) + arm * row * 2.3
        const ahead = at - game.distance
        if (ahead < -18 || ahead > 170) continue
        const h = sea.swell.height(x, at)
        o.position.set(x - game.x, h + 1.5 + Math.sin(time * 0.8 + i) * 0.3 + row * 0.14, -ahead)
        heading(event.side * 2.7, 0.1, -14.5, event.side * -0.1)
        const work = smooth(Math.sin(t * 1.25 - row * 0.42), -0.1, 0.5)
        push('Pelican', 1.72, time * 4.4 - row * 0.55, 0.06 + 0.52 * work, 1 - work)
      }
    }
  }
  let previous = 0
  return {
    kinds,
    update(game, time) {
      if (time < previous) {
        crossed.clear()
        rings = []
      }
      previous = time
      if (crossed.size > 900) crossed.clear()
      for (const k of Object.values(kinds)) k.begin()
      for (const e of game.events) {
        if (pods[e.type]) pod(e, game, time)
        else if (e.type === 'fish') flyingFish(e, game, time)
      }
      for (const item of game.items) {
        const ahead = item.at - game.distance
        if (item.type === 'whale') breach(item, game, time)
        if (ahead > 135) continue
        if (item.type === 'shark') {
          const p = surfPosition(item, game.elapsed)
          const vx = Math.cos(game.elapsed * 0.62 + item.phase) * 4
          const h = sea.swell.height(p.x, item.at)
          const lift = 0.5 + 0.5 * Math.sin(time * 0.9 + item.phase * 3)
          o.position.set(p.x - game.x, h - 0.72 + lift * 0.42, -ahead)
          heading(
            vx,
            0.25 * Math.cos(time * 0.9 + item.phase * 3),
            -1.6 - Math.max(0, 2.4 - Math.abs(vx)) * 0.6,
            -vx * 0.04,
          )
          push('Shark', 2.05, time * 6 + item.phase, 0, 1)
          if (ahead < 88) {
            const dir = Math.sign(vx) || 1
            for (let i = 0; i < 4; i++)
              sea.fx.add(
                stampKind.splash,
                p.x - dir * i * 0.85,
                item.at - i * 0.32,
                0.75 + i * 0.32,
                0.95 - i * 0.2,
                0.16 + i * 0.17,
                noise(i + item.phase),
              )
            sea.fx.add(stampKind.shadow, p.x, item.at, 3, 0.7)
          }
        } else if (item.type === 'turtle') {
          const h = sea.swell.height(item.x, item.at)
          o.position.set(item.x - game.x, h - 0.1 + Math.sin(time * 1.1 + item.phase) * 0.08, -ahead)
          heading(Math.cos(item.phase), 0.14, Math.sin(item.phase))
          push('Turtle', 1.12, time * 2.3 + item.phase, 0, 1)
          if (ahead < 88) {
            sea.fx.add(stampKind.ring, item.x, item.at, 1.9, 0.38, 0, noise(item.phase))
            sea.fx.add(stampKind.shadow, item.x, item.at, 2.2, 0.8)
          }
        }
      }
      birds(game, time, sky.state.weights)
      rings = rings.filter((r) => time - r.born < 2.4)
      for (const r of rings)
        sea.fx.add(
          stampKind.splash,
          r.x,
          r.at,
          1.6 + r.power * 1.9,
          1,
          clamp((time - r.born) / 2.4, 0, 1),
          r.seed,
        )
      for (const k of Object.values(kinds)) k.end()
    },
  }
}
