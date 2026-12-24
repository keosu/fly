import { chromium } from 'playwright-core'
import { levels } from '../../src/rules/levels.js'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const base = 'http://localhost:' + (process.env.PORT || 4173)
const mobile = !!process.env.MOBILE
const cards = !!process.env.CITY_CARDS
const viewpoints = { shanghai: 0.19, shenzhen: 0.151, beijing: 0.163, surf: 0.0417 }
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
    if(level.kind==='surf')return surfTo(frac)
    if(isRun()){
     game.fill()
     game.items=game.items.filter(o=>o.at>game.distance+9)
    }
    game.elapsed=(level.seconds||level.length/19)*frac
    game.cursor=game.gates?.filter(g=>(g.progress??g.at/level.seconds)<frac).length||0
    time=game.elapsed
    needsDraw=true
    hud()
   }
   // Steer through the sea for a few seconds so that animals, wakes and spray are under way.
   function surfTo(frac){
    game=new game.constructor(level.length,7)
    game.distance=Math.max(0,level.length*frac-70)
    game.nextTrail=game.distance+20
    game.elapsed=time=20+game.distance/22
    game.items=[];game.gems=[];game.cells.clear();game.lastRow=null
    game.fill()
    let wait=0
    for(let i=0;game.distance<level.length*frac&&i<900;i++){
     game.shield=3
     if((wait-=1/60)<=0&&!game.airborne){
      const score=n=>game.clear(n)-Math.abs(n)*0.09
      const best=[game.notch-1,game.notch+1].filter(n=>Math.abs(n)<3).reduce((a,b)=>score(b)>score(a)+0.04?b:a,game.notch)
      if(best!==game.notch){game.input(best<game.notch?'left':'right');wait=0.13}
     }
     game.step(1/60)
     time+=1/60
     engine.draw(game,time,phase,false)
    }
    needsDraw=true
    hud()
   }`,
    })
  })
  await page.goto(base)
  await page.waitForFunction(() => window.done)
  for (const [i, level] of levels.entries()) {
    if (cards ? !(level.id in viewpoints) : !process.argv.slice(2).includes(level.id)) continue
    await page.click('#worlds')
    await page.locator('#cards button').nth(i).click()
    await page.waitForFunction((name) => document.querySelector('#name').textContent === name, level.name)
    const key = 'tests/output/' + (mobile ? 'mobile-' : '') + level.id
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
