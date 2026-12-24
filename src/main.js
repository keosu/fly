import { localDelta, preferLandscape } from './app/landscape.js'
import { ambience } from './app/sound.js'
import { asset } from './engine/assets.js'
import { createScene } from './engine/scene.js'
import { levels, types, newGame, arrows, checkpoint } from './rules/levels.js'
import { controller } from './remote/host.js'
import { zoneIndex, zoneNames } from './rules/surf.js'
const el = (id) => document.getElementById(id)

let index = 0,
  level = levels[index],
  game = newGame(level, false),
  state = 'menu',
  tour = false
let engine,
  busy = true,
  cleared = false,
  best = 0,
  sound,
  enabled = localStorage.getItem('neon-muted') !== '1'
let time = 0,
  phase = 1.08,
  needsDraw = true
let engineSound, resume
const isRide = () => level.kind === 'ride'
const isRun = () => level.kind === 'run'
const isSurf = () => level.kind === 'surf'
// Runs and surf score by distance and offer an endless mode.
const isDash = () => isRun() || isSurf()
const recordKey = () => (level.id === 'orbit' ? 'neon-best' : 'neon-best-' + level.id)
const sync = controller(input, () => state, remoteInfo)
const cards = levels.map((entry, i) => {
  const card = document.createElement('button')
  card.innerHTML = `<img src="${asset(`previews/${entry.id}.webp`)}" alt=""><span>${String(i + 1).padStart(2, '0')} / ${types[entry.kind]}</span><b>${entry.name}</b><em>${entry.detail}</em>`
  card.onclick = () => {
    el('atlas').close()
    choose(i)
  }
  el('cards').append(card)
  return card
})
function refresh() {
  best = Number(localStorage.getItem(recordKey())) || 0
  el('number').textContent = 'WORLD ' + String(index + 1).padStart(2, '0') + ' / ' + levels.length
  el('name').textContent = level.name
  el('source').hidden = !level.city
  el('source').textContent = '© OpenStreetMap 贡献者 · 实拍来源 ↗'
  el('view').setAttribute('aria-label', level.name + ' · ' + types[level.kind])
  el('mode').textContent =
    types[level.kind] + ' · ' + (tour ? (isDash() ? '无尽模式' : '漫游模式') : '关卡挑战') + ' ⇄'
  el('label').textContent = isDash() ? '最佳距离' : isRide() ? '最佳响应' : '最佳穿环'
  el('best').textContent = best
  el('unit').textContent = isDash() ? 'M' : '/ ' + level.total
  el('start').firstChild.textContent = tour
    ? isRun()
      ? '无尽奔跑'
      : isSurf()
        ? '无尽冲浪'
        : '开始漫游'
    : isRun()
      ? '开始游戏'
      : isRide()
        ? '出发'
        : level.kind === 'sea'
          ? '开始潜航'
          : isSurf()
            ? '开始冲浪'
            : '开始飞行'
  const sea = level.kind === 'sea'
  const up = isRide() ? '抬头' : isRun() ? '跳跃' : isSurf() ? '腾跃' : sea ? '上浮' : '爬升'
  const down = isRide() ? '低头' : isRun() ? '滑铲' : isSurf() ? '回正' : sea ? '下潜' : '下降'
  const shift = isRide() ? '侧倾' : isRun() ? '变道' : isSurf() ? '转向' : '横移'
  document
    .querySelectorAll('.controls span')
    .forEach((s, i) => (s.lastChild.textContent = ' ' + [shift, up, down][i]))
  document.querySelector('.swipe').textContent = '左右滑动' + shift + ' · 上滑' + up + ' · 下滑' + down
  cards.forEach((card, i) => {
    card.classList.toggle('chosen', i === index)
    card.classList.toggle('cleared', !!localStorage.getItem('clear-' + levels[i].id))
  })
  sync()
}
async function choose(i) {
  if (busy) return
  busy = true
  el('loading').lastChild.textContent = '正在加载世界'
  el('loading').hidden = false
  const next = (i + levels.length) % levels.length
  try {
    await engine.select(levels[next])
    index = next
    level = levels[index]
    tour = false
    setState('menu')
    needsDraw = true
    el('notice').hidden = true
  } catch (e) {
    console.error(e)
    el('notice').textContent = '加载失败，请重新选择世界'
    el('notice').hidden = false
  } finally {
    busy = false
    el('loading').hidden = true
  }
}
el('worlds').onclick = () => {
  if (!busy && state === 'menu') {
    el('atlas').showModal()
    cards[index].focus({ preventScroll: true })
    cards[index].scrollIntoView({ block: 'nearest' })
  }
}
el('close-atlas').onclick = () => el('atlas').close()
el('sector').onclick = () => choose(index + 1)
function toggleMode() {
  tour = !tour
  game = newGame(level, tour)
  refresh()
}
el('mode').onclick = toggleMode
el('install-help').addEventListener('beforetoggle', (e) => {
  if (e.newState === 'open' && state === 'run') setState('pause')
})
function audio() {
  if (!enabled || !window.AudioContext) return
  sound ??= new AudioContext()
  engineSound ??= ambience(sound)
  if (sound.state === 'suspended') sound.resume().catch(() => {})
}
function ping(note, to, length, type = 'sine', volume = 0.082) {
  if (!enabled || !sound) return
  const osc = sound.createOscillator(),
    amp = sound.createGain(),
    t = sound.currentTime
  osc.type = type
  osc.frequency.setValueAtTime(note, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + length)
  amp.gain.setValueAtTime(volume, t)
  amp.gain.exponentialRampToValueAtTime(0.0001, t + length)
  osc.connect(amp).connect(sound.destination)
  osc.start(t)
  osc.stop(t + length)
}
function updateSound() {
  el('audio').classList.toggle('off', !enabled)
  el('audio').setAttribute('aria-pressed', enabled)
  el('audio').title = enabled ? '关闭音效' : '开启音效'
}
updateSound()
el('audio').onclick = () => {
  enabled = !enabled
  localStorage.setItem('neon-muted', enabled ? '0' : '1')
  updateSound()
  audio()
  engineSound?.(game, level.kind, state === 'run' && enabled)
  ping(560, 820, 0.19)
}

