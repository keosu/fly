import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { asset } from '../../engine/assets.js'
import { group, box, batch, halo } from '../../engine/mesh.js'
import { createTokyoTower } from './tower.js'

// Source: MLIT, Project PLATEAU, Shinjuku 2025 LOD2, data651.
// Each mesh has its own origin so that the course can pass between landmarks.
function buildings(buffer, atlas) {
  atlas.flipY = false
  atlas.colorSpace = T.SRGBColorSpace
  atlas.anisotropy = 4
  const view = new DataView(buffer)
  let offset = 0
  const parts = []
  const placement = [
    [13, -19, -5, 0.083],
    [-17, -60, -6, 0.088],
    [15, -60, -6, 0.082],
    [-19, -46, -6, 0.078],
    [22, -33, -8, 0.091],
    [16, -77, -5, 0.075],
    [-16, -6, -7, 0.077],
    [-15, -89, -6, 0.077],
    [14, -44, -6, 0.082],
    [-12, -75, -7, 0.085],
    [14, -5, -5, 0.085],
    [16, -94, -6, 0.086],
  ]
  for (const [x, z, y, scale] of placement) {
    const count = view.getUint32(offset, true)
    offset += 4
    const verts = new Float32Array(count * 3),
      uv = new Float32Array(count * 2)
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < 3; j++) verts[i * 3 + j] = view.getInt16(offset + j * 2, true) / 100
      uv[i * 2] = view.getUint16(offset + 6, true) / 65535
      uv[i * 2 + 1] = view.getUint16(offset + 8, true) / 65535
      offset += 10
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(verts, 3))
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
    geo.computeVertexNormals()
    geo.scale(scale, scale, scale).translate(x, y, z)
    parts.push(geo)
  }
  const material = new T.MeshBasicMaterial({ map: atlas, side: T.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 pos, norm;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n pos=position; norm=normal;',
      )
    shader.fragmentShader =
      'varying vec3 pos, norm;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec2 wall=vec2(pos.x*.93+pos.z*1.02,pos.y)*vec2(4.1,3.3);
      float lit=fract(sin(dot(floor(wall),vec2(38.514,78.31)))*4583.78);
      float windowLight=step(.85,lit)*step(.28,fract(wall.x))*step(.58,fract(wall.y));
      vec3 tint=mix(vec3(.28,.29,.54),vec3(1.,.44,.29),smoothstep(-.4,.8,norm.x));
      diffuseColor.rgb=diffuseColor.rgb*tint+vec3(.012,.008,.034);
      diffuseColor.rgb+=vec3(1.,.44,.12)*windowLight*.54*(1.-abs(norm.y));
    `,
      )
  }
  return new T.Mesh(mergeGeometries(parts), material)
}
function overpass(g, z) {
  const structure = group(g, 0, 0, z)
  for (const s of [-1, 1]) {
    box(structure, 0x18112e, 6.9 * s, 0, 0, 0.95, 16, 1.5)
    box(structure, 0xff478c, 6.85 * s, 3.6, 0.78, 0.11, 8.8, 0.07)
    box(structure, 0xffb15f, 6.59 * s, 3.6, 0.78, 0.045, 8.8, 0.07)
    box(structure, 0x271b38, 5.9 * s, 6.8, 0, 0.68, 3.5, 1.29, -s * 0.785)
  }
  box(structure, 0x211734, 0, 8.25, 0, 48, 0.83, 2.11)
  box(structure, 0xff8338, 0, 8, 1.1, 48, 0.105, 0.065)
  box(structure, 0xfa2368, 0, 8.52, 1.1, 48, 0.044, 0.065)
  for (let i = -16; i <= 16; i++) box(structure, 0xffaf77, i, 8.24, 1.1, 0.36, 0.06, 0.076)
  batch(structure)
}
export async function tokyo(scene) {
  const loader = new T.TextureLoader()
  const [buffer, atlas, sky] = await Promise.all([
    fetch(asset('cities/shinjuku.bin')).then((r) => r.arrayBuffer()),
    loader.loadAsync(asset('cities/shinjuku.webp')),
    loader.loadAsync(asset('skies/sunset.webp')),
  ])
  sky.colorSpace = T.SRGBColorSpace
  const root = group(scene)
  const district = group(root)
  district.add(buildings(buffer, atlas))
  const tower = createTokyoTower()
  tower.scale.setScalar(0.052)
  tower.position.set(-11.7, -3, -26)
  district.add(tower)
  halo(district, 0xff4d0a, -11.7, 4.8, -24, 6, 14, 0.56)
  halo(district, 0xff4d14, -11.7, 14.27, -25.9, 0.94, 0.94)
  overpass(district, -52)
  overpass(district, -96)
  const lower = group(district)
  // A second row of offices behind the landmarks hides the base of the skyline.
  for (let i = 0; i < 11; i++) {
    for (const s of [-1, 1]) {
      const y = Math.sin(i * 7.3 + s) * 3.7 + 5.3
      const x = (23 + (i % 3)) * s
      const z = -i * 9.55
      box(lower, 0x281c39, x, y - 9, z, 7.6, 18, 8.9)
      box(lower, 0x39203f, x, y + 0.4, z, 6.8, 0.84, 7.4)
      for (let j = 0; j < 26; j++) {
        const lit = Math.sin(i * 4 + j * 6.6) > 0
        box(lower, lit ? 0xac5562 : 0x4b3a6a, x, y - 0.33 - j * 0.49, z, 7.65, 0.11, 8.96)
      }
    }
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 21; j++) {
      const y = Math.sin(j * 35 + s) * 1.99 - 1
      const x = (10 + (j % 3) * 2) * s
      box(lower, 0x231936, x, y - 5, -j * 5, 5, 10.27, 4.84)
      for (let k = 0; k < 7; k++)
        box(lower, k === 0 ? 0xff5697 : 0x7f4588, x, y - k * 0.47, -j * 5, 5.03, 0.045, 4.89)
    }
  }
  batch(lower)
  const districts = [district, district.clone(), district.clone()]
  root.add(...districts.slice(1))
  root.visible = false
  return {
    root,
    sky,
    move(distance) {
      districts.forEach((o, i) => (o.position.z = (distance % 105) - i * 105))
    },
  }
}
