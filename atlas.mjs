// The way to the WMO Cloud Atlas: an information button that shows the Atlas's
// own photo of what is chosen, and opens its page. Photos load from the Atlas,
// with their credit, and only when asked for. atlas-data.mjs has the pages.
import {api, clouds, FEATURES, genera, genusOf, SPECIES, VARIETIES} from './core.mjs'
import {el, ICON, say} from './controls.mjs'
import {pages, photos} from './atlas-data.mjs'

const SITE = 'https://cloudatlas.wmo.int/'
const entry = (key, name, form = '') => ({key, name, form, url: `${SITE}en/${pages[key][0]}.html`, photo: photos[pages[key][1]]})
// Everything on show that has a page: the cloud itself, then its varieties.
function refs(s) {
  if (s.example) return [entry(s.example, FEATURES[s.example].name, FEATURES[s.example].form)]
  const g = genusOf(s.cloud), {name} = genera[g]
  return [s.cloud !== g ? entry(s.cloud, clouds[s.cloud].name) : s.species ? entry(`${g}/${s.species}`, `${name} ${s.species}`, SPECIES[s.species].form) : entry(g, name),
    ...s.varieties.map(v => entry(`${g}+${v}`, `${name} ${v}`, VARIETIES[v].form))]
}

// A photo that dissolves into the next. The Atlas's small copy stands in while
// the large one comes over.
function picture() {
  const box = el('<div class="photo"></div>')
  let now = null
  box.show = p => {
    if (now === p) return
    now = p
    const old = [...box.children], clear = () => old.forEach(o => o.remove())
    const tell = text => box.replaceChildren(el(`<p>${text}</p>`))
    if (!p) return tell('The Atlas describes this one without a photo')
    const add = (path, last) => {
      const img = el('<img alt="" draggable="false" decoding="async">')
      img.onload = () => { if (now !== p) return img.remove(); img.classList.add('in'); if (last) setTimeout(clear, 300) }
      img.onerror = () => { img.remove(); if (last && now === p && !box.querySelector('.in:not(.old)')) { tell('The photo could not be reached'); now = null } }
      img.src = `${SITE}images/${path}`; box.append(img)
    }
    old.forEach(o => o.classList.add('old'))
    add(`thumbs/m/${p.file.replace(/(\.\w+)$/, '_m$1')}`, false); add(`compressed/${p.file}`, true)
  }
  return box
}

// phone: the button shows the photo first, and the card has the link.
export function atlasButton(phone) {
  const b = el(`<a class="dk-info panel" target="_blank" rel="noopener">${ICON.info}</a>`)
  const card = el(`<div class="peek panel" aria-hidden="true"><p><strong></strong><span></span><small></small><a target="_blank" rel="noopener" aria-label="Open in the Cloud Atlas, in a new tab">${ICON.away}</a></p></div>`), photo = picture()
  card.prepend(photo); document.querySelector('#app').append(card)
  const [name, form, by, go] = card.lastChild.children
  let list = [], shown, wait
  if (phone) { b.setAttribute('role', 'button'); b.setAttribute('aria-expanded', false) }
  const place = () => {
    const r = b.getBoundingClientRect(), w = card.offsetWidth, x = Math.max(10, Math.min(innerWidth - w - 10, r.left + r.width / 2 - w / 2))
    // Above the controls, or over them where there is no room.
    const up = innerHeight - (b.closest('.sh, .dk-bar') ?? b).getBoundingClientRect().top + 8
    card.style.left = `${x}px`; card.style.bottom = `${phone ? Math.max(10, Math.min(up, innerHeight - card.offsetHeight - 10)) : up}px`; card.style.transformOrigin = `${r.left + r.width / 2 - x}px 100%`
  }
  const fill = () => {
    say(name, shown.name); say(form, shown.form); form.hidden = !shown.form
    say(by, shown.photo ? `© ${shown.photo.by}, ${shown.photo.place}, ${shown.photo.year}` : ''); by.hidden = !shown.photo
    photo.show(shown.photo); place()
  }
  const open = () => { fill(); card.classList.add('on') }
  const close = () => { clearTimeout(wait); card.classList.remove('on', 'held'); card.setAttribute('aria-hidden', true); if (phone) b.setAttribute('aria-expanded', false) }
  // A finger cannot hover: a tap opens the card, which then holds the link.
  let finger = false
  b.onpointerdown = e => finger = e.pointerType !== 'mouse'
  b.onclick = e => {
    const spoken = phone && !e.detail   // a screen reader or a key
    if (!finger && !spoken) return close()
    e.preventDefault()
    if (card.classList.contains('held')) return close()
    card.classList.add('held'); card.removeAttribute('aria-hidden'); open()
    if (phone) b.setAttribute('aria-expanded', true)
    if (spoken) go.focus()
  }
  addEventListener('pointerdown', e => { if (card.classList.contains('held') && !card.contains(e.target) && !b.contains(e.target)) close() }, true)
  b.onpointerenter = e => { if (e.pointerType === 'mouse') { clearTimeout(wait); wait = setTimeout(open, 120) } }
  b.onpointerleave = e => { if (e.pointerType === 'mouse') close() }
  b.onblur = () => { if (!card.classList.contains('held')) close() }
  b.onfocus = () => { if (b.matches(':focus-visible')) open() }
  b.onkeydown = e => { if (e.key === 'Escape') close() }
  addEventListener('resize', close)
  // What was picked last is what the button is about.
  const update = () => {
    const next = refs(api.state), fresh = next.findLast(r => !list.some(o => o.key === r.key))
    shown = fresh ?? next.find(r => r.key === shown.key) ?? next.at(-1); list = next
    b.href = go.href = shown.url; b.setAttribute('aria-label', phone ? `Photo of ${shown.name} from the WMO Cloud Atlas` : `${shown.name} in the WMO Cloud Atlas, opens in a new tab`)
    if (card.classList.contains('on')) fill()
  }
  update(); api.watch(update)
  return b
}
