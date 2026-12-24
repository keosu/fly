import { sensorAngle } from '../app/landscape.js'

// Earth vertical in screen coordinates (W3C Z-X'-Y''). Compass heading cancels.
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
const mix = (a, b, k) => normalized(a.map((v, i) => v + (b[i] - v) * k))
const steps = [22, 30, 38]
const centre = 10
export class Tilt {
  constructor(threshold = 30) {
    this.threshold = threshold
    this.reset()
  }
  reset() {
    this.base = null
    this.phase = 'calibrate'
    this.orientation = null
    this.x = this.y = 0
    this.candidate = null
    this.released = null
    this.samples = 0
  }
  calibrate(v, now) {
    // Average only a stable interval. A changing grip restarts the interval.
    if (!this.samples || dot(this.origin, v) < Math.cos(5 * rad)) {
      this.origin = v
      this.steadyFrom = now
      this.average = v
      this.samples = 1
      return
    }
    this.average = mix(this.average, v, 1 / ++this.samples)
    if (now - this.steadyFrom < 380 || this.samples < 4) return
    this.base = this.filtered = this.average
    const [x, y, z] = this.base
    this.right = Math.abs(x) < 0.98 ? normalized([1 - x * x, -x * y, -x * z]) : normalized([z, 0, -x])
    const [i, j, k] = this.right
    this.top = [y * k - z * j, z * i - x * k, x * j - y * i]
    this.phase = 'ready'
  }
  sample(beta, gamma, angle, now) {
    if (![beta, gamma, angle, now].every(Number.isFinite)) return
    const v = vertical(beta, gamma, angle)
    if (this.orientation !== angle) {
      this.reset()
      this.orientation = angle
    }
    const elapsed = now - this.timestamp
    this.timestamp = now
    if (!this.base) return this.calibrate(v, now)
    // The time constant is independent of the sensor's frame rate.
    if (elapsed > 210) {
      this.candidate = null
      this.released = null
    }
    this.filtered = mix(this.filtered, v, 1 - Math.exp(-Math.max(0, elapsed) / 32))
    const forward = dot(this.filtered, this.base)
    this.x = -Math.atan2(dot(this.filtered, this.right), forward) / rad
    this.y = -Math.atan2(dot(this.filtered, this.top), forward) / rad
    const ax = Math.abs(this.x),
      ay = Math.abs(this.y)
    if (this.phase === 'return') {
      // Never chain a left tilt straight into a right tilt, even on a fast recoil.
      if (forward < Math.cos(centre * rad) || dot(v, this.base) < Math.cos(centre * rad)) {
        this.released = null
      } else {
        this.released ??= now
        if (now - this.released >= 125) {
          this.phase = 'ready'
          this.released = null
        }
      }
      return
    }
    const dominant = Math.max(ax, ay)
    if (dominant < this.threshold - 0.25 || Math.abs(ax - ay) < 5 || forward < 0) {
      this.candidate = null
      return
    }
    const dir = ax > ay ? (this.x > 0 ? 'right' : 'left') : this.y > 0 ? 'up' : 'down'
    if (this.candidate !== dir) {
      this.candidate = dir
      this.since = now
    } else if (now - this.since >= 44) {
      this.phase = 'return'
      this.candidate = null
      return dir
    }
  }
}
export function motionControls(send, playing) {
  const el = (id) => document.getElementById(id)
  const toggle = el('tilt'),
    neutral = el('zero'),
    sensitivity = el('sensitivity')
  const tip = el('hint'),
    gauge = el('gauge'),
    marker = el('pointer'),
    degrees = el('degrees')
  const saved = Number(localStorage.getItem('neon-tilt'))
  const tracker = new Tilt(steps.includes(saved) ? saved : 30)
  let enabled = false,
    timer,
    settle = 0,
    quiet,
    last
  function feedback() {
    const state = enabled ? tracker.phase : 'off'
    const angle =
      state === 'return'
        ? Math.ceil(Math.acos(Math.min(1, Math.max(-1, dot(tracker.filtered, tracker.base)))) / rad)
        : Math.round(Math.max(Math.abs(tracker.x), Math.abs(tracker.y)))
    const radius = Math.max(tracker.threshold, Math.hypot(tracker.x, tracker.y))
    marker.style.transform =
      'translate(' + (tracker.x / radius) * 220 + '%,' + (-tracker.y / radius) * 220 + '%)'
    const label = enabled && tracker.base ? angle + '°' : ''
    if (degrees.textContent !== label) degrees.textContent = label
    if (gauge.dataset.phase === state) return
    gauge.dataset.phase = state
    if (state === 'calibrate') tip.textContent = '横握手机，保持不动…'
    if (state === 'ready') tip.textContent = '已回正 · 前倾 ↑ 后仰 ↓ · 左右倾斜转向'
    if (state === 'return') tip.textContent = '请回正至 10° 内，等待指示灯变绿'
  }
  function stop(text) {
    enabled = false
    clearTimeout(timer)
    clearTimeout(quiet)
    window.removeEventListener('deviceorientation', read)
    toggle.setAttribute('aria-pressed', 'false')
    toggle.textContent = '开启体感'
    neutral.disabled = true
    tracker.reset()
    feedback()
    tip.textContent = text
  }
  function calibrate(reuse = false) {
    if (!enabled) return
    tracker.reset()
    clearTimeout(quiet)
    const now = performance.now()
    if (!reuse || !last || now - last.time > 1200) last = null
    else last.time = now
    settle = now + 150
    if (last) quiet = setTimeout(tick, 155)
    feedback()
    clearTimeout(timer)
    timer = setTimeout(
      () => stop(tracker.samples ? '校准时请握稳，再开启体感' : '未收到传感器数据，请检查权限或滑动操作'),
      6200,
    )
  }
  // Some browsers stop emitting events when the phone is still. Complete
  // calibration and the return dwell from the last valid pose in that case.
  function tick() {
    const now = performance.now()
    if (!enabled || document.hidden || !last) return
    if (now >= settle) {
      const key = tracker.sample(last.beta, last.gamma, last.angle, now)
      if (tracker.base) clearTimeout(timer)
      feedback()
      if (key && playing()) send(key)
    }
    if (now - last.time < 900) quiet = setTimeout(tick, 40)
  }
  function read(e) {
    if (!Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return
    last = { beta: e.beta, gamma: e.gamma, angle: sensorAngle(), time: performance.now() }
    clearTimeout(quiet)
    tick()
  }
  function label() {
    sensitivity.textContent = '幅度 ' + tracker.threshold + '°'
    sensitivity.title = '切换触发角度 22° / 30° / 38°'
  }
  label()
  sensitivity.onclick = () => {
    tracker.threshold = steps[(steps.indexOf(tracker.threshold) + 1) % steps.length]
    localStorage.setItem('neon-tilt', tracker.threshold)
    label()
    calibrate(true)
  }
  toggle.onclick = async () => {
    if (enabled) return stop('点按或滑动方向盘 · 幅度键切换触发角度')
    const sensor = window.DeviceOrientationEvent
    if (!window.isSecureContext) return stop('体感需要 HTTPS，请用线上版扫码或滑动操作')
    if (!sensor) return stop('浏览器不支持体感，请滑动操作')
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
      stop('体感不可用，请检查运动权限')
    } finally {
      toggle.disabled = false
    }
  }
  neutral.onclick = () => calibrate(true)
  screen.orientation?.addEventListener?.('change', () => calibrate())
  window.addEventListener('orientationchange', () => calibrate())
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) calibrate()
  })
  window.addEventListener('pagehide', () => stop('点按或滑动方向盘'))
  feedback()
}
