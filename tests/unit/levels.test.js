import test from 'node:test'
import assert from 'node:assert/strict'
import { makeTrack } from '../../src/worlds/coaster/track.js'
import { levels, newGame, checkpoint } from '../../src/rules/levels.js'

const missions = levels.filter((l) => ['air', 'sea', 'space'].includes(l.kind))
test('flight paths differ and allow two deliberate tilt-and-return gestures per ring', () => {
  const seen = new Set()
  for (const level of missions) {
    const voyage = newGame(level)
    const coords = voyage.gates.map((g) => [g.x, g.y])
    seen.add(JSON.stringify(coords))
    for (const [i, gate] of voyage.gates.entries()) {
      if (!i) continue
      const prev = voyage.gates[i - 1]
      const steps = Math.abs(gate.x - prev.x) / 3 + Math.abs(gate.y - prev.y) / 2.4
      assert.ok(steps > 0 && steps <= 2)
      assert.ok((gate.progress - prev.progress) * level.seconds > 2.45)
    }
  }
  assert.equal(seen.size, missions.length)
})
for (const level of missions) {
  test(level.name + ' · all rings are reachable and score only once', () => {
    const g = newGame(level, false)
    for (const gate of g.gates) {
      while (Math.abs(g.tx - gate.x) > 1) g.input(g.tx < gate.x ? 'right' : 'left')
      while (Math.abs(g.ty - gate.y) > 1) g.input(g.ty < gate.y ? 'up' : 'down')
      while (!gate.passed && g.progress < 1 && !g.reason) g.step(0.05)
      assert.equal(gate.hit, true)
    }
    for (let i = 0; i < 200; i++) g.step(0.04)
    assert.equal(g.hits, 0)
    assert.equal(g.shield, 3)
    assert.equal(g.energy, 14)
    assert.equal(g.progress, 1)
    assert.equal(g.distance, level.length)
  })
  test(level.name + ' · hazards stop an idle player and a safe streak repairs damage', () => {
    const g = newGame(level)
    for (let i = 0; i < 1000 && !g.reason; i++) g.step(0.06)
    assert.equal(g.hits, 3)
    assert.ok(g.reason)
    const pilot = newGame(level)
    pilot.shield = 2
    for (const gate of pilot.gates.slice(0, 7)) {
      pilot.tx = gate.x
      pilot.ty = gate.y
      while (!gate.passed && !pilot.reason) pilot.step(0.05)
    }
    assert.equal(pilot.shield, 3)
    assert.equal(checkpoint(pilot, level), null)
    pilot.step(1.5)
    const halfway = checkpoint(pilot, level)
    assert.equal(halfway.progress, 0.5)
    assert.equal(halfway.energy, 7)
    assert.equal(halfway.cursor, 7)
    assert.equal(halfway.next.passed, false)
  })
  test(level.name + ' · tour mode has no gates and allows vertical movement', () => {
    const g = newGame(level, true)
    assert.ok(g.speed < level.speed)
    for (let i = 0; i < 14; i++) {
      g.input('up')
      g.input('left')
      g.step(0.1)
    }
    assert.ok(g.x < 0 && g.x >= -6 && g.y > 0 && g.y <= 4.8)
    while (g.progress < 1) g.step(0.1)
    assert.equal(g.gates.length, 0)
    assert.equal(g.energy, 0)
  })
}
for (const level of levels.filter((l) => l.kind === 'ride')) {
  test(level.name + ' · one input per cue, including wrong responses', () => {
    const g = newGame(level)
    g.input('down')
    assert.equal(g.energy, 0)
    while (g.progress < 1) {
      g.step(0.05)
      if (g.cue) {
        if (!g.cursor) g.input(g.cue.key === 'left' ? 'right' : 'left')
        g.input(g.cue.key)
        g.input(g.cue.key)
      }
    }
    assert.equal(g.energy, level.total - 1)
    assert.equal(g.cursor, level.total)
    const tour = newGame(level, true)
    tour.step(50)
    assert.equal(tour.cue, null)
    assert.equal(tour.gates.length, 0)
    assert.ok(tour.progress < 0.5)
  })
  test(level.name + ' · rails are continuous through vertical loops and accelerate downhill', () => {
    const track = makeTrack(level.offset)
    assert.ok(Math.abs(track.length - level.length) < 1)
    assert.ok(track.sample(0.065).speed > track.sample(0).speed)
    let maxAngle = 0,
      inverted = 0
    for (let i = 1; i < track.frames.length; i++) {
      const q = track.frames[i].q
      if (1 - 2 * (q.x * q.x + q.z * q.z) < -0.9) inverted++
      maxAngle = Math.max(maxAngle, q.angleTo(track.frames[i - 1].q))
    }
    assert.ok(maxAngle < 0.25)
    assert.ok(inverted > 20)
  })
}
