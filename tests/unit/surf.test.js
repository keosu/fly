import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Surf,
  notchAngle,
  shapes,
  surfPosition,
  tubeCenter,
  zoneWeights,
  whaleTiming,
} from '../../src/rules/surf.js'

const empty = (length = Infinity) => {
  const g = new Surf(length, 5)
  g.fill = () => {}
  g.items = []
  g.gems = []
  g.events = []
  return g
}
const run = (g, seconds, dt = 1 / 120) => {
  for (let t = 0; t < seconds; t += dt) g.step(dt)
}
// Looks at the same clearances as the guidance arrow and changes one notch at a time.
function pilot(g, seconds) {
  let wait = 0
  for (let t = 0; t < seconds && !g.reason && g.distance < g.length; t += 1 / 60) {
    g.step(1 / 60)
    if ((wait -= 1 / 60) > 0 || g.airborne) continue
    const options = [g.notch, g.notch - 1, g.notch + 1].filter((n) => Math.abs(n) <= 2)
    const scored = options.map((n) => ({ n, s: g.clear(n) - Math.abs(n) * 0.09 }))
    const best = scored.reduce((a, b) => (b.s > a.s + 0.04 ? b : a))
    if (best.n !== g.notch) {
      g.input(best.n < g.notch ? 'left' : 'right')
      wait = 0.12
    }
  }
}

