import { createHash } from 'node:crypto'
import { copyFile, cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join, relative, sep } from 'node:path'
import { vendor } from './vendor.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const dist = join(root, 'dist')
await rm(dist, { recursive: true, force: true })
await cp(join(root, 'public'), dist, { recursive: true })
await cp(join(root, 'src'), join(dist, 'src'), { recursive: true })
for (const [name, src] of Object.entries(vendor)) {
  await mkdir(dirname(join(dist, name)), { recursive: true })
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
// Every published file is precached for offline play.
const entries = await readdir(dist, { recursive: true, withFileTypes: true })
const assets = entries
  .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
  .map((entry) => relative(dist, join(entry.parentPath, entry.name)).split(sep).join('/'))
  .sort()
const hash = createHash('sha256')
for (const asset of assets) hash.update(asset).update(await readFile(join(dist, asset)))
const sw = await readFile(join(root, 'scripts', 'sw-template.js'), 'utf8')
const version = hash.update(sw).digest('hex').slice(0, 16)
await writeFile(
  join(dist, 'sw.js'),
  "const CACHE='" + version + "',ASSETS=" + JSON.stringify(assets) + '\n' + sw,
)
console.log('Static site ready in dist/', version)
