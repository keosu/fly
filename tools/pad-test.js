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
    p.on('pageerror', (e) => errors.push(e))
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
  const orient = (beta, gamma) =>
    mobile.evaluate(
      ([beta, gamma]) => {
        window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta, gamma, alpha: 0 }))
      },
      [beta, gamma],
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
  await swipe('[data-key=left]', 74, 0)
  await host.waitForFunction(() => document.querySelector('#name').textContent === '深圳光潮')
  await mobile.waitForTimeout(330)
  assert.equal(await host.textContent('#name'), '深圳光潮')
  await mobile.setViewportSize({ width: 844, height: 390 })
  await swipe('.pad', 77, 0)
  await host.waitForFunction(() => document.querySelector('#name').textContent === '赤岩峡谷')
  await touch.detach()
  await mobile.evaluate(() => (window.grant = true))
  await mobile.tap('#tilt')
  await mobile.waitForTimeout(600)
  await orient(0, 0)
  console.log(await mobile.textContent('#hint'))
  await mobile.waitForFunction(() => document.querySelector('#hint').textContent.includes('回正'))
  await orient(-27, 0)
  await orient(0, 0)
  await mobile.waitForTimeout(300)
  assert.equal(await host.textContent('#name'), '赤岩峡谷')
  await mobile.tap('#action')
  await host.waitForFunction(() => document.body.dataset.state === 'run')
  await mobile.waitForFunction(() => document.querySelector('#action').textContent === '暂停游戏')
  await mobile.screenshot({ path: 'tools/pad-wide.png' })
  await orient(26, 0)
  await host.waitForFunction(() => document.querySelector('#mission span').textContent.includes('←'), null, {
    timeout: 1600,
  })
  await orient(0, 0)
  await mobile.waitForTimeout(270)
  await orient(-26, 0)
  await host.waitForFunction(() => !document.querySelector('#mission span').textContent.includes('←'), null, {
    timeout: 1200,
  })
  await orient(0, 0)
  await mobile.waitForTimeout(270)
  await orient(0, 27)
  await host.waitForFunction(() => document.querySelector('#mission span').textContent.includes('↓'), null, {
    timeout: 1300,
  })
  await orient(0, 0)
  await mobile.waitForTimeout(270)
  await orient(0, -27)
  await host.waitForFunction(() => !document.querySelector('#mission span').textContent.includes('↓'), null, {
    timeout: 1300,
  })
  await mobile.tap('#zero')
  await mobile.waitForTimeout(600)
  await orient(25, -14)
  assert.match(await mobile.textContent('#hint'), /回正/)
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
    const ok = await mobile.evaluate(() =>
      [...document.querySelectorAll('button,#hint')].every((el) => {
        const r = el.getBoundingClientRect()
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
