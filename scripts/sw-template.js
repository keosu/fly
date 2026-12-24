// The build prepends CACHE and ASSETS. A new worker takes over only after the old game closes.
const prefix = 'neon-rush-' + self.registration.scope + '-'
const name = prefix + CACHE
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(name)
      await cache.addAll(ASSETS.map((file) => new Request('./' + file, { cache: 'reload' })))
    })(),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((key) => key.startsWith(prefix) && key !== name)
      await Promise.all(old.map((key) => caches.delete(key)))
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return
  const url = new URL(req.url)
  if (url.pathname.endsWith('/')) url.pathname += 'index.html'
  url.search = ''
  event.respondWith(
    caches
      .open(name)
      .then((cache) => cache.match(url.href))
      .then((hit) => hit || fetch(req)),
  )
})
