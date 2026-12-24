// The sheet: what a phone has instead of the dock. At rest it is a card with the name
// of the cloud. Pulled up, or tapped, it holds every cloud with its species, and the
// light. The sky moves out of its way and can still be turned.
// --p says how far it is up, from 0 to 1. style.css draws everything from that.
import {api, FEATURES, genera, genusOf, LEVELS, lighting, lightName} from './core.mjs'
import {ALL, arrows, closePop, el, GLYPH, ICON, kinds, pop, say, segmented, skyStrip, thumb, tile, toolMenu, varietyNames} from './controls.mjs'
import {atlasButton} from './atlas.mjs'
import {cover, short} from './screen.mjs'

const REACH = {High: '5 to 13 km', Middle: '2 to 7 km', Low: '0 to 2 km'}   // the Atlas, temperate latitudes
const cap = s => s[0].toUpperCase() + s.slice(1)

// ---- The two pages -----------------------------------------------------------------
// Every genus as a picture. The one on show has a tray under its row, with a notch that
// points up at it, and there are its species and varieties.
function cloudPage(onEnd, body) {
  const root = el('<div></div>'), tiles = new Map()
  const all = ALL.map(c => ({...c, level: REACH[c.level] ? c.level : 'Low'}))
  for (const [level] of LEVELS) {
    const grid = el(`<div class="sh-grid" role="radiogroup" aria-label="${level} clouds"></div>`)
    for (const c of all.filter(c => c.level === level)) { const b = tile(c, onEnd, () => kinds().genus === c.id); tiles.set(c.id, b); grid.append(b) }
    if (level === 'Low') { grid.classList.add('four'); grid.lastChild.classList.add('wide') }
    root.append(el(`<h2><strong>${level}</strong><span>${REACH[level]}</span></h2>`), grid)
  }
  let tray, genus, shown, ends = [], opened = !!api.state.example
  const clear = () => { ends.forEach(f => f()); ends = [] }
  onEnd(clear)
  const update = () => {
    const k = kinds(), b = tiles.get(k.genus), key = k.varieties.map(v => v.id).join()
    // The page opens with every cloud in view and no tray. Another cloud, or a tap on
    // the one on show, opens it.
    if (genus !== k.genus && genus) opened = true
    for (const [id, t] of tiles) if (id === k.genus) t.setAttribute('aria-expanded', opened); else t.removeAttribute('aria-expanded')
    if (!opened) { genus = k.genus; tray?.remove(); tray = null; clear(); return }
    if (genus !== k.genus || !tray) {
      const first = !genus
      const was = b.getBoundingClientRect().top
      tray?.remove(); clear(); shown = null
      tray = el('<div class="sh-tray"><div><div class="sh-kinds"></div></div></div>')
      // After the last picture in the same row.
      let last = b
      while (last.nextElementSibling?.offsetTop === b.offsetTop) last = last.nextElementSibling
      last.after(tray); tray.style.setProperty('--x', `${b.offsetLeft + b.offsetWidth / 2 - b.parentNode.offsetLeft}px`)
      genus = k.genus
      // What the finger is on stays under it, though a tray above has gone.
      body.scrollTop += b.getBoundingClientRect().top - was; tray.classList.toggle('new', !first)
      queueMicrotask(() => bring(b, first))
    }
    if (shown !== key) { shown = key; clear(); tray.firstChild.firstChild.replaceChildren(...lists(k, f => ends.push(f))) }
  }
  // The genus and its tray come into view together, or as much of the tray as fits.
  // On opening, a feature further down its list comes into view too.
  const bring = (b, first) => {
    if (!tray?.isConnected) return
    const r = body.getBoundingClientRect(), top = b.getBoundingClientRect().top - r.top - 8
    const over = tray.getBoundingClientRect().top - r.top + tray.firstChild.scrollHeight + 14 - body.clientHeight
    let by = Math.min(top, Math.max(over, Math.min(0, top)))
    const on = first && tray.querySelector('[aria-checked=true]')
    if (on) by = Math.max(by, on.getBoundingClientRect().bottom - r.top + 12 - body.clientHeight)
    if (first || calm.matches) { body.scrollTop += by; return }
    // Along with the tray as it unfolds, which makes the room to scroll. A finger stops it.
    const from = body.scrollTop, start = performance.now(), mine = tray
    let held = false
    body.addEventListener('touchstart', () => held = true, {once: true, passive: true})
    const step = t => {
      if (held || mine !== tray || !mine.isConnected) return
      const k = Math.min(1, Math.max(0, t - start) / 360)
      body.scrollTop = from + by * (1 - (1 - k) ** 4)
      if (k < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }
  for (const [id, b] of tiles) { const go = b.onclick; b.onclick = () => { if (kinds().genus === id) { opened = !opened; update() } else go() } }
  root.ready = () => { update(); onEnd(api.watch(update)) }
  return root
}
const calm = matchMedia('(prefers-reduced-motion: reduce)')
// A few clouds have a scene besides, such as the supercell, which is not a species.
const isSpecies = x => !!(x.look.species || x.look.example)
// Species are one of a kind, each with a picture. Varieties are words that switch on and off.
function lists(k, onEnd) {
  const s = api.state, name = s.example ? '' : genera[k.genus].name, out = []
  const group = (title, items, role, cls, make) => {
    const box = el(`<div class="${cls}" role="${role === 'radio' ? 'radiogroup' : 'group'}" aria-label="${title}"></div>`)
    const read = () => { const n = kinds(); return [...n.species, ...n.varieties] }
    for (const x of items) {
      const b = el(`<button role="${role}">${make ? '' : GLYPH.check}<span>${x.name}</span></button>`)
      if (make) b.prepend(thumb(x.look, onEnd))
      b.onclick = () => read().find(n => n.id === x.id)?.run()
      const mark = () => b.setAttribute('aria-checked', !!read().find(n => n.id === x.id)?.on); mark(); onEnd(api.watch(mark))
      box.append(b)
    }
    arrows(box); out.push(el(`<h3>${title}</h3>`), box)
  }
  const species = k.species.filter(isSpecies), scenes = k.species.filter(x => !isSpecies(x))
  if (species.length) {
    group(s.example ? 'Features and accessory clouds' : `Species of ${name.toLowerCase()}`, species, 'radio', 'sh-species', true)
    const form = el('<p></p>'), tell = () => { say(form, kinds().species.find(x => x.on && isSpecies(x))?.form ?? ''); form.hidden = !form.textContent }; tell(); onEnd(api.watch(tell)); out.push(form)
  } else out.push(el(`<p class="sh-none">${name} has no species${k.varieties.length ? '' : ' or varieties'}.</p>`))
  if (scenes.length) group(scenes.length > 1 ? 'Scenes' : 'Scene', scenes, 'radio', 'sh-species', true)
  if (k.varieties.length) {
    group('Varieties', k.varieties, 'checkbox', 'sh-vars', false)
    // What each chosen one means, brought into view when it is picked.
    const box = out.at(-1), form = el('<p class="sh-means" aria-live="polite"></p>')
    const tell = () => { say(form, kinds().varieties.filter(v => v.on).map(v => `${v.name}: ${v.form[0].toLowerCase()}${v.form.slice(1)}`).join('\n')); form.hidden = !form.textContent }
    tell(); onEnd(api.watch(tell)); out.push(form)
    box.addEventListener('click', () => form.hidden || form.scrollIntoView({block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth'}))
  }
  return out
}
function lightPage(onEnd) {
  const root = el('<div><div class="sh-grid two" role="radiogroup" aria-label="Light"></div></div>')
  const what = el('<h2><strong></strong><span>Drag to move it</span></h2>'), tell = () => say(what.firstChild, api.state.lighting === 'moon' ? 'Moon' : 'Sun')
  tell(); onEnd(api.watch(tell)); root.prepend(what, skyStrip(onEnd))
  // Always a cumulus: a grey layer looks much the same in every light.
  const look = lighting => ({cloud: 'cumulus', species: 'humilis', lighting})
  for (const id of Object.keys(lighting)) root.lastChild.append(tile({name: lightName(id), look: () => look(id), run: () => api.set({lighting: id})}, onEnd, () => api.state.lighting === id))
  return root
}
const PAGES = {clouds: ['Clouds', cloudPage], light: ['Light', lightPage]}

// What the card says: the cloud, and its species with any varieties.
function words() {
  const s = api.state, k = kinds(), species = k.species.filter(isSpecies), i = species.findIndex(x => x.on)
  if (s.example) return [FEATURES[s.example].name, `On ${genera[genusOf(s.cloud)].name.toLowerCase()}`]
  const {name} = genera[k.genus], [level] = LEVELS.find(([, ids]) => ids.includes(k.genus))
  if (i < 0) return [name, k.species.find(x => x.on)?.name || varietyNames() || `${level} cloud, ${REACH[level]}`]
  const type = species[i].name
  return [name, s.varieties.length ? cap([type, varietyNames()].join(', ').toLowerCase()) : cap(type)]
}

export function mountSheet(root) {
  const app = document.querySelector('#app')
  const sheet = el(`<section class="sh panel" aria-label="Clouds and light">
    <div class="sh-card"><button class="sh-name" aria-expanded="false"><strong></strong><span></span></button><button class="sh-round sh-light" aria-label="Light"></button></div>
    <div class="sh-full"><div class="sh-head"></div><div class="sh-body"></div></div><i class="sh-grip"></i></section>`)
  const card = sheet.querySelector('.sh-card'), full = sheet.querySelector('.sh-full'), head = sheet.querySelector('.sh-head'), body = sheet.querySelector('.sh-body')
  const name = sheet.querySelector('.sh-name'), light = sheet.querySelector('.sh-light')
  const seg = segmented('Show'); head.append(seg)
  const atlas = atlasButton(true); atlas.classList.remove('panel'); atlas.classList.add('sh-round'); light.before(atlas)
  // An iPhone has no full screen for pages.
  const names = ['shuffle', 'pause', 'reset', 'measure', 'still', ...document.fullscreenEnabled ? ['full'] : [], 'hide', 'credits']
  const more = el(`<button class="sh-more" aria-label="More tools" aria-haspopup="menu" aria-expanded="false">${ICON.more}</button>`)
  more.onclick = () => pop(more, toolMenu(names), {align: 'end'})
  // While the sky is paused, a way to start it again.
  const resume = el(`<button class="sh-more sh-resume" aria-label="Resume">${ICON.play}</button>`)
  resume.onclick = () => api.pause()
  // Where the card rests, for the framing of the cloud, whatever the sheet is doing.
  root.append(more, resume, el('<i class="sh-rest"></i>'), sheet)

  // ---- Pages: only the one on show exists ---------------------------------------------
  let tall = 400, low = 80, page, ends = [], open = false
  const show = id => {
    if (page !== id) {
      page = id; ends.forEach(f => f()); ends = []
      const made = PAGES[id][1](f => ends.push(f), body)
      body.replaceChildren(made); body.scrollTop = 0; made.ready?.()
    }
    seg.fill(Object.entries(PAGES).map(([id, [name]]) => ({id, name, form: name, on: id === page, run: () => show(id)})))
  }

  // ---- Up and down ------------------------------------------------------------------
  let moved = 0
  const at = p => { moved = performance.now(); app.style.setProperty('--p', p) }
  // Read from the page only while the sheet moves. The camera goes along with it, finger
  // or spring, over the same stretch as the sky (--move in style.css).
  cover.up = () => {
    if (performance.now() - moved > 900 && !pull?.on) return open ? 1 : 0
    return Math.max(0, Math.min(1, (parseFloat(getComputedStyle(app).getPropertyValue('--p')) - .2) / .8)) || 0
  }
  const measure = () => {
    const h = app.clientHeight
    tall = short.matches ? h : Math.min(580, Math.round(h * .62)); low = card.offsetHeight
    app.style.setProperty('--tall', `${tall}px`); app.style.setProperty('--low', `${low}px`)
    // The sky moves so that what was in the middle of the free part stays there.
    const free = h - low - 14, lift = short.matches ? 0 : Math.round((free - (h - tall)) / 2 * .8)
    app.style.setProperty('--rise', `${lift}px`)
    // The camera frames the cloud for what is left above the open sheet.
    const view = document.querySelector('#view').offsetTop
    cover.free = short.matches ? null : [16 - view + lift, h - tall - 10 - view + lift]
    tell()
  }
  const tell = () => {
    const lift = open ? parseFloat(app.style.getPropertyValue('--rise')) : 0, view = document.querySelector('#view').offsetTop
    cover.lift = lift
    // On a phone, words on the sky keep in the part that is left.
    cover.edges = lift ? [more.getBoundingClientRect().bottom + 8 - view + lift, app.clientHeight - tall - 12 - view + lift] : null
  }
  // Going back closes the sheet, so an open sheet is a step in the history. Whatever was
  // chosen meanwhile stays in the address.
  let link = location.search, picked = history.state?.picked, leaving = false
  const stepIn = () => history.pushState({sheet: 1, picked}, '', link || location.pathname)
  const stepOut = () => { if (history.state?.sheet && !leaving) { leaving = true; history.back() } }
  addEventListener('popstate', () => {
    history.replaceState({...history.state, picked}, '', link || location.pathname)
    if (leaving) { leaving = false; if (open) stepIn() }
    else if (open && !history.state?.sheet) { closePop(); rest() }
    else if (!open) stepOut()
  })
  stepOut()   // reloaded with the sheet up
  const settle = on => {
    if (on && !open && !leaving) stepIn()
    if (!on && open) stepOut()
    open = on; at(on ? 1 : 0)
    document.body.classList.toggle('sheeted', on); name.setAttribute('aria-expanded', on)
    full.inert = !on; card.inert = on; tell()
    if (on) seg.settle()
  }
  const raise = id => { closePop(); measure(); show(id); settle(true) }
  const rest = () => { if (sheet.contains(document.activeElement)) document.activeElement.blur(); settle(false) }
  name.onclick = () => raise('clouds')
  light.onclick = () => raise('light')

  // A pull moves the sheet with the finger, and a flick sends it on its way.
  let pull = null, pulled = 0
  const start = (y, time) => pull = {y, from: open ? 1 : 0, last: y, time, speed: 0, on: false}
  const move = (y, now) => {
    if (!pull.on) {
      if (Math.abs(y - pull.y) < 6) return false
      pull.on = true; pull.y += y > pull.y ? 6 : -6
      if (!open) show('clouds')
      closePop(); measure(); app.classList.add('pulled')
    }
    const dt = Math.max(1, now - pull.time)
    const speed = (y - pull.last) / dt; pull.speed = pull.speed ? .6 * speed + .4 * pull.speed : speed; pull.last = y; pull.time = now
    const p = pull.from - (y - pull.y) / (tall - low)
    at(pull.p = p > 1 ? 1 + Math.min(.03, (p - 1) * .15) : Math.max(0, p))
    return true
  }
  const drop = e => {
    const was = pull; pull = null
    if (!was?.on) return
    pulled = performance.now(); app.classList.remove('pulled')
    // Held still at the end, it is not a flick. Then a third of the way is enough.
    const speed = e.timeStamp - was.time > 80 ? 0 : was.speed
    settle(Math.abs(speed) > .25 ? speed < 0 : was.p > (was.from ? .7 : .3))
  }
  for (const part of [card, head]) {
    part.addEventListener('pointerdown', e => { if (e.isPrimary && !e.button) start(e.clientY, e.timeStamp) })
    part.addEventListener('pointermove', e => { if (pull && e.buttons && move(e.clientY, e.timeStamp) && !part.hasPointerCapture(e.pointerId)) part.setPointerCapture(e.pointerId) })
    for (const end of ['pointerup', 'pointercancel']) part.addEventListener(end, drop)
    // The end of a pull is not a tap on whatever the finger was on.
    part.addEventListener('click', e => { if (performance.now() - pulled < 80) { e.stopPropagation(); e.preventDefault() } }, true)
  }
  // A list at its top hands the finger over to the sheet.
  body.addEventListener('touchstart', e => { pull = null; if (e.touches.length === 1 && body.scrollTop <= 0 && !e.target.closest('.strip')) { const t = e.touches[0]; start(t.clientY, e.timeStamp); pull.x = t.clientX } }, {passive: true})
  body.addEventListener('touchmove', e => {
    if (!pull) return
    const t = e.touches[0]
    if (!pull.on && (t.clientY < pull.y || Math.abs(t.clientX - pull.x) > Math.abs(t.clientY - pull.y))) { pull = null; return }
    if (e.cancelable) e.preventDefault()
    move(t.clientY, e.timeStamp)
  }, {passive: false})
  body.addEventListener('touchend', drop); body.addEventListener('touchcancel', drop)

  // A tap on the sky puts the sheet away, unless it was on a cloud to go back to
  // (`refocus` in core.mjs). A drag still turns the cloud.
  const sky = document.querySelector('#sky')
  let touch
  sky.addEventListener('pointerdown', e => touch = e.isPrimary && open ? [e.clientX, e.clientY, e.timeStamp] : null)
  sky.addEventListener('pointerup', e => { if (touch && open && !e.defaultPrevented && Math.hypot(e.clientX - touch[0], e.clientY - touch[1]) < 8 && e.timeStamp - touch[2] < 400) rest() })
  addEventListener('keydown', e => { if (e.key === 'Escape' && open && !document.querySelector('.pop:not(.gone)')) { rest(); name.focus({preventScroll: true}) } })

  let lamp
  const update = () => {
    link = location.search; picked = history.state?.picked; resume.hidden = !api.paused
    const [title, line] = words()
    say(name.firstChild, title)
    if (name.lastChild.textContent !== line) { say(name.lastChild, line); if (card.offsetHeight !== low) measure() }
    const glow = lightName(api.state.lighting)
    if (lamp !== glow) { lamp = glow; light.setAttribute('aria-label', `Light, ${glow}`); light.innerHTML = api.state.lighting === 'moon' ? ICON.moon : ICON.sun }
  }
  update(); api.watch(update); settle(false); measure()
  document.fonts.ready.then(measure)
  new ResizeObserver(measure).observe(app); new ResizeObserver(seg.settle).observe(seg)
  short.addEventListener('change', () => { closePop(); rest() })
  return {rest: () => { rest(); cover.edges = null; cover.lift = 0; cover.free = null; cover.up = () => 0 }}
}
