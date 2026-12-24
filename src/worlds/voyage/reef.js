import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { asset } from '../../engine/assets.js'
import { imageMap } from '../../engine/environment.js'
import { put } from '../../engine/mesh.js'

// Shade the floor, ruins, fish and underwater plants with a shared field of moving caustics.
function shade(material, clock, caustic, mode, length = 1) {
  material.customProgramCacheKey = () => mode + length
  material.onBeforeCompile = (s) => {
    s.uniforms.wave = clock
    s.uniforms.pattern = { value: caustic }
    s.uniforms.sizeZ = { value: length }
    const common = 'varying vec3 world; uniform float wave;\n'
    s.vertexShader =
      common +
      'uniform float sizeZ;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      ${
        mode === 'fish'
          ? `
        float bend=clamp(.5-position.z/sizeZ,0.,1.);
        float rhythm=wave*(4.+12./sqrt(sizeZ))+6.*bend+float(gl_InstanceID)*1.76;
        transformed.x+=sin(rhythm)*bend*bend*sizeZ*.147;
      `
          : mode === 'plant'
            ? `
        transformed.x+=sin(position.y*.19+wave+float(gl_InstanceID))*position.y*.11;
        transformed.z+=cos(wave*1.6+position.x)*position.y*.044;
      `
            : ''
      }
      vec4 pos=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        pos=instanceMatrix*pos;
      #endif
      world=(modelMatrix*pos).xyz;`,
      )
    s.fragmentShader =
      common +
      'uniform sampler2D pattern;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 p=world.xz+vec2(.32,-.24)*world.y;
      vec2 uv=p*.054;
      uv+=.012*sin(uv.yx*9.+wave*.95);
      float a=texture2D(pattern,uv+vec2(wave*.018,wave*.026)).r;
      float b=texture2D(pattern,uv.yx*1.41-vec2(wave*.023,wave*.017)).r;
      float depth=smoothstep(-14.,3.,world.y);
      diffuseColor.rgb*=vec3(.51,.83,.95)+vec3(.32,.31,.19)*depth+vec3(.6,1.17,1.32)*(a+b);
      diffuseColor.rgb+=vec3(.013,.055,.072)*(a+b);
    `,
      )
  }
}

