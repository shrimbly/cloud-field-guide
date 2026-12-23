// The sheet: what a phone has instead of the dock. At rest it is a card with the name
// of the cloud. Pulled up, or tapped, it holds every cloud, the types of this one, and
// the light. The sky moves out of its way and can still be turned.
// --p says how far it is up, from 0 to 1. style.css draws everything from that.
import {api, clouds, EXAMPLES, FEATURES, genera, genusOf, LEVELS, lighting, lightName} from './core.mjs'
import {ALL, closePop, el, ICON, kinds, menu, pop, say, segmented, skyStrip, tile, toolMenu, varietyNames} from './controls.mjs'
import {atlasButton} from './atlas.mjs'
import {cover, short} from './screen.mjs'

const REACH = {High: '5 to 13 km', Middle: '2 to 7 km', Low: '0 to 2 km'}   // the Atlas, temperate latitudes
const cap = s => s[0].toUpperCase() + s.slice(1)

// ---- The three pages ---------------------------------------------------------------
function cloudPage(onEnd, pick) {
  const root = el('<div role="radiogroup" aria-label="Clouds"></div>')
  const all = ALL.map(c => ({...c, level: REACH[c.level] ? c.level : 'Low'}))
  for (const [level] of LEVELS) {
    const grid = el('<div class="sh-grid"></div>')
    for (const c of all.filter(c => c.level === level)) grid.append(tile({...c, run: () => { c.run(); pick() }}, onEnd, () => kinds().genus === c.id))
    root.append(el(`<h2><strong>${level}</strong><span>${REACH[level]}</span></h2>`), grid)
  }
  return root
}
function typePage(onEnd) {
  const root = el('<div><div></div><h2><strong>Varieties</strong></h2><div></div></div>'), [types, head, varieties] = root.children
  // Each list is made again only when it holds something else.
  const part = (box, list, options) => {
    let key, ends = []
    const clear = () => { ends.forEach(f => f()); ends = [] }
    onEnd(clear)
    return () => {
      const now = list(), next = now.map(x => x.id + JSON.stringify(x.look)).join()
      if (next === key) return
      key = next; clear()
      box.replaceChildren(now.length ? menu(list, options)(f => ends.push(f)) : '')
    }
  }
  const parts = [part(types, () => kinds().species), part(varieties, () => kinds().varieties, {multi: true})]
  const none = el('<p class="sh-none"></p>'); types.before(none)
  const update = () => {
    const k = kinds()
    parts.forEach(f => f()); head.hidden = !k.varieties.length; none.hidden = k.species.length > 0
    if (!k.species.length) say(none, `${genera[k.genus].name} is not divided into types.`)
  }
  update(); onEnd(api.watch(update))
  return root
}
function lightPage(onEnd) {
  const root = el('<div><div class="sh-grid two" role="radiogroup" aria-label="Light"></div></div>')
  root.prepend(skyStrip(onEnd))
  const look = lighting => { const s = api.state; return {...s.example ? EXAMPLES[s.example] : {cloud: s.cloud, species: s.species}, lighting} }
  for (const id of Object.keys(lighting)) root.lastChild.append(tile({name: lightName(id), look: () => look(id), run: () => api.set({lighting: id})}, onEnd, () => api.state.lighting === id))
  return root
}
const PAGES = {clouds: ['Clouds', cloudPage], types: ['Types', typePage], light: ['Light', lightPage]}

// What the card says: the cloud, and which of its types it is.
function words() {
  const s = api.state, k = kinds(), i = k.species.findIndex(x => x.on)
  if (s.example) return [FEATURES[s.example].name, `On ${genera[genusOf(s.cloud)].name.toLowerCase()}`]
  const {name} = genera[k.genus], [level] = LEVELS.find(([, ids]) => ids.includes(k.genus))
  if (i < 0) return [name, varietyNames() || `${level} cloud, ${REACH[level]}`]
  const type = k.species[i].name
  return [name, s.varieties.length ? cap([type, varietyNames()].join(', ').toLowerCase()) : `${cap(type)}, type ${i + 1} of ${k.species.length}`]
}

