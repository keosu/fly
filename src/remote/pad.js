import { localDelta, preferLandscape } from '../app/landscape.js'
import { motionControls } from './tilt.js'
import { channel } from './channel.js'
preferLandscape()
const status = document.querySelector('p'),
  buttons = document.querySelectorAll('[data-key]')
let running = false
const labels = { menu: '开始游戏', run: '暂停游戏', pause: '继续游戏', over: '再来一次' }
let socket,
  retry = true
function connect() {
  socket = channel('pad')
  socket.onopen = () => socket.send(JSON.stringify({ type: 'join', id: location.hash.slice(1) }))
  socket.onmessage = (event) => {
    const msg = JSON.parse(event.data)
    if (msg.type === 'error') {
      retry = false
      status.textContent = msg.busy ? '已有遥控器连接' : '配对码已失效，请重新扫码'
      socket.close()
    }
    if (msg.type === 'state') {
      running = msg.state === 'run'
      const { kind, name, next, guidance, resume, telemetry } = msg.info || {}
      const menu = msg.state === 'menu',
        run = msg.state === 'run'
      document.querySelector('#action').textContent = next
        ? '下一世界'
        : resume
          ? '从中点继续'
          : msg.state === 'over' && !kind
            ? '确认'
            : labels[msg.state]
      status.textContent = name ? '已连接 · ' + name : '遥控已连接'
      document.getElementById('telemetry').textContent = telemetry || ''
      const nav = menu
        ? { up: '切换模式', down: '切换模式', left: '上一世界', right: '下一世界' }
        : run && kind === 'ride'
          ? { left: '左倾', right: '右倾', up: '抬头', down: '低头' }
          : run && kind === 'surf'
            ? { left: '左转', right: '右转', up: '腾跃', down: '回正' }
            : run
              ? {
                  up: kind === 'run' ? '跳跃' : kind === 'sea' ? '上浮' : '向上',
                  down: kind === 'run' ? '滑铲' : kind === 'sea' ? '下潜' : '向下',
                }
              : { down: '返回首页' }
      buttons.forEach((b) => {
        const k = b.dataset.key
        b.classList.toggle('target', run && !!guidance?.includes(k))
        b.disabled = !menu && !run && k !== 'action' && k !== 'down'
        if (k !== 'action')
          b.lastChild.textContent = nav[k] || { left: '向左', right: '向右', up: '向上' }[k]
      })
    }
  }
  socket.onclose = (e) => {
    running = false
    document.getElementById('telemetry').textContent = ''
    buttons.forEach((b) => (b.disabled = true))
    if (e.code === 4000) {
      retry = false
      status.textContent = e.reason || '已断开，请重新扫码'
    }
    if (retry) {
      status.textContent = '正在重新连接…'
      setTimeout(connect, 1300)
    }
  }
}
connect()
function send(key) {
  const target = document.querySelector('[data-key="' + key + '"]')
  if (!target || target.disabled || socket.readyState !== 1) return
  socket.send(JSON.stringify({ key }))
  target.classList.add('hit')
  setTimeout(() => target.classList.remove('hit'), 130)
  navigator.vibrate?.(18)
}
motionControls(send, () => running)
// Touch browsers may suppress the first compatibility click after a swipe.
// Invoke the action on touch release and ignore just its synthesized click.
for (const control of document.querySelectorAll('.options button,#action')) {
  let released = -Infinity
  control.addEventListener('pointerup', (e) => {
    if (!e.isPrimary || e.pointerType !== 'touch' || control.disabled) return
    const rect = control.getBoundingClientRect()
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    )
      return
    released = performance.now()
    control.click()
  })
  control.addEventListener(
    'click',
    (e) => {
      if (e.detail > 0 && performance.now() - released < 600) e.stopImmediatePropagation()
    },
    true,
  )
}
const pad = document.querySelector('.pad')
let press
function swipe(e) {
  if (!press || press.id !== e.pointerId || press.sent) return
  const [x, y] = localDelta(e.clientX - press.x, e.clientY - press.y)
  if (Math.max(Math.abs(x), Math.abs(y)) < 24) return
  press.sent = true
  send(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up')
}
pad.onpointerdown = (e) => {
  if (e.button !== 0 || !e.isPrimary) return
  const key = e.target.closest('[data-key]')?.dataset.key
  press = { id: e.pointerId, key, x: e.clientX, y: e.clientY }
  pad.setPointerCapture(e.pointerId)
}
pad.onpointermove = swipe
pad.onpointerup = (e) => {
  if (!press || press.id !== e.pointerId) return
  swipe(e)
  if (!press.sent && press.key) send(press.key)
  press = null
}
pad.onpointercancel = pad.onlostpointercapture = () => {
  press = null
}
buttons.forEach((b) => {
  b.onclick = (e) => {
    if (e.detail === 0 || b.id === 'action') send(b.dataset.key)
  }
})
const wide = document.querySelector('#wide')
function layout() {
  wide.textContent = document.fullscreenElement ? '退出全屏' : '全屏'
  wide.hidden = !document.fullscreenEnabled
}
wide.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
  } catch {
    wide.textContent = '不可用'
  }
}
layout()
document.addEventListener('fullscreenchange', layout)
window.addEventListener('contextmenu', (e) => e.preventDefault())
