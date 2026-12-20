import { channel, staticSite } from './channel.js'
const el = (id) => document.getElementById(id)
const dialog = el('remote')
export function controller(input, getState, getInfo) {
  let ws,
    links = [],
    connected = false
  let previous,
    lastUpdate = 0
  const sendState = (periodic = false) => {
    if (ws?.readyState !== 1) return
    const now = performance.now()
    if (periodic && (!connected || now - lastUpdate < 80)) return
    lastUpdate = now
    const packet = JSON.stringify({ state: getState(), info: getInfo() })
    if (!periodic || packet !== previous) ws.send(packet)
    previous = packet
  }
  const status = (msg, show = false) => {
    el('message').textContent = msg
    el('connect').classList.toggle('connected', connected)
    el('connect').querySelector('span').textContent = connected ? '遥控已连接' : '手机遥控'
    el('qr').hidden = el('link').hidden = !show
    el('addresses').hidden = !show || links.length < 2
    el('disconnect').hidden = !connected
  }
  function code() {
    if (!links.length) return status('未找到局域网地址，请先连接 Wi-Fi 并重新打开遥控。')
    status(
      staticSite ? '请在同一 Wi-Fi 下扫码，通过 PeerJS 配对并直连' : '连接同一 Wi-Fi，用手机浏览器扫码',
      true,
    )
    el('qr').src = links[el('addresses').selectedIndex].qr
    el('link').textContent = '复制遥控链接'
  }
  function start() {
    ws = channel('host')
    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'host' }))
      sendState()
    }
    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data)
      if (msg.type === 'links') {
        links = msg.links
        el('addresses').replaceChildren(...links.map((l) => new Option(l.ip)))
        code()
      }
      if (msg.type === 'connected') {
        connected = true
        sendState()
        status('手机已连接，使用手机上的按键操控游戏。')
        dialog.close()
      }
      if (msg.type === 'disconnected') {
        connected = false
        if (getState() === 'run') input('action')
        code()
      }
      if (msg.type === 'input' && !dialog.open) input(msg.key)
    }
    ws.onclose = (event) => {
      if (connected && getState() === 'run') input('action')
      connected = false
      ws = null
      status(event.reason || '连接已关闭，重新打开遥控可再次配对。')
    }
  }
  el('connect').onclick = () => {
    if (getState() === 'run') input('action')
    dialog.showModal()
    if (!ws) {
      status('正在生成配对码…')
      start()
    }
  }
  el('addresses').onchange = code
  el('dismiss').onclick = () => dialog.close()
  dialog.addEventListener('close', () => {
    if (!connected) ws?.close()
  })
  el('disconnect').onclick = () => {
    ws?.close()
    dialog.close()
  }
  el('link').onclick = async () => {
    const url = links[el('addresses').selectedIndex].url
    try {
      await navigator.clipboard.writeText(url)
      el('link').textContent = '已复制'
    } catch {
      window.prompt('复制遥控链接', url)
    }
  }
  return sendState
}
