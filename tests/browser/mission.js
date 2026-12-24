import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
try {
  const host = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  const home = 'http://localhost:' + (process.env.PORT || 4173)
  const errors = []
  for (const page of [host, mobile]) {
    page.on('pageerror', (e) => errors.push(e))
    page.setDefaultTimeout(8500)
  }
  await mobile.goto(home)
  await mobile.waitForFunction(() => window.done)
  await mobile.tap('#worlds')
  await mobile.screenshot({ path: 'tests/output/atlas-mobile.png' })
  await mobile.locator('#cards button').nth(8).tap()
  await mobile.waitForFunction(() => document.getElementById('name').textContent === '土星之环')
  await mobile.tap('#mode')
  await mobile.tap('#start')
  await mobile.waitForTimeout(600)
  await mobile.screenshot({ path: 'tests/output/mobile-run.png' })
  await host.goto(home)
  await host.waitForFunction(() => window.done)
  await host.click('#worlds')
  await host.screenshot({ path: 'tests/output/atlas.png' })
  await host.locator('#cards button').nth(2).click()
  await host.waitForFunction(() => document.getElementById('name').textContent === '赤岩峡谷')
  await host.click('#connect')
  await host.click('#link')
  const url = await host.evaluate(() => navigator.clipboard.readText())
  await mobile.goto(url)
  await mobile.waitForSelector('#action:enabled')
  await mobile.tap('[data-key=right]')
  await host.waitForFunction(() => document.getElementById('name').textContent === '珊瑚花园')
  await mobile.tap('[data-key=up]')
  await host.waitForFunction(() => document.getElementById('mode').textContent.includes('漫游'))
  await mobile.tap('#action')
  await host.waitForFunction(() => document.body.dataset.state === 'run')
  await mobile.screenshot({ path: 'tests/output/pad-run.png' })
  await mobile.tap('[data-key=up]')
  await mobile.tap('[data-key=down]')
  await mobile.tap('#action')
  await host.waitForFunction(() => document.body.dataset.state === 'pause')
  await mobile.tap('[data-key=down]')
  await host.waitForFunction(() => document.body.dataset.state === 'menu')
  await mobile.tap('[data-key=left]')
  await host.waitForFunction(() => document.getElementById('name').textContent === '赤岩峡谷')
  await mobile.tap('#action')
  await host.waitForFunction(() => document.body.dataset.state === 'run')
  const end = Date.now() + 59000
  while (Date.now() < end) {
    const info = await host.evaluate(() => [
      document.body.dataset.state,
      document.querySelector('#mission span').textContent,
    ])
    if (info[0] !== 'run') break
    for (const [arrow, key] of Object.entries({ '←': 'left', '→': 'right', '↑': 'up', '↓': 'down' }))
      if (info[1].includes(arrow)) await mobile.tap('[data-key=' + key + ']')
    await host.waitForTimeout(240)
  }
  await host.waitForFunction(() => document.body.dataset.state === 'over')
  console.log(
    'Result',
    await host.locator('#headline').textContent(),
    await host.locator('#gems').textContent(),
  )
  assert.equal(await host.locator('#gems').textContent(), '14')
  await mobile.tap('#action')
  await host.waitForFunction(() => document.getElementById('name').textContent === '珊瑚花园')
  assert.deepEqual(errors, [])
  console.log('PASS')
} finally {
  await browser.close()
}
