import { chromium } from 'playwright-core'
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
try {
  const page = await browser.newPage({
    viewport: { width: +process.argv[2] || 1440, height: +process.argv[3] || 900 },
  })
  page.on('console', (m) => console.log(m.text().slice(0, 1100)))
  page.on('pageerror', (e) => console.log(e))
  await page.goto('http://localhost:4173')
  await page.waitForFunction(() => window.done, null, { timeout: 12000 }).catch(() => {})
  if (process.argv[4]) await page.click('#sector')
  await page.waitForTimeout(450)
  await page.screenshot({ path: 'tests/output/view.png', timeout: 15000 })
} finally {
  await browser.close()
}
