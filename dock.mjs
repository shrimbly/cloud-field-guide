// The dock: one panel along the bottom edge. Its first line names the cloud on show and
// holds its species and varieties, the light and a new variation. Below it is every cloud
// as a picture, one click away. In the dock a picture always means a cloud. The other
// tools are in the menu at the top. A phone has the sheet instead (sheet.mjs).
import {api, FEATURES, genera, genusOf, lightName} from './core.mjs'
import {ALL, arrows, el, GLYPH, ICON, kinds, lightPanel, picks, pop, say, segmented, soundButton, thumb, tile, toolMenu, varietyNames} from './controls.mjs'
import {atlasButton} from './atlas.mjs'

const SCENE = {supercell: 'A single turning storm under a wide anvil', lenticular: 'A smooth lens that stands still in the wind'}
// Lenticular is a scene of the species lenticularis, so it is only listed while a link has it on show.
const listed = s => s.id !== 'lenticular' || s.on

export function mountDock(root) {
  const always = () => {}   // the dock stays, so its parts never need clearing up
  const wrap = el(`<div class="dk"><div class="dk-bar panel"><div class="dk-top"><div class="dk-name"><div><h1></h1></div><p></p></div>
    <div class="dk-seg"><div class="dk-segs"></div></div>
    <button class="dk-more" aria-haspopup="dialog" aria-expanded="false"><span></span>${GLYPH.down}</button><i class="dk-line"></i>
    <button class="dk-act dk-light" aria-haspopup="dialog" aria-expanded="false"><i></i><span>Light</span></button>
    <button class="dk-act dk-new" aria-label="Shuffle, make a new variation" data-tip="New variation" data-key="N"><i>${ICON.shuffle}</i><span>Shuffle</span></button></div>
    <div class="dk-tiles" role="radiogroup" aria-label="Clouds"></div></div></div>`)
  const $ = name => wrap.querySelector(name), bar = $('.dk-bar'), tiles = $('.dk-tiles'), light = $('.dk-light'), more = $('.dk-more'), title = $('h1'), line = $('.dk-name p'), segBox = $('.dk-seg'), segs = $('.dk-segs')
  title.after(atlasButton())
  const above = {side: 'above', align: 'end', over: bar}
  const open = () => {
    const example = !!api.state.example, list = () => example ? kinds().species : kinds().varieties
    // A few stand over their button, more line up with the dock.
    pop(more, picks(list, {multi: !example, label: example ? 'Features' : 'Varieties'}), {...above, align: list().length < 4 ? 'center' : 'end'})
  }
  let level, chosen, lamp
  for (const c of ALL) {
    if (level && level !== c.level) tiles.append(el('<i class="gap"></i>'))
    level = c.level
    const supp = c.id === 'supp'
    tiles.append(tile(supp ? {...c, name: 'Features', run: () => { c.run(); update(); open() }} : c, always, () => kinds().genus === c.id))
  }
  arrows(tiles)
  const seg = segmented('Species'); segs.append(seg)
  more.onclick = open
  light.onclick = () => pop(light, lightPanel, above)
  $('.dk-new').onclick = api.shuffle
  const top = el(`<button class="dk-tools panel" aria-label="More tools" aria-haspopup="menu" aria-expanded="false">${ICON.more}</button>`)
  top.onclick = () => pop(top, toolMenu(['pause', 'reset', 'measure', 'still', ...document.fullscreenEnabled ? ['full'] : [], 'hide', 'credits']), {align: 'end'})

  // Pointing at a species shows what it looks like. A pause before the first, none between neighbours.
  let species = [], aimed, wait
  const card = el('<div class="peek panel" aria-hidden="true"><p><strong></strong><span></span></p></div>'), [name, form] = card.firstChild.children
  let drop = () => {}
  card.prepend(el('<i></i>'))
  const hide = () => { clearTimeout(wait); card.classList.remove('on') }
  const show = b => {
    aimed = species.find(s => s.id === b.dataset.id)
    if (!aimed || aimed.on || document.querySelector('.pop:not(.gone)')) return hide()
    drop(); card.firstChild.replaceWith(thumb(aimed.look, f => drop = f)); say(name, aimed.name); say(form, SCENE[aimed.id] ?? aimed.form)
    const r = b.getBoundingClientRect(), w = card.offsetWidth, x = Math.max(10, Math.min(innerWidth - w - 10, r.left + r.width / 2 - w / 2))
    card.style.left = `${x}px`; card.style.bottom = `${innerHeight - bar.getBoundingClientRect().top + 8}px`; card.style.transformOrigin = `${r.left + r.width / 2 - x}px 100%`
    card.classList.add('on')
  }
  seg.addEventListener('pointerover', e => {
    const b = e.pointerType === 'mouse' && e.target.closest('button'); clearTimeout(wait)
    if (b) card.classList.contains('on') ? show(b) : wait = setTimeout(() => show(b), 250)
  })
  seg.addEventListener('pointerleave', hide); seg.addEventListener('pointerdown', hide); seg.addEventListener('focusout', hide)
  seg.addEventListener('focusin', e => e.target.matches(':focus-visible') && show(e.target))

  const centre = smooth => { const on = tiles.querySelector('[aria-checked=true]'); if (on) tiles.scrollTo({left: on.offsetLeft - tiles.clientWidth / 2 + on.offsetWidth / 2, behavior: smooth ? 'smooth' : 'auto'}) }
  let was
  function update() {
    const s = api.state, k = kinds(), example = !!s.example
    species = example ? [] : k.species.filter(listed)
    segBox.hidden = species.length < 2; more.hidden = !example && !k.varieties.length; $('.dk-line').hidden = segBox.hidden && more.hidden
    seg.fill(species)
    for (const b of seg.querySelectorAll('[data-tip]')) { b.setAttribute('aria-description', b.dataset.tip); delete b.dataset.tip }
    const on = seg.querySelector('[aria-checked=true]'); if (on && chosen !== on) { chosen = on; segs.scrollTo({left: on.offsetLeft - segs.clientWidth / 2 + on.offsetWidth / 2, behavior: 'smooth'}) }
    const kind = species.find(x => x.on)
    say(title, example ? FEATURES[s.example].name : genera[k.genus].name)
    say(line, example ? `On ${genera[genusOf(s.cloud)].name.toLowerCase()}` : kind ? SCENE[kind.id] ?? kind.form : 'Not divided into species'); line.title = line.textContent
    say(more.firstChild, example ? 'More features' : varietyNames() || 'Varieties'); more.classList.toggle('set', s.varieties.length > 0)
    const glow = lightName(s.lighting)
    if (lamp !== glow) { lamp = glow; light.dataset.tip = glow; light.setAttribute('aria-label', `Light, ${glow}`); light.firstChild.innerHTML = s.lighting === 'moon' ? ICON.moon : ICON.sun }
    if (was !== k.genus) { was = k.genus; centre(true) }
  }
  document.querySelector('#app').append(card); root.append(wrap, soundButton('dk-tools dk-sound panel'), top)
  update(); api.watch(update); document.fonts.ready.then(seg.settle)
  new ResizeObserver(seg.settle).observe(seg)
  // In a narrow window the pictures scroll. They fade out on the side that has more.
  for (const list of [tiles, segs]) {
    const ends = () => {
      list.classList.toggle('before', list.scrollLeft > 2)
      list.classList.toggle('after', list.scrollLeft < list.scrollWidth - list.clientWidth - 2)
    }
    list.addEventListener('scroll', ends, {passive: true}); const sizes = new ResizeObserver(ends); sizes.observe(list); sizes.observe(list.lastElementChild)
  }
}
