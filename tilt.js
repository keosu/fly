// Earth vertical expressed in device coordinates (DeviceOrientation Z-X'-Y'').
// Alpha cancels out. Rotate by the screen angle before measuring relative tilt.
const rad = Math.PI / 180
export function vertical(beta, gamma, angle) {
  const b = beta * rad,
    g = gamma * rad,
    a = angle * rad
  const x = -Math.cos(b) * Math.sin(g),
    y = Math.sin(b)
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), Math.cos(b) * Math.cos(g)]
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const normalized = (v) => v.map((x) => x / Math.hypot(...v))
export class Tilt {
  constructor() {
    this.reset()
  }
  reset() {
    this.base = null
    this.armed = false
    this.last = -Infinity
    this.orientation = null
  }
  sample(beta, gamma, angle, now) {
    if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return
    const v = vertical(beta, gamma, angle)
    if (!this.base || angle !== this.orientation) {
      this.orientation = angle
      this.base = v
      // Use the tangent plane at the player's neutral grip. This also works
      // when a player holds the phone upright instead of resting it flat.
      const [x, y, z] = v
      this.right = Math.abs(x) < 0.98 ? normalized([1 - x * x, -x * y, -x * z]) : normalized([z, 0, -x])
      const [i, j, k] = this.right
      this.top = [y * k - z * j, z * i - x * k, x * j - y * i]
      this.armed = true
      return
    }
    const forward = dot(v, this.base)
    const horizontal = -Math.atan2(dot(v, this.right), forward) / rad
    const pitch = -Math.atan2(dot(v, this.top), forward) / rad
    const size = Math.max(Math.abs(horizontal), Math.abs(pitch))
    if (size < 7) this.armed = true
    if (!this.armed || size < 16 || now - this.last < 230) return
    this.armed = false
    this.last = now
    return Math.abs(horizontal) > Math.abs(pitch)
      ? horizontal > 0
        ? 'right'
        : 'left'
      : pitch > 0
        ? 'up'
        : 'down'
  }
}
export function motionControls(send, playing) {
  const toggle = document.getElementById('tilt'),
    neutral = document.getElementById('zero')
  const tip = document.getElementById('hint')
  const tracker = new Tilt()
  let enabled = false,
    timer,
    settle = 0
  function stop(text) {
    enabled = false
    clearTimeout(timer)
    window.removeEventListener('deviceorientation', read)
    toggle.setAttribute('aria-pressed', 'false')
    toggle.textContent = '开启体感'
    neutral.disabled = true
    tracker.reset()
    tip.textContent = text
  }
  function calibrate() {
    if (!enabled) return
    tracker.reset()
    settle = performance.now() + 440
    tip.textContent = '握稳手机，正在校准…'
    clearTimeout(timer)
    timer = setTimeout(() => stop('未收到传感器数据，请检查权限或使用滑动'), 4200)
  }
  function read(e) {
    if (!enabled || document.hidden || !Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return
    const now = performance.now()
    if (now < settle) return
    clearTimeout(timer)
    const angle = screen.orientation?.angle ?? window.orientation ?? 0
    if (!tracker.base) tip.textContent = '游戏中左右倾斜 · 前倾 ↑ 后仰 ↓ · 回正后再倾斜'
    const key = tracker.sample(e.beta, e.gamma, angle, now)
    if (key && playing()) send(key)
  }
  toggle.onclick = async () => {
    if (enabled) return stop('轻点方向键，或在方向盘区域滑动')
    const sensor = window.DeviceOrientationEvent
    if (!window.isSecureContext) return stop('体感需要 HTTPS，请用线上版扫码，或继续滑动')
    if (!sensor) return stop('当前浏览器不支持体感，请使用滑动')
    toggle.disabled = true
    try {
      if (
        typeof sensor.requestPermission === 'function' &&
        (await sensor.requestPermission()) !== 'granted'
      ) {
        return stop('未获运动权限，仍可用按键或滑动')
      }
      enabled = true
      toggle.textContent = '关闭体感'
      toggle.setAttribute('aria-pressed', 'true')
      neutral.disabled = false
      calibrate()
      window.addEventListener('deviceorientation', read)
    } catch {
      stop('无法开启体感，请检查浏览器运动权限')
    } finally {
      toggle.disabled = false
    }
  }
  neutral.onclick = calibrate
  screen.orientation?.addEventListener?.('change', calibrate)
  window.addEventListener('orientationchange', calibrate)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) calibrate()
  })
  window.addEventListener('pagehide', () => stop('轻点方向键，或在方向盘区域滑动'))
}
