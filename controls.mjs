// The parts the dock is made of: icons, tooltips, keys, cloud pictures, popovers
// and the light. System type, soft corners, real elevation. The renders bring
// the colour.
import {api, clouds, EXAMPLES, FEATURES, genera, genusOf, LEVELS, lighting, lightName, scenesOf, shot, SPECIES, VARIETIES, varietiesFor} from './core.mjs'
import {elevationAt, paintSky, riseOf} from './horizon.mjs'
import {sound} from './sound.mjs'

export function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild }
export const say = (e, text) => { if (e.textContent !== text) e.textContent = text }

// ---- Icons: one 16 px grid, one stroke -------------------------------------------
const draw = d => `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
export const ICON = {
  pause: draw('<path d="M5.75 3.5v9M10.25 3.5v9"/>'),
  play: draw('<path d="M5.25 3.4v9.2L12.5 8z"/>'),
  reset: draw('<path d="M3.2 8a4.9 4.9 0 1 0 1.5-3.5L3.2 5.9M3.2 2.9v3h3"/>'),
  measure: draw('<path d="M1.75 5.25h12.5v5.5H1.75zM4.9 5.25v2M8 5.25v2.9M11.1 5.25v2"/>'),
  still: draw('<path d="M8 2.5v7.25M5 7l3 3 3-3M3 13.25h10"/>'),
  full: draw('<path d="M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3"/>'),
  shuffle: draw('<path d="M2.5 4.75h1.6c1.5 0 2.3.7 3.1 2.2l1 1.9c.8 1.5 1.6 2.4 3.1 2.4h2M2.5 11.25h1.6c1 0 1.7-.35 2.3-1M8.9 5.75c.6-.65 1.4-1 2.4-1h2M11.6 2.9l1.9 1.85-1.9 1.85M11.6 9.4l1.9 1.85-1.9 1.85"/>'),
  sun: draw('<circle cx="8" cy="8" r="2.75"/><path d="M8 1.6v1.3M8 13.1v1.3M1.6 8h1.3M13.1 8h1.3M3.5 3.5l.9.9M11.6 11.6l.9.9M12.5 3.5l-.9.9M4.4 11.6l-.9.9"/>'),
  moon: draw('<path d="M13.1 9.6A5.6 5.6 0 0 1 6.4 2.9a5.6 5.6 0 1 0 6.7 6.7z"/>'),
  info: draw('<circle cx="8" cy="8" r="5.75"/><path d="M8 7.6v3.2M8 5.2v.01"/>'),
  more: draw('<path d="M3.5 8v.01M8 8v.01M12.5 8v.01" stroke-width="2.2"/>'),
  sound: draw('<path d="M2.5 6.1v3.8h2.2l3.3 2.6v-9L4.7 6.1zM10.4 6.2a2.6 2.6 0 0 1 0 3.6M12.2 4.4a5.1 5.1 0 0 1 0 7.2"/>'),
  silent: draw('<path d="M2.5 6.1v3.8h2.2l3.3 2.6v-9L4.7 6.1zM10.6 6.3l3.2 3.4M13.8 6.3l-3.2 3.4"/>'),
  hide: draw('<path d="M2.5 3.5h11v9h-11zM6.25 3.5v9"/>'),
  away: draw('<path d="M9.5 2.75h3.75V6.5M13.25 2.75 7.5 8.5M7 3.75H4.25a1.5 1.5 0 0 0-1.5 1.5v6.5a1.5 1.5 0 0 0 1.5 1.5h6.5a1.5 1.5 0 0 0 1.5-1.5V9"/>'),
  credits: draw('<path d="M8 13.25S2.5 10.2 2.5 6.4A2.9 2.9 0 0 1 8 5.1a2.9 2.9 0 0 1 5.5 1.3c0 3.8-5.5 6.85-5.5 6.85z"/>')
}

export const setBare = on => { closePop(); document.body.classList.toggle('bare', on) }
const ACTIONS = {
  pause: {tip: () => api.paused ? 'Play' : 'Pause', key: 'Space', run: () => api.pause(), icon: () => api.paused ? ICON.play : ICON.pause},
  reset: {tip: () => 'Reset view', key: 'R', run: () => api.reset()},
  shuffle: {tip: () => 'New variation', key: 'N', run: () => api.shuffle()},
  measure: {tip: () => api.measured ? 'Hide scale' : 'Show scale', key: 'M', run: () => api.measure(), pressed: () => api.measured},
  still: {tip: () => 'Save image', run: () => api.still()},
  full: {tip: () => 'Full screen', key: 'F', run: () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {})},
  hide: {tip: () => 'Hide controls', key: 'H', run: () => setBare(!document.body.classList.contains('bare'))},
  credits: {tip: () => 'Credits', run: from => pop(from, creditsPanel, {align: 'end'}), apart: true}
}
// The tools as a list with names.
export const toolMenu = names => () => {
  const root = el('<div class="menu named" role="menu"></div>')
  for (const name of names) {
    const a = ACTIONS[name], b = el(`<button role="menuitem">${a.icon ? a.icon() : ICON[name]}<span class="label">${a.tip()}</span>${a.key ? `<kbd>${a.key}</kbd>` : ''}</button>`)
    // What opens in place of the menu grows from the same button.
    b.onclick = () => { const {from} = shut; closePop(); a.run(from) }
    if (a.apart) root.append(el('<i class="rule"></i>'))
    root.append(b)
  }
  arrows(root)
  return root
}
// Turns the sound on and off. The picture is of how it is now.
export function soundButton(className) {
  const b = el(`<button class="sound ${className}" aria-label="Sound"></button>`)
  const update = () => { b.innerHTML = sound.on ? ICON.sound : ICON.silent; b.setAttribute('aria-pressed', sound.on); b.dataset.tip = sound.on ? 'Sound off' : 'Sound on' }
  b.onclick = sound.toggle; update(); sound.watch(update)
  return b
}
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input')) return
  const hit = Object.values(ACTIONS).find(a => a.key && a.key.toLowerCase() === (e.key === ' ' ? 'space' : e.key.toLowerCase()))
  if (!hit || (e.key === ' ' && e.target.closest?.('button,[role=slider]'))) return
  e.preventDefault(); hit.run()
})

// ---- Tooltips: a pause before the first, none between neighbours ----------------
const tip = document.body.appendChild(el('<div class="tip" role="tooltip"><span></span><kbd></kbd></div>'))
let wait, warm = 0, tipped
function showTip(b) {
  tipped = b
  say(tip.firstChild, b.dataset.tip); say(tip.lastChild, b.dataset.key ?? ''); tip.lastChild.hidden = !b.dataset.key
  const r = b.getBoundingClientRect(), w = tip.offsetWidth, below = r.top < innerHeight / 2
  tip.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`
  tip.style.top = below ? `${r.bottom + 7}px` : `${r.top - tip.offsetHeight - 7}px`
  tip.classList.toggle('now', Date.now() - warm < 300)
  tip.classList.add('on')
}
function hideTip() { clearTimeout(wait); if (tip.classList.contains('on')) warm = Date.now(); tip.classList.remove('on'); tipped = null }
addEventListener('pointerover', e => {
  const b = e.pointerType === 'mouse' && e.target.closest?.('[data-tip]')
  if (b === tipped) return
  hideTip()
  if (b) { tipped = b; wait = setTimeout(() => showTip(b), Date.now() - warm < 300 ? 0 : 450) }
})
addEventListener('focusin', e => { const b = e.target.closest?.('[data-tip]'); if (b?.matches(':focus-visible')) showTip(b) })
addEventListener('focusout', hideTip)
addEventListener('pointerdown', hideTip)

