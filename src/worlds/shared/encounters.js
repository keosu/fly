import * as T from 'three'
import { group, put, finish, batch } from '../../engine/mesh.js'

// A single world-space particle volume wraps around the camera. Particles
// move independently of the vehicle, even in a bank or a vertical loop.
export function weather(scene, id) {
  const snow = id === 'alps' || id === 'aurora'
  const sparks = id === 'ember'
  const meteor = ['nova', 'saturn', 'station'].includes(id)
  if (!snow && !sparks && !meteor) return
  const count = meteor ? 38 : snow ? 2600 : 920
  const positions = new Float32Array(count * 3)
  for (let i = 0; i < positions.length; i++) positions[i] = Math.random()
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  const uniforms = {
    tint: { value: new T.Color(sparks ? 0xffac54 : meteor ? 0x9fdcff : 0xeefbff) },
    clock: { value: 0 },
    strength: { value: 0 },
  }
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    defines: { [meteor ? 'METEOR' : sparks ? 'EMBER' : 'SNOW']: 1 },
    vertexShader: `
    uniform float clock,strength;
    varying float alpha;
    void main(){
      float speed=.65+.7*position.z;
      vec3 p=position;
      float span=58.;
      #ifdef METEOR
        span=540.;
        p+=vec3(-.24,-.094,.003)*clock*speed;
      #else
        p.x+=.017*clock+.034*sin(position.z*81.+clock*.81);
        #ifdef EMBER
          p.y+=clock*.073*speed;
        #else
          p.y-=clock*.042*speed;
        #endif
      #endif
      vec3 offset=(fract(p-cameraPosition/span+.5)-.5)*span;
      vec4 mv=viewMatrix*vec4(cameraPosition+offset,1.);
      gl_Position=projectionMatrix*mv;
      float d=length(offset)/span;
      alpha=strength*smoothstep(.04,.15,d)*(1.-smoothstep(.39,.5,d));
      gl_PointSize=clamp(48.*speed/max(-mv.z,1.),1.,8.);
      #ifdef METEOR
        alpha*=smoothstep(.17,.26,d);
        gl_PointSize=clamp(12300.*speed/max(-mv.z,1.),16.,108.);
      #endif
    }`,
    fragmentShader: `
    uniform vec3 tint;
    varying float alpha;
    void main(){
      vec2 q=gl_PointCoord-.5;
      #ifdef METEOR
        float x=q.x+.41;
        float dist=abs(q.y+.39*q.x);
        float a=exp(-dist*93.-x*3.8)*smoothstep(-.04,.01,x);
        a+=exp(-length(q-vec2(-.4,.156))*31.);
      #else
        float a=1.-smoothstep(.04,.49,length(q));
      #endif
      gl_FragColor=vec4(tint,a*alpha);
    }`,
  })
  const points = new T.Points(geometry, mat)
  points.frustumCulled = false
  scene.add(points)
  return (t, progress) => {
    uniforms.clock.value = t
    const front = Math.sin(progress * Math.PI * (meteor ? 4 : 3)) ** 2
    uniforms.strength.value = (meteor ? 0.08 : 0.26) + front * (meteor ? 0.92 : 0.55)
  }
}

