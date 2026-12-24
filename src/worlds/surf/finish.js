import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { group } from '../../engine/mesh.js'
import { surface } from './sky.js'

// Rain streaks fill a box around the lens and lean with the rider's speed.
export function createRain(scene, sky, { small }) {
  const count = small ? 1100 : 3400
  const seeds = new Float32Array(count * 6),
    ends = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    const p = [Math.random(), Math.random(), Math.random()]
    seeds.set([...p, ...p], i * 6)
    ends[i * 2 + 1] = 1
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(seeds, 3))
  geometry.setAttribute('end', new T.BufferAttribute(ends, 1))
  const uniforms = {
    clock: { value: 0 },
    power: { value: 0 },
    fall: { value: new T.Vector3() },
    travel: { value: new T.Vector3() },
    zenith: sky.uniforms.zenith,
  }
  const lines = new T.LineSegments(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute float end;uniform float clock,power;uniform vec3 fall,travel;varying float a;
      void main(){
        const float span=24.;
        vec3 p=position*span+vec3(0.,-13.*clock,0.)+travel;
        p=(fract((p-cameraPosition)/span+.5)-.5)*span;
        float d=length(p);
        a=power*(1.-smoothstep(6.,12.,d))*smoothstep(.5,2.,d)*mix(.62,.0,end);
        p+=cameraPosition-fall*end*.028;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
      fragmentShader: 'varying float a;uniform vec3 zenith;void main(){gl_FragColor=vec4(zenith*2.3+.05,a);}',
    }),
  )
  lines.frustumCulled = false
  lines.renderOrder = 12
  lines.userData.unmirrored = true
  scene.add(lines)
  return (game, time) => {
    const power = sky.state.rain * (game.inTube ? 0.12 : 1)
    lines.visible = power > 0.02
    uniforms.power.value = power
    uniforms.clock.value = time % 400
    uniforms.travel.value.set(-(game.x % 24), 0, game.distance % 24)
    uniforms.fall.value.set(2.2 - Math.sin(game.angle) * game.speed * 0.4, -13, game.speed * 0.75)
  }
}

