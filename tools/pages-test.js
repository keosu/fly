import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
const preview = createServer(async (req, res) => {
  const file = new URL(req.url, 'http://localhost').pathname.match(/^\/fly\/([\w.-]*)$/)?.[1]
  if (file === undefined) return res.writeHead(404).end()
  const name = file || 'index.html'
  try {
    const data = await readFile(new URL('../dist/' + name, import.meta.url))
    const mime = {
      js: 'text/javascript',
      html: 'text/html; charset=utf-8',
      css: 'text/css',
      svg: 'image/svg+xml',
      wasm: 'application/wasm',
    }
    res.writeHead(200, { 'Content-Type': mime[name.split('.').pop()] || 'application/octet-stream' })
    res.end(data)
  } catch {
    res.writeHead(404).end()
  }
})
if (!process.env.GAME_URL) await new Promise((r) => preview.listen(0, '127.0.0.1', r))
const url = process.env.GAME_URL || 'http://127.0.0.1:' + preview.address().port + '/fly/'
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
try {
  const host = await browser.newPage({ permissions: ['clipboard-read', 'clipboard-write'] })
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  const errors = []
  for (const page of [host, phone]) {
    page.setDefaultTimeout(25000)
    page.on('pageerror', (e) => {
      errors.push(e)
      console.error(e.message)
    })
    page.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text().slice(0, 140))
    })
  }
  await host.goto(url)
  await host.waitForFunction(() => window.done)
  assert.ok(await host.evaluate(() => document.documentElement.hasAttribute('data-pages')))
  await host.click('#connect')
  await host.waitForFunction(
    () =>
      !document.querySelector('#qr').hidden ||
      document.querySelector('#message').textContent.includes('失败'),
  )
  console.log(await host.locator('#message').textContent())
  await host.click('#link')
  const link = await host.evaluate(() => navigator.clipboard.readText())
  assert.ok(link.startsWith(new URL('pad.html#', url).href))
  await phone.goto(link)
  await phone.waitForFunction(
    () =>
      !document.querySelector('#action').disabled || document.querySelector('p').textContent.includes('失败'),
  )
  console.log(await phone.locator('p').textContent())
  await phone.tap('[data-key=right]')
  await host.waitForFunction(() => document.querySelector('#name').textContent === '东京暮光')
  await phone.tap('#action')
  await host.waitForFunction(() => document.body.dataset.state === 'run')
  await phone.tap('#action')
  await host.waitForFunction(() => document.body.dataset.state === 'pause')
  await phone.tap('[data-key=down]')
  await host.waitForFunction(() => document.body.dataset.state === 'menu')
  await host.click('#connect')
  await host.click('#disconnect')
  await phone.waitForFunction(() => document.querySelector('#action').disabled)
  assert.deepEqual(errors, [])
  console.log('PASS: Pages pairing, world selection, play, pause, return and disconnect')
} finally {
  await browser.close()
  preview.close()
}