// ---- Light -------------------------------------------------------------------------
// Always the same cumulus: a grey layer looks much the same in every light. The seed is
// that of the stored pictures, so none of these has to be drawn.
export const lightLook = lighting => ({cloud: 'cumulus', species: 'humilis', seed: 18, lighting})
const LIGHTS = Object.keys(lighting)

// Arrow keys move through a group of buttons.
export function arrows(root, sel = 'button') {
  root.addEventListener('keydown', e => {
    const d = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[e.key]
    if (!d || !e.target.matches(sel)) return
    const all = [...root.querySelectorAll(sel)].filter(b => b.offsetParent), i = all.indexOf(e.target)
    e.preventDefault(); all[(i + d + all.length) % all.length]?.focus()
  })
}

export const GLYPH = {
  down: draw('<path d="m4.5 6.25 3.5 3.5 3.5-3.5"/>'), check: draw('<path d="m3.5 8.4 3 3 6-6.6"/>')
}

// ---- What there is to choose ----------------------------------------------------
export const kinds = (s = api.state) => {
  // The features and accessory clouds are one entry in the dock, with one example each.
  if (s.example) return {genus: SUPP, varieties: [], species: Object.entries(EXAMPLES).map(([id, look]) => ({id, name: FEATURES[id].name, form: `${FEATURES[id].form}. Shown on ${genera[genusOf(look.cloud)].name.toLowerCase()}`,
    look, on: s.example === id, run: () => api.pickExample(id)}))}
  const g = genusOf(s.cloud), v = clouds[g].variants ?? {}, on = s.cloud === g
  return {
    genus: g,
    species: [...(v.species ?? []).map(id => ({id, name: SPECIES[id].name, form: SPECIES[id].form, look: {cloud: g, species: id}, on: on && s.species === id, run: () => api.pickSpecies(id)})),
      ...scenesOf(g).map(id => ({id, name: clouds[id].name, form: `A ${genera[g].name.toLowerCase()} scene`, look: {cloud: id}, on: s.cloud === id, run: () => api.pickScene(id)}))],
    varieties: varietiesFor(g, on ? s.species : clouds[g].taxon.species).map(id => ({id, name: VARIETIES[id].name, form: VARIETIES[id].form, on: on && s.varieties.includes(id),
      look: {cloud: g, species: on ? s.species : undefined, varieties: [id]}, run: () => api.toggleVariety(id)}))
  }
}
const SUPP = 'supp'
export const ALL = [...LEVELS.flatMap(([level, ids]) => ids.map(id => ({id, level, name: genera[id].name, look: {cloud: id}, run: () => api.pickGenus(id)}))),
  {id: SUPP, level: SUPP, name: 'Supp. Features', look: EXAMPLES.mamma, run: () => api.state.example || api.pickExample('mamma')}]
