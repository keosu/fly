import * as T from 'three'
import { createFilm } from './cinema.js'
import { disposeScene } from './environment.js'
import { createRain, createFinish } from './surf-finish.js'
import { Surf, tubeCenter, zoneWeights } from './surf-game.js'
import { createLife } from './surf-life.js'
import { createProps } from './surf-props.js'
import { createSky } from './surf-sky.js'
import { createSpray } from './surf-spray.js'
import { createTube } from './surf-tube.js'
import { createSea, stampKind } from './surf-water.js'
import { createSurfer } from './surfer.js'

const { clamp, smoothstep: smooth } = T.MathUtils
// Reflection size and render scale. Slow devices step down while playing.
const tiers = [
  { mirror: 0.5, scale: 1 },
  { mirror: 0.32, scale: 1 },
  { mirror: 0, scale: 1 },
  { mirror: 0, scale: 0.8 },
  { mirror: 0, scale: 0.64 },
]
export async function prepare(level, renderer) {
  const small = matchMedia('(pointer: coarse)').matches
  const options = { small }
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(58, 1, 0.12, 4200)
  const sky = await createSky(scene, small)
  const sea = createSea(scene, sky, options)
  const film = createFilm(options)
  const spray = createSpray(scene, sky, sea.uniforms.foamMap.value, options)
  const [props, life] = await Promise.all([
    createProps(scene, sky, sea, spray, options),
    createLife(scene, sky, sea, spray, options),
  ])
  const surfer = createSurfer(scene, sky, spray)
  const tube = createTube(scene, sky, sea, spray, options)
  const rain = createRain(scene, sky, options)
  const finish = createFinish(scene, sky, props, props.glows)

  let tier = small ? 2 : 0,
    slowness = 0,
    lastFrame = 0,
    lastElapsed = 0,
    running = false,
    query = null,
    drawn = 0
  let current,
    demo,
    last = 0,
    sea0 = 0,
    yaw = 0,
    roll = 0,
    wet = 0,
    rush = 0,
    enclosed = 0,
    landing,
    frame
  const gl = renderer.getContext()
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const eye = new T.Vector3(),
    look = new T.Vector3()

  // The title screen plays a live run through all four skies.
  function attract(dt) {
    if (!demo) {
      demo = new Surf(Infinity, 29)
      demo.distance = 66
      demo.elapsed = 1
      demo.wait = 0
      demo.fill()
    }
    demo.shield = 3
    for (let t = dt; t > 1e-6; t -= 1 / 60) demo.step(Math.min(t, 1 / 60))
    demo.wait -= dt
    if (demo.wait > 0 || demo.airborne) return demo
    const score = (n) => demo.clear(n) - Math.abs(n) * 0.09
    const best = [demo.notch - 1, demo.notch + 1]
      .filter((n) => Math.abs(n) < 3)
      .reduce((a, b) => (score(b) > score(a) + 0.04 ? b : a), demo.notch)
    if (best !== demo.notch) {
      demo.input(best < demo.notch ? 'left' : 'right')
      demo.wait = 0.14
    }
    return demo
  }
  // Prefer real GPU time. Frame intervals alone cannot tell a slow scene from a
  // display or browser that is capped at 30 frames per second.
  function judge(slow, weight) {
    slowness += ((slow ? 1 : 0) - slowness) * weight
    if (slowness > 0.62 && tier < tiers.length - 1) {
      tier++
      slowness = 0
    }
  }
  function measure(game) {
    const now = performance.now()
    const passed = now - lastFrame
    lastFrame = now
    running = game.elapsed > lastElapsed
    lastElapsed = game.elapsed
    if (running && passed < 250) judge(passed > (timer ? 48 : 36), 0.02)
  }
  function draw(race, time, aspect) {
    const dt = time < last ? 0 : clamp(time - last, 0, 0.1)
    last = time
    const title = !race.elapsed
    const game = title ? attract(dt) : race
    if (!title) measure(game)
    const ease = (rate) => 1 - Math.exp(-dt * rate)
    sky.update(zoneWeights(game.distance, game.length), time)
    sea.tune(time)
    const height = sea.swell.height(game.x, game.distance)
    const slope = { ...sea.swell.slope }
    if (current !== game) {
      current = game
      sea.trail.reset()
      sea0 = height
      yaw = game.angle * 0.4
      wet = 0
      landing = game.landing
    }
    game.thunder = sky.state.thunder
    sea0 += (height - sea0) * ease(4.6)
    const inside = tube.update(game, time, dt)
    enclosed += (inside - enclosed) * ease(5)
    const { lean, shock } = surfer.update(game, time, height, slope)

    if (!game.airborne) {
      sea.trail.push(time, game.x, game.distance, game.angle, clamp(0.45 + game.speed / 34, 0.8, 1.35))
      sea.fx.add(stampKind.shadow, game.x, game.distance, 1.5, 0.62)
    } else sea.fx.add(stampKind.shadow, game.x, game.distance, 1.7 + game.y * 0.3, 0.5 / (1 + game.y * 0.4))
    if (landing !== game.landing) {
      landing = game.landing
      if (dt) {
        spray.splash(
          time,
          game.x,
          height,
          game.distance + 0.4,
          0.7 + game.force * 0.9,
          Math.sin(game.angle) * game.speed,
          game.speed * 0.8,
        )
        wet = Math.min(1, wet + game.force * 0.34)
      }
    }

    const boost = game.magnet > 0 ? Math.min(1, game.magnet * 1.6) : 0
    rush += (boost - rush) * ease(4)
    yaw += (game.angle * (0.42 - enclosed * 0.2) - yaw) * ease(4.4)
    roll += (-lean * 0.075 - roll) * ease(5)
    const orbit = title ? 0.5 * Math.sin(time * 0.13) + 0.16 : 0
    const distance = (title ? 5.4 : 5.9) + rush * 0.9 + game.y * 0.26 - enclosed * 0.4
    const turn = yaw + orbit
    const lift = sea0 + game.y * 0.62
    eye.set(
      -Math.sin(turn) * distance,
      lift + (title ? 1.75 : 2.2) - enclosed * 0.35 + Math.max(0, sky.state.swell - 0.5) * 0.9,
      Math.cos(turn) * distance,
    )
    if (enclosed > 0.02 && game.tube)
      eye.x += (tubeCenter(game.tube, game.distance - distance) - game.x - eye.x * 0.35) * enclosed * 0.62
    // Keep the lens above whatever crest rolls between it and the rider.
    const crest = sea.swell.height(game.x + eye.x, game.distance - eye.z)
    const between = sea.swell.height(game.x + eye.x * 0.5, game.distance - eye.z * 0.5)
    eye.y = Math.max(eye.y, crest + 0.75, between * 2 - height + 0.5)
    look.set(Math.sin(yaw + orbit * 0.3) * 12, lift + 1.18 + game.y * 0.06, -Math.cos(yaw + orbit * 0.3) * 12)
    const tremble = sky.state.weights[2] * 0.012 + rush * 0.012 + shock * 0.16
    eye.x += Math.sin(time * 31) * tremble
    eye.y += Math.sin(time * 37 + 1) * tremble
    camera.position.copy(eye)
    camera.lookAt(look)
    camera.rotateZ(roll + Math.sin(time * 43) * shock * 0.03)
    camera.aspect = aspect
    camera.fov = 57 + smooth(game.speed, 17, 34) * 5 + rush * 9 + enclosed * 5 + (aspect < 1.5 ? 6 : 0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()

    const view = {
      zoom: (film.base.height || 720) / (2 * Math.tan((camera.fov * Math.PI) / 360)),
      dt,
      height,
    }
    props.update(game, time, view)
    life.update(game, time)
    finish(game, time)
    props.glows.end()
    rain(game, time)
    const ramps = game.events
      .filter((e) => e.type === 'kicker')
      .map((e) => ({ x: e.x, at: e.at, rise: smooth(game.elapsed - e.begin, 0.1, 1.5) }))
    for (const e of ramps) {
      const ahead = e.at - game.distance
      if (!dt || ahead < -6 || ahead > 62) continue
      for (let i = 0; i < (small ? 1 : 3); i++)
        spray.emit(
          time,
          e.x + spray.rnd(3.2),
          2 * e.rise + sea.swell.height(e.x, e.at),
          e.at + spray.rnd(0.4),
          spray.rnd(0.8),
          1 + Math.random() * 1.8,
          1.4 + Math.random() * 2,
          0.7,
          i ? 0.05 : 0.6,
          i ? 0 : 1,
          0.7,
        )
    }
    wet = Math.max(wet - dt * 0.3, sky.state.rain * 0.36 * (1 - enclosed), enclosed * 0.16)
    if (shock > 0.8) wet = Math.max(wet, 0.8)
    sea.place(game, camera, ramps)
    frame = { game, time, shock }
    return { scene, camera, render }
  }
  function render(renderer, width, height) {
    if (query && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
      const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) judge(ms > 13.5, 0.16)
      gl.deleteQuery(query)
      query = null
    }
    const timed = timer && running && !query && ++drawn % 6 === 0
    if (timed) gl.beginQuery(timer.TIME_ELAPSED_EXT, (query = gl.createQuery()))
    const { mirror, scale } = tiers[tier]
    const w = Math.max(2, Math.round(width * scale)),
      h = Math.max(2, Math.round(height * scale))
    film.resize(w, h)
    sea.uniforms.mirrorOn.value = mirror ? 1 : 0
    if (mirror) sea.resize(w, h, mirror)
    spray.flush(frame.game, h, camera.fov, sky.state.glow)
    sea.render(renderer, camera, frame.time, frame.game)
    renderer.setRenderTarget(film.base)
    renderer.clear()
    renderer.render(scene, camera)
    const state = sky.state
    film.finish(renderer, camera, {
      sunDir: sky.uniforms.sunDir.value,
      shafts: state.shafts * (1 - enclosed * 0.6),
      bloom: state.bloom,
      exposure: state.exposure * (1 + enclosed * 0.14),
      speed: rush * 0.85 + smooth(frame.game.speed, 22, 36) * 0.16,
      time: frame.time,
      droplets: wet,
      weights: state.weights,
      hurt: frame.shock,
    })
    renderer.setClearColor(0x000000, 1)
    if (timed) gl.endQuery(timer.TIME_ELAPSED_EXT)
  }
  return {
    draw,
    dispose() {
      if (query) gl.deleteQuery(query)
      sky.dispose()
      sea.dispose()
      film.dispose()
      props.stone.dispose()
      // Shader uniforms are invisible to the generic scene cleanup.
      scene.traverse((o) => {
        for (const u of Object.values(o.material?.uniforms || {})) if (u.value?.isTexture) u.value.dispose()
      })
      disposeScene(scene)
    },
  }
}
