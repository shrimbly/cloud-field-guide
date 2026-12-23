// The dock: every cloud along the bottom edge as a picture, one click away. Its
// species and varieties sit just above. What changes the scene rather than the
// cloud, its light and its variation, are icons at the end, never pictures.
import {api, lightName} from './core.mjs'
import {ALL, arrows, closePop, el, GLYPH, ICON, kinds, lightPanel, menu, pop, say, segmented, tile, toolMenu, tools, varietyNames} from './controls.mjs'
import {atlasButton} from './atlas.mjs'
import {short, small} from './screen.mjs'

export function mountDock(root) {
  const always = () => {}   // the dock stays, so its parts never need clearing up
  const wrap = el(`<div class="dk"><div class="dk-sub"></div><div class="dk-bar panel"><div class="dk-tiles" role="radiogroup" aria-label="Clouds"></div>
    <div class="dk-end"><button class="dk-act dk-light" aria-haspopup="dialog" aria-expanded="false"><i></i><span>Light</span></button>
    <button class="dk-act dk-new" data-tip="New variation" data-key="N"><i>${ICON.shuffle}</i><span>Shuffle</span></button></div></div></div>`)
  const tiles = wrap.querySelector('.dk-tiles'), sub = wrap.firstChild, light = wrap.querySelector('.dk-light')
  let level, chosen, lamp
  for (const c of ALL) {
    if (level && level !== c.level) tiles.append(el('<i class="gap"></i>'))
    level = c.level
    tiles.append(tile(c, always, () => kinds().genus === c.id))
  }
  arrows(tiles)
  const seg = segmented('Species'), segBox = el('<div class="dk-seg panel"><div class="dk-segs"></div></div>'), segs = segBox.firstChild; segs.append(seg)
  const more = el(`<button class="dk-more panel" aria-haspopup="menu" aria-expanded="false"><span></span>${GLYPH.down}</button>`)
  more.onclick = () => pop(more, menu(() => kinds().varieties, {multi: true}), {side: 'above', align: 'end', tray: 'Varieties'})
  light.onclick = () => pop(light, lightPanel, {side: 'above', align: 'end', tray: 'Light'})
  wrap.querySelector('.dk-new').onclick = api.shuffle
  // An iPhone has no full screen for pages.
  const names = ['pause', 'reset', 'measure', 'still', ...document.fullscreenEnabled ? ['full'] : [], 'hide']
  const top = el('<div class="dk-tools panel"></div>'), row = tools(names, always)
  // A phone gives the pictures the whole width. The light and the shuffle go up to
  // the tools, and the tools into a menu that names them.
  const end = wrap.querySelector('.dk-end'), rest = el(`<button class="dk-act" aria-haspopup="menu" aria-expanded="false"><i>${ICON.more}</i><span>More</span></button>`)
  rest.onclick = () => pop(rest, toolMenu(names), {align: 'end'})
  // Held sideways, there is no room for the pictures either. The cloud on show
  // stands for them, and brings them back.
  const now = el(`<button class="dk-now panel" aria-label="Choose a cloud" aria-expanded="false"><span></span>${GLYPH.down}</button>`)
  const centre = smooth => { const on = tiles.querySelector('[aria-checked=true]'); if (on) tiles.scrollTo({left: on.offsetLeft - tiles.clientWidth / 2 + on.offsetWidth / 2, behavior: smooth ? 'smooth' : 'auto'}) }
  const unfold = on => { wrap.classList.toggle('open', on); now.setAttribute('aria-expanded', on); if (on) centre() }
  now.onclick = () => unfold(true)
  tiles.addEventListener('click', e => { if (e.target.closest('button')) unfold(false) })
  addEventListener('pointerdown', e => { if (wrap.classList.contains('open') && !wrap.contains(e.target)) unfold(false) }, true)
  const arrange = () => {
    closePop(); unfold(false)
    if (small.matches) top.replaceChildren(...end.children, rest); else if (rest.parentNode) end.append(...[...top.children].filter(b => b !== rest))
    if (!small.matches) top.replaceChildren(row)
  }
  arrange(); small.addEventListener('change', arrange); short.addEventListener('change', () => { closePop(); unfold(false) })
  let was
  const update = () => {
    const k = kinds()
    segBox.hidden = !k.species.length; more.hidden = !k.varieties.length
    seg.fill(k.species)
    const on = seg.querySelector('[aria-checked=true]'); if (on && chosen !== on) { chosen = on; segs.scrollTo({left: on.offsetLeft - segs.clientWidth / 2 + on.offsetWidth / 2, behavior: 'smooth'}) }
    const count = api.state.varieties.length
    say(more.firstChild, small.matches ? `Varieties${count ? ` · ${count}` : ''}` : varietyNames() || 'Varieties'); say(now.firstChild, ALL.find(c => c.id === k.genus).name); more.classList.toggle('set', api.state.varieties.length > 0)
    const glow = lightName(api.state.lighting)
    if (lamp !== glow) { lamp = glow; light.dataset.tip = glow; light.setAttribute('aria-label', `Light, ${glow}`); light.firstChild.innerHTML = api.state.lighting === 'moon' ? ICON.moon : ICON.sun }
    if (was !== k.genus) { was = k.genus; centre(true) }
  }
  sub.append(now, segBox, more, atlasButton()); root.append(wrap, top)
  update(); api.watch(update); small.addEventListener('change', update); document.fonts.ready.then(seg.settle)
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
