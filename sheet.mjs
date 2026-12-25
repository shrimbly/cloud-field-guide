// The sheet: what a phone has instead of the dock. At rest it is a card with the name
// of the cloud, and a swipe across it goes to the next one. Pulled up, or tapped, a short
// tray opens under the name, with the genera and the species of the one on show. Pulled
// up again, it shows every cloud. The light opens in the same place. The camera keeps the
// cloud in the part that is left, and the sky can still be turned.
// --p says how far it is up: 0 at rest, 1 with the tray and 2 with every cloud. style.css
// draws everything from that.
import {api, FEATURES, genera, genusOf, LEVELS, lighting, lightName} from './core.mjs'
import {ALL, arrows, closePop, el, GLYPH, ICON, kinds, pop, say, skyStrip, thumb, tile, toolMenu, varietyNames} from './controls.mjs'
import {atlasButton} from './atlas.mjs'
import {cover, short} from './screen.mjs'

const REACH = {High: '5 to 13 km', Middle: '2 to 7 km', Low: '0 to 2 km'}   // the Atlas, temperate latitudes
const cap = s => s[0].toUpperCase() + s.slice(1)

// ---- Every cloud and every species -------------------------------------------------
const CLOUDS = ALL.map(c => REACH[c.level] ? c : {...c, level: 'Features', name: 'Features'}), GROUPS = [...LEVELS.map(([level]) => level), 'Features']
// A few clouds have a scene besides, such as the supercell, which is not a species.
const isSpecies = x => !!(x.look.species || x.look.example)
const calm = matchMedia('(prefers-reduced-motion: reduce)')
// The next one along, for a swipe: through the species of a genus, then on to the next genus.
function step(by) {
  const now = kinds(), all = CLOUDS.flatMap(c => { const {species} = kinds(c.look.example ? c.look : {...c.look, varieties: []}); return species.length ? species.map(x => ({genus: c.id, ...x})) : [{genus: c.id, look: c.look}] })
  const on = now.species.find(x => x.on)?.id, i = all.findIndex(x => x.genus === now.genus && x.id === on)
  const {genus, look} = all.at((i + by) % all.length)
  if (look.example) api.pickExample(look.example)
  else if (look.species && genus === now.genus) api.pickSpecies(look.species)
  else api.set({species: undefined, varieties: [], ...look})
}

