import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import fs from 'node:fs'
import * as T from 'three'
globalThis.window = { innerWidth: 1280, innerHeight: 720 }
T.TextureLoader.prototype.load = function () {
  return new T.Texture()
}
const b = fs.readFileSync('tools/cache/gaskin.fbx')
const f = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')
f.updateMatrixWorld()

import { gzipSync } from 'node:zlib'
// Keep the two continuous photogrammetric meshes. Quantize FBX positions and UVs.
const out = []
f.traverse((o) => {
  if (!o.isMesh || !['exterieur_VERY_LOWPOLY', 'intérieur_LOWPOLY'].includes(o.name)) return
  const g = o.geometry.applyMatrix4(o.matrixWorld)
  const { position, uv } = g.attributes
  const count = position.count
  const data = Buffer.alloc(4 + count * 10)
  data.writeUInt32LE(count)
  for (let j = 0; j < count; j++) {
    for (let i = 0; i < 3; i++)
      data.writeInt16LE(Math.round(position.array[j * 3 + i] * 10), 4 + j * 10 + i * 2)
    for (let i = 0; i < 2; i++)
      data.writeUInt16LE(Math.round(uv.array[j * 2 + i] * 65535) & 65535, 10 + j * 10 + i * 2)
  }
  out.push(data)
})
if (out.length !== 2) throw Error('Missing mesh')
fs.writeFileSync('public/assets/models/wreck.gz', gzipSync(Buffer.concat(out)))