test('surf · every key press turns exactly one notch and the heading holds', () => {
  const g = empty()
  g.input('left')
  run(g, 1.5)
  assert.ok(Math.abs(g.angle + notchAngle) < 0.002)
  const x = g.x
  run(g, 1)
  assert.ok(g.x < x - 5)
  g.input('left')
  g.input('left')
  assert.equal(g.notch, -2)
  g.input('right')
  assert.equal(g.notch, -1)
  g.input('down')
  run(g, 1.5)
  assert.ok(Math.abs(g.angle) < 0.002)
  for (let i = 0; i < 6; i++) g.input('right')
  assert.equal(g.notch, 2)
})
test('surf · a hop clears low flotsam but not a reef', () => {
  for (const [type, survives] of [
    ['trunk', true],
    ['barrel', true],
    ['jelly', true],
    ['rock', false],
    ['buoy', false],
  ]) {
    const g = empty()
    g.add(type, 0, 20)
    while (g.distance < 11) g.step(1 / 120)
    g.input('up')
    run(g, 1.4)
    assert.equal(g.hits, survives ? 0 : 1, type)
    assert.equal(g.y, 0)
  }
})
test('surf · three hits end the run and each one grants a grace period', () => {
  const g = empty()
  g.add('rock', 0, 12)
  g.add('rock', 0, 19)
  while (g.distance < 26) g.step(1 / 120)
  assert.equal(g.hits, 1)
  assert.equal(g.shield, 2)
  assert.ok(g.speed < 18)
  run(g, 2)
  for (const ahead of [15, 75]) g.add('rock', 0, g.distance + ahead)
  run(g, 8)
  assert.equal(g.shield, 0)
  assert.ok(g.reason)
  const stopped = g.distance
  run(g, 1)
  assert.equal(g.distance, stopped)
})
test('surf · five crystals start a four second surge that breaks through obstacles', () => {
  const g = empty()
  g.gems = [0, 1, 2, 3, 4].map((i) => ({ x: 0, at: 5 + i * 2, y: 0.95 }))
  g.add('rock', 0, 40)
  const speed = g.speed
  while (g.energy < 5) g.step(1 / 120)
  assert.ok(g.magnet > 3.9)
  while (g.distance < 50) g.step(1 / 120)
  assert.equal(g.hits, 0)
  assert.ok(g.speed > speed * 1.2)
  run(g, 4)
  assert.equal(g.magnet, 0)
  assert.equal(g.charge, 0)
})
test('surf · a kicker launches the board higher than a hop', () => {
  const g = empty()
  g.events = [{ type: 'kicker', x: 0, at: 30, begin: 0 }]
  let peak = 0
  for (let i = 0; i < 500; i++) {
    g.step(1 / 120)
    peak = Math.max(peak, g.y)
  }
  assert.ok(peak > 4.4 && peak < 6)
  assert.equal(g.y, 0)
  const beside = empty()
  beside.x = 6
  beside.events = [{ type: 'kicker', x: 0, at: 30, begin: 0 }]
  run(beside, 3)
  assert.equal(beside.launched, undefined)
})
test('surf · a whale only hurts where and when it lands', () => {
  for (const [offset, hits] of [
    [0, 1],
    [9, 0],
  ]) {
    const g = empty()
    g.add('whale', offset, g.speed * whaleTiming.land, { begin: 0 })
    run(g, 6)
    assert.equal(g.hits, hits)
  }
  const early = empty()
  early.add('whale', 0, 30, { begin: 0 })
  run(early, 3)
  assert.equal(early.hits, 0)
})
test('surf · the four skies cross-fade and always sum to one', () => {
  for (let d = 0; d < 5200; d += 7) {
    const w = zoneWeights(d)
    assert.ok(Math.abs(w.reduce((a, b) => a + b) - 1) < 1e-9)
    assert.ok(Math.min(...w) >= 0)
  }
  assert.deepEqual(zoneWeights(0), [1, 0, 0, 0])
  assert.deepEqual(zoneWeights(900), [0, 1, 0, 0])
  assert.deepEqual(zoneWeights(1500), [0, 0, 1, 0])
  assert.deepEqual(zoneWeights(2399, 2400), [0, 0, 0, 1])
  assert.ok(zoneWeights(2400)[0] >= 0.49)
  assert.ok(Math.abs(zoneWeights(1199.9)[1] - zoneWeights(1200.1)[1]) < 0.01)
})
test('surf · one seed gives one ocean and moving hazards use a shared position', () => {
  const list = (seed) => {
    const g = new Surf(2400, seed)
    return g.items.map((o) => [o.type, o.x, o.at])
  }
  assert.deepEqual(list(12), list(12))
  assert.notDeepEqual(list(12), list(13))
  const g = empty()
  const shark = g.add('shark', 0, 20, { phase: 0 })
  g.elapsed = 2
  assert.ok(g.touches(shark, surfPosition(shark, 2).x, 20))
  assert.ok(!g.touches(shark, surfPosition(shark, 2).x + shapes.shark.r + 1, 20))
})
test('surf · the curling wave meets the rider and holds the board inside', () => {
  const g = new Surf(2400, 4)
  g.shield = 1e9
  while (g.distance < 420) g.step(1 / 60)
  g.input('right')
  let inside = 0
  while (g.distance < 690) {
    g.step(1 / 60)
    if (!g.inTube) continue
    inside++
    assert.ok(Math.abs(g.x - tubeCenter(g.tube, g.distance)) <= 3.9)
    assert.ok(!g.items.some((o) => o.at > g.tube.at && o.at < g.tube.at + g.tube.length))
  }
  assert.ok(inside > 100)
})
test('surf · 24 random oceans are passable from start to finish', () => {
  let hits = 0
  const seen = new Set()
  for (let seed = 1; seed <= 24; seed++) {
    const g = new Surf(2400, seed * 7919)
    const stage = g.stage.bind(g)
    g.stage = (type, at) => {
      seen.add(type)
      stage(type, at)
    }
    pilot(g, 240)
    hits += g.hits
    assert.equal(g.reason, '', 'seed ' + seed)
    assert.equal(g.distance, 2400)
    assert.ok(g.energy > 10)
  }
  assert.ok(hits <= 12, hits + ' hits')
  for (const type of ['dolphins', 'kicker', 'ship', 'tube', 'whale', 'orcas', 'mantas'])
    assert.ok(seen.has(type))
})
test('surf · an idle rider is stopped by the sea, endless mode keeps generating', () => {
  let ended = 0
  for (let seed = 1; seed <= 6; seed++) {
    const g = new Surf(2400, seed)
    run(g, 150, 1 / 60)
    if (g.reason) ended++
  }
  assert.ok(ended >= 5)
  const endless = new Surf(Infinity, 3)
  endless.shield = 1e9
  pilot(endless, 330)
  assert.ok(endless.distance > 7000)
  assert.ok(endless.items.length < 400 && endless.gems.length < 200)
})
