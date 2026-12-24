import test from 'node:test'
import assert from 'node:assert/strict'
import { Tilt, vertical } from '../../src/remote/tilt.js'
import { localDelta } from '../../src/app/landscape.js'

function simulate(angle = 90, threshold) {
  const tilt = new Tilt(threshold)
  let now = 0
  const hold = (beta, gamma, ms = 200, orientation = angle) => {
    const keys = []
    for (let n = 0; n < ms; n += 16) {
      const key = tilt.sample(beta, gamma, orientation, (now += 16))
      if (key) keys.push(key)
    }
    return keys
  }
  return { tilt, hold }
}
for (const [angle, poses] of [
  [
    0,
    [
      [0, -40],
      [0, 40],
      [-40, 0],
      [40, 0],
    ],
  ],
  [
    90,
    [
      [-40, 0],
      [40, 0],
      [0, 40],
      [0, -40],
    ],
  ],
  [
    270,
    [
      [40, 0],
      [-40, 0],
      [0, -40],
      [0, 40],
    ],
  ],
  [
    180,
    [
      [0, 40],
      [0, -40],
      [40, 0],
      [-40, 0],
    ],
  ],
]) {
  test('screen ' + angle + '° · one command per tilt, stable return', () => {
    const { tilt, hold } = simulate(angle)
    hold(0, 0, 500)
    poses.forEach(([b, g], i) => {
      assert.equal(tilt.phase, 'ready')
      assert.deepEqual(hold(b, g, 500), [['left', 'right', 'up', 'down'][i]])
      assert.equal(tilt.phase, 'return')
      assert.deepEqual(hold(0, 0, 270), [])
    })
  })
}
test('sensor calibration waits for a still grip and resets on orientation change', () => {
  const { tilt, hold } = simulate()
  hold(0, 0, 250)
  hold(0, 15, 200)
  assert.equal(tilt.phase, 'calibrate')
  hold(null, null, 100)
  hold(0, 15, 250)
  assert.equal(tilt.phase, 'ready')
  hold(0, 15, 100, 270)
  assert.equal(tilt.phase, 'calibrate')
  hold(0, 15, 420, 270)
  assert.deepEqual(hold(0, -25, 200, 270), ['up'])
})
test('noise, spike, hold, diagonal and a fast rebound never repeat a movement', () => {
  const { tilt, hold } = simulate()
  hold(0, 0, 500)
  for (const [b, g, ms] of [
    [22, 1],
    [-27, 0],
    [82, 0, 16],
    [0, 0],
    [35, 44],
    [0, 0],
  ])
    assert.deepEqual(hold(b, g, ms), [])
  assert.deepEqual(hold(45, 0, 1200), ['right'])
  for (const [b, g, ms] of [
    [0, 0, 65],
    [-45, 0],
    [0, 12, 300],
    [0, 0, 70],
    [-45, 0],
  ])
    assert.deepEqual(hold(b, g, ms), [])
  assert.equal(tilt.phase, 'return')
  hold(0, 0, 260)
  assert.deepEqual(hold(-40, 0), ['left'])
})
test('custom angle thresholds and non-flat grip', () => {
  for (const threshold of [22, 30, 38]) {
    const { hold } = simulate(0, threshold)
    hold(67, 0, 500)
    assert.deepEqual(hold(67 + threshold - 1, 0), [])
    assert.deepEqual(hold(67 + threshold + 3, 0), ['down'])
  }
  const { hold } = simulate(0)
  hold(178, 0, 510)
  assert.deepEqual(hold(-179, 0), [])
  assert.equal(Math.round(Math.hypot(...vertical(-28, 40, 270))), 1)
})
test('rotated swipe and native landscape swipe agree', () => {
  assert.deepEqual(localDelta(30, 40, true), localDelta(40, -30, false))
})