function schools(scene, assets, random, wreck, clock, map) {
  const temp = new T.Object3D()
  const schools = []
  for (const [kind, count, amount, scale] of [
    ['SmallFishA', 28, 22, 0.39],
    ['MediumFishA', 10, 8, 0.39],
    ['MediumFishB', 13, 9, 0.52],
    ['BigFishA', 4, 1, 0.69],
    ['BigFishB', 4, 1, 0.62],
  ]) {
    const src = assets.getObjectByName(kind)
    const geo = src.geometry
    geo.computeBoundingBox()
    const size = geo.boundingBox.getSize(new T.Vector3()).z
    const mat = src.material
    mat.side = T.FrontSide
    shade(mat, clock, map, 'fish', size)
    const group = new T.InstancedMesh(geo, mat, count * amount)
    group.frustumCulled = false
    scene.add(group)
    const data = []
    for (let g = 0; g < count; g++) {
      const s = g % 2 === 0 ? 1 : -1
      const z = 55 - (g * (wreck ? 190 : 552)) / count + random() * 18
      const large = amount === 1
      const y = large ? 9 + random() * 7 : random() * 18 - 6
      const x = large ? s * (wreck ? 32 : 12) : s * (random() * (wreck ? 42 : 19) + 5)
      for (let j = 0; j < amount; j++) {
        const seed = random()
        data.push({
          x: x + (random() - 0.5) * 7,
          y: y + (random() - 0.5) * 4,
          z: z + (random() - 0.5) * 8,
          angle: g * 7.94 + s * 1.2 + j * 0.08,
          sign: s,
          scale: scale * (0.71 + seed * 0.56),
          large,
        })
      }
    }
    schools.push({ group, data })
  }
  return (t, camera) => {
    for (const { group, data } of schools) {
      let count = 0
      for (const f of data) {
        if (Math.abs(f.z - camera.position.z) > 145) continue
        const a = f.angle + t * (f.large ? 0.135 : 0.32) * f.sign
        const r = f.large ? 24 : 11
        temp.position.set(
          f.x + Math.sin(a) * r,
          f.y + Math.cos(a * 1.61) * 1.68,
          f.z + Math.cos(a) * r * 0.54,
        )
        temp.rotation.set(
          0.12 * Math.sin(a * 1.61),
          Math.atan2(f.sign * Math.cos(a), -0.54 * f.sign * Math.sin(a)),
          0.08 * f.sign,
          'YXZ',
        )
        temp.scale.setScalar(f.scale)
        temp.updateMatrix()
        group.setMatrixAt(count++, temp.matrix)
      }
      group.count = count
      group.instanceMatrix.needsUpdate = true
    }
  }
}
export async function garden(scene, rng, wreck) {
  const [{ scene: assets }, ground, map] = await Promise.all([
    new GLTFLoader().loadAsync(asset('models/aquarium.glb')),
    imageMap('textures/' + (wreck ? 'coast_sand_01' : 'coral_ground_02')),
    imageMap('textures/caustic'),
  ])
  const clock = { value: 0 }
  map.wrapS = map.wrapT = ground.wrapS = ground.wrapT = T.RepeatWrapping
  map.colorSpace = T.NoColorSpace
  ground.repeat.set(32, 77)
  ground.anisotropy = 4
  const floor = new T.MeshPhongMaterial({ map: ground, color: wreck ? 0x46869c : 0x73cfce, shininess: 6 })
  floor.addEventListener('dispose', () => map.dispose())
  shade(floor, clock, map, 'bottom')
  const geo = new T.PlaneGeometry(391, 958, 224, 451).rotateX(-Math.PI / 2)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i)
    p.setY(
      i,
      Math.sin(x * 0.47) * Math.cos(z * 0.37) * 0.55 + Math.sin(x * 0.21 + z * 0.19) * 0.62 + rng() * 0.25,
    )
  }
  geo.computeVertexNormals()
  put(scene, geo, floor, 0, -13, -186)
  const surface = put(
    scene,
    new T.PlaneGeometry(2700, 2800).rotateX(Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: { pattern: { value: map }, wave: clock, tint: { value: scene.fog.color } },
      vertexShader:
        'varying vec2 v;void main(){v=(modelMatrix*vec4(position,1.)).xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 v;uniform sampler2D pattern;uniform float wave;uniform vec3 tint;
     void main(){
       vec2 p=v*.032;
       float h=texture2D(pattern,p+wave*.02).r+texture2D(pattern,p.yx*.74-wave*.028).r;
       vec2 delta=v-cameraPosition.xz;
       float sky=1.-smoothstep(12.,168.,length(delta));
       float shaft=1.-smoothstep(0.,84.,length(delta-vec2(29.,-43.)));
       gl_FragColor=vec4(tint*(1.+sky*(1.3+h*2.))+vec3(.26,.65,.69)*sky*shaft*shaft*(.88+h),1.);
     }`,
    }),
    0,
    wreck ? 47 : 27,
    0,
  )
  const groups = new Map()
  const temp = new T.Object3D()
  function place(name, x, y, z, w, h = w, d = w, angle = 0, tint = 0xffffff, tilt = 0) {
    if (!groups.has(name)) groups.set(name, [])
    temp.position.set(x, y, z)
    temp.scale.set(w, h, d)
    temp.rotation.set(0, angle, tilt)
    temp.updateMatrix()
    groups.get(name).push({ z, m: temp.matrix.clone(), tint: new T.Color(tint) })
  }
  const colors = [0xff8376, 0xffbcb3, 0xffc1ed, 0xffe0b1, 0x93ffff]
  const count = wreck ? 48 : 106
  for (let i = 0; i < count; i++) {
    const z = 108 - i * (wreck ? 4.8 : 5.85)
    for (const s of [-1, 1]) {
      const coast = wreck ? 56 : 17
      const x = s * (coast + 4 + rng() * 14)
      const h = (wreck ? 0.62 : 1) * (0.95 + 1.87 * rng())
      place(i % 2 ? 'RockA' : 'RockC', x, -13, z, 1.02, h, 1.12, rng() * 6)
      if (!wreck && i % 3 === 0) place('RockA', s * (43 + rng() * 9), -14, z, 2.36, h * 1.96, 1.7, rng() * 5)
      for (let j = 0; j < 6; j++) {
        const a = (coast - 6 + rng() * 14) * s
        const k = (wreck ? 0.52 : 1) * (0.32 + rng() * 1.86)
        const tint = colors[Math.floor(rng() * 5)]
        if (j < 2) {
          place('Coral', a, -12.6, z + rng() * 5, k, k, k, rng() * 6, tint)
          place('CoralStoneA', a, -12.75, z, 6 * k, 5 * k, 6 * k, rng() * 6)
        }
        if (j === 2) place('CoralStoneB', a, -13, z, 6 * k, 6 * k, 6 * k, rng() * 6, tint)
        const w = 0.25 + rng() * 0.59
        place('SeaweedA', a, -13.1, z + rng() * 5, w, 0.28 * k, w, rng() * 2.2)
      }
      if (i % 6 === 1 && !wreck)
        place('RuinColumn', 15 * s, -12.96, z, 1.35, 1.45, 1.45, rng() * 5, 0xc0e7df, rng() * 0.26 - 0.13)
    }
  }
  if (!wreck) {
    for (const z of [31, -114, -250, -383, -444]) {
      place('Arch', -3.5, -13, z, 2.73, 2.62, 2.15, 0, 0xfff4dc)
      place('Arch', 3.5, -12.95, z + 0.05, 2.73, 2.62, 2.15, Math.PI, 0xfff4dc)
      for (const s of [-1, 1]) {
        place('RuinColumn', s * 21, -13, z + 3, 1.9, 2.8, 2, s * 0.36)
        place('Arch', s * 31, -13, z - 17, 2, 1.75, 1.9, s * 0.72)
      }
    }
    for (const name of ['SunknShip', 'SunknShip1', 'SunknShip2'])
      place(name, -20, -13, -63, 1.05, 1.05, 1.05, 0.15)
    place('TreasureChest', 7, -12.6, 54, 1.6, 1.6, 1.6, -0.62)
  }
  const scenery = []
  for (const [name, items] of groups) {
    const src = assets.getObjectByName(name)
    shade(src.material, clock, map, name === 'SeaweedA' ? 'plant' : 'rock')
    if (name !== 'SeaweedA') src.material.side = T.FrontSide
    const group = new T.InstancedMesh(src.geometry, src.material, items.length)
    group.frustumCulled = false
    scene.add(group)
    scenery.push({ group, items })
  }
  let last = Infinity
  const swim = schools(scene, assets, rng, wreck, clock, map)
  return (t, camera) => {
    clock.value = t
    swim(t, camera)
    const z = camera.position.z
    surface.position.z = z
    if (Math.abs(z - last) < 6) return
    last = z
    for (const { group, items } of scenery) {
      let n = 0
      for (const item of items) {
        if (Math.abs(item.z - z) > 158) continue
        group.setMatrixAt(n, item.m)
        group.setColorAt(n++, item.tint)
      }
      group.count = n
      group.instanceMatrix.needsUpdate = true
      if (group.instanceColor) group.instanceColor.needsUpdate = true
    }
  }
}