// ---- The pages ---------------------------------------------------------------------
// Brings one of a row to its middle, as far as the row goes. The ends are kept here:
// Safari on a phone can be sent past them, and leaves a gap beside the first or last one.
function centre(b, now) {
  const row = b.closest('.sh-row'), r = row.getBoundingClientRect(), o = b.getBoundingClientRect()
  const left = Math.max(0, Math.min(row.scrollWidth - row.clientWidth, row.scrollLeft + o.left + o.width / 2 - r.left - r.width / 2))
  if (Math.abs(left - row.scrollLeft) < 1) return
  if (now || calm.matches) row.scrollLeft = left; else row.scrollTo({left, behavior: 'smooth'})
}
// The tray: the genera in a row, and under them the species and varieties of the one on
// show. It keeps its height, so nothing moves from under the finger.
function trayPage(onEnd, showAll) {
  const root = el(`<div class="sh-page"><button class="sh-every">All clouds${GLYPH.down}</button><div class="sh-row sh-genera" role="radiogroup" aria-label="Clouds"></div>
    <div class="sh-kinds"><div class="sh-row sh-species" role="radiogroup"></div><div class="sh-row sh-vars" role="group" aria-label="Varieties"></div></div></div>`)
  const [every, genera_, kinds_] = root.children, [species, vars] = kinds_.children, tiles = new Map()
  every.onclick = showAll
  for (const level of GROUPS) {
    const group = el(`<div class="sh-level"><h2>${level === 'Features' ? '&nbsp;' : level}</h2><div></div></div>`)
    for (const c of CLOUDS.filter(c => c.level === level)) { const b = tile(c, onEnd, () => kinds().genus === c.id); tiles.set(c.id, b); group.lastChild.append(b) }
    genera_.append(group)
  }
  for (const row of [genera_, species, vars]) arrows(row)
  let genus, picked, offered, ends = []
  const clear = () => { ends.forEach(f => f()); ends = [] }
  onEnd(clear)
  const update = () => {
    const k = kinds(), first = !genus, fresh = genus !== k.genus, name = CLOUDS.find(c => c.id === k.genus).name
    if (fresh) {
      genus = k.genus; picked = undefined; clear()
      species.setAttribute('aria-label', k.genus === 'supp' ? 'Features and accessory clouds' : `Species of ${name.toLowerCase()}`)
      species.replaceChildren(...k.species.map(x => {
        const b = el(`<button role="radio"><span>${x.name}</span></button>`)
        b.prepend(thumb(x.look, f => ends.push(f))); b.dataset.id = x.id
        b.onclick = () => kinds().species.find(n => n.id === x.id)?.run()
        return b
      }))
      if (!k.species.length) species.append(el(`<p>${name} has no species</p>`))
      species.scrollLeft = 0; centre(tiles.get(genus), first)
    }
    const on = k.species.find(x => x.on)
    if (picked !== on?.id) {
      picked = on?.id
      for (const b of species.querySelectorAll('button')) { const it = b.dataset.id === picked; b.setAttribute('aria-checked', it); if (it) centre(b, fresh) }
    }
    const offer = `${genus} ${k.varieties.length ? k.varieties.map(v => v.id) : picked}`
    if (offered !== offer) {
      offered = offer; vars.scrollLeft = 0
      vars.replaceChildren(...k.varieties.map(v => {
        const b = el(`<button role="checkbox"><span>${v.name}</span></button>`)
        b.dataset.id = v.id; b.onclick = () => api.toggleVariety(v.id)
        return b
      }))
      if (!k.varieties.length) vars.append(el(`<p>${api.state.example ? on.form : 'No varieties'}</p>`))
    }
    for (const b of vars.querySelectorAll('button')) b.setAttribute('aria-checked', !!k.varieties.find(v => v.id === b.dataset.id)?.on)
  }
  root.ready = () => { update(); onEnd(api.watch(update)) }
  return root
}
// Every cloud at once, by height. A pick goes back to the tray, with its species.
function allPage(onEnd, picked) {
  const root = el('<div class="sh-page sh-all"></div>')
  for (const level of GROUPS) {
    const grid = el(`<div class="sh-grid" role="radiogroup" aria-label="${level === 'Features' ? level : `${level} clouds`}"></div>`)
    for (const c of CLOUDS.filter(c => c.level === level)) { const b = tile(c, onEnd, () => kinds().genus === c.id), go = b.onclick; b.onclick = () => { go(); picked() }; grid.append(b) }
    if (level === 'Low') grid.classList.add('four')
    if (level === 'Features') grid.classList.add('wide'); else root.append(el(`<h2><strong>${level}</strong><span>${REACH[level]}</span></h2>`))
    arrows(grid); root.append(grid)
  }
  return root
}
function lightPage(onEnd) {
  const root = el('<div class="sh-page"><div class="sh-row sh-lights" role="radiogroup" aria-label="Light"></div></div>'), row = root.firstChild
  const strip = skyStrip(onEnd), what = el('<p></p>'), tell = () => say(what, `Drag the ${api.state.lighting === 'moon' ? 'moon' : 'sun'}`)
  tell(); onEnd(api.watch(tell)); strip.append(what); root.prepend(strip)
  // Always a cumulus: a grey layer looks much the same in every light.
  const look = lighting => ({cloud: 'cumulus', species: 'humilis', lighting})
  for (const id of Object.keys(lighting)) { const b = tile({name: lightName(id), look: () => look(id), run: () => { api.set({lighting: id}); centre(b) }}, onEnd, () => api.state.lighting === id); row.append(b) }
  arrows(row)
  root.ready = () => centre(row.querySelector('[aria-checked=true]'), true)
  return root
}

// What the card says: the cloud, and its species with any varieties.
function words() {
  const s = api.state, k = kinds(), species = k.species.filter(isSpecies), i = species.findIndex(x => x.on)
  if (s.example) return [FEATURES[s.example].name, `On ${genera[genusOf(s.cloud)].name.toLowerCase()}`]
  const {name} = genera[k.genus], [level] = LEVELS.find(([, ids]) => ids.includes(k.genus))
  if (i < 0) return [name, k.species.find(x => x.on)?.name || varietyNames() || `${level} cloud, ${REACH[level]}`]
  const type = species[i].name
  return [name, s.varieties.length ? cap([type, varietyNames()].join(', ').toLowerCase()) : cap(type)]
}