const objective = () =>
  isDash()
    ? tour
      ? isRun()
        ? '无尽奔跑'
        : '无尽冲浪'
      : (isRun() ? '跑完 ' : '冲过 ') + level.length + ' 米'
    : tour
      ? '漫游 · ' + level.detail
      : isRide()
        ? '按提示做对 ' + level.target + ' 次动作'
        : '避开红色障碍 · 穿过 ' + level.target + ' 环'
function guidance() {
  if (isRide()) return game.cue && !game.cue.answered ? [game.cue.key] : []
  if (isDash()) {
    const hint = game.hint
    return hint ? [hint] : []
  }
  if (!game.next) return []
  const dx = game.next.x - game.tx,
    dy = game.next.y - game.ty
  return [dx > 1 ? 'right' : dx < -1 ? 'left' : null, dy > 1 ? 'up' : dy < -1 ? 'down' : null].filter(Boolean)
}
function remoteInfo() {
  let telemetry
  if (state === 'menu') telemetry = types[level.kind] + ' · ' + objective()
  else if (state === 'pause') telemetry = '已暂停 · ↓ 返回首页'
  else if (state === 'over') telemetry = (cleared ? '已完成' : '挑战结束') + ' · ↓ 返回首页'
  else if (isRun())
    telemetry =
      ['左道', '中道', '右道'][game.lane + 1] +
      ' · ' +
      Math.floor(game.distance / 10) * 10 +
      ' m · ' +
      (game.magnet ? '磁吸 ' + Math.ceil(game.magnet) + ' s' : '◆ ' + game.energy)
  else if (isSurf())
    telemetry =
      '护盾 ' +
      '▰'.repeat(game.shield) +
      ' · ' +
      Math.floor(game.distance / 10) * 10 +
      ' m · ' +
      (game.magnet ? '冲刺 ' + Math.ceil(game.magnet) + ' s' : '◆ ' + game.energy)
  else if (tour) telemetry = '漫游 · ' + Math.floor(game.progress * 100) + '%'
  else if (isRide())
    telemetry =
      (game.cue?.answered ? (game.cue.hit ? '命中' : '失误') : game.cue ? '跟随金色方向' : '等待提示') +
      ' · ' +
      game.energy +
      ' / ' +
      level.total
  else telemetry = '护盾 ' + '▰'.repeat(game.shield) + ' · 穿环 ' + game.energy + ' / ' + level.total
  return {
    kind: level.kind,
    name: level.name,
    next: cleared,
    resume: !!resume,
    telemetry,
    guidance: state === 'run' ? guidance() : [],
  }
}
function hud() {
  el('distance').textContent = Math.floor(game.meters ?? game.distance)
  el('speed').textContent = Math.round(game.speed * 3.6) + ' KM/H'
  el('count').textContent = game.energy + (isDash() ? '' : ' / ' + level.total)
  el('power').style.visibility = tour && !isDash() ? 'hidden' : 'visible'
  const progress = document.querySelector('#mission progress')
  progress.hidden = tour && isDash()
  progress.value = game.distance / level.length
  const shield = el('shield')
  shield.hidden = state !== 'run' || (!isDash() && (tour || !game.shield))
  if (!shield.hidden) {
    shield.classList.toggle('active', !!game.magnet)
    if (isRun())
      shield.textContent = game.magnet
        ? '磁吸  ' + game.magnet.toFixed(1) + ' s'
        : '磁吸  ' + '▰'.repeat(game.charge) + '▱'.repeat(5 - game.charge)
    else if (isSurf())
      shield.textContent =
        '护盾  ' +
        '▰'.repeat(game.shield) +
        '▱'.repeat(3 - game.shield) +
        '  ·  冲刺  ' +
        (game.magnet ? game.magnet.toFixed(1) + ' s' : '▰'.repeat(game.charge) + '▱'.repeat(5 - game.charge))
    else
      shield.textContent =
        '护盾  ' +
        '▰'.repeat(game.shield) +
        '▱'.repeat(3 - game.shield) +
        (game.streak >= 2 ? '  ·  连穿 ' + game.streak : '')
  }
  const cue = el('cue')
  cue.hidden = state !== 'run' || !game.cue
  if (!cue.hidden) {
    cue.textContent = game.cue.answered ? (game.cue.hit ? '✓' : '×') : arrows[game.cue.key]
    cue.dataset.result = game.cue.answered ? (game.cue.hit ? 'good' : 'miss') : ''
    cue.style.setProperty('--time', ((game.cue.at - game.elapsed) / 2.6) * 360 + 'deg')
  }
  const direction = guidance()
    .map((key) => ' ' + arrows[key])
    .join('')
  document.querySelector('#mission span').textContent =
    (isSurf() ? zoneNames[zoneIndex(game.distance)] : level.name) + ' · ' + objective() + direction
  sync(true)
}
function setState(next) {
  const previous = state
  state = next
  engineSound?.(game, level.kind, state === 'run' && enabled)
  document.body.dataset.state = state
  const over = state === 'over',
    pause = state === 'pause'
  cleared = over && !game.reason && (isDash() || game.energy >= level.target || tour)
  if (state !== 'run') {
    el('cue').hidden = el('shield').hidden = true
  }
  if (over) resume = cleared ? null : checkpoint(game, level)
  el('cover').hidden = !over && !pause
  if (over || pause) {
    const distance = Math.floor(game.meters ?? game.distance)
    const score = isDash() ? distance : game.energy
    if (over && score > best) {
      best = score
      el('best').textContent = best
      localStorage.setItem(recordKey(), best)
    }
    if (cleared && !tour) localStorage.setItem('clear-' + level.id, '1')
    el('tag').textContent = pause ? 'PAUSED' : cleared ? 'COMPLETE' : 'TRY AGAIN'
    el('headline').textContent = pause ? '游戏暂停' : cleared ? (tour ? '漫游结束' : '关卡完成') : '挑战结束'
    el('score').textContent = distance
    el('gems').textContent = game.energy
    el('gems').parentElement.hidden = tour && !isDash()
    el('note').textContent = pause
      ? objective()
      : cleared
        ? '下一站 · ' + levels[(index + 1) % levels.length].name
        : game.reason || objective()
    el('continue').querySelector('span').textContent = pause
      ? '继续游戏'
      : cleared
        ? '下一世界'
        : resume
          ? '从中点继续'
          : '再来一次'
    el('retry').hidden = !cleared && !resume
    if (over) cleared ? ping(510, 1560, 0.63, 'triangle') : ping(191, 30, 0.66, 'sawtooth', 0.15)
  } else if (next === 'run') {
    if (previous !== 'pause') {
      game = resume || newGame(level, tour)
      resume = null
      time = 0
      phase = 1.08
      hud()
    }
    ping(290, 990, 0.37, 'triangle')
  } else {
    resume = null
    game = newGame(level, tour)
    phase = 1.08
    refresh()
  }
  needsDraw = true
  sync()
}
function input(key) {
  if (busy || el('remote').open || el('install-help').open) return
  if (el('atlas').open) {
    if (key === 'action') el('atlas').close()
    else if (key === 'left' || key === 'right') {
      el('atlas').close()
      choose(index + (key === 'left' ? -1 : 1))
    }
    return
  }
  if (key === 'action') {
    if (cleared) return choose(index + 1)
    setState(state === 'run' ? 'pause' : 'run')
  } else if (state === 'menu') {
    if (key === 'right' || key === 'left') choose(index + (key === 'right' ? 1 : -1))
    else toggleMode()
  } else if (state === 'run') {
    const respond = game.cue && !game.cue.answered
    game.input(key)
    if (respond) {
      ping(game.cue.hit ? 640 : 240, game.cue.hit ? 1450 : 80, 0.26)
      return
    }
    if (key === 'up') ping(250, 750, 0.28, 'triangle')
    else ping(185, 60, 0.19, 'triangle')
  } else if (key === 'down') setState('menu')
}
el('retry').onclick = () => {
  resume = null
  setState('run')
}
function activate() {
  audio()
  input('action')
}
el('start').onclick = el('continue').onclick = activate
// Some mobile browsers suppress click immediately after a swipe. Only
// pause while running, so the compatibility click cannot resume play.
function pauseActive() {
  if (state === 'run') activate()
}
el('stop').onclick = pauseActive
el('stop').onpointerup = (e) => {
  if (e.pointerType === 'touch') pauseActive()
}
el('back').onclick = () => setState('menu')
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'run') setState('pause')
})
const keymap = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowRight: 'right',
  ArrowLeft: 'left',
  KeyW: 'up',
  KeyA: 'left',
  KeyS: 'down',
  KeyD: 'right',
  Space: 'action',
  Enter: 'action',
  KeyP: 'action',
}
document.addEventListener('keydown', (e) => {
  if (el('remote').open || el('install-help').open || e.repeat) return
  if (el('atlas').open) {
    const active = cards.indexOf(document.activeElement)
    const columns = getComputedStyle(el('cards')).gridTemplateColumns.split(' ').length
    const offsets = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -columns,
      ArrowDown: columns,
    }
    if (Object.hasOwn(offsets, e.code)) {
      e.preventDefault()
      cards[(active + levels.length + offsets[e.code]) % levels.length].focus()
    }
    return
  }
  if (e.key === 'Escape' && ['pause', 'run'].includes(state)) return input('action')
  if (!Object.hasOwn(keymap, e.code)) return
  if (
    e.key === 'Enter' &&
    document.activeElement.tagName === 'BUTTON' &&
    document.activeElement.matches(':focus-visible')
  )
    return
  e.preventDefault()
  audio()
  input(keymap[e.code])
})
let pointer
el('view').onpointerdown = (e) => {
  pointer = e
  el('view').setPointerCapture(e.pointerId)
}
el('view').onpointermove = (e) => {
  if (pointer?.pointerId !== e.pointerId) return
  const [x, y] = localDelta(e.clientX - pointer.clientX, e.clientY - pointer.clientY)
  if (Math.max(Math.abs(x), Math.abs(y)) < 24) return
  pointer = null
  input(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up')
}
el('view').onpointerup = el('view').onpointercancel = () => (pointer = null)
async function main() {
  preferLandscape()
  engine = await createScene(el('view'))
  busy = false
  refresh()
  const launch = new URLSearchParams(location.search)
  const initial = levels.findIndex((item) => item.id === launch.get('world'))
  await choose(initial >= 0 ? initial : 0)
  if (launch.has('tour')) toggleMode()
  let last = performance.now()

  window.addEventListener('resize', () => (needsDraw = true))
  function frame(now) {
    if (!needsDraw && state === 'menu' && now - last < 31) {
      requestAnimationFrame(frame)
      return
    }
    const dt = Math.max(0, Math.min(0.09, (now - last) * 0.001))
    last = now
    if (state === 'menu' || state === 'run') time += dt
    if (state === 'run') {
      const before = game.energy,
        magnet = game.magnet,
        hits = game.hits,
        prompted = game.cue,
        shields = game.shield
      engineSound?.(game, level.kind, enabled)
      for (let remaining = dt; remaining > 0; remaining -= 1 / 120) {
        game.step(Math.min(remaining, 1 / 120))
        if (game.reason || (!(tour && isDash()) && game.distance >= level.length)) {
          setState('over')
          break
        }
      }
      if (game.hits > hits) {
        el('impact').animate([{ opacity: 0.96 }, { opacity: 0 }], 480)
        navigator.vibrate?.(85)
        game.impact = game.elapsed
        ping(149, 26, 0.39, 'sawtooth', 0.12)
      }
      if (!magnet && game.magnet) {
        ping(370, 1660, 0.48, 'triangle')
        el('shield').animate([{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }], 320)
      }
      if (game.shield > shields) {
        el('shield').animate([{ color: 'white', background: '#008155' }, { color: '#41f5ff' }], 800)
        ping(470, 1740, 0.54, 'triangle')
      }
      if (prompted && !prompted.answered && !game.cue) ping(177, 82, 0.22)
      if (!prompted && game.cue) ping(490, 720, 0.18)
      if (game.energy > before) {
        const tone = game.streak ? [660, 740, 831, 988, 1320][(game.streak - 1) % 5] : 825
        ping(tone, tone * 1.55, 0.16)
        el('power').animate(
          [
            { transform: 'scale(1.2)', color: '#ffe08d' },
            { transform: 'scale(1)', color: '#fff' },
          ],
          220,
        )
      }
      phase += dt * (12.6 + game.speed * 0.23)
      hud()
    }
    if (needsDraw || state === 'menu' || state === 'run') {
      needsDraw = false
      engine.draw(
        game,
        time,
        state === 'menu' ? 1.08 + Math.sin(time * 1.8) * 0.08 : phase,
        level.id === 'tokyo',
      )
    }
    requestAnimationFrame(frame)
  }
  frame(last)
  el('loading').hidden = true
  if (launch.has('worlds')) el('worlds').click()
  window.done = true
}
main().catch((error) => {
  console.error(error)
  el('loading').textContent = '赛道加载失败，请使用启用 WebGL 2 的浏览器刷新重试。'
})
