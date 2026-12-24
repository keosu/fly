const CACHE='369e2b6a6c823d8a',ASSETS=["assets/cities/beijing.json","assets/cities/beijing.webp","assets/cities/shanghai.json","assets/cities/shanghai.webp","assets/cities/shenzhen.json","assets/cities/shenzhen.webp","assets/cities/shinjuku.bin","assets/cities/shinjuku.webp","assets/models/aquarium.glb","assets/models/cassini.glb","assets/models/hubble.glb","assets/models/rock.glb","assets/models/rock_07.glb","assets/models/rock_face_01.glb","assets/models/rock_face_02.glb","assets/models/rock_moss_set_01.glb","assets/models/station.glb","assets/models/surf-life.glb","assets/models/surf-props.glb","assets/models/surf-rocks.glb","assets/models/webb.glb","assets/models/wreck.gz","assets/previews/alps.webp","assets/previews/aurora.webp","assets/previews/beijing.webp","assets/previews/canyon.webp","assets/previews/ember.webp","assets/previews/isle.webp","assets/previews/nova.webp","assets/previews/orbit.webp","assets/previews/reef.webp","assets/previews/saturn.webp","assets/previews/shanghai.webp","assets/previews/shenzhen.webp","assets/previews/station.webp","assets/previews/surf.webp","assets/previews/tokyo.webp","assets/previews/wreck.webp","assets/skies/belfast_sunset_puresky.webp","assets/skies/galaxy.webp","assets/skies/kloofendal_48d_partly_cloudy_puresky.webp","assets/skies/sky.webp","assets/skies/sunset.webp","assets/skies/surf-day.webp","assets/skies/surf-gold.webp","assets/skies/surf-night.webp","assets/skies/surf-storm.webp","assets/terrain/alps-earth.webp","assets/terrain/alps.bin","assets/terrain/canyon-earth.webp","assets/terrain/canyon.bin","assets/terrain/isle-earth.webp","assets/terrain/isle.bin","assets/textures/aerial_rocks_02.webp","assets/textures/caustic.webp","assets/textures/cliff_side.webp","assets/textures/clouds.webp","assets/textures/coast_sand_01.webp","assets/textures/coral_ground_02.webp","assets/textures/deck.webp","assets/textures/earth.webp","assets/textures/hull.webp","assets/textures/snow_02.webp","assets/textures/surf-foam.webp","credits.html","icons/icon-180.png","icons/icon-192.png","icons/icon-512.png","icons/mark.svg","icons/maskable.png","index.html","licenses.txt","licenses/aquarium.txt","licenses/draco.txt","manifest.webmanifest","pad.html","src/app/install.js","src/app/landscape.js","src/app/sound.js","src/engine/assets.js","src/engine/environment.js","src/engine/mesh.js","src/engine/scene.js","src/main.js","src/remote/channel.js","src/remote/host.js","src/remote/pad.js","src/remote/tilt.js","src/rules/levels.js","src/rules/race.js","src/rules/surf.js","src/worlds/coaster/coaster.js","src/worlds/coaster/track.js","src/worlds/run/city-course.js","src/worlds/run/city.js","src/worlds/run/course.js","src/worlds/run/items.js","src/worlds/run/runner.js","src/worlds/run/tokyo.js","src/worlds/run/tower.js","src/worlds/shared/encounters.js","src/worlds/surf/cinema.js","src/worlds/surf/finish.js","src/worlds/surf/life.js","src/worlds/surf/props.js","src/worlds/surf/sky.js","src/worlds/surf/spray.js","src/worlds/surf/surf.js","src/worlds/surf/surfer.js","src/worlds/surf/tube.js","src/worlds/surf/water.js","src/worlds/voyage/effects.js","src/worlds/voyage/landmarks.js","src/worlds/voyage/ocean.js","src/worlds/voyage/reef.js","src/worlds/voyage/skies.js","src/worlds/voyage/voyage.js","styles/landscape.css","styles/pad.css","styles/style.css","vendor/fonts/exo-2.woff2","vendor/fonts/orbitron.woff2","vendor/peerjs.min.js","vendor/qr.js","vendor/three/addons/loaders/DRACOLoader.js","vendor/three/addons/loaders/GLTFLoader.js","vendor/three/addons/utils/BufferGeometryUtils.js","vendor/three/draco/draco_decoder.wasm","vendor/three/draco/draco_wasm_wrapper.js","vendor/three/three.core.js","vendor/three/three.module.js"]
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
