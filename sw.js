const CACHE='c92f55809b11c863',ASSETS=["DRACOLoader.js","aerial_rocks_02.webp","alps-earth.webp","alps.bin","app.js","aquarium-LICENSE.txt","aquarium.glb","beijing.json","beijing.webp","belfast_sunset_puresky.webp","canyon-earth.webp","canyon.bin","cassini.glb","caustic.webp","channel.js","city-course.js","city.js","cliff_side.webp","clouds.webp","coast_sand_01.webp","coaster.js","coral_ground_02.webp","credits.html","deck.webp","display.woff2","draco-LICENSE.txt","draco_decoder.wasm","draco_wasm_wrapper.js","earth.webp","effects.js","encounters.js","environment.js","galaxy.webp","game.js","gltf.js","hubble.glb","hull.webp","icon-180.png","icon-192.png","icon-512.png","index.html","isle-earth.webp","isle.bin","items.js","kloofendal_48d_partly_cloudy_puresky.webp","landmarks.js","landscape.css","landscape.js","levels.js","licenses.txt","main.js","manifest.webmanifest","mark.svg","maskable.png","merge.js","mesh.js","numeric.woff2","ocean.js","pad.css","pad.html","peerjs.min.js","preview-alps.webp","preview-aurora.webp","preview-beijing.webp","preview-canyon.webp","preview-ember.webp","preview-isle.webp","preview-nova.webp","preview-orbit.webp","preview-reef.webp","preview-saturn.webp","preview-shanghai.webp","preview-shenzhen.webp","preview-station.webp","preview-tokyo.webp","preview-wreck.webp","qr.js","reef.js","remote.js","rock.glb","rock_07.glb","rock_face_01.glb","rock_face_02.glb","rock_moss_set_01.glb","runner.js","scene.js","shanghai.json","shanghai.webp","shenzhen.json","shenzhen.webp","shinjuku.bin","shinjuku.webp","skies.js","sky.webp","snow_02.webp","sound.js","station.glb","style.css","sunset.webp","three.core.js","three.js","tilt.js","tokyo.js","tower.js","track.js","voyage.js","webb.glb","world.js","wreck.gz"]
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
