// The local server handles pairing. The static build uses WebRTC data channels.
export const staticSite = document.documentElement.hasAttribute('data-pages')

export function channel(role) {
  if (!staticSite) {
    const url = new URL('./socket', location.href)
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    return new WebSocket(url)
  }
  return directChannel(role)
}

function directChannel(role) {
  let peer, active, timer, state, failure
  const host = role === 'host'
  const emit = (data) => socket.onmessage?.({ data: JSON.stringify(data) })
  const socket = {
    readyState: 0,
    send(raw) {
      const msg = JSON.parse(raw)
      if (host && msg.state) state = { type: 'state', ...msg }
      if (active?.open && !msg.type) active.send(host ? state : { type: 'input', key: msg.key })
    },
    close(reason) {
      if (socket.readyState === 3) return
      socket.readyState = 3
      clearTimeout(timer)
      if (host && active?.open) active.send({ type: 'stop' })
      peer?.destroy()
      socket.onclose?.({ code: 4000, reason })
    },
  }
  function fail() {
    if (socket.readyState !== 3) socket.close(failure || '配对失败，请检查网络后重新扫码。')
  }
  function bind(conn) {
    conn.on('open', () => {
      if (active?.open && conn !== active) {
        conn.send({ type: 'error', busy: true })
        return
      }
      active = conn
      clearTimeout(timer)
      if (host) {
        emit({ type: 'connected' })
        conn.send(state)
      }
    })
    conn.on('data', (msg) => {
      if (active !== conn) return
      if (host) {
        if (msg?.type === 'input' && ['up', 'down', 'left', 'right', 'action'].includes(msg.key)) emit(msg)
      } else if (msg?.type === 'state') {
        emit(msg)
      } else if (msg?.type === 'error' || msg?.type === 'stop') {
        socket.close(msg.busy ? '已有遥控器连接' : '已断开，请重新扫码')
      }
    })
    const disconnect = () => {
      if (socket.readyState === 3 || conn !== active) return
      active = null
      if (host) emit({ type: 'disconnected' })
      else socket.close('连接已断开，请重新扫码')
    }
    conn.on('close', disconnect)
    conn.on('error', disconnect)
  }
  async function init() {
    timer = setTimeout(fail, 17000)
    const [_, qr] = await Promise.all([import('../../vendor/peerjs.min.js'), host ? import('../../vendor/qr.js') : null])
    if (socket.readyState === 3) return
    const id = crypto.randomUUID()
    peer = new window.Peer(id, {
      secure: true,
      config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] },
    })
    peer.on('error', (err) => {
      if (err.type === 'peer-unavailable') failure = '配对码已过期，请重新扫码'
      if (!active?.open) fail()
    })
    peer.on('disconnected', () => {
      if (!peer.destroyed && !active?.open) fail()
    })
    if (host) peer.on('connection', bind)
    peer.on('open', () => {
      socket.readyState = 1
      socket.onopen?.()
      if (host) {
        clearTimeout(timer)
        const url = new URL('./pad.html', location.href)
        url.hash = id
        const code = qr.default(0, 'M')
        code.addData(url.href)
        code.make()
        emit({ type: 'links', links: [{ url: url.href, ip: 'WebRTC', qr: code.createDataURL(7, 28) }] })
      } else {
        const target = location.hash.slice(1)
        if (!/^[0-9a-f-]{36}$/.test(target)) return fail()
        bind(peer.connect(target, { reliable: true, serialization: 'json' }))
      }
    })
  }
  init().catch(fail)
  return socket
}
