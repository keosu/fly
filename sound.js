// Reusable filtered noise and motor harmonics. Only runs after a user gesture.
export function ambience(context) {
  const bus = context.createGain()
  bus.gain.value = 0
  bus.connect(context.destination)
  const noise = context.createBuffer(1, context.sampleRate * 3, context.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  const wind = context.createBufferSource()
  wind.buffer = noise
  wind.loop = true
  const filter = context.createBiquadFilter()
  filter.type = 'lowpass'
  filter.Q.value = 0.41
  wind.connect(filter).connect(bus)
  wind.start()
  const engine = context.createOscillator()
  const motor = context.createGain()
  engine.type = 'triangle'
  motor.gain.value = 0.1
  engine.connect(motor).connect(bus)
  engine.start()
  const lower = context.createOscillator()
  const bass = context.createGain()
  bass.gain.value = 0.13
  lower.connect(bass).connect(bus)
  lower.start()
  const rattle = context.createOscillator()
  const vibration = context.createGain()
  rattle.connect(vibration).connect(filter.frequency)
  rattle.start()
  let active = false
  return (game, kind, playing) => {
    const t = context.currentTime
    if (active !== playing) {
      active = playing
      bus.gain.setTargetAtTime(active ? 0.168 : 0, t, 0.063)
    }
    if (!playing) return
    const ride = kind === 'ride',
      sea = kind === 'sea',
      run = kind === 'run'
    const v = Math.min(1, game.speed / (ride ? 60 : sea ? 5 : 32))
    const tune = (node, value) => node.setTargetAtTime(value, t, 0.115)
    tune(filter.frequency, sea ? 199 : ride ? 270 + 1990 * v * v : 350 + v * 790)
    tune(engine.frequency, sea ? 62 : ride ? 72 + 129 * v : 141 + v * 111)
    tune(motor.gain, ride ? 0.032 : sea ? 0.091 : run ? 0 : 0.058)
    tune(lower.frequency, sea ? 39 : 43 + v * 30)
    tune(rattle.frequency, ride ? game.speed / 2.8 : run ? game.speed * 0.17 : 1.42)
    tune(vibration.gain, ride ? 401 * v : run ? 174 : sea ? 73 : 42)
  }
}
