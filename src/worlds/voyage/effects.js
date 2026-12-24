import * as T from 'three'
import { batch, box, finish, group, halo, put, texture } from '../../engine/mesh.js'
import { hazardPosition } from '../../rules/levels.js'

function obstacle(kind) {
  const mesh = group()
  const c = group(mesh)
  const dark = finish(0x20263a, true),
    shell = finish(0xb33c36, true),
    red = 0xff2238
  if (kind === 'air') {
    put(c, new T.IcosahedronGeometry(0.67, 1), dark).scale.y = 0.78
    for (const s of [-1, 1]) {
      box(c, shell, s * 0.76, 0.16, 0, 0.91, 0.2, 0.44, s * 0.31)
      box(c, dark, s * 1.02, 0.15, 0, 0.28, 0.51, 0.34)
      put(c, new T.TorusGeometry(0.49, 0.065, 6, 22), dark, s, 0, 0).rotation.x = 1.12
      put(c, new T.TorusGeometry(0.42, 0.025, 5, 22), red, s, 0, 0).rotation.x = 1.12
      box(c, red, s * 1.19, 0.15, 0.21, 0.11, 0.22, 0.09)
    }
  } else if (kind === 'sea') {
    put(c, new T.SphereGeometry(0.76, 16, 12), dark)
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4
      box(c, shell, Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0, 0.5, 0.18, 0.18, a)
      put(c, new T.IcosahedronGeometry(0.103, 1), red, Math.cos(a), Math.sin(a), 0)
    }
    put(c, new T.TorusGeometry(0.759, 0.05, 5, 30), red).rotation.x = 0.93
  } else {
    const g = new T.IcosahedronGeometry(1, 1)
    const attr = g.attributes.position
    for (let j = 0; j < attr.count; j++) {
      const v = new T.Vector3().fromBufferAttribute(attr, j)
      v.multiplyScalar(0.87 + Math.sin(v.x * 6 + v.y * 4 + v.z * 3) * 0.19)
      attr.setXYZ(j, v.x, v.y, v.z)
    }
    g.computeVertexNormals()
    put(c, g, finish(0x713840, true))
    for (let j = 0; j < 3; j++) put(c, new T.TorusGeometry(0.91, 0.04, 6, 14), red).rotation.y = j * 1.08
  }
  put(c, new T.TorusGeometry(0.32, 0.075, 6, 20), red, 0, 0, 0.73)
  put(c, new T.SphereGeometry(0.21, 10, 8), 0xffebae, 0, 0, 0.77)
  batch(c)
  const warning = group(mesh)
  for (let i = 0; i < 4; i++)
    put(warning, new T.TorusGeometry(1.28, 0.044, 5, 12, 1.03), red, 0, 0, 0.78).rotation.z =
      (i * Math.PI) / 2 + 0.25
  batch(warning)
  halo(mesh, 0xff1422, 0, 0, 1.03, 3.5, 3.5, 0.8)
  return mesh
}