// Everything the dock, its menus and the sheet can show a picture of, for scripts/make-pictures.mjs.
export const everyLook = () => {
  const looks = ALL.map(c => c.look), add = s => { const k = kinds(s); looks.push(...[...k.species, ...k.varieties].map(x => x.look)); return k }
  for (const c of ALL) for (const x of add(c.look.example ? c.look : {varieties: [], ...c.look, species: clouds[c.look.cloud].taxon.species}).species)
    if (!x.look.example) add({varieties: [], ...x.look})
  return looks
}
export const varietyNames = () => api.state.varieties.map(v => VARIETIES[v].name).join(', ')

// A picture of a cloud that follows the light and variation on show.
export function thumb(look, onEnd) {
  const box = el('<span class="thumb"><img alt="" draggable="false"></span>'), img = box.firstChild
  const update = () => shot(img, typeof look === 'function' ? look() : look)
  update(); onEnd(api.watch(update))
  return box
}
export function tile({name, look, run}, onEnd, isOn, role = 'radio') {
  const b = el(`<button class="tile" role="${role}"><span class="name">${name}</span></button>`)
  b.prepend(thumb(look, onEnd)); b.onclick = run
  const mark = () => b.setAttribute('aria-checked', isOn()); mark(); onEnd(api.watch(mark))
  return b
}

