import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { asset, dracoPath } from '../../engine/assets.js'
import { imageMap } from '../../engine/environment.js'
import { group } from '../../engine/mesh.js'
import { skyCode, surface } from './sky.js'
import { stampKind } from './water.js'
import { surfPosition } from '../../rules/surf.js'

const V = T.Vector3
const up = new V(0, 1, 0)
export async function loadPack(name) {
  const decoder = new DRACOLoader().setDecoderPath(dracoPath).setWorkerLimit(2)
  const { scene } = await new GLTFLoader().setDRACOLoader(decoder).loadAsync(asset('models/' + name + '.glb'))
  decoder.dispose()
  const parts = {}
  scene.traverse((o) => {
    if (!o.isMesh) return
    const { map, normalMap, emissiveMap, alphaTest, side } = o.material
    for (const t of [map, normalMap]) if (t) t.anisotropy = 4
    parts[o.name] = { geometry: o.geometry, map, normalMap, emissiveMap, cutout: alphaTest > 0, side }
  })
  return parts
}
// An instanced batch with a per-instance vec4 for waterlines, seeds or beats.
export function pool(scene, geometry, material, max) {
  const g = geometry.clone()
  const data = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(T.DynamicDrawUsage)
  g.setAttribute('data', data)
  const mesh = new T.InstancedMesh(g, material, max)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.count = 0
  scene.add(mesh)
  return {
    mesh,
    begin() {
      mesh.count = 0
    },
    push(matrix, a = 0, b = 0, c = 0, d = 0) {
      if (mesh.count >= max) return
      mesh.setMatrixAt(mesh.count, matrix)
      data.setXYZW(mesh.count++, a, b, c, d)
    },
    end() {
      mesh.visible = mesh.count > 0
      if (!mesh.count) return
      mesh.instanceMatrix.clearUpdateRanges()
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16)
      data.clearUpdateRanges()
      data.addUpdateRange(0, mesh.count * 4)
      mesh.instanceMatrix.needsUpdate = data.needsUpdate = true
    },
  }
}
const smooth = T.MathUtils.smoothstep
const noise = (n) => {
  const s = Math.sin(n * 127.1) * 43758.5453
  return s - Math.floor(s)
}