export function mountSheet(root) {
  const app = document.querySelector('#app')
  const sheet = el(`<section class="sh panel" aria-label="Clouds, types and light">
    <div class="sh-card"><button class="sh-name" aria-expanded="false"><strong></strong><span></span></button><button class="sh-round sh-light" aria-label="Light"></button></div>
    <div class="sh-full"><div class="sh-head"></div><div class="sh-body"></div></div><i class="sh-grip"></i></section>`)
  const card = sheet.querySelector('.sh-card'), full = sheet.querySelector('.sh-full'), head = sheet.querySelector('.sh-head'), body = sheet.querySelector('.sh-body')
  const name = sheet.querySelector('.sh-name'), light = sheet.querySelector('.sh-light')
  const seg = segmented('Show'); head.append(seg)
  const atlas = atlasButton(); atlas.classList.remove('panel'); atlas.classList.add('sh-round'); light.before(atlas)
  // An iPhone has no full screen for pages.
  const names = ['shuffle', 'pause', 'reset', 'measure', 'still', ...document.fullscreenEnabled ? ['full'] : [], 'hide']
  const more = el(`<button class="sh-more" aria-label="More tools" aria-haspopup="menu" aria-expanded="false">${ICON.more}</button>`)
  more.onclick = () => pop(more, toolMenu(names), {align: 'end'})
  // Where the card rests, for the framing of the cloud, whatever the sheet is doing.
  root.append(more, el('<i class="sh-rest"></i>'), sheet)

  // ---- Pages: only the one on show exists ---------------------------------------------
  let tall = 400, low = 80, page, ends = [], open = false
  const show = id => {
    if (page !== id) {
      page = id; ends.forEach(f => f()); ends = []
      body.replaceChildren(PAGES[id][1](f => ends.push(f), () => rest())); body.scrollTop = 0
      // The choice on show is in view, with something of its neighbours.
      const on = body.querySelector('[aria-checked=true]'), down = e => e.getBoundingClientRect().bottom - body.getBoundingClientRect().top - body.clientHeight
      if (on && down(on.firstElementChild) > -6) body.scrollTop = down(on) + 24
    }
    seg.fill(Object.entries(PAGES).map(([id, [name]]) => ({id, name, form: name, on: id === page, run: () => show(id)})))
  }

  // ---- Up and down ------------------------------------------------------------------
  const at = p => app.style.setProperty('--p', p)
  const measure = () => {
    const h = app.clientHeight
    tall = short.matches ? h : Math.min(580, Math.round(h * .62)); low = card.offsetHeight
    app.style.setProperty('--tall', `${tall}px`); app.style.setProperty('--low', `${low}px`)
    // The sky moves so that what was in the middle of the free part stays there.
    const free = h - low - 14, lift = short.matches ? 0 : Math.round((free - (h - tall)) / 2 * .8)
    app.style.setProperty('--rise', `${lift}px`)
    tell()
  }
  const tell = () => {
    const lift = open ? parseFloat(app.style.getPropertyValue('--rise')) : 0, view = document.querySelector('#view').offsetTop
    cover.lift = lift
    // On a phone, words on the sky keep in the part that is left.
    cover.edges = lift ? [more.getBoundingClientRect().bottom + 8 - view + lift, app.clientHeight - tall - 12 - view + lift] : null
  }
  const settle = on => {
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

  // A tap on the sky puts the sheet away. A drag still turns the cloud.
  const sky = document.querySelector('#sky')
  let touch
  sky.addEventListener('pointerdown', e => touch = e.isPrimary && open ? [e.clientX, e.clientY, e.timeStamp] : null)
  sky.addEventListener('pointerup', e => { if (touch && open && Math.hypot(e.clientX - touch[0], e.clientY - touch[1]) < 8 && e.timeStamp - touch[2] < 400) rest() })
  addEventListener('keydown', e => { if (e.key === 'Escape' && open && !document.querySelector('.pop:not(.gone)')) { rest(); name.focus({preventScroll: true}) } })

  let lamp
  const update = () => {
    const [title, line] = words()
    say(name.firstChild, title); say(name.lastChild, line)
    const glow = lightName(api.state.lighting)
    if (lamp !== glow) { lamp = glow; light.setAttribute('aria-label', `Light, ${glow}`); light.innerHTML = api.state.lighting === 'moon' ? ICON.moon : ICON.sun }
  }
  update(); api.watch(update); settle(false); measure()
  document.fonts.ready.then(measure)
  new ResizeObserver(measure).observe(app); new ResizeObserver(seg.settle).observe(seg)
  short.addEventListener('change', () => { closePop(); rest() })
  return {rest: () => { rest(); cover.edges = null; cover.lift = 0 }}
}