// ---- Popovers: one at a time, grown from the control that opened them -------------
let shut = null
export const closePop = () => shut?.()
export function pop(from, build, {side = 'below', align = 'start', over = from} = {}) {
  if (shut?.from === from) return shut()
  shut?.()
  const ends = [], app = document.querySelector('#app'), box = el(`<div class="pop panel" tabindex="-1"></div>`)
  box.append(build(f => ends.push(f)))
  app.append(box)
  const place = () => {
    const a = app.getBoundingClientRect(), r = from.getBoundingClientRect(), o = over.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, m = 10, gap = 8
    const clampX = x => Math.max(m, Math.min(a.width - w - m, x)), clampY = y => Math.max(m, Math.min(a.height - h - m, y))
    let x, y
    x = clampX(align === 'end' ? o.right - a.left - w : align === 'center' ? r.left - a.left + r.width / 2 - w / 2 : r.left - a.left)
    y = clampY(side === 'above' ? o.top - a.top - h - gap : o.bottom - a.top + gap)
    box.style.left = `${x}px`; box.style.top = `${y}px`
    box.style.transformOrigin = `${r.left - a.left + r.width / 2 - x}px ${side === 'above' ? h : 0}px`
  }
  place()
  from.setAttribute('aria-expanded', true)
  const away = e => {
    if (e.type === 'keydown') { if (e.key === 'Escape') { e.stopPropagation(); close(); from.focus() } }
    else if (!box.contains(e.target) && !from.contains(e.target)) close()
  }
  const close = () => {
    if (shut !== close) return
    shut = null; if (box.contains(document.activeElement)) from.focus({preventScroll: true})
    ends.forEach(f => f()); from.setAttribute('aria-expanded', false)
    removeEventListener('pointerdown', away, true); removeEventListener('keydown', away, true); removeEventListener('resize', close)
    box.classList.add('gone'); box.inert = true; setTimeout(() => box.remove(), 140)
  }
  close.from = from; shut = close
  addEventListener('pointerdown', away, true); addEventListener('keydown', away, true); addEventListener('resize', close)
  ;(box.querySelector('[aria-checked=true]') ?? box.querySelector('button, input, a'))?.focus({preventScroll: true})
  return box
}

// A menu of choices. `list` is read again on every change, so it can hold toggles.
export function menu(list, {multi = false} = {}) {
  return onEnd => {
    const root = el(`<div class="menu" role="menu"></div>`)
    const items = list(), rows = items.map(x => {
      const b = el(`<button role="${multi ? 'menuitemcheckbox' : 'menuitemradio'}"><span class="label"><span>${x.name}</span>${x.form ? `<small>${x.form}</small>` : ''}</span><i class="tick">${GLYPH.check}</i></button>`)
      if (x.look) b.prepend(thumb(x.look, onEnd))
      b.onclick = () => { x.run(); if (!multi) closePop() }
      return b
    })
    root.append(...rows); arrows(root)
    const mark = () => { const now = list(); rows.forEach((b, i) => b.setAttribute('aria-checked', !!now.find(n => n.id === items[i].id)?.on)) }
    mark(); onEnd(api.watch(mark))
    return root
  }
}
// The same choices as pictures. What each one is comes up as a tooltip.
export function picks(list, {multi = false, label} = {}) {
  return onEnd => {
    const items = list(), root = el(`<div class="picks" role="${multi ? 'group' : 'radiogroup'}" aria-label="${label}"></div>`)
    root.style.setProperty('--n', items.length); root.classList.toggle('many', items.length > 8)
    for (const x of items) {
      const b = tile(x, onEnd, () => !!list().find(i => i.id === x.id)?.on, multi ? 'checkbox' : 'radio')
      b.dataset.tip = x.form; b.setAttribute('aria-description', x.form)
      root.append(b)
    }
    arrows(root)
    return root
  }
}
const lightList = () => LIGHTS.map(id => ({id, name: lightName(id), look: lightLook(id), on: api.state.lighting === id, run: () => api.set({lighting: id})}))

