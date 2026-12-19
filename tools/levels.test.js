import test from 'node:test'
import assert from 'node:assert/strict'
import { levels, newGame } from '../public/levels.js'

for (const level of levels.filter((l) => l.kind !== 'run')) {
  test(level.name + ' · all rings are reachable and score only once', () => {
    const g = newGame(level, false)
    for (const gate of g.gates) {
      while (Math.abs(g.tx - gate.x) > 1) g.input(g.tx < gate.x ? 'right' : 'left')
      while (Math.abs(g.ty - gate.y) > 1) g.input(g.ty < gate.y ? 'up' : 'down')
      while (!gate.passed && g.progress < 1) g.step(0.05)
      assert.equal(gate.hit, true)
    }
    for (let i = 0; i < 200; i++) g.step(0.04)
    assert.equal(g.energy, 14)
    assert.equal(g.progress, 1)
    assert.equal(g.distance, level.length)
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