// Only the nearest rows need render objects. Their collision coordinates are shared with Voyage.
export function course(scene, kind, portal, path, frame) {
  const danger = obstacle(kind)
  // Let a successful gate expand into sparks in its original world-space
  // plane. Keeping the burst separate lets the four pooled gates move on.
  const flash = group(scene)
  const band = new T.TorusGeometry(2.12, 0.035, 5, 60)
  const shine = new T.MeshBasicMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  put(flash, band, shine)
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16,
      r = 2.52 + (i % 3) * 0.25
    box(flash, shine, r * Math.cos(a), r * Math.sin(a), 0, 0.28 + 0.23 * (i % 2), 0.056, 0.075, a)
  }
  batch(flash)
  let lastGate, passedAt
  const rows = Array.from({ length: 4 }, () => {
    const root = group(scene)
    const gate = portal.clone()
    gate.children[2].material = gate.children[2].material.clone()
    root.add(gate)
    const hazards = Array.from({ length: 5 }, () => {
      const o = danger.clone()
      root.add(o)
      return o
    })
    return { root, gate, hazards }
  })
  return (game, time) => {
    const passed = game.gates[game.cursor - 1]
    if (passed !== lastGate) {
      lastGate = passed
      passedAt = game.elapsed
      if (passed?.hit) {
        const { pos, dir } = frame(passed.progress)
        flash.position.copy(pos)
        flash.lookAt(pos.clone().sub(dir))
        flash.translateX(passed.x)
        flash.translateY(passed.y)
        shine.color.setHex(game.streak % 5 === 0 ? 0xffc74d : 0x5affdc)
      }
    }
    const f = (game.elapsed - passedAt) / 0.46
    flash.visible = !!passed?.hit && f >= 0 && f < 1
    if (flash.visible) {
      flash.scale.setScalar(1 + f * 1.47)
      shine.opacity = (1 - f) ** 2
    }
    rows.forEach((row, i) => {
      const data = game.gates[game.cursor + i]
      const { root, gate, hazards } = row
      root.visible = !!data
      if (!data) return
      if (row.data !== data) {
        const { pos, dir } = frame(data.progress)
        root.position.copy(pos)
        root.lookAt(pos.clone().sub(dir))
        gate.position.set(data.x, data.y, 0)
        row.data = data
      }
      gate.children[0].rotation.z = time * (kind === 'sea' ? -0.21 : 0.32)
      gate.children[1].rotation.y = time * 2.5
      gate.children[2].material.opacity = i === 0 ? 0.86 + 0.14 * Math.cos(time * 6) : 0.52
      hazards.forEach((o, j) => {
        const hazard = data.hazards[j]
        o.visible = !!hazard
        if (!hazard) return
        const { x, y } = hazardPosition(hazard, game.elapsed)
        o.position.set(x, y, 0)
        o.children[0].rotation.z = kind === 'air' ? Math.sin(time * 2 + j) * 0.14 : time * 0.6
        o.children[1].rotation.z = -time * 1.6
        o.children[2].scale.setScalar(3.4 + 0.51 * Math.sin(time * 6))
      })
    })
  }
}
export function wake(scene, vehicle, sea) {
  const n = sea ? 146 : 72
  const geo = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(n * 3), 3)
  geo.setAttribute('position', pos)
  const map = texture(32, 32, (c) => {
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16)
    g.addColorStop(0, sea ? '#d0ffff33' : 'white')
    g.addColorStop(0.7, sea ? '#ccffffaa' : '#4cdbff44')
    g.addColorStop(1, '#ccffff00')
    c.fillStyle = g
    c.fillRect(0, 0, 32, 32)
  })
  const particles = new T.Points(
    geo,
    new T.PointsMaterial({
      map,
      size: sea ? 0.095 : 0.098,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      opacity: 0.73,
    }),
  )
  particles.frustumCulled = false
  vehicle.add(particles)
  if (!sea) {
    for (const s of [-1, 1]) {
      const exhaust = put(
        vehicle,
        new T.ConeGeometry(0.18, 2.5, 24, 1, true),
        new T.ShaderMaterial({
          vertexShader:
            'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader: 'varying vec2 v;void main(){gl_FragColor=vec4(.03,.66,1.,pow(1.-v.y,2.)*.66);}',
          blending: T.AdditiveBlending,
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
        }),
        s * 0.49,
        0,
        2.94,
      )
      exhaust.rotation.x = Math.PI / 2
    }
  }
  return (time, game) => {
    for (let i = 0; i < n; i++) {
      const f = (time * (sea ? 0.81 : 1.95) + i * 0.618 + Math.sin(i * 27) * 0.17 + 1) % 1
      const spread = (sea ? 0.32 : 0.127) * f
      pos.setXYZ(
        i,
        (i % 2 ? 1 : -1) * (sea ? 1.04 : 0.49) + Math.sin(i * 29 + time) * spread,
        Math.cos(i * 37) * spread + (sea ? f * f * 0.8 - 0.15 : 0),
        1.5 + f * 3.1,
      )
    }
    pos.needsUpdate = true
  }
}
