import { createScene } from './scene.js'
import { levels, types, newGame } from './levels.js'
import { controller } from './remote.js'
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
const isRun = () => level.kind === 'run'
const recordKey = () => (index === 0 ? 'neon-best' : 'neon-best-' + level.id)
const sync = controller(
  input,
  () => state,
  () => ({ kind: level.kind, name: level.name, next: cleared }),
)
const cards = levels.map((entry, i) => {
  const card = document.createElement('button')
  card.innerHTML = `<img src="./preview-${entry.id}.webp" alt=""><span>${String(i + 1).padStart(2, '0')} / ${types[entry.kind]}</span><b>${entry.name}</b><em>${entry.detail}</em>`
  card.onclick = () => {
    el('atlas').close()
    choose(i)
  }
  el('cards').append(card)
  return card
})
function refresh() {
  best = Number(localStorage.getItem(recordKey())) || 0
  el('number').textContent = 'WORLD ' + String(index + 1).padStart(2, '0') + ' / 09'
  el('name').textContent = level.name
  el('view').setAttribute('aria-label', level.name + ' · ' + types[level.kind])
  el('mode').textContent =
    types[level.kind] + ' · ' + (tour ? (isRun() ? '无尽模式' : '漫游模式') : '关卡挑战') + ' ⇄'
  el('label').textContent = isRun() ? '最佳距离' : '最佳穿环'
  el('best').textContent = best
  el('unit').textContent = isRun() ? 'M' : '/ 14'
  el('start').firstChild.textContent = tour
    ? isRun()
      ? '无尽奔跑'
      : '开始漫游'
    : isRun()
      ? '开始游戏'
      : level.kind === 'sea'
        ? '开始潜航'
        : '开始飞行'
  const sea = level.kind === 'sea'
  const up = isRun() ? '跳跃' : sea ? '上浮' : '爬升'
  const down = isRun() ? '滑铲' : sea ? '下潜' : '下降'
  const shift = isRun() ? '变道' : '横移'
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
function audio() {
  if (!enabled || !window.AudioContext) return
  sound ??= new AudioContext()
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
  ping(560, 820, 0.19)
}

const objective = () =>
  isRun()
    ? tour
      ? '无尽奔跑'
      : '跑完 ' + level.length + ' 米'
    : tour
      ? '漫游 · ' + level.detail
      : '穿越至少 7 个光环'
function hud() {
  el('distance').textContent = Math.floor(game.distance)
  el('speed').textContent = Math.round(game.speed * 3.6) + ' KM/H'
  el('count').textContent = game.energy + (isRun() ? '' : ' / 14')
  el('power').style.visibility = tour && !isRun() ? 'hidden' : 'visible'
  const progress = document.querySelector('#mission progress')
  progress.hidden = tour && isRun()
  progress.value = game.distance / level.length
  const next = game.gates?.find((g) => !g.passed)
  let arrows = ''
  if (next) {
    const dx = next.x - game.tx,
      dy = next.y - game.ty
    arrows = (dx > 1 ? ' →' : dx < -1 ? ' ←' : '') + (dy > 1 ? ' ↑' : dy < -1 ? ' ↓' : '')
  }
  document.querySelector('#mission span').textContent = level.name + ' · ' + objective() + arrows
}
function setState(next) {
  const previous = state
  state = next
  document.body.dataset.state = state
  const over = state === 'over',
    pause = state === 'pause'
  cleared = over && !game.reason && (isRun() || game.energy >= 7 || tour)
  el('cover').hidden = !over && !pause
  if (over || pause) {
    const distance = Math.floor(game.distance)
    const score = isRun() ? distance : game.energy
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
    el('gems').parentElement.hidden = tour && !isRun()
    el('note').textContent = pause
      ? objective()
      : cleared
        ? '下一站 · ' + levels[(index + 1) % levels.length].name
        : game.reason || '穿越 7 个光环即可通关'
    el('continue').querySelector('span').textContent = pause ? '继续游戏' : cleared ? '下一世界' : '再来一次'
    el('retry').hidden = !cleared
    if (over) cleared ? ping(510, 1560, 0.63, 'triangle') : ping(191, 30, 0.66, 'sawtooth', 0.15)
  } else if (next === 'run') {
    if (previous !== 'pause') {
      game = newGame(level, tour)
      time = 0
      phase = 1.08
      hud()
    }
    ping(290, 990, 0.37, 'triangle')
  } else {
    game = newGame(level, tour)
    phase = 1.08
    refresh()
  }
  needsDraw = true
  sync()
}
function input(key) {
  if (busy || el('remote').open) return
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
    game.input(key)
    if (key === 'up') ping(250, 750, 0.28, 'triangle')
    else ping(185, 60, 0.19, 'triangle')
  } else if (key === 'down') setState('menu')
}
el('retry').onclick = () => setState('run')
el('start').onclick =
  el('continue').onclick =
  el('stop').onclick =
    () => {
      audio()
      input('action')
    }
el('back').onclick = () => setState('menu')
el('full').hidden = !document.fullscreenEnabled
el('full').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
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
  if (el('remote').open || e.repeat) return
  if (el('atlas').open) {
    const active = cards.indexOf(document.activeElement)
    const offsets = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: innerWidth <= 650 ? -2 : -3,
      ArrowDown: innerWidth <= 650 ? 2 : 3,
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
  const x = e.clientX - pointer.clientX,
    y = e.clientY - pointer.clientY
  if (Math.max(Math.abs(x), Math.abs(y)) < 24) return
  pointer = null
  input(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up')
}
el('view').onpointerup = el('view').onpointercancel = () => (pointer = null)
async function main() {
  engine = await createScene(el('view'))
  busy = false
  refresh()
  const launch = new URLSearchParams(location.search)
  const initial = levels.findIndex((item) => item.id === launch.get('world'))
  if (initial >= 0) await choose(initial)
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
      const before = game.energy
      for (let remaining = dt; remaining > 0; remaining -= 1 / 120) {
        game.step(Math.min(remaining, 1 / 120))
        if (game.reason || (!(tour && isRun()) && game.distance >= level.length)) {
          setState('over')
          break
        }
      }
      if (game.energy > before) ping(825, 1450, 0.16)
      phase += dt * (12.6 + game.speed * 0.23)
      hud()
    }
    if (needsDraw || state === 'menu' || state === 'run') {
      needsDraw = false
      engine.draw(game, time, state === 'menu' ? 1.08 + Math.sin(time * 1.8) * 0.08 : phase, index === 1)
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
