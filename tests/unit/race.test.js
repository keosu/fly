import test from 'node:test'
import assert from 'node:assert/strict'
import { Race } from '../../src/rules/race.js'

function advance(race, distance) {
  while (race.distance < distance && !race.reason) race.step(1 / 120)
}
function course(type, action) {
  const race = new Race()
  race.items = []
  race.add(type, 0, 6)
  if (action) race.input(action)
  advance(race, 9)
  return race
}

test('four direction controls respect lane limits and return to ground', () => {
  const race = new Race()
  for (const key of ['right', 'right', 'left', 'left', 'left']) {
    race.input(key)
    advance(race, race.distance + 3)
    assert.equal(race.lane * 3, race.x)
    assert.ok(Math.abs(race.x) <= 3)
  }
  race.input('up')
  advance(race, 20)
  assert.ok(race.y > 1.7)
  race.input('down')
  assert.equal(race.y, 0)
  assert.ok(race.slide > 0)
})
test('wall, low hurdle and suspended gate require the correct actions', () => {
  for (const kind of ['wall', 'low', 'high']) {
    assert.ok(course(kind).reason)
    assert.equal(course(kind, 'left').reason, '')
    assert.equal(course(kind, 'right').reason, '')
  }
  assert.ok(course('wall', 'up').reason)
  assert.ok(course('wall', 'down').reason)
  assert.equal(course('low', 'up').reason, '')
  assert.equal(course('high', 'down').reason, '')
  assert.ok(course('high', 'up').reason)
  assert.ok(course('low', 'down').reason)
})
test('each crystal can be picked up once', () => {
  assert.equal(course('gem').energy, 1)
  assert.equal(course('gem', 'left').energy, 0)
})
test('long run can traverse generated rows, game speed and active objects stay bounded', () => {
  const race = new Race()
  let last = 0
  while (race.distance < 5000) {
    const next = race.items.find((o) => o.type !== 'gem' && o.at > last)
    assert.ok(next)
    const row = race.items.filter((o) => o.at === next.at && o.type !== 'gem')
    const free = [0, 1, -1].find((l) => !row.some((o) => o.lane === l))
    advance(race, next.at - race.speed * 0.51)
    if (free !== undefined) {
      while (race.lane !== free) race.input(race.lane < free ? 'right' : 'left')
    } else {
      assert.ok(row.every((o) => o.type === next.type && o.type !== 'wall'))
      race.input(next.type === 'low' ? 'up' : 'down')
    }
    advance(race, next.at + 1)
    assert.equal(race.reason, '')
    assert.ok(race.items.length < 100)
    last = next.at
  }
  assert.equal(race.speed, 30)
})

test('temporary crystal attraction cannot recharge itself or bypass walls', () => {
  const race = new Race()
  race.items = []
  race.path(0, 2, 5)
  race.path(1, 17, 6)
  race.add('wall', 0, 35)
  advance(race, 32)
  assert.equal(race.energy, 11)
  assert.ok(race.magnet > 0)
  assert.equal(race.charge, 0)
  advance(race, 36)
  assert.ok(race.reason)
  const cooldown = new Race()
  cooldown.items = []
  cooldown.next = 200
  cooldown.magnet = 0.5
  cooldown.add('gem', -1, 20)
  advance(cooldown, 25)
  assert.equal(cooldown.energy, 0)
  assert.equal(cooldown.magnet, 0)
})

test('all cities can be navigated following single-step hints with tilt latency', () => {
  for (const id of ['shanghai', 'shenzhen', 'beijing', 'orbit', 'tokyo']) {
    const run = new Race(600, id)
    let delay = 0,
      release = 0
    while (run.distance < 600 && !run.reason) {
      const key = run.hint
      if (release > 0) release -= 1 / 120
      else if (key) {
        if ((delay += 1 / 120) > 0.31) {
          run.input(key)
          delay = 0
          release = 0.39
        }
      } else delay = 0
      run.step(1 / 120)
    }
    assert.equal(run.reason, '', id + ' ' + run.distance)
  }
})
