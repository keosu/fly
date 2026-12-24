import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'msedge',
  args: [
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
  ],
})
try {
  const host = await browser.newPage({
    viewport: { width: 1366, height: 768 },
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  const errors = []
  for (const page of [host, phone]) {
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => console.log(m.text().slice(0, 500)))
    page.setDefaultTimeout(11000)
  }
  await host.goto('http://localhost:' + (process.env.PORT || 4173))
  await host.waitForFunction(() => window.done)
  console.log(
    'Renderer',
    await host.evaluate(() => {
      const gl = document.getElementById('view').getContext('webgl2')
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    }),
  )
  await host.click('#connect')
  await host.waitForSelector('#qr')
  await host.screenshot({ path: 'tests/output/pair.png' })
  await host.click('#link')
  const link = await host.evaluate(() => navigator.clipboard.readText())
  assert.match(link, /\/pad#[0-9a-f]{32}$/)
  await phone.goto(link)
  await phone.waitForSelector('#action:enabled')
  await phone.tap('#action')
  await host.waitForSelector('[data-state="run"]', { state: 'attached' })
  await phone.tap('[data-key=right]')
  await host.waitForFunction(() => Number(document.querySelector('#count').textContent) > 0)
  await phone.screenshot({ path: 'tests/output/phone.png' })
  await host.screenshot({ path: 'tests/output/play.png' })
  await phone.tap('[data-key=up]')
  await phone.tap('[data-key=down]')
  await phone.tap('[data-key=left]')
  await phone.tap('#action')
  await host.waitForSelector('[data-state="pause"]', { state: 'attached' })
  await phone.tap('#action')
  await host.waitForSelector('[data-state="run"]', { state: 'attached' })
  await phone.close()
  await host.waitForSelector('[data-state="pause"]', { state: 'attached' })
  await host.click('#back')
  await host.click('#sector')
  await host.waitForFunction(() => document.querySelector('#name').textContent === '深圳光潮')
  await host.click('#start')
  await host.waitForFunction(() => Number(document.querySelector('#distance').textContent) >= 14)
  await host.screenshot({ path: 'tests/output/shenzhen-run.png' })
  await host.keyboard.press('Space')
  await host.click('#back')
  await host.screenshot({ path: 'tests/output/shenzhen.png' })
  await host.click('#start')
  await host.keyboard.press('ArrowLeft')
  await host.waitForSelector('[data-state="over"]', { state: 'attached' })
  await host.screenshot({ path: 'tests/output/over.png' })
  await host.click('#continue')
  await host.waitForSelector('[data-state="run"]', { state: 'attached' })
  await host.keyboard.press('Space')
  await host.waitForSelector('[data-state="pause"]', { state: 'attached' })
  console.log('PASS', await host.locator('#best').textContent())
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