// ---- The sky strip: drag the sun or moon to where it should stand ------------------
// The strip is the whole horizon unrolled, with the way you are looking in the
// middle. The brighter part is what the picture shows. horizon.mjs paints it.
export function skyStrip(onEnd) {
  const root = el(`<div class="strip" role="slider" tabindex="0" aria-label="Sun position" aria-valuemin="-2" aria-valuemax="85"><canvas></canvas></div>`), canvas = root.firstChild
  const HOLD = 22     // how near the sun a press takes hold of it, px
  let was = '', grab = null, yaw = api.yaw, wide = .2, skyline
  const turned = () => ((api.state.bearing - yaw * 180 / Math.PI) % 360 + 540) % 360 - 180
  const place = (b, pose) => {
    const s = api.state, w = root.clientWidth
    if (!w) return
    if (pose) {
      yaw = pose.yaw
      const sky = document.querySelector('#sky')
      wide = Math.atan(Math.tan(pose.fov * Math.PI / 360) * sky.clientWidth / sky.clientHeight) / Math.PI
    }
    const turn = turned(), key = [turn.toFixed(1), s.elevation.toFixed(1), yaw.toFixed(3), wide.toFixed(3), w, s.lighting].join()
    if (key === was) return
    was = key
    paintSky(canvas, {light: s.lighting, turn, elevation: s.elevation, yaw, wide, skyline: skyline ??= api.skyline()})
    root.setAttribute('aria-valuenow', Math.round(s.elevation))
    root.setAttribute('aria-valuetext', `${Math.round(s.elevation)} degrees high, ${Math.abs(turn) < 25 ? 'ahead' : Math.abs(turn) > 155 ? 'behind' : turn > 0 ? 'right' : 'left'}`)
  }
  const aim = e => {
    const r = root.getBoundingClientRect(), x = (e.clientX - r.left - grab.dx) / r.width, y = (e.clientY - r.top - grab.dy) / r.height
    api.sun((Math.max(0, Math.min(1, x)) - .5) * 360 + yaw * 180 / Math.PI, elevationAt(y))
    // Right away, so that the sun stays under the pointer when the clouds are slow to draw.
    place()
  }
  root.onpointerdown = e => {
    if (grab || e.button) return
    // Keep hold of the sun where it was grabbed. Elsewhere it comes to the pointer.
    const r = root.getBoundingClientRect(), dy = e.clientY - r.top - riseOf(api.state.elevation) * r.height
    let dx = e.clientX - r.left - (turned() / 360 + .5) * r.width
    dx -= Math.round(dx / r.width) * r.width
    const on = Math.hypot(dx, dy) < HOLD
    grab = {id: e.pointerId, dx: on ? dx : 0, dy: on ? dy : 0}
    root.setPointerCapture(e.pointerId); root.classList.add('held'); api.holdSun(true)
    if (!on) aim(e)
  }
  root.onpointermove = e => { if (grab?.id === e.pointerId) aim(e) }
  const drop = () => { if (grab) { grab = null; root.classList.remove('held'); api.holdSun(false) } }
  root.onpointerup = root.onpointercancel = root.onlostpointercapture = e => { if (grab?.id === e.pointerId) drop() }
  root.onkeydown = e => {
    const d = {ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 3], ArrowDown: [0, -3]}[e.key]
    if (d) { e.preventDefault(); e.stopPropagation(); api.sun(api.state.bearing + d[0], api.state.elevation + d[1]); place() }
  }
  const again = () => place()
  onEnd(api.watch(again)); onEnd(api.frame(place)); onEnd(drop); requestAnimationFrame(again)
  return root
}
// Lights and the sun together, for popovers.
export const lightPanel = onEnd => {
  const root = el('<div class="lightbox"></div>')
  const row = el('<div class="chips" role="radiogroup" aria-label="Light"></div>')
  for (const l of lightList()) {
    const b = el(`<button role="radio"><span>${l.name}</span></button>`)
    b.prepend(thumb(l.look, onEnd))
    b.onclick = l.run; row.append(b)
    const mark = () => b.setAttribute('aria-checked', api.state.lighting === l.id); mark(); onEnd(api.watch(mark))
  }
  arrows(row); root.append(skyStrip(onEnd), row)
  return root
}