// Camera-facing light glows, batched into one draw call.
function flares(scene, max) {
  const geometry = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(max * 3), 3).setUsage(T.DynamicDrawUsage),
    tint = new T.BufferAttribute(new Float32Array(max * 4), 4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', position)
  geometry.setAttribute('tint', tint)
  const material = new T.ShaderMaterial({
    uniforms: { zoom: { value: 800 } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `attribute vec4 tint;varying vec3 c;uniform float zoom;
    void main(){c=tint.rgb;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(tint.a*zoom/max(.5,-mv.z),2.,420.);}`,
    fragmentShader: `varying vec3 c;
    void main(){vec2 q=gl_PointCoord-.5;float r=length(q)*2.;if(r>1.)discard;
    float a=pow(1.-r,3.)*.7+pow(max(0.,1.-r*4.5),2.)*1.6;
    a+=pow(max(0.,1.-abs(q.y)*34.),2.)*pow(max(0.,1.-abs(q.x)*2.),3.)*.28;
    gl_FragColor=vec4(c*a,1.);}`,
  })
  const points = new T.Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = 9
  scene.add(points)
  let n = 0
  return {
    material,
    begin: () => (n = 0),
    add(x, y, z, r, g, b, size) {
      if (n >= max) return
      position.setXYZ(n, x, y, z)
      tint.setXYZW(n++, r, g, b, size)
    },
    end() {
      geometry.setDrawRange(0, n)
      position.needsUpdate = tint.needsUpdate = true
    },
  }
}

export async function createProps(scene, sky, sea, spray, { small }) {
  const air = sky.uniforms
  const [rocks, props, stone] = await Promise.all([
    loadPack('surf-rocks'),
    loadPack('surf-props'),
    imageMap('textures/cliff_side'),
  ])
  stone.wrapS = stone.wrapT = T.RepeatWrapping
  stone.anisotropy = 4
  const kinds = {}
  const rockMaterial = {}
  for (const [name, part] of Object.entries(rocks)) {
    const key = name.startsWith('Stack') ? 'stack' : 'reef'
    rockMaterial[key] ??= surface(air, {
      map: part.map,
      normalMap: part.normalMap,
      detail: stone,
      color: key === 'stack' ? 0xb9b2ac : 0xe2ddd2,
      normalScale: 1.3,
      rimGlow: 0.4,
    })
    kinds[name] = pool(scene, part.geometry, rockMaterial[key], name.endsWith('Far') ? 260 : 130)
  }
  const solid = (name, options, max) => {
    const part = props[name]
    return (kinds[name] = pool(
      scene,
      part.geometry,
      surface(air, {
        map: part.map,
        normalMap: part.normalMap,
        cutout: part.cutout,
        side: part.cutout ? T.DoubleSide : T.FrontSide,
        rimGlow: 0.3,
        ...options,
      }),
      max,
    ))
  }
  solid('Buoy', { rough: 0.3, wet: 0.85, emissiveMap: props.Buoy.emissiveMap, emissive: 0xffc890 }, 60)
  solid('Marker', { rough: 0.32, wet: 0.7 }, 40)
  solid('Barrel', { rough: 0.3, wet: 0.8 }, 90)
  solid('Trunk', { rough: 0.34, wet: 0.75, color: 0xcfc4b8 }, 60)
  solid('Hull', { rough: 0.4, wet: 0.6 }, 4)
  solid('Rigging', { rough: 0.55, wet: 0.3 }, 4)
  solid('Sails', { rough: 0.8, wet: 0.12, color: 0xffffff, through: 0.85 }, 4)

  const crystal = mergeGeometries([
    new T.OctahedronGeometry(0.24).scale(0.8, 1.45, 0.8),
    new T.TorusGeometry(0.42, 0.028, 6, 6).toNonIndexed().rotateZ(Math.PI / 6),
  ])
  kinds.Gem = pool(
    scene,
    crystal,
    surface(air, { color: 0xff9f1c, emissive: new T.Color(0.62, 0.2, 0.012), rough: 0.1, wet: 1.6 }),
    170,
  )
  kinds.Jelly = pool(scene, bell(), jellyMaterial(air), 90)
  const glows = flares(scene, 260)

  const o = new T.Object3D(),
    tilt = new T.Quaternion(),
    normal = new V(),
    spin = new T.Quaternion()
  // Seat an object on the swell and lean it with the local slope.
  function float(x, at, game, amount = 0.8) {
    const h = sea.swell.height(x, at)
    const { x: sx, z: sz } = sea.swell.slope
    normal.set(-sx * amount, 1, -sz * amount).normalize()
    tilt.setFromUnitVectors(up, normal)
    o.position.set(x - game.x, h, game.distance - at)
    o.quaternion.copy(tilt)
    o.scale.setScalar(1)
    return h
  }
  const push = (kind, ...data) => {
    o.updateMatrix()
    kinds[kind].push(o.matrix, ...data)
  }
  const turn = (y, x = 0, z = 0) => o.quaternion.multiply(spin.setFromEuler(new T.Euler(x, y, z, 'YXZ')))

  const horizon = islands()
  function update(game, time, view) {
    for (const k of Object.values(kinds)) k.begin()
    glows.begin()
    glows.material.uniforms.zoom.value = view.zoom
    const glow = sky.state.glow,
      dusk = Math.max(glow, sky.state.weights[2] * 0.8, sky.state.weights[1] * 0.35)
    for (const item of game.items) {
      const p = surfPosition(item, game.elapsed)
      const ahead = item.at - game.distance
      // Distant objects lift out of the haze instead of popping into view.
      const shown = 1 - smooth(ahead, 205, 248)
      if (shown <= 0) continue
      const near = ahead < (small ? 55 : 95)
      const x = p.x - game.x,
        z = -ahead
      if (item.type === 'rock' || item.type === 'stack') {
        const tall = item.type === 'stack'
        const sink = (1 - shown) * item.r * (tall ? 4 : 1.8)
        const tide = sea.swell.height(p.x, item.at) * 0.35
        // Seat rocks below the deepest trough so that their undersides stay hidden.
        const trough = sky.state.swell * 1.15
        const place = (kind, dx, dz, w, h, yaw, y = 0) => {
          o.position.set(x + dx, y - sink - trough * 0.8, z + dz)
          o.rotation.set(0, yaw, 0)
          o.scale.set(w * (1 + trough * 0.05), h + trough * 0.75, w * (1 + trough * 0.05))
          push(
            near ? kind : kind + 'Far',
            tide,
            noise(item.phase),
            noise(item.phase + 2),
            noise(item.phase + 5),
          )
        }
        const s = item.phase
        if (tall) {
          const h = item.r * (1.02 + noise(s) * 0.62)
          const shape = item.variant % 3
          if (shape) place(shape > 1 ? 'ReefA' : 'ReefC', 0, 0, item.r * 0.96, h * 2.75, item.yaw, -h * 0.55)
          else place('Stack', 0, 0, item.r * 0.86, h, item.yaw, -0.5)
          for (let i = 0; i < 4; i++) {
            const a = s + i * 1.7
            const size = item.r * (0.3 + noise(s + i) * 0.26)
            place(
              ['ReefA', 'ReefB', 'ReefC'][i % 3],
              Math.cos(a) * item.r * 0.72,
              Math.sin(a) * item.r * 0.72,
              size,
              size * 1.2,
              a * 3,
            )
          }
        } else {
          const kind = ['ReefA', 'ReefB', 'ReefC'][item.variant % 3]
          place(kind, 0, 0, item.r * 0.92, item.r * (0.86 + noise(s) * 0.35), item.yaw)
          for (let i = 0; i < 2 + (item.variant % 2); i++) {
            const a = s * 3 + i * 2.3
            const size = item.r * (0.26 + noise(s + i * 3) * 0.24)
            place(
              ['ReefC', 'ReefA', 'ReefB'][(item.variant + i) % 3],
              Math.cos(a) * item.r * 0.82,
              Math.sin(a) * item.r * 0.82,
              size,
              size,
              a * 2,
            )
          }
        }
        if (ahead < 92) sea.fx.add(stampKind.ring, p.x, item.at, item.r * (tall ? 2.1 : 2.15), 1, 0, noise(s))
        // Waves break against the weather side and throw up spray.
        if (ahead > 2 && ahead < 75) {
          const beat = (time * 0.42 + noise(s + 9)) % 1
          if (beat < view.dt * 0.42 * 1.01) {
            const side = noise(Math.floor(time * 0.42) + s) * 2 - 1
            spray.splash(
              time,
              p.x + side * item.r * 0.7,
              tide + 0.2,
              item.at - item.r * 0.95,
              (tall ? 1.25 : 0.9) * (0.7 + sky.state.swell * 0.55),
            )
          }
        }
        continue
      }
      if (ahead > 150 && item.type !== 'ship' && item.type !== 'marker') continue
      if (item.type === 'buoy') {
        float(p.x, item.at, game, 1.5)
        turn(item.yaw, Math.sin(time * 1.3 + item.phase) * 0.12, Math.cos(time * 1.1 + item.phase) * 0.12)
        o.scale.setScalar(1.5)
        o.position.y -= 0.12 + (1 - shown) * 3
        push('Buoy')
        const blink = Math.sin(time * 2.6 + item.phase) > 0.15 ? 1 : 0.12
        if (dusk > 0.05) {
          normal.set(0, 2.72, 0).applyQuaternion(o.quaternion).add(o.position)
          glows.add(
            normal.x,
            normal.y,
            normal.z,
            3.2 * blink * dusk,
            0.5 * blink * dusk,
            0.22 * blink * dusk,
            3.4,
          )
        }
        if (ahead < 88) sea.fx.add(stampKind.ring, p.x, item.at, 2, 0.62, 0, noise(item.phase))
      } else if (item.type === 'marker') {
        float(p.x, item.at, game, 0.45)
        turn(item.yaw, Math.sin(time * 0.9 + item.phase) * 0.06)
        o.position.y -= (1 - shown) * 6
        push('Marker')
        const blink = (time * 0.7 + item.phase) % 1 < 0.42 ? 1 : 0.08
        normal.set(0, 5.75, 0).applyQuaternion(o.quaternion).add(o.position)
        if (dusk > 0.05)
          glows.add(
            normal.x,
            normal.y,
            normal.z,
            0.3 * blink * dusk,
            3 * blink * dusk,
            1.4 * blink * dusk,
            4.6,
          )
        if (ahead < 88) sea.fx.add(stampKind.ring, p.x, item.at, 2.9, 0.75, 0, noise(item.phase))
      } else if (item.type === 'barrel') {
        for (let i = 0; i < 2; i++) {
          const dx = i ? 0.55 : -0.42,
            dz = i ? 0.5 : -0.25
          float(p.x + dx, item.at + dz, game, 1)
          turn(item.yaw + i * 1.9, Math.PI / 2 + Math.sin(time + item.phase) * 0.15)
          o.position.y -= 0.12
          o.scale.setScalar(1.08)
          push('Barrel')
        }
        if (ahead < 70) sea.fx.add(stampKind.ring, p.x, item.at, 1.7, 0.5, 0, noise(item.phase))
      } else if (item.type === 'trunk') {
        float(p.x, item.at, game, 0.9)
        turn(item.yaw, time * 0.1 + item.phase)
        o.scale.set(1.78, 2.35, 2.35)
        o.position.y -= 0.06
        push('Trunk')
        if (ahead < 70)
          for (const s of [-1.5, 0, 1.5])
            sea.fx.add(
              stampKind.ring,
              p.x + Math.cos(item.yaw) * s,
              item.at + Math.sin(item.yaw) * s,
              1.5,
              0.42,
              0,
              noise(item.phase + s),
            )
      } else if (item.type === 'ship') {
        const h = float(p.x, item.at, game, 0.55)
        turn(
          item.yaw + (item.side < 0 ? Math.PI : 0),
          Math.sin(time * 0.7) * (0.05 + sky.state.swell * 0.055),
          Math.sin(time * 0.52 + 1) * 0.04,
        )
        o.position.y = h * 0.5 - 0.35 - (1 - shown) * 22
        for (const part of ['Hull', 'Rigging', 'Sails']) push(part)
        if (dusk > 0.05)
          for (const [a, b, c] of [
            [-8.6, 5.4, 0],
            [9.6, 4.6, 0],
            [0.4, 4.6, 2.2],
          ]) {
            normal.set(a, b, c).applyQuaternion(o.quaternion).add(o.position)
            const f = dusk * (0.85 + 0.15 * Math.sin(time * 11 + a))
            glows.add(normal.x, normal.y, normal.z, 2.6 * f, 1.25 * f, 0.36 * f, 3)
          }
        if (ahead < 95)
          for (let i = -3; i <= 3; i++)
            sea.fx.add(
              stampKind.ring,
              p.x + Math.cos(item.yaw) * i * 2.8 - item.side * 1.2,
              item.at + Math.sin(item.yaw) * i * 2.8,
              3.6,
              0.72,
              0,
              noise(i + item.phase),
            )
      } else if (item.type === 'jelly') {
        for (let i = 0; i < 5; i++) {
          const a = item.phase + i * 1.257
          const r = i ? 0.95 : 0
          const dx = Math.cos(a) * r,
            dz = Math.sin(a) * r
          const h = sea.swell.height(p.x + dx, item.at + dz)
          const beat = time * 2.1 + i * 1.9 + item.phase
          o.position.set(x + dx, h + 0.1 + Math.sin(beat) * 0.07, z - dz)
          o.rotation.set(Math.sin(beat * 0.4) * 0.3, a, Math.cos(beat * 0.3) * 0.3)
          o.scale.setScalar(0.42 + noise(item.phase + i) * 0.26)
          push('Jelly', beat, noise(i + item.phase), 0, 0)
        }
        glows.add(x, 0.4, z, 0.3, 0.12, 0.62, 5.5)
      }
    }
    for (const g of game.gems) {
      const ahead = g.at - game.distance
      if (ahead > 130 || g.taken) continue
      let y = g.tube
        ? sea.swell.height(g.x, g.at) + 1.15
        : g.y + sea.swell.height(g.x, g.at) * (g.y > 1.6 ? 0.4 : 1)
      let x = g.x - game.x,
        z = -ahead
      if (game.magnet > 0 && ahead < 22) {
        const k = 1 - smooth(ahead, 1, 20)
        x *= 1 - k * 0.9 * (Math.abs(x) < 10 ? 1 : 0)
        y += (view.height + game.y + 0.9 - y) * k * 0.8
      }
      const size = 1 - smooth(ahead, 105, 130)
      o.position.set(x, y + Math.sin(time * 2.6 + g.at) * 0.07, z)
      o.rotation.set(0, time * 2.2 + g.at * 0.4, 0)
      o.scale.setScalar(size * 1.12)
      push('Gem')
      glows.add(x, y, z, 0.5 * size, 0.2 * size, 0.02 * size, 2)
    }
    horizon.update(game)
    for (const k of Object.values(kinds)) k.end()
  }
  // Limestone islands far outside the course give the open sea a sense of scale.
  function islands() {
    const list = Array.from({ length: 13 }, (_, i) => ({
      x: (i % 2 ? 1 : -1) * (330 + noise(i + 3) * 950),
      z: (i / 13) * 2700,
      w: 60 + noise(i * 7) * 130,
      h: 30 + noise(i * 5) * 62,
      kind: ['ReefAFar', 'ReefCFar', 'ReefBFar'][i % 3],
      yaw: i * 2.4,
      shift: noise(i * 11) * 500,
    }))
    return {
      update(game) {
        for (const island of list) {
          // Repeat along the course at a slower rate: they drift by like a far coast.
          const span = 2700
          const z = ((((island.z - game.distance) % span) + span) % span) - 420
          const wide = 2600
          const x = ((((island.x - game.x + wide / 2) % wide) + wide) % wide) - wide / 2
          if (Math.abs(x) < 240 && z < 900) continue
          const edge = smooth(z, -420, -300) * (1 - smooth(z, 2060, 2270))
          for (let i = 0; i < 3; i++) {
            const k = i ? 0.38 + noise(island.shift + i) * 0.3 : 1
            const dx = i ? (i === 1 ? 1 : -1) * island.w * 0.95 : 0
            o.position.set(x + dx, -6 - (1 - edge) * 120, -z - dx * 0.2)
            o.rotation.set(0, island.yaw + i * 1.3, 0)
            o.scale.set(island.w * k, island.h * k, island.w * k * 0.8)
            push(island.kind, 6, noise(i + island.shift), 0.3, 0.8)
          }
        }
      },
    }
  }
  return { update, glows, kinds, stone, rockMaterial }
}

function bell() {
  const profile = []
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * 1.75
    profile.push(new T.Vector2(Math.sin(a) + 0.0001, Math.cos(a) * 0.82))
  }
  const dome = new T.LatheGeometry(profile, 26)
  const arms = Array.from({ length: 7 }, (_, j) => {
    const a = (j / 7) * Math.PI * 2
    const points = Array.from(
      { length: 6 },
      (_, i) =>
        new V(
          Math.cos(a) * 0.5 * (1 - i * 0.05),
          -0.1 - i * 0.34,
          Math.sin(a) * 0.5 + Math.sin(i + j) * 0.12,
        ),
    )
    return new T.TubeGeometry(new T.CatmullRomCurve3(points), 12, 0.035, 4)
  })
  return mergeGeometries([dome, ...arms])
}
const jellyMaterial = (air) =>
  new T.ShaderMaterial({
    uniforms: air,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `attribute vec4 data;varying vec3 n,p;varying float hue,h;
    void main(){
      vec3 q=position;float pulse=sin(data.x);
      float skirt=smoothstep(.5,-.2,q.y);
      q.xz*=1.+pulse*.16*skirt;q.y*=1.-pulse*.1;
      if(q.y<-.15)q.x+=sin(q.y*3.+data.x)*.14;
      h=position.y;hue=data.y;
      vec4 w=modelMatrix*instanceMatrix*vec4(q,1.);p=w.xyz;
      n=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,
    fragmentShader: `varying vec3 n,p;varying float hue,h;
    ${skyCode}
    void main(){
      vec3 v=normalize(cameraPosition-p);
      float rim=pow(1.-abs(dot(normalize(n),v)),2.2);
      vec3 c=mix(vec3(.1,.75,1.4),vec3(1.05,.25,1.25),step(.5,hue));
      float body=h>-.15?.17+rim*1.15:.5;
      gl_FragColor=vec4(c*body*(.35+moon),1.);
    }`,
  })
