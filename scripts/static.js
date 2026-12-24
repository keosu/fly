import { readFile } from 'node:fs/promises'

const types = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css',
  txt: 'text/plain; charset=utf-8',
  json: 'application/json',
  webmanifest: 'application/manifest+json',
  webp: 'image/webp',
  png: 'image/png',
  svg: 'image/svg+xml',
  glb: 'model/gltf-binary',
  wasm: 'application/wasm',
  woff2: 'font/woff2',
}
// Plain nested names only. Dot segments and hidden files never reach the disk.
export const safePath = (path) => /^(?:\/[\w-][\w.-]*)+$/.test(path)
export async function sendFile(res, file) {
  try {
    const data = await readFile(file)
    res.writeHead(200, {
      'Content-Type': types[file.pathname.split('.').pop()] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(data)
  } catch {
    res.writeHead(404).end()
  }
}
