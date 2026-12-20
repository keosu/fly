import { chromium } from 'playwright-core'
import { levels } from '../public/levels.js'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const base = 'http://localhost:' + (process.env.PORT || 4173)
const mobile = !!process.env.MOBILE
const cards = !!process.env.CITY_CARDS
const viewpoints = { shanghai: 0.19, shenzhen: 0.151, beijing: 0.163 }
const page = await browser.newPage(
  mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1152, height: 648 } },
)
const errors = []
page.on('console', (m) => {
  if (m.type() === 'error') {
    errors.push(m.text())
    console.log(m.text().slice(0, 500))
  }
})
page.on('pageerror', (e) => {
  errors.push(e)
  console.error(e)
})
try {
  // Use test-only hooks to sample points between gates, on steep drops and during inversions.
  await page.route('**/main.js', async (route) => {
    const res = await route.fetch()
    await route.fulfill({
      response: res,
      body:
        (await res.text()) +
        `
   window.sample=async (frac)=>{
    game=newGame(level,tour)
    game.distance=level.length*frac
    if(isRun()){
     game.fill()
     game.items=game.items.filter(o=>o.at>game.distance+9)
    }
    game.elapsed=(level.seconds||level.length/19)*frac
    game.cursor=game.gates?.filter(g=>(g.progress??g.at/level.seconds)<frac).length||0
    time=game.elapsed
    needsDraw=true
    hud()
   }`,
    })
  })
  await page.goto(base)
  await page.waitForFunction(() => window.done)
  for (const [i, level] of levels.entries()) {
    if (cards ? !level.city : !process.argv.slice(2).includes(level.id)) continue
    await page.click('#worlds')
    await page.locator('#cards button').nth(i).click()
    await page.waitForFunction((name) => document.querySelector('#name').textContent === name, level.name)
    const key = 'tools/' + (mobile ? 'mobile-' : '') + level.id
    await page.waitForSelector('#loading', { state: 'hidden' })
    if (!cards) await page.screenshot({ path: key + '-menu.png' })
    await page.click('#start')
    const clean = cards
      ? await page.addStyleTag({ content: 'header,.running,#shade,#shield{visibility:hidden!important}' })
      : null
    const positions = cards
      ? [viewpoints[level.id]]
      : (process.env.FRAMES?.split(',').map(Number) ?? [
          0, 0.046, 0.081, 0.096, 0.136, 0.22, 0.32, 0.44, 0.59, 0.74, 0.853, 0.95,
        ])
    for (const [n, frac] of positions.entries()) {
      await page.evaluate((f) => window.sample(f), frac)
      await page.waitForTimeout(115)
      await page.screenshot({ path: key + (cards ? '-course' : '-' + n) + '.png' })
    }
    await clean?.evaluate((s) => s.remove())
    console.log(level.id)
    await page.keyboard.press('Escape')
    await page.click('#back')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
