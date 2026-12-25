// The small pictures in the dock and menus. One that was drawn before is shown
// at once: from this browser's store, or else from pictures/, which holds the
// dock in every light. Each remembers the look it was drawn with, a fingerprint
// of the code that shapes and lights the clouds. If that has changed since, the
// old picture stays up until a new one has been drawn, by a small engine of its own.
import {createCloudRenderer, defaults, frame, marks, orbit} from './vendor/engine/index.mjs'
import {altitudeOf, lit} from './altitude.mjs'
import {ownView} from './world.mjs'
import {drawn} from './pictures/index.mjs'

const SOURCES = ['altitude.mjs', ...['trace.glsl', 'volume.glsl', 'bake.glsl', 'ice.glsl', 'ice.mjs', 'forms.mjs', 'library.mjs', 'index.mjs', 'noise.mjs'].map(f => 'vendor/engine/' + f)]
let look = null                 // unknown until the sources have been read
export const lookNow = Promise.all(SOURCES.map(f => fetch(new URL(f, import.meta.url)).then(r => r.text()))).then(all => {
  let h = 0x811c9dc5
  for (const text of all) for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return look = (h >>> 0).toString(36)
}).catch(() => look = 'unknown')

export const keyOf = s => [s.cloud, s.lighting, s.seed, s.species ?? '', marks(s).join('+'), ...ownView(s) ? [s.example] : []].join('|')

// ---- What has been drawn -------------------------------------------------------
const NAME = 'cloud-field-guide-picture:', LIST = 'cloud-field-guide-pictures', MOST = 160
const known = new Map()         // key: {url, look}
const listed = () => { try { return JSON.parse(localStorage.getItem(LIST)) ?? [] } catch { return [] } }
function find(key) {
  if (known.has(key)) return known.get(key)
  let pic = null
  try { const v = localStorage.getItem(NAME + key), i = v?.indexOf(' '); if (v) pic = {look: v.slice(0, i), url: v.slice(i + 1)} } catch {}
  const file = drawn.files[key]
  // Of two old pictures either will do, but a new one wins.
  if (file && (!pic || pic.look !== look && drawn.look === look)) pic = {look: drawn.look, url: new URL(`pictures/${file}?${drawn.look}`, import.meta.url).href}
  if (pic) known.set(key, pic)
  return pic
}
function keep(key, pic) {
  known.set(key, pic)
  try {
    const list = [...listed().filter(k => k !== key), key]
    while (list.length > MOST) localStorage.removeItem(NAME + list.shift())
    localStorage.setItem(LIST, JSON.stringify(list))
    localStorage.setItem(NAME + key, pic.look + ' ' + pic.url)
  } catch {}                    // a full or closed store only means drawing it again
}

// ---- Showing -------------------------------------------------------------------
const waiting = new Map()       // key: scene, newest last
export function showPicture(img, s) {
  const key = keyOf(s), pic = find(key)
  if (img.dataset.key === key && img.src && (pic || waiting.has(key))) return
  img.dataset.key = key
  // Until a variation has its own picture, the usual one of that cloud stands in.
  const file = pic?.url ?? find(keyOf({...s, seed: defaults.seed}))?.url
  if (file) img.src = file
  if (!pic || pic.look !== look) { waiting.delete(key); waiting.set(key, s) }
}

// ---- Drawing -------------------------------------------------------------------
// A picture takes a few frames: one short piece of work in each, so the cloud on
// show keeps moving.
const PASSES = 6, SETTLE = 3000 // ms before old pictures are redrawn
const canvas = Object.assign(document.createElement('canvas'), {width: 320, height: 180}), started = performance.now()
const on = key => document.querySelectorAll(`img[data-key="${CSS.escape(key)}"]`)
let engine = null, making = null
function pass(s, n) {
  const a = altitudeOf(s), own = ownView(s), usual = frame(s.cloud, 16 / 9, s.species, s.bearing, marks(s))
  engine.draw(lit(s, 'viewer-thumb', a.base, a.top), own ? orbit(own.focus, own.distance, usual.yaw, own.pitch, usual.fov) : usual, 0, {quality: 2, accumulate: n > 0, history: 1})
}
const taken = () => canvas.toDataURL('image/jpeg', .86)
const ready = () => engine ? Promise.resolve() : createCloudRenderer(canvas, {general: true}).then(e => { engine = e })
function next() {
  let old = null
  for (const [key, s] of [...waiting].reverse()) {
    let pic = find(key)
    // pictures/ may have a newer one than this browser. That was not known at first.
    if (pic && pic.look !== look && drawn.look === look && drawn.files[key]) {
      known.delete(key); pic = find(key)
      for (const img of on(key)) img.src = pic.url
    }
    // Only pictures still on screen are drawn.
    if (pic?.look === look || !on(key).length) { waiting.delete(key); continue }
    if (!pic) { waiting.delete(key); return {key, s, passes: 0, wait: 0} }
    old ??= {key, s, passes: 0, wait: 0}
  }
  if (!old || performance.now() - started < SETTLE) return null
  waiting.delete(old.key)
  return old
}
let coming = false
export function workOnPictures() {
  if (look === null || coming) return
  if (making && !on(making.key).length) making = null
  making ??= next()
  if (!making) return
  // Most visits find every picture drawn, and never need this engine.
  if (!engine) { coming = true; ready().then(() => { coming = false }, () => {}); return }
  const {key, s} = making
  if (!making.warm) { making.warm = engine.warm(s); return }
  // Drawn too close together, these pile up on the GPU and hold up the cloud.
  if (++making.wait % 3) return
  if (making.passes < PASSES) { pass(s, making.passes++); return }
  const url = taken()
  keep(key, {look, url})
  for (const img of on(key)) img.src = url
  making = null
}
// Draws one picture in one go, for scripts/make-pictures.mjs.
export async function paint(s) {
  await ready()
  for (let n = 0; n < PASSES; n++) pass(s, n)
  return taken()
}