// ---- Credits: who made this, and what it is made from ------------------------------
// The land and the sound are credited only here, in the words their licences ask for, so those
// parts have to stay.
const mark = d => `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`
const X = mark('M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z')
const GITHUB = mark('M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12')
const link = (url, html, label) => `<a href="${url}" target="_blank" rel="noopener"${label ? ` aria-label="${label}"` : ''}>${html}</a>`
const creditsPanel = () => el(`<div class="credits" role="dialog" aria-label="Credits">
  <p class="maker">${link('https://x.com/ReflctWillie', `<span>Made by Willie</span>${X}`, 'Made by Willie, on X')}${link('https://github.com/shrimbly', GITHUB, 'Willie on GitHub')}</p>
  <h2>Cloud engine</h2>
  <p>Built on ${link('https://github.com/lovisdotio/cloud-lab', 'Cloud Lab')} by Lovis Odin, under the MIT License.</p>
  <p class="who">${link('https://github.com/lovisdotio', `${GITHUB}GitHub`, 'Lovis Odin on GitHub')}${link('https://x.com/OdinLovis', `${X}@OdinLovis`, 'Lovis Odin on X')}</p>
  <h2>Cloud types and photos</h2>
  <p>${link('https://cloudatlas.wmo.int/', 'International Cloud Atlas')}, World Meteorological Organization. Each photo belongs to its photographer, named beside it.</p>
  <h2>Land</h2>
  <p>The Wairarapa. Contains data sourced from the ${link('https://data.linz.govt.nz/', 'LINZ Data Service')} licensed for reuse under ${link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}, changed for this app: heights made by Geographx, and satellite photos from the European Space Agency and Planet.</p>
  <h2>Sound</h2>
  <p>Music: ${link('https://www.scottbuckley.com.au/library/solace/', 'Solace')} and ${link('https://www.scottbuckley.com.au/library/cobalt/', 'Cobalt')} by Scott Buckley, under ${link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}, made quieter.</p>
  <p>Birds: tūī, bellbird and morepork. Source: ${link('https://www.doc.govt.nz/nature/native-animals/birds/bird-songs-and-calls/', 'Department of Conservation (NZ)')}, under ${link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}, cut and filtered into loops.</p>
  <p>Plane: made from ${link('https://freesound.org/s/168079/', 'Jet Flyby 1')} by unfa, public domain (CC0).</p>
</div>`)

// ---- A segmented control whose marker slides to the choice -------------------------
export function segmented(label) {
  const root = el(`<div class="seg" role="radiogroup" aria-label="${label}"><i class="mark"></i></div>`), mark = root.firstChild
  let sig = ''
  arrows(root)
  const settle = () => {
    const on = root.querySelector('[aria-checked=true]')
    mark.style.opacity = on ? 1 : 0
    if (on) { mark.style.width = `${on.offsetWidth}px`; mark.style.transform = `translateX(${on.offsetLeft}px)` }
  }
  root.fill = items => {
    const next = items.map(i => i.id).join()
    if (next !== sig) {
      sig = next
      root.replaceChildren(mark, ...items.map(i => el(`<button role="radio" data-id="${i.id}" data-tip="${i.form}">${i.name}</button>`)))
      mark.style.transition = 'none'; requestAnimationFrame(() => requestAnimationFrame(() => mark.style.transition = ''))
    }
    items.forEach((i, n) => { const b = root.children[n + 1]; b.onclick = i.run; b.setAttribute('aria-checked', i.on) })
    settle()
  }
  root.settle = settle
  return root
}
