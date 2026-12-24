import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const root = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 4173) + '/'
const errors = []
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  page.on('pageerror', (e) => errors.push(e))
  await page.goto(root + '?worlds')
  await page.waitForSelector('#atlas[open]')
  assert.equal(await page.locator('#cards button').count(), 16)
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [768, 1024],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    const visible = await page.evaluate(() => {
      const atlas = document.querySelector('#atlas')
      const r = atlas.getBoundingClientRect()
      return (
        atlas.scrollHeight === atlas.clientHeight &&
        atlas.scrollWidth === atlas.clientWidth &&
        r.left >= 0 &&
        r.top >= 0 &&
        r.right <= innerWidth &&
        r.bottom <= innerHeight &&
        [...document.querySelectorAll('#cards button')].every((b) => {
          const box = b.getBoundingClientRect()
          return (
            document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('button') === b
          )
        })
      )
    })
    assert.ok(visible, width + ' × ' + height)
  }
  await page.screenshot({ path: 'tests/output/atlas-turn.png' })
  await page.locator('#cards button').nth(10).tap()
  await page.waitForFunction(() => document.querySelector('#name').textContent === '极光回旋')
  await page.screenshot({ path: 'tests/output/home-turn.png' })
  await page.tap('#full')
  await page.waitForFunction(() => document.fullscreenElement || document.getElementById('install-help').open)
  if (await page.evaluate(() => !!document.fullscreenElement)) {
    console.log('PASS fullscreen')
    await page.tap('#full')
    await page.waitForFunction(() => !document.fullscreenElement)
  } else await page.tap('#close-help')
  await page.tap('#start')
  await page.waitForSelector('#cue:not([hidden])')
  const dir = await page.textContent('#cue')
  const [x, y] = { '↑': [0, -60], '↓': [0, 60], '←': [-60, 0], '→': [60, 0] }[dir]
  const touch = await page.context().newCDPSession(page)
  const send = (type, x, y) =>
    touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  await send('touchStart', 180, 450)
  await send('touchMove', 180 - y, 450 + x)
  await send('touchEnd')
  await page.waitForFunction(() => document.getElementById('count').textContent === '1 / 18')
  await touch.detach()
  await page.waitForTimeout(160)
  await page.tap('#stop')
  await page.waitForSelector('[data-state="pause"]', { state: 'attached', timeout: 3000 })
  await page.screenshot({ path: 'tests/output/pause-turn.png' })
  await page.tap('#back', { timeout: 3000 })
  await page.setViewportSize({ width: 844, height: 390 })
  await page.tap('#worlds')
  await page.locator('#cards button').nth(3).tap()
  await page.waitForFunction(() => document.querySelector('#name').textContent === '珊瑚花园')
  await page.tap('#start')
  await page.waitForFunction(() => document.querySelector('#shield').textContent.includes('▱'), null, {
    timeout: 16000,
  })
  await page.screenshot({ path: 'tests/output/impact.png' })
  assert.deepEqual(errors, [])
  console.log('PASS mobile atlas, gesture cue, pause, change orientation and shield collision')
} finally {
  await browser.close()
}