// A lighthouse on its reef marks the end of the challenge, behind a gate of light.
export function createFinish(scene, sky, rocks, glows) {
  const air = sky.uniforms
  const root = group(scene)
  const rock = new T.InstancedMesh(rocks.kinds.ReefA.mesh.geometry.clone(), rocks.rockMaterial.reef, 7)
  {
    const o = new T.Object3D()
    const data = new Float32Array(28)
    ;[
      [0, 0, 11, 7.5, 0],
      [9, 3, 7, 5, 2],
      [-9, 2, 8, 5.4, 4],
      [2, 9, 8, 4.4, 1],
      [-5, -7, 7, 4, 3],
      [8, -7, 6, 3.6, 5],
      [16, 1, 4, 2.6, 2.6],
    ].forEach(([x, z, w, h, yaw], i) => {
      o.position.set(x, -0.6, z)
      o.rotation.y = yaw
      o.scale.set(w, h, w)
      o.updateMatrix()
      rock.setMatrixAt(i, o.matrix)
      data.set([0.6, i * 0.13, i * 0.29, 0.4], i * 4)
    })
    rock.geometry.setAttribute('data', new T.InstancedBufferAttribute(data, 4))
    rock.frustumCulled = false
  }
  root.add(rock)
  const paint = (g, fn) => {
    const plain = g.index ? g.toNonIndexed() : g
    const p = plain.attributes.position
    const a = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i += 3) {
      const c = new T.Color(fn((p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3))
      for (let j = 0; j < 3; j++) c.toArray(a, (i + j) * 3)
    }
    plain.setAttribute('color', new T.BufferAttribute(a, 3))
    return plain
  }
  const profile = [
    [3.5, 0],
    [3.35, 0.8],
    [2.75, 1.2],
    [2.3, 8],
    [1.95, 15],
    [1.75, 21],
    [2.5, 21.4],
    [2.6, 21.9],
    [1.35, 22],
  ].map((p) => new T.Vector2(...p))
  const dense = []
  profile.forEach((p, i) => {
    if (i)
      for (let k = 1; k <= (i > 2 && i < 6 ? 12 : 1); k++)
        dense.push(profile[i - 1].clone().lerp(p, k / (i > 2 && i < 6 ? 12 : 1)))
    else dense.push(p)
  })
  const parts = [
    paint(new T.LatheGeometry(dense, 40), (y) =>
      y > 21 ? 0x20242b : Math.floor((y - 1.2) / 4) % 2 ? 0xb8261c : 0xe9e6dd,
    ),
    paint(new T.CylinderGeometry(1.5, 1.5, 0.3, 24).translate(0, 22.2, 0), () => 0x20242b),
    paint(
      new T.SphereGeometry(1.6, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 25.1, 0),
      () => 0xa1241b,
    ),
    paint(new T.CylinderGeometry(0.05, 0.05, 1.6, 6).translate(0, 27.3, 0), () => 0x20242b),
    paint(new T.TorusGeometry(2.5, 0.05, 6, 40).rotateX(Math.PI / 2).translate(0, 22.9, 0), () => 0x20242b),
  ]
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    parts.push(
      paint(
        new T.CylinderGeometry(0.035, 0.035, 1, 5).translate(Math.cos(a) * 2.5, 22.4, Math.sin(a) * 2.5),
        () => 0x20242b,
      ),
    )
    if (i % 2)
      parts.push(
        paint(
          new T.CylinderGeometry(0.06, 0.06, 2.8, 5).translate(Math.cos(a) * 1.42, 23.7, Math.sin(a) * 1.42),
          () => 0x20242b,
        ),
      )
  }
  const tower = new T.Mesh(
    mergeGeometries(parts),
    surface(air, { vertexColors: true, side: T.DoubleSide, rough: 0.5, wet: 0.45, rimGlow: 0.4 }),
  )
  tower.position.y = 6
  root.add(tower)
  const lamp = new T.Mesh(
    new T.CylinderGeometry(0.75, 0.75, 1.9, 18),
    surface(air, { color: 0x000000, emissive: new T.Color(9, 6.4, 3) }),
  )
  lamp.position.y = 29.6
  root.add(lamp)
  const beams = group(root, 0, 29.6, 0)
  beams.userData.unmirrored = true
  const shine = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: { power: { value: 1 } },
    vertexShader:
      'varying vec3 n,p;varying float k;void main(){k=uv.y;vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `varying vec3 n,p;varying float k;uniform float power;
    void main(){float f=pow(clamp(abs(dot(normalize(n),normalize(cameraPosition-p))),0.,1.),2.6);gl_FragColor=vec4(vec3(1.,.82,.52)*f*pow(clamp(k,0.,1.),2.4)*power,1.);}`,
  })
  for (const s of [0, Math.PI]) {
    const cone = new T.Mesh(new T.CylinderGeometry(0.7, 11, 150, 28, 1, true).translate(0, -75, 0), shine)
    cone.rotation.set(Math.PI / 2 - 0.02, 0, 0)
    const arm = group(beams)
    arm.rotation.y = s
    arm.add(cone)
  }
  const gate = group(scene)
  const neon = surface(air, { color: 0x001018, emissive: new T.Color(0.12, 1.9, 2.4) }),
    warm = surface(air, { color: 0x100800, emissive: new T.Color(2.8, 1.25, 0.2) })
  gate.add(new T.Mesh(new T.TorusGeometry(8.6, 0.11, 8, 90, Math.PI), neon))
  gate.add(new T.Mesh(new T.TorusGeometry(9.15, 0.05, 6, 90, Math.PI), warm))
  const ticks = []
  for (let i = 1; i < 24; i++) {
    const a = (i / 24) * Math.PI
    ticks.push(new T.BoxGeometry(0.07, 0.42, 0.07).translate(0, 9.7, 0).rotateZ(a - Math.PI / 2))
  }
  gate.add(new T.Mesh(mergeGeometries(ticks), neon))
  let x = 0
  return (game, time) => {
    const ahead = game.length - game.distance
    root.visible = gate.visible = ahead < 330
    if (!root.visible) return
    // Line the gate up with the rider until the last few seconds.
    if (ahead > 210) x = game.x
    else if (ahead > 48) x += T.MathUtils.clamp(game.aim(game.length) - x, -1, 1) * 0.16
    const rise = 1 - T.MathUtils.smoothstep(ahead, 270, 325)
    gate.position.set(x - game.x, -9 * (1 - rise) - 0.2, -ahead)
    root.position.set(x - game.x + 25, -34 * (1 - rise), -ahead - 34)
    beams.rotation.y = time * 0.85
    shine.uniforms.power.value = 0.34 + sky.state.glow * 0.35
    glows.add(root.position.x, root.position.y + 29.6, root.position.z, 4.2, 2.9, 1.3, 13)
    return x
  }
}
