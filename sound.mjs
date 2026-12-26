// Sound that follows the scene: quiet music, with another piece by night, the engines of
// a plane that is near, and the birds of New Zealand when the camera is low over the land.
// core.mjs says what there is to hear (`hearing`). scripts/make-sound.sh made the files.
// Nothing is fetched before it is needed, and nothing at all with the sound off.
import {hearing} from './core.mjs'

const FILES = 1                 // up by one when a file in sound/ changes (see vercel.json)
const file = name => new URL(`sound/${name}.m4a?v=${FILES}`, import.meta.url).href
const ramp = (v, a, b) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k) }

// The loops: `long` is how long each is, s, `level` how loud in a scene, 0 to 1, and `gain`
// sets it against the others.
// The two day birds have loops of different lengths, so that together they do not repeat.
const LOW = [.1, .5]            // birds are at their loudest up to the first height over the land, and gone at the second, km
const birds = s => 1 - ramp(s.height, ...LOW)
const LOOPS = {
  plane: {long: 20, gain: .55, level: s => s.plane},
  tui: {long: 97, gain: .2, level: s => birds(s) * (1 - s.night)},
  bellbird: {long: 68, gain: .14, level: s => birds(s) * (1 - s.night)},
  morepork: {long: 91, gain: .2, level: s => birds(s) * s.night}
}
const MUSIC = .5, UNDER = .55   // the music, and what is left of it beside a plane
const SWAP = 2.5                // how long one piece takes to fade out before the other, s
// Every file of a loop goes on past its end for a moment, because decoders add a little
// silence at the start. The loop is `long` seconds from here, wherever that silence puts it.
const EDGE = .2

const KEY = 'cloud-field-guide-sound'
let wanted = true, playing = false
try { wanted = localStorage.getItem(KEY) !== 'off' } catch {}
const watchers = new Set()
const tell = on => { if (playing !== on) { playing = on; for (const f of watchers) f() } }

let ctx, master, music, tune, piece = '', swapping = 0, timer
const loops = new Map()
const glide = (param, to, seconds) => param.setTargetAtTime(to, ctx.currentTime, seconds / 3)

function open() {
  // On an iPhone: mix with what is already playing, and keep to the silent switch.
  try { if (navigator.audioSession) navigator.audioSession.type = 'ambient' } catch {}
  ctx = new (window.AudioContext ?? window.webkitAudioContext)()
  master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination)
  music = new Audio(); music.loop = true; music.preload = 'none'
  tune = ctx.createGain(); tune.gain.value = 0
  ctx.createMediaElementSource(music).connect(tune).connect(master)
}
// One player for both pieces: they are in different keys, so they never sound together, and
// a browser that wants a click before a player starts has had it for the one.
function choose(name) {
  if (piece === name) return
  const first = !piece
  piece = name; clearTimeout(swapping)
  const put = () => { music.src = file(piece); if (playing || first) music.play().catch(() => {}) }
  if (first) return put()
  glide(tune.gain, 0, SWAP)
  swapping = setTimeout(() => { swapping = 0; put() }, SWAP * 1000)
}
async function load(name) {
  const loop = {gain: ctx.createGain()}, {long} = LOOPS[name]
  loops.set(name, loop); loop.gain.gain.value = 0; loop.gain.connect(master)
  try {
    const r = await fetch(file(name))
    if (!r.ok) throw Error(r.status)
    const bytes = await r.arrayBuffer(), buffer = await new Promise((done, fail) => ctx.decodeAudioData(bytes, done, fail))
    const source = ctx.createBufferSource()
    Object.assign(source, {buffer, loop: true, loopStart: EDGE, loopEnd: EDGE + long})
    source.connect(loop.gain); source.start(0, EDGE + Math.random() * long)
  } catch { setTimeout(() => loops.delete(name), 15000) }   // tried again later
}
function follow() {
  const s = hearing()
  if (!s) return
  choose(s.dark ? 'night' : 'day')
  if (!swapping) glide(tune.gain, MUSIC * (1 - (1 - UNDER) * s.plane), 2.5)
  for (const [name, {gain, level}] of Object.entries(LOOPS)) {
    const now = level(s)
    if (now > .01 && !loops.has(name)) load(name)
    if (loops.has(name)) glide(loops.get(name).gain.gain, gain * now, name === 'plane' ? .6 : 2)
  }
}

// Starts what has been stopped. Browsers allow that only from a click, a tap or a key.
function play() {
  if (!ctx) open()
  const s = hearing()
  if (!s) return
  clearTimeout(timer)
  if (!piece) choose(s.dark ? 'night' : 'day'); else music.play().catch(() => {})
  ctx.resume().then(() => {
    if (!wanted || document.hidden || ctx.state !== 'running') return
    tell(true); glide(master.gain, 1, 1.5)
    clearInterval(timer); timer = setInterval(follow, 200)
  }).catch(() => {})
}
function stop(fade = .4) {
  clearInterval(timer); tell(false)
  if (!ctx) return
  glide(master.gain, 0, fade)
  timer = setTimeout(() => { music.pause(); ctx.suspend() }, fade * 1000)
}

export const sound = {
  get on() { return playing },
  watch(f) { watchers.add(f) },
  toggle() {
    wanted = !playing
    try { localStorage.setItem(KEY, wanted ? 'on' : 'off') } catch {}
    if (wanted) play(); else stop()
  }
}
// The first click, tap or key once the app is up starts it, except on the button itself.
// The one that leaves the loading screen counts, as its own handler has run by now.
const first = e => {
  if (playing || !wanted || !document.body.classList.contains('up') || e.target.closest?.('.sound')) return
  play()
}
for (const kind of ['pointerup', 'click', 'keyup']) addEventListener(kind, first)
let away = false
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { away = playing; if (away) stop(.1) } else if (away) { away = false; play() }
})
