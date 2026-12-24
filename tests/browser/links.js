import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}})
 const root='http://localhost:'+(process.env.PORT||4173)
 page.setDefaultTimeout(12000)
 for(const [query,name] of [['?world=canyon','赤岩峡谷'],['?world=wreck&tour','幽蓝沉船'],['?world=saturn&tour','土星之环'],['?worlds','上海夜航']]){
  await page.goto(root+query)
  await page.waitForFunction(()=>window.done)
  assert.equal(await page.textContent('#name'),name)
  if(query.includes('tour'))assert.match(await page.textContent('#mode'),/漫游/)
  if(query==='?worlds'){
   await page.waitForSelector('#atlas[open]')
   await page.waitForTimeout(600)
   await page.screenshot({path:'tests/output/atlas.png'})
  }
  console.log(name,'OK')
 }
}finally{await browser.close()}