function glider(sea) {
  const body = group()
  const back = sea ? 0x174261 : 0x463a3a
  const pale = sea ? 0x80bdcb : 0xfff3dc
  const fuselage = put(body, new T.SphereGeometry(1, 16, 9), finish(back, true))
  fuselage.scale.set(sea ? 0.71 : 0.14, sea ? 0.26 : 0.142, sea ? 1.49 : 0.62)
  const belly = put(body, new T.SphereGeometry(1, 12, 7), finish(pale, true), 0, -0.08, 0)
  belly.scale.copy(fuselage.scale).multiplyScalar(0.9)
  for (const s of [-1, 1]) {
    if (sea) {
      const horn = put(body, new T.ConeGeometry(0.16, 0.88, 8), finish(back, true), s * 0.45, 0, -1.5)
      horn.rotation.x = -1.82
      put(body, new T.SphereGeometry(0.071, 8, 6), 0x0b172b, s * 0.47, 0.14, -0.91)
    }
    if (sea && s === 1) continue
    const tail = put(
      body,
      new T.ConeGeometry(sea ? 0.092 : 0.119, sea ? 3.52 : 0.55, 8),
      finish(back, true),
      s * (sea ? 0 : 0.1),
      0,
      sea ? 2.81 : 0.65,
    )
    tail.rotation.x = Math.PI / 2
    tail.rotation.y = s * 0.13
    if (!sea) tail.rotation.z = s * 0.38
  }
  batch(body)
  const wing = new T.PlaneGeometry(1, 1, 20, 6)
  const p = wing.attributes.position
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5,
      v = p.getY(i)
    const chord = sea ? 2.88 * (1 - u) ** 1.24 + 0.032 : 0.56 * (1 - u ** 3) + 0.022
    p.setXYZ(
      i,
      u * (sea ? 3.58 : 1.59),
      (0.25 - v * v) * 0.16 + Math.sin(Math.PI * u) * 0.11,
      chord * v + (sea ? 0.71 * u * u : 0.39 * u ** 2 - 0.15 * Math.sin(u * Math.PI)),
    )
  }
  wing.computeVertexNormals()
  const mat = new T.MeshPhongMaterial({
    color: back,
    side: T.DoubleSide,
    emissive: sea ? 0x081d2d : 0x19121a,
  })
  const wings = [-1, 1].map((s) => {
    const o = put(body, wing, mat)
    o.scale.x = s
    return o
  })
  return { body, wings }
}

// Anchor each crossing on a section of the actual spline. Advance across
// the player's course by distance so tour mode keeps the same encounters.
export function crossings(scene, path, level) {
  const sea = level.kind === 'sea'
  if (!sea && !['isle', 'canyon'].includes(level.id)) return
  const flock = group(scene)
  const members = Array.from({ length: sea ? 3 : 9 }, (_, i) => {
    const { body, wings } = glider(sea)
    const row = Math.ceil(i / 2),
      side = i % 2 ? 1 : -1
    body.position.set(-row * (sea ? 5.8 : 3.4), row * 0.76, side * row * (sea ? 5.9 : 2.8))
    body.rotation.y = -Math.PI / 2
    body.scale.setScalar(i === 0 ? 1.17 : 0.75 + 0.17 * Math.sin(i * 12))
    flock.add(body)
    return { body, wings, row }
  })
  const length = path.getLength()
  const axis = new T.Vector3(0, 1, 0)
  const gates = [0.23, 0.53, 0.88].map((progress, i) => {
    const forward = path.getTangentAt(progress)
    const right = forward
      .clone()
      .cross(axis)
      .normalize()
      .multiplyScalar(i === 1 ? -1 : 1)
    const anchor = path.getPointAt(progress).addScaledVector(axis, sea ? 8.6 : 10.9)
    return { anchor, right, progress }
  })
  return (time, progress) => {
    const leg = gates.find((g) => Math.abs(progress - g.progress) < 0.146)
    flock.visible = !!leg
    if (!leg) return
    const dx = ((progress - leg.progress) * length + 39) * (sea ? 0.43 : 0.88)
    flock.position.copy(leg.anchor).addScaledVector(leg.right, dx)
    flock.rotation.y = Math.atan2(-leg.right.z, leg.right.x)
    members.forEach(({ body, wings, row }, i) => {
      const beat = time * (sea ? 1.82 : 5.65) + i * 1.6
      body.position.y = row * 0.76 + Math.sin(beat * 0.53) * 0.48
      body.rotation.z = 0.1 * Math.sin(beat * 0.44)
      const lift = sea
        ? 0.38 * Math.sin(beat)
        : 0.17 + 0.42 * Math.sin(beat) * (0.5 + 0.5 * Math.cos(time + i))
      wings[0].rotation.z = -lift
      wings[1].rotation.z = lift
    })
  }
}
