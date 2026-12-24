const el = (id) => document.getElementById(id)
const install = el('install'),
  full = el('full'),
  help = el('install-help')
const installed = () =>
  navigator.standalone ||
  matchMedia('(display-mode: standalone)').matches ||
  matchMedia('(display-mode: fullscreen)').matches
const ios =
  /iP(hone|ad|od)/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
let promptEvent
function update() {
  install.hidden = !!installed()
  full.title = document.fullscreenElement ? '退出全屏' : '全屏'
  full.setAttribute('aria-label', full.title)
  full.hidden = !!installed() && !document.fullscreenElement
}
update()
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  promptEvent = e
  update()
})
window.addEventListener('appinstalled', () => {
  promptEvent = null
  install.hidden = true
  help.close()
})
function guide() {
  el('install-text').textContent = ios
    ? '请在 Safari 点“分享” → “添加到主屏幕”，如有“作为网页 App 打开”请开启。之后从主屏幕图标启动，即可隐藏浏览器工具栏。'
    : '请在 Chrome、Edge 或支持安装的浏览器中打开，使用地址栏的安装图标或菜单中的“安装应用 / 添加到主屏幕”。'
  help.showModal()
}
el('close-help').onclick = () => help.close()
install.onclick = async () => {
  if (!promptEvent) return guide()
  const e = promptEvent
  promptEvent = null
  try {
    await e.prompt()
    await e.userChoice
  } catch {
    guide()
  }
}
full.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else if (document.fullscreenEnabled)
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    else if (document.documentElement.webkitRequestFullscreen)
      document.documentElement.webkitRequestFullscreen()
    else guide()
  } catch {
    guide()
  }
}
document.addEventListener('fullscreenchange', update)
if (document.documentElement.hasAttribute('data-pages') && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .register('./sw.js', { scope: './', updateViaCache: 'none' })
    .then((reg) => {
      const ready = () => {
        el('offline').textContent = '离线资源已就绪 · 手机遥控配对需要联网'
      }
      if (reg.active) ready()
      reg.installing?.addEventListener('statechange', (e) => {
        if (e.target.state === 'activated') ready()
        if (e.target.state === 'redundant') el('offline').textContent = '离线资源未能缓存，请联网重新打开。'
      })
    })
    .catch(() => {
      el('offline').textContent = '当前浏览器无法缓存离线资源。'
    })
} else el('offline').textContent = '安装及离线缓存请使用 GitHub Pages 上的 HTTPS 版本。'
