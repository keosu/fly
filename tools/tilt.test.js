import test from 'node:test'
import assert from 'node:assert/strict'
import { Tilt, vertical } from '../public/tilt.js'
const samples = [
  [
    0,
    [
      [0, -25],
      [0, 25],
      [-25, 0],
      [25, 0],
    ],
  ],
  [
    90,
    [
      [-25, 0],
      [25, 0],
      [0, 25],
      [0, -25],
    ],
  ],
  [
    -90,
    [
      [25, 0],
      [-25, 0],
      [0, -25],
      [0, 25],
    ],
  ],
  [
    180,
    [
      [0, 25],
      [0, -25],
      [25, 0],
      [-25, 0],
    ],
  ],
]
for (const [angle, poses] of samples) {
  test('screen ' + angle + '° · calibrated left, right, forward, backward', () => {
    const tilt = new Tilt()
    assert.equal(tilt.sample(0, 0, angle, 0), undefined)
    poses.forEach(([b, g], i) => {
      const t = 1000 * (i + 1)
      assert.equal(tilt.sample(b, g, angle, t), ['left', 'right', 'up', 'down'][i])
      assert.equal(tilt.sample(b, g, angle, t + 400), undefined)
      assert.equal(tilt.sample(0, 0, angle, t + 600), undefined)
    })
  })
}
test('orientation change resets neutral and rejects invalid samples', () => {
  const sensor = new Tilt()
  sensor.sample(10, 35, 0, 0)
  assert.equal(sensor.sample(null, null, 0, 500), undefined)
  assert.equal(sensor.sample(0, 0, 90, 1000), undefined)
  assert.equal(sensor.sample(0, 12, 90, 1100), undefined)
  assert.equal(sensor.sample(0, 20, 90, 1300), 'up')
  sensor.reset()
  assert.equal(sensor.sample(0, 20, 90, 1900), undefined)
})
test('upright grips and ±180° wrap work without compass readings', () => {
  const t = new Tilt()
  t.sample(71, 0, 0, 0)
  assert.equal(t.sample(93, 0, 0, 300), 'down')
  t.reset()
  t.sample(178, 0, 0, 0)
  assert.equal(t.sample(-179, 0, 0, 500), undefined)
  assert.equal(Math.round(Math.hypot(...vertical(-28, 40, 270))), 1)
})
test('noise, held tilt and rapid rebounds send only one movement', () => {
  const t = new Tilt()
  t.sample(0, 0, 0, 0)
  for (const a of [9, -12, 15, -5]) assert.equal(t.sample(a, 2, 0, 70), undefined)
  assert.equal(t.sample(0, 24, 0, 500), 'right')
  for (const a of [20, 12, 8, 24, 0, -29]) assert.equal(t.sample(0, a, 0, 615), undefined)
  assert.equal(t.sample(0, -29, 0, 810), 'left')
})
