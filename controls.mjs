// The parts the dock is made of: icons, tooltips, keys, cloud pictures, popovers
// and the light. System type, soft corners, real elevation. The renders bring
// the colour.
import {small} from './screen.mjs'
import {api, clouds, EXAMPLES, FEATURES, genera, genusOf, LEVELS, lighting, lightName, scenesOf, shot, SPECIES, VARIETIES, varietiesFor} from './core.mjs'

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
  hide: draw('<path d="M2.5 3.5h11v9h-11zM6.25 3.5v9"/>')
}

export const setBare = on => { closePop(); document.body.classList.toggle('bare', on) }
const ACTIONS = {
  pause: {tip: () => api.paused ? 'Play' : 'Pause', key: 'Space', run: () => api.pause(), icon: () => api.paused ? ICON.play : ICON.pause},
  reset: {tip: () => 'Reset view', key: 'R', run: () => api.reset()},
  shuffle: {tip: () => 'New variation', key: 'N', run: () => api.shuffle()},
  measure: {tip: () => api.measured ? 'Hide scale' : 'Show scale', key: 'S', run: () => api.measure(), pressed: () => api.measured},
  still: {tip: () => 'Save image', run: () => api.still()},
  full: {tip: () => 'Full screen', key: 'F', run: () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {})},
  hide: {tip: () => 'Hide controls', key: 'H', run: () => setBare(!document.body.classList.contains('bare'))}
}
// A row of icon buttons that keeps itself current.
export function tools(names, onEnd) {
  const row = el('<div class="tools" role="toolbar" aria-label="View"></div>')
  const all = names.map(name => {
    const a = ACTIONS[name], b = el(`<button data-tool="${name}">${ICON[name]}</button>`)
    b.onclick = a.run
    row.append(b)
    return () => {
      b.setAttribute('aria-label', b.dataset.tip = a.tip())
      if (a.key) b.dataset.key = a.key
      if (a.icon) b.innerHTML = a.icon()
      if (a.pressed) b.setAttribute('aria-pressed', a.pressed())
    }
  })
  const update = () => all.forEach(f => f())
  update(); onEnd(api.watch(update))
  return row
}
// The same tools as a list with names.
export const toolMenu = names => () => {
  const root = el('<div class="menu named" role="menu"></div>')
  for (const name of names) {
    const a = ACTIONS[name], b = el(`<button role="menuitem">${a.icon ? a.icon() : ICON[name]}<span class="label">${a.tip()}</span></button>`)
    b.onclick = () => { closePop(); a.run() }
    root.append(b)
  }
  arrows(root)
  return root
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
// The engine's own film curve, so a swatch is the colour the sky really has.
const film = c => c.map(x => { const v = x * (1.32 * x + .159) / (x * (1.32 * x + .95) + .224); return Math.round(255 * Math.min(1, Math.max(v, 0) ** .48)) })
const css = c => `rgb(${film(c).join(' ')})`
const skyOf = id => { const l = lighting[id]; return {zenith: css(l.zenith), horizon: css(l.horizon), below: css(l.below), sun: css(l.direct)} }
const swatch = id => { const s = skyOf(id); return `linear-gradient(${s.zenith}, ${s.horizon} 78%, ${s.below} 78%)` }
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
// Everything the dock and its menus can show a picture of, for scripts/make-pictures.mjs.
export const everyLook = () => {
  const looks = ALL.map(c => c.look), add = s => { const k = kinds(s); looks.push(...k.varieties.map(x => x.look)); return k }
  for (const c of ALL) for (const x of add(c.look.example ? c.look : {varieties: [], ...c.look, species: clouds[c.look.cloud].taxon.species}).species)
    if (!x.look.example) add({varieties: [], ...x.look})
  return looks
}
export const varietyNames = () => api.state.varieties.map(v => VARIETIES[v].name).join(', ')

// A picture of a cloud that follows the light and variation on show.
function thumb(look, onEnd) {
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
// `tray`: on a phone it takes the place of the dock instead, under this title, so the
// cloud stays in view and can be turned meanwhile.
export function pop(from, build, {side = 'below', align = 'start', tray} = {}) {
  if (shut?.from === from) return shut()
  shut?.()
  const ends = [], app = document.querySelector('#app'), box = el(`<div class="pop panel" tabindex="-1"></div>`)
  const low = tray && small.matches
  if (low) {
    const head = el(`<div class="tray-head"><strong>${tray}</strong><button>Done</button></div>`)
    head.lastChild.onclick = () => close()
    box.classList.add('tray'); box.append(head); document.body.classList.add('trayed')
  }
  box.append(build(f => ends.push(f)))
  app.append(box)
  const place = () => {
    const a = app.getBoundingClientRect(), r = from.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, m = 10, gap = 8
    const clampX = x => Math.max(m, Math.min(a.width - w - m, x)), clampY = y => Math.max(m, Math.min(a.height - h - m, y))
    let x, y
    x = clampX(align === 'end' ? r.right - a.left - w : align === 'center' ? r.left - a.left + r.width / 2 - w / 2 : r.left - a.left)
    y = clampY(side === 'above' ? r.top - a.top - h - gap : r.bottom - a.top + gap)
    box.style.left = `${x}px`; box.style.top = `${y}px`
    box.style.transformOrigin = `${r.left - a.left + r.width / 2 - x}px ${side === 'above' ? h : 0}px`
  }
  if (!low) place()
  from.setAttribute('aria-expanded', true)
  const away = e => {
    if (e.type === 'keydown') { if (e.key === 'Escape') { e.stopPropagation(); close(); from.focus() } }
    else if (!box.contains(e.target) && !from.contains(e.target) && !(low && e.target.id === 'sky')) close()
  }
  const close = () => {
    if (shut !== close) return
    shut = null; if (box.contains(document.activeElement)) from.focus({preventScroll: true})
    ends.forEach(f => f()); from.setAttribute('aria-expanded', false)
    removeEventListener('pointerdown', away, true); removeEventListener('keydown', away, true); removeEventListener('resize', close); if (low) document.body.classList.remove('trayed')
    box.classList.add('gone'); box.inert = true; setTimeout(() => box.remove(), 140)
  }
  close.from = from; shut = close
  addEventListener('pointerdown', away, true); addEventListener('keydown', away, true); if (!low) addEventListener('resize', close)
  ;(box.querySelector('[aria-checked=true]') ?? box.querySelector('button, input'))?.focus({preventScroll: true})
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
const lightList = () => LIGHTS.map(id => ({id, name: lightName(id), swatch: swatch(id), on: api.state.lighting === id, run: () => api.set({lighting: id})}))

// ---- The sky strip: drag the sun or moon to where it should stand ------------------
// The strip is the whole horizon unrolled, with the way you are looking in the
// middle. The brighter window is what the picture shows.
function skyStrip(onEnd) {
  const root = el(`<div class="strip" role="slider" tabindex="0" aria-label="Sun position" aria-valuemin="-2" aria-valuemax="85">
    <i class="window"></i><i class="orb"></i></div>`)
  const [win, orb] = root.children
  let was = '', grab = null
  const TOP = 72, H = .82     // degrees at the top edge, and where the horizon lies
  const place = (b, pose) => {
    const s = api.state, w = root.clientWidth, h = root.clientHeight
    if (!w) return
    const turn = ((s.bearing - api.yaw * 180 / Math.PI) % 360 + 540) % 360 - 180
    const key = [turn.toFixed(1), s.elevation.toFixed(1), w, s.lighting].join()
    if (pose) {
      const sky = document.querySelector('#sky'), wide = 2 * Math.atan(Math.tan(pose.fov * Math.PI / 360) * sky.clientWidth / sky.clientHeight) * 180 / Math.PI
      const width = `${Math.min(100, wide / 3.6).toFixed(1)}%`
      if (win.style.width !== width) win.style.width = width
    }
    if (key === was) return
    was = key
    orb.style.transform = `translate(${(turn / 360 + .5) * w}px, ${h * H * (1 - Math.min(TOP, s.elevation) / TOP)}px)`
    root.setAttribute('aria-valuenow', Math.round(s.elevation))
    root.setAttribute('aria-valuetext', `${Math.round(s.elevation)} degrees high, ${Math.abs(turn) < 25 ? 'ahead' : Math.abs(turn) > 155 ? 'behind' : turn > 0 ? 'right' : 'left'}`)
  }
  const paint = () => {
    const c = skyOf(api.state.lighting)
    root.style.background = `linear-gradient(${c.zenith}, ${c.horizon} ${H * 100}%, ${c.below} ${H * 100}%)`; orb.style.background = c.sun; root.style.setProperty('--sun', c.sun)
    root.classList.toggle('night', api.state.lighting === 'moon')
  }
  const aim = e => {
    const r = root.getBoundingClientRect(), x = (e.clientX - r.left - grab[0]) / r.width, y = (e.clientY - r.top - grab[1]) / r.height
    api.sun((Math.max(0, Math.min(1, x)) - .5) * 360 + api.yaw * 180 / Math.PI, Math.max(-2, Math.min(TOP, (1 - y / H) * TOP)))
  }
  root.onpointerdown = e => {
    // Keep hold of the sun where it was grabbed. Elsewhere it comes to the pointer.
    const o = orb.getBoundingClientRect(), dx = e.clientX - o.left - o.width / 2, dy = e.clientY - o.top - o.height / 2
    grab = Math.hypot(dx, dy) < 18 ? [dx, dy] : [0, 0]
    root.setPointerCapture(e.pointerId); root.classList.add('held'); api.holdSun(true); aim(e)
  }
  root.onpointermove = e => grab && aim(e)
  root.onpointerup = root.onpointercancel = () => { grab = null; root.classList.remove('held'); api.holdSun(false) }
  root.onkeydown = e => {
    const d = {ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 3], ArrowDown: [0, -3]}[e.key]
    if (d) { e.preventDefault(); e.stopPropagation(); api.sun(api.state.bearing + d[0], api.state.elevation + d[1]) }
  }
  paint(); onEnd(api.watch(paint)); onEnd(api.frame(place)); requestAnimationFrame(() => place())
  return root
}
// Lights and the sun together, for popovers.
export const lightPanel = onEnd => {
  const root = el('<div class="lightbox"></div>')
  const row = el('<div class="chips" role="radiogroup" aria-label="Light"></div>')
  for (const l of lightList()) {
    const b = el(`<button role="radio"><i style="background:${l.swatch}"></i><span>${l.name}</span></button>`)
    b.onclick = l.run; row.append(b)
    const mark = () => b.setAttribute('aria-checked', api.state.lighting === l.id); mark(); onEnd(api.watch(mark))
  }
  arrows(row); root.append(skyStrip(onEnd), row)
  return root
}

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
