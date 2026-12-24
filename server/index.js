import http from 'node:http'
import { networkInterfaces } from 'node:os'
import { randomBytes } from 'node:crypto'
import { WebSocketServer, WebSocket } from 'ws'
import QRCode from 'qrcode'
import { safePath, sendFile } from '../scripts/static.js'
import { vendor } from '../scripts/vendor.js'

const port = Number(process.env.PORT || 4173)
const addresses = Object.values(networkInterfaces())
  .flat()
  .filter((n) => !n.internal && n.family === 'IPv4' && !n.address.startsWith('169.254.'))
  .map((n) => n.address)
const root = new URL('../', import.meta.url)
// Mirrors the layout of dist/: public files at the root, src/ and vendor/ beside them.
function locate(path) {
  if (Object.hasOwn(vendor, path)) return 'node_modules/' + vendor[path]
  return path.startsWith('src/') ? path : 'public/' + path
}
const server = http.createServer(async (req, res) => {
  let path = req.url.split('?')[0]
  if (path === '/') path = '/index.html'
  if (path === '/pad') path = '/pad.html'
  if (!safePath(path)) return res.writeHead(404).end()
  await sendFile(res, new URL(locate(path.slice(1)), root))
})
const rooms = new Map()
const sockets = new WebSocketServer({ server, path: '/socket', maxPayload: 512 })
const send = (ws, data) => {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data))
}
sockets.on('connection', (ws, req) => {
  if (req.headers.origin !== 'http://' + req.headers.host) return ws.close()
  let room
  ws.alive = true
  ws.on('pong', () => (ws.alive = true))
  ws.on('message', async (raw) => {
    let msg
    try {
      msg = JSON.parse(raw)
    } catch {
      return
    }
    if (!room && msg?.type === 'host') {
      const id = randomBytes(16).toString('hex')
      room = { id, host: ws, state: 'menu' }
      rooms.set(id, room)
      const candidates = [...new Set([req.headers.host.split(':')[0], ...addresses])].filter((s) =>
        addresses.includes(s),
      )
      const links = await Promise.all(
        candidates.map(async (ip) => {
          const url = 'http://' + ip + ':' + port + '/pad#' + id
          return { url, ip, qr: await QRCode.toDataURL(url, { width: 320, margin: 2 }) }
        }),
      )
      send(ws, { type: 'links', links })
    } else if (!room && msg?.type === 'join') {
      const target = rooms.get(msg.id)
      if (!target || target.pad) return send(ws, { type: 'error', busy: !!target })
      room = target
      room.pad = ws
      send(room.host, { type: 'connected' })
      send(ws, { type: 'state', state: room.state, info: room.info })
    } else if (room && ws === room.host && ['menu', 'run', 'pause', 'over'].includes(msg?.state)) {
      room.state = msg.state
      room.info = msg.info
      send(room.pad, { type: 'state', state: room.state, info: room.info })
    } else if (room && ws === room.pad && ['left', 'right', 'up', 'down', 'action'].includes(msg?.key)) {
      send(room.host, { type: 'input', key: msg.key })
    }
  })
  ws.on('close', () => {
    if (!room) return
    if (ws === room.host) {
      rooms.delete(room.id)
      room.pad?.close(4000)
    } else {
      room.pad = null
      send(room.host, { type: 'disconnected' })
    }
  })
})
setInterval(() => {
  for (const ws of sockets.clients) {
    if (!ws.alive) ws.terminate()
    else {
      ws.alive = false
      ws.ping()
    }
  }
}, 12000).unref()
server.listen(port, '0.0.0.0', () => console.log('NEON RUSH  http://localhost:' + port, addresses))
