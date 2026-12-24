import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const url = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 4173) + '/'
const errors = []
try {
  const host = await browser.newPage({ permissions: ['clipboard-read', 'clipboard-write'] })
  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  for (const p of [host, mobile]) {
    p.setDefaultTimeout(17000)
    p.on('pageerror', (e) => {
      console.error(e)
      errors.push(e)
    })
    p.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text().slice(0, 800))
    })
  }
  await host.goto(url)
  await host.waitForFunction(() => window.done)
  await host.click('#connect')
  await host.click('#link')
  const link = new URL(await host.evaluate(() => navigator.clipboard.readText()))
  if (!process.env.GAME_URL) link.hostname = 'localhost'
  await mobile.addInitScript(() => {
    // Simulate iOS permission decisions and a clockwise screen rotation.
    window.grant = false
    Object.defineProperty(DeviceOrientationEvent, 'requestPermission', {
      value: async () => (window.grant ? 'granted' : 'denied'),
    })
    Object.defineProperty(screen.orientation, 'angle', { get: () => (innerWidth > innerHeight ? 90 : 0) })
  })
  await mobile.goto(link.href)
  await mobile.waitForSelector('#action:enabled')
  await mobile.tap('#tilt')
  await mobile.waitForFunction(() => document.querySelector('#hint').textContent.includes('未获'))
  const orient = (beta, gamma, duration = 175) =>
    mobile.evaluate(
      async ([beta, gamma, duration]) => {
        const start = performance.now()
        do {
          window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta, gamma, alpha: 0 }))
          await new Promise((r) => setTimeout(r, 16))
        } while (performance.now() - start < duration)
      },
      [beta, gamma, duration],
    )
  const touch = await mobile.context().newCDPSession(mobile)
  const swipe = async (key, dx, dy) => {
    const box = await mobile.locator(key).boundingBox()
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2
    for (const [type, points] of [
      ['touchStart', [{ x, y }]],
      ['touchMove', [{ x: x + dx, y: y + dy }]],
      ['touchEnd', []],
    ]) {
      await touch.send('Input.dispatchTouchEvent', { type, touchPoints: points })
    }
  }
  await swipe('[data-key=left]', 0, 74)
  await host.waitForFunction(() => document.querySelector('#name').textContent === '深圳光潮')
  await mobile.waitForTimeout(330)
  assert.equal(await host.textContent('#name'), '深圳光潮')
  await mobile.setViewportSize({ width: 844, height: 390 })
  await mobile.waitForFunction(
    () => innerWidth > innerHeight && getComputedStyle(document.body).transform === 'none',
  )
  await mobile.waitForTimeout(160)
  await swipe('.pad', 77, 0)
  await host.waitForFunction(() => document.querySelector('#name').textContent === '赤岩峡谷')
  await touch.detach()
  await mobile.evaluate(() => (window.grant = true))
  await mobile.tap('#tilt')
  await mobile.waitForTimeout(220)
  await orient(0, 0, 510)
  const phase = () => mobile.getAttribute('#gauge', 'data-phase')
  assert.equal(await phase(), 'ready')
  await orient(-40, 0)
  await orient(0, 0, 270)
  assert.equal(await host.textContent('#name'), '赤岩峡谷')
  await mobile.tap('#action')
  await host.waitForFunction(() => document.body.dataset.state === 'run')
  await mobile.waitForFunction(() => document.querySelector('#action').textContent === '暂停游戏')
  await orient(22, 0)
  assert.equal(await phase(), 'ready')
  await orient(40, 0)
  await mobile.waitForSelector('[data-key=left].target', { timeout: 1400 })
  await mobile.screenshot({ path: 'tests/output/pad-wide.png' })
  await orient(-42, 0)
  assert.equal(await phase(), 'return')
  assert.match(await host.textContent('#mission span'), /←/)
  await orient(0, 0, 275)
  assert.equal(await phase(), 'ready')
  await orient(-40, 0)
  await mobile.waitForSelector('[data-key=left].target', { state: 'detached', timeout: 1500 })
  await orient(0, 0, 270)
  await orient(0, 40)
  await mobile.waitForSelector('[data-key=down].target', { timeout: 1500 })
  await orient(0, 0, 270)
  await orient(0, -40)
  await mobile.waitForSelector('[data-key=down].target', { state: 'detached', timeout: 1500 })
  await mobile.tap('#zero')
  await mobile.waitForTimeout(220)
  await orient(25, -14, 510)
  assert.equal(await phase(), 'ready')
  await mobile.tap('#sensitivity')
  assert.match(await mobile.textContent('#sensitivity'), /38°/)
  assert.equal(await phase(), 'calibrate')
  await mobile.tap('#tilt')
  assert.equal(await mobile.getAttribute('#tilt', 'aria-pressed'), 'false')
  await mobile.tap('#action')
  await host.waitForFunction(() => document.body.dataset.state === 'pause')
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [390, 844],
    [844, 390],
    [768, 1024],
  ]) {
    await mobile.setViewportSize({ width, height })
    if (width === 320) await mobile.screenshot({ path: 'tests/output/pad-turn.png' })
    const ok = await mobile.evaluate(() =>
      [...document.querySelectorAll('button,#hint')].every((el) => {
        const r = el.getBoundingClientRect()
        if (el.id === 'action' && (innerWidth < innerHeight ? r.width > r.height : r.width < r.height))
          return false
        return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1
      }),
    )
    assert.ok(ok, width + ' × ' + height)
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS: denied permission, swipe over a button, landscape, four tilt directions, calibration, pause and safe bounds',
  )
} finally {
  await browser.close()
}