const HINTED = 'cloud-field-guide-swipe'
export function mountSheet(root) {
  const app = document.querySelector('#app')
  const sheet = el(`<section class="sh panel" aria-label="Clouds and light">
    <div class="sh-head"><button class="sh-name" aria-expanded="false"><span><strong></strong><small></small></span></button><button class="sh-round sh-light" aria-label="Light" aria-expanded="false"></button></div><i class="sh-grip"></i></section>`)
  const head = sheet.firstElementChild, name = head.querySelector('.sh-name'), light = head.querySelector('.sh-light'), [words_] = name.children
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

  // ---- Pages: only what is on show exists, the clouds or the light ---------------------
  // `stop` is where the sheet stands: rest, tray, all or light.
  let stop = 'rest', made = {}, ends = []
  const open = () => stop !== 'rest'
  const show = id => {
    if (!made[id]) {
      ends.forEach(f => f()); ends = []; Object.values(made).forEach(p => p.remove())
      const onEnd = f => ends.push(f)
      made = id === 'light' ? {light: lightPage(onEnd)} : {tray: trayPage(onEnd, () => settle('all')), all: allPage(onEnd, () => settle('tray'))}
      head.after(...Object.values(made))
      if (made.all) pullList(made.all)
      for (const p of Object.values(made)) p.ready?.()
      measure()
    }
    face(id)
  }
  const face = id => { for (const [n, p] of Object.entries(made)) { p.classList.toggle('on', n === id); p.inert = n !== id } }

  // ---- Up and down ------------------------------------------------------------------
  let moved = 0, last = 0
  const tall = {rest: 80, tray: 312, light: 260, all: 490}   // px, as measured once they exist
  const at = p => { if (p !== last) moved = performance.now(); last = p; app.style.setProperty('--p', p) }
  // How far up a height is, and back.
  const part = h => h <= tall.tray ? (h - tall.rest) / (tall.tray - tall.rest) : 1 + (h - tall.tray) / Math.max(1, tall.all - tall.tray)
  // Read from the page only while the sheet moves. The camera goes along with it, finger
  // or spring.
  cover.up = () => {
    if (performance.now() - moved > 900 && !pull?.on) return Math.min(1, last)
    return Math.max(0, Math.min(1, parseFloat(getComputedStyle(app).getPropertyValue('--p')))) || 0
  }
  const measure = () => {
    const h = app.clientHeight, foot = h - root.querySelector('.sh-rest').getBoundingClientRect().bottom + app.getBoundingClientRect().top
    tall.rest = head.offsetHeight
    // Sideways the sheet is as high as the screen, and so there is one height only.
    if (short.matches) tall.tray = tall.light = tall.all = h
    else {
      if (made.tray) tall.tray = tall.rest + made.tray.offsetHeight
      if (made.light) tall.light = Math.min(tall.tray, tall.rest + made.light.offsetHeight)
      if (made.all) { made.all.style.maxHeight = ''; tall.all = Math.max(tall.tray, Math.min(h - foot - 68, tall.rest + made.all.scrollHeight)) }
    }
    if (made.all) made.all.style.maxHeight = `${tall.all - tall.rest}px`
    app.style.setProperty('--low', `${tall.rest}px`); app.style.setProperty('--tray', `${tall.tray}px`); app.style.setProperty('--all', `${tall.all}px`)
    // The camera frames the cloud for what is left above the tray.
    const view = document.querySelector('#view').offsetTop
    cover.free = short.matches ? null : [16 - view, h - foot - tall.tray - 10 - view]
    if (open() && !pull?.on) at(part(tall[stop]))
    tell(foot)
  }
  // On a phone, words on the sky keep in the part that is left.
  const tell = foot => {
    const view = document.querySelector('#view').offsetTop
    cover.edges = open() && !short.matches ? [more.offsetTop + more.offsetHeight + 8 - view, app.clientHeight - foot - tall[stop] - 12 - view] : null
  }
  // Going back closes the sheet, so an open sheet is a step in the history. Whatever was
  // chosen meanwhile stays in the address.
  let link = location.search, picked = history.state?.picked, leaving = false
  const stepIn = () => history.pushState({sheet: 1, picked}, '', link || location.pathname)
  const stepOut = () => { if (history.state?.sheet && !leaving) { leaving = true; history.back() } }
  addEventListener('popstate', () => {
    history.replaceState({...history.state, picked}, '', link || location.pathname)
    if (leaving) { leaving = false; if (open()) stepIn() }
    else if (open() && !history.state?.sheet) { closePop(); rest() }
    else if (!open()) stepOut()
  })
  stepOut()   // reloaded with the sheet up
  const settle = to => {
    if (to !== 'rest' && !open() && !leaving) stepIn()
    if (to === 'rest' && open()) stepOut()
    if (to !== 'rest') show(to)
    stop = to; measure(); at(part(tall[to]))
    if (to === 'rest') face()
    document.body.classList.toggle('sheeted', open())
    name.setAttribute('aria-expanded', to === 'tray' || to === 'all'); light.setAttribute('aria-expanded', to === 'light')
  }
  const rest = () => { for (const p of Object.values(made)) if (p.contains(document.activeElement)) document.activeElement.blur(); settle('rest') }
  const toggle = (id, on) => { closePop(); if (on) rest(); else settle(id) }
  name.onclick = () => toggle('tray', stop === 'tray' || stop === 'all')
  light.onclick = () => toggle('light', stop === 'light')
  name.addEventListener('keydown', e => { const by = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (by) { e.preventDefault(); step(by) } })

  // A swipe across the name: it leaves on one side and the next comes in from the other.
  const swipe = by => {
    try { localStorage.setItem(HINTED, 'yes') } catch {}
    closePop()
    if (calm.matches) { words_.style.transform = ''; return step(by) }
    words_.animate({transform: [words_.style.transform || 'none', `translateX(${-70 * by}px)`], opacity: [1, 0]}, {duration: 110, easing: 'ease-in'}).onfinish = () => {
      words_.style.transform = ''; step(by)
      words_.animate({transform: [`translateX(${50 * by}px)`, 'none'], opacity: [0, 1]}, {duration: 280, easing: 'cubic-bezier(.23, 1, .32, 1)'})
    }
  }

  // A pull moves the sheet with the finger, and a flick sends it on its way.
  let pull = null, pulled = 0
  const start = (e, x, y) => pull = {x, y, h: tall[stop], last: y, time: e.timeStamp, speed: 0, on: false, side: head.contains(e.target), row: e.target.closest('.sh-row')}
  const move = (x, y, now) => {
    const dx = x - pull.x
    if (!pull.on) {
      const dy = y - pull.y
      if (Math.hypot(dx, dy) < 7) return false
      if (Math.abs(dx) > Math.abs(dy)) { if (!pull.side) { pull = null; return false } pull.on = 'x' }
      else {
        pull.on = 'y'; pull.y += dy > 0 ? 7 : -7
        if (!open()) show('tray')
        measure(); pull.h = tall[stop]; app.classList.add('pulled')
      }
      closePop()
    }
    if (pull.on === 'x') { pull.dx = dx; words_.style.transform = `translateX(${dx * .6}px)`; return true }
    const dt = Math.max(1, now - pull.time)
    const speed = (y - pull.last) / dt; pull.speed = pull.speed ? .6 * speed + .4 * pull.speed : speed; pull.last = y; pull.time = now
    const top = stop === 'light' ? tall.light : tall.all, h = pull.h + pull.y - y
    pull.now = h > top ? top + Math.min(12, (h - top) * .15) : Math.max(tall.rest, h); at(part(pull.now))
    if (made.tray && !short.matches) face(pull.now > (tall.tray + tall.all) / 2 ? 'all' : 'tray')
    return true
  }
  const drop = e => {
    const was = pull; pull = null
    if (!was?.on) return
    pulled = performance.now(); app.classList.remove('pulled')
    if (was.on === 'x') {
      if (/cancel/.test(e.type) || Math.abs(was.dx) < 36) words_.style.transform = ''; else swipe(was.dx < 0 ? 1 : -1)
      return
    }
    const stops = stop === 'light' ? ['rest', 'light'] : short.matches ? ['rest', stop === 'all' ? 'all' : 'tray'] : ['rest', 'tray', 'all']
    // Held still at the end, it is not a flick. Then it goes to the nearest.
    const speed = e.timeStamp - was.time > 80 ? 0 : was.speed
    const near = stops.reduce((a, b) => Math.abs(tall[b] - was.now) < Math.abs(tall[a] - was.now) ? b : a)
    settle((speed < -.25 ? stops.find(s => tall[s] > was.now) : speed > .25 ? stops.findLast(s => tall[s] < was.now) : near) ?? near)
  }
  // Rows scroll sideways by themselves, so only a pull up or down comes here. The sun has
  // its own finger, and the list of every cloud its own rule, below.
  sheet.addEventListener('pointerdown', e => { if (e.isPrimary && !e.button && !e.target.closest('.strip, .sh-all')) start(e, e.clientX, e.clientY) })
  sheet.addEventListener('pointermove', e => { if (pull && !pull.touch && e.buttons && move(e.clientX, e.clientY, e.timeStamp) && !sheet.hasPointerCapture(e.pointerId)) sheet.setPointerCapture(e.pointerId) })
  for (const end of ['pointerup', 'pointercancel']) sheet.addEventListener(end, e => { if (!pull?.touch) drop(e) })
  // The end of a pull is not a tap on whatever the finger was on.
  sheet.addEventListener('click', e => { if (performance.now() - pulled < 80) { e.stopPropagation(); e.preventDefault() } }, true)
  // A list at its top hands the finger over to the sheet.
  function pullList(list) {
    list.addEventListener('touchstart', e => { pull = null; if (e.touches.length === 1 && list.scrollTop <= 0) { const t = e.touches[0]; start(e, t.clientX, t.clientY); pull.touch = true } }, {passive: true})
    list.addEventListener('touchmove', e => {
      if (!pull) return
      const t = e.touches[0]
      if (!pull.on && t.clientY < pull.y) { pull = null; return }
      if (e.cancelable) e.preventDefault()
      move(t.clientX, t.clientY, e.timeStamp)
    }, {passive: false})
    list.addEventListener('touchend', drop); list.addEventListener('touchcancel', drop)
  }

  // A tap on the sky puts the sheet away, unless it was on a cloud to go back to
  // (`refocus` in core.mjs). A drag still turns the cloud.
  const sky = document.querySelector('#sky')
  let touch
  sky.addEventListener('pointerdown', e => touch = e.isPrimary && open() ? [e.clientX, e.clientY, e.timeStamp] : null)
  sky.addEventListener('pointerup', e => { if (touch && open() && !e.defaultPrevented && Math.hypot(e.clientX - touch[0], e.clientY - touch[1]) < 8 && e.timeStamp - touch[2] < 400) rest() })
  addEventListener('keydown', e => { if (e.key === 'Escape' && open() && !document.querySelector('.pop:not(.gone)')) { rest(); name.focus({preventScroll: true}) } })

  let lamp
  const update = () => {
    link = location.search; picked = history.state?.picked; resume.hidden = !api.paused
    const [title, line] = words(), [strong, small] = words_.children
    say(strong, title)
    if (small.textContent !== line) { say(small, line); if (head.offsetHeight !== tall.rest) measure() }
    const glow = lightName(api.state.lighting)
    if (lamp !== glow) { lamp = glow; light.setAttribute('aria-label', `Light, ${glow}`); light.innerHTML = api.state.lighting === 'moon' ? ICON.moon : ICON.sun }
  }
  update(); api.watch(update); settle('rest')
  document.fonts.ready.then(measure)
  new ResizeObserver(measure).observe(app)
  short.addEventListener('change', () => { closePop(); rest() })
  // On a first visit the name leans aside once, to show that it can be swiped.
  let hinted = true
  try { hinted = localStorage.getItem(HINTED) } catch {}
  if (!hinted && !calm.matches) {
    const look = new MutationObserver(() => {
      if (!document.body.classList.contains('up')) return
      look.disconnect()
      setTimeout(() => {
        if (open() || pull) return
        try { localStorage.setItem(HINTED, 'yes') } catch {}
        words_.animate({transform: ['none', 'translateX(-24px)', 'none']}, {duration: 900, easing: 'ease-in-out'})
      }, 1800)
    })
    look.observe(document.body, {attributes: true, attributeFilter: ['class']})
  }
  return {rest: () => { rest(); cover.edges = null; cover.free = null; cover.up = () => 0 }}
}
