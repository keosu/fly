import * as T from 'three'
const V = T.Vector3
const clamp = T.MathUtils.clamp
const tau = Math.PI * 2

// A loop exits slightly to the side, keeping the rails clear of the entry.
export function makeTrack(variant) {
  const knots = []
  const s = variant === 1 ? -1 : 1
  const add = (x, y, z) => knots.push(new V(x * s, y, -z))
  function loop(x, y, z, r, shift) {
    for (let j = 0; j <= 28; j++) {
      const t = j / 28,
        a = t * tau
      add(x + shift * (t - Math.sin(a) / tau), y + r * (1 - Math.cos(a)), z + r * Math.sin(a))
    }
  }
  add(0, 102, 0)
  add(0, 100, 26)
  add(7, 94, 64)
  add(18, 66, 95)
  add(15, 27, 135)
  add(8, 15, 175)
  loop(8, 14, 212, 32 + variant * 3, 18)
  add(28, 17, 248)
  add(65, 37, 297)
  add(130, 56, 329)
  add(172, 85, 400)
  add(137, 91, 451)
  add(66, 51, 483)
  add(-14, 27, 495)
  add(-89, 18, 552)
  add(-121, 37, 610)
  add(-109, 69, 678)
  add(-45, 88, 744)
  add(3, 84, 806)
  add(20, 31, 885)
  add(14, 17, 922)
  if (variant === 2) {
    loop(14, 15, 967, 30, -17)
    add(-5, 15, 1019)
    loop(-5, 15, 1073, 35, 19)
  } else {
    add(14, 16, 968)
    add(-23, 35, 1028)
    add(-16, 52, 1073)
  }
  add(11, 60, 1140)
  add(66, 82, 1200)
  add(142, 51, 1252)
  add(166, 21, 1310)
  add(131, 12, 1362)
  add(29, 39, 1425)
  add(-85, 87, 1493)
  add(-110, 96, 1555)
  add(-59, 59, 1634)
  add(-9, 17, 1688)
  add(4, 14, 1725)
  loop(4, 14, 1760, 37, 21)
  add(26, 16, 1801)
  add(68, 55, 1867)
  add(132, 84, 1939)
  add(155, 92, 2012)
  add(96, 38, 2094)
  add(22, 19, 2142)
  add(-25, 33, 2217)
  add(2, 54, 2278)
  add(61, 64, 2324)
  add(122, 37, 2390)
  add(120, 23, 2450)
  add(110, 24, 2570)
  const curve = new T.CatmullRomCurve3(knots)
  curve.arcLengthDivisions = 5500
  const count = 2800
  const points = curve.getSpacedPoints(count)
  const length = curve.getLength()
  const frames = [],
    clock = [0]
  const zAxis = new V(0, 0, 1),
    vertical = new V(0, 1, 0)
  let right = new V(1, 0, 0),
    prev = new V(0, 0, -1)
  for (let i = 0; i <= count; i++) {
    const p = points[i]
    const dir = points[Math.min(count, i + 1)]
      .clone()
      .sub(points[Math.max(0, i - 1)])
      .normalize()
    // Parallel transport keeps a continuous horizon even at vertical tangents.
    right.applyQuaternion(new T.Quaternion().setFromUnitVectors(prev, dir))
    if (dir.z < -0.35 && Math.abs(dir.y) < 0.54)
      right.lerp(dir.clone().cross(vertical).normalize(), 0.056).normalize()
    prev = dir
    const a = points[Math.max(0, i - 13)],
      b = points[Math.min(count, i + 13)]
    const bend = b.clone().add(a).addScaledVector(p, -2).dot(right)
    // Fade out lateral banking inside a loop where the bend is mostly vertical.
    const verticalLoop = clamp((dir.z + 0.52) * 1.6, 0, 1)
    let bank = clamp(-bend * 0.31, -0.84, 0.84) * (1 - verticalLoop)
    const twists =
      variant === 0 ? [690] : variant === 1 ? [350, 690, 1125, 1850, 2205] : [380, 721, 1240, 2020]
    for (const start of twists) {
      const u = clamp((-p.z - start) / 155, 0, 1)
      bank += tau * u * u * (3 - 2 * u)
    }
    const back = dir.clone().negate(),
      up = back.clone().cross(right).normalize()
    const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(right, up, back))
    q.multiply(new T.Quaternion().setFromAxisAngle(zAxis, bank))
    const speed = Math.sqrt(15 ** 2 + 2 * 9.81 * Math.max(0, 104 - p.y))
    frames.push({ p, q, speed })
    if (i) clock[i] = clock[i - 1] + length / count / speed
  }
  // Suppress short camera jolts between knots without changing the track path.
  const orientations = frames.map((f) => f.q)
  frames.forEach((f, i) => {
    let q = orientations[Math.max(0, i - 3)].clone()
    for (let j = 1; j <= 6; j++) q.slerp(orientations[clamp(i - 3 + j, 0, count)], 1 / (j + 1))
    f.q = q
  })
  const duration = clock[count]
  function sample(progress) {
    const target = clamp(progress, 0, 1) * duration
    let lo = 0,
      hi = count
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1
      if (clock[m] <= target) lo = m
      else hi = m
    }
    const blend = (target - clock[lo]) / (clock[hi] - clock[lo])
    const a = frames[lo],
      b = frames[hi]
    return {
      p: a.p.clone().lerp(b.p, blend),
      q: a.q.clone().slerp(b.q, blend),
      speed: (T.MathUtils.lerp(a.speed, b.speed, blend) * duration) / 90,
      distance: (length * (lo + blend)) / count,
    }
  }
  return { frames, sample, length }
}
