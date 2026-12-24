import { chromium } from 'playwright-core'
import { levels } from '../../src/rules/levels.js'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('404')) errors.push(m.text())
  })
  const errors = []
  page.on('pageerror', (e) => {
    console.log(e)
    errors.push(e)
  })
  page.setDefaultTimeout(30000)
  page.on('response', (r) => {
    if (!r.ok() && r.status() !== 304) errors.push(r.url())
  })
  await page.goto(process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 4173))
  await page.waitForFunction(() => window.done)
  for (const [i, level] of levels.entries()) {
    if (process.argv[2] && !process.argv.slice(2).includes(level.id)) continue
    await page.click('#worlds')
    await page.locator('#cards button').nth(i).click()
    await page.waitForFunction(
      (name) =>
        document.getElementById('name').textContent === name && document.getElementById('loading').hidden,
      level.name,
    )
    await page.waitForTimeout(230)
    const style = await page.addStyleTag({ content: 'header,.home,#shade{visibility:hidden}' })
    await page.screenshot({ path: 'tests/output/' + level.id + '-raw.png' })
    await style.evaluate((s) => s.remove())
    await page.screenshot({ path: 'tests/output/' + level.id + '-home.png' })
    console.log('Loaded', level.id)
    await page.click('#start')
    await page.keyboard.press('ArrowRight')
    await page.waitForFunction(() => Number(document.getElementById('distance').textContent) >= 1)
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('Escape')
    await page.click('#back')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
