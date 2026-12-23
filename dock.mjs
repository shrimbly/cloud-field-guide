// The dock: every cloud along the bottom edge as a picture, one click away. Its
// species and varieties sit just above. What changes the scene rather than the
// cloud, its light and its variation, are icons at the end, never pictures. A phone
// has the sheet instead (sheet.mjs).
import {api, lightName} from './core.mjs'
import {ALL, arrows, closePop, el, GLYPH, ICON, kinds, lightPanel, menu, pop, say, segmented, tile, tools, varietyNames} from './controls.mjs'
import {atlasButton} from './atlas.mjs'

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
  more.onclick = () => pop(more, menu(() => kinds().varieties, {multi: true}), {side: 'above', align: 'end'})
  light.onclick = () => pop(light, lightPanel, {side: 'above', align: 'end'})
  wrap.querySelector('.dk-new').onclick = api.shuffle
  const top = el('<div class="dk-tools panel"></div>'); top.append(tools(['pause', 'reset', 'measure', 'still', ...document.fullscreenEnabled ? ['full'] : [], 'hide'], always))
  const centre = smooth => { const on = tiles.querySelector('[aria-checked=true]'); if (on) tiles.scrollTo({left: on.offsetLeft - tiles.clientWidth / 2 + on.offsetWidth / 2, behavior: smooth ? 'smooth' : 'auto'}) }
  let was
  const update = () => {
    const k = kinds()
    segBox.hidden = !k.species.length; more.hidden = !k.varieties.length
    seg.fill(k.species)
    const on = seg.querySelector('[aria-checked=true]'); if (on && chosen !== on) { chosen = on; segs.scrollTo({left: on.offsetLeft - segs.clientWidth / 2 + on.offsetWidth / 2, behavior: 'smooth'}) }
    say(more.firstChild, varietyNames() || 'Varieties'); more.classList.toggle('set', api.state.varieties.length > 0)
    const glow = lightName(api.state.lighting)
    if (lamp !== glow) { lamp = glow; light.dataset.tip = glow; light.setAttribute('aria-label', `Light, ${glow}`); light.firstChild.innerHTML = api.state.lighting === 'moon' ? ICON.moon : ICON.sun }
    if (was !== k.genus) { was = k.genus; centre(true) }
  }
  sub.append(segBox, more, atlasButton()); root.append(wrap, top)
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
