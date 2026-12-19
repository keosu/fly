import { createHash } from 'node:crypto'
import { readdir, copyFile, cp, readFile, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const dist = join(root, 'dist')
await rm(dist, { recursive: true, force: true })
await cp(join(root, 'public'), dist, { recursive: true })
const vendor = {
  'three.js': 'three/build/three.module.js',
  'three.core.js': 'three/build/three.core.js',
  'merge.js': 'three/examples/jsm/utils/BufferGeometryUtils.js',
  'display.woff2': '@fontsource/orbitron/files/orbitron-latin-900-normal.woff2',
  'numeric.woff2': '@fontsource/exo-2/files/exo-2-latin-800-italic.woff2',
  'peerjs.min.js': 'peerjs/dist/peerjs.min.js',
  'qr.js': 'qrcode-generator/dist/qrcode.mjs',
}
for (const [name, src] of Object.entries(vendor)) {
  await copyFile(join(root, 'node_modules', src), join(dist, name))
}
const notices = []
for (const pkg of [
  'three',
  '@fontsource/orbitron',
  '@fontsource/exo-2',
  'peerjs',
  'peerjs-js-binarypack',
  'eventemitter3',
  '@msgpack/msgpack',
  'webrtc-adapter',
  'sdp',
]) {
  const path = join(root, 'node_modules', pkg, pkg === 'webrtc-adapter' ? 'LICENSE.md' : 'LICENSE')
  notices.push(pkg + '\n' + (await readFile(path, 'utf8')))
}
notices.push(
  'qrcode-generator\nCopyright (c) 2009 Kazuhiko Arase\n' +
    notices[0].slice(notices[0].indexOf('Permission is hereby granted')),
)
await writeFile(join(dist, 'licenses.txt'), notices.join('\n\n'))
for (const page of ['index.html', 'pad.html']) {
  const path = join(dist, page)
  const src = await readFile(path, 'utf8')
  await writeFile(path, src.replace('<html ', '<html data-pages '))
}
const credits = join(dist, 'credits.html')
await writeFile(
  credits,
  (await readFile(credits, 'utf8')).replace(
    '</html>',
    '<p><a href="./licenses.txt">第三方库与字体许可</a></p></html>',
  ),
)
await writeFile(join(dist, '.nojekyll'), '')
// The unshaded source maps are only needed by the offline asset pipeline.
for (const id of ['alps', 'canyon', 'isle']) await rm(join(dist, id + '.webp'))
const assets = (await readdir(dist)).filter((name) => !name.startsWith('.') && name !== 'sw.js').sort()
const hash = createHash('sha256')
for (const asset of assets) hash.update(asset).update(await readFile(join(dist, asset)))
const sw = await readFile(join(root, 'tools', 'sw-template.js'), 'utf8')
const version = hash.update(sw).digest('hex').slice(0, 16)
await writeFile(
  join(dist, 'sw.js'),
  "const CACHE='" + version + "',ASSETS=" + JSON.stringify(assets) + '\n' + sw,
)
console.log('Static site ready in dist/', version)
