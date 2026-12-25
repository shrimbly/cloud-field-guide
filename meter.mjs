// The altitude bar, the height lines between two clouds and the scale bar.
import {cover, small} from './screen.mjs'
import {isLayer, isRoll, project, rollLength} from './world.mjs'

// Taller than this and a cloud is read as a height rather than a thickness.
export const TOWER = 1.8
const MAX = 14, H = 150         // the sky the bar stands for, km, and its height, px
const km = v => v < 1 ? `${Math.round(v * 100) * 10} m` : `${v.toFixed(1)} km`

// The unit is said once when both ends share it.
const range = (a, b) => (a < 1) === (b < 1) ? `${km(a).split(' ')[0]} – ${km(b)}` : `${km(a)} – ${km(b)}`

// One bar from the ground to the top of the weather. The bright part is the
// cloud. Its heights only show on hover, focus or tap.
export function createMeter(root) {
  root.style.height = `${H}px`
  root.innerHTML = '<i></i><p><strong></strong><span></span></p>'
  const live = root.querySelector('i'), note = root.querySelector('p')
  const say = (e, text) => { if (e.textContent !== text) e.textContent = text }
  // A finger cannot hover, so on a phone the heights show for a moment by themselves.
  let told, until
  const tell = text => {
    if (told === text || !document.body.classList.contains('up')) return   // not behind the loading screen
    told = text; clearTimeout(until)
    until = setTimeout(() => { root.classList.toggle('told', small.matches); until = setTimeout(() => root.classList.remove('told'), 3500) }, 400)
  }
  // Called every frame.
  return (base, top) => {
    const y0 = base / MAX * H, tall = Math.max(5, (top - base) / MAX * H)
    live.style.bottom = `${y0.toFixed(1)}px`
    live.style.height = `${tall.toFixed(1)}px`
    note.style.bottom = `${Math.min(H - 23, Math.max(small.matches ? 52 : 23, y0 + tall / 2)).toFixed(1)}px`
    say(note.firstChild, range(base, top)); tell(note.firstChild.textContent)
    say(note.lastChild, `${km(top - base)} ${top - base > TOWER ? 'tall' : 'thick'}`)
    root.setAttribute('aria-label', `Altitude ${range(base, top)}`)
  }
}

// Heights across the whole view while two clouds are compared.
export function createRuler(root) {
  const marks = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 16].map(h => {
    const m = document.createElement('div')
    m.innerHTML = `<i></i><span>${h ? h + ' km' : 'Ground'}</span>`
    root.append(m)
    return [h, m]
  })
  return (pose, eye, wide, w, h, plane) => {
    root.style.opacity = wide
    if (!wide) return
    for (const [km, m] of marks) {
      const y = project(pose, eye, [eye[0], km, plane], w, h)[1]
      m.style.transform = `translateY(${y.toFixed(1)}px)`
      m.style.opacity = y > 80 && y < h - 70 && (km % 2 === 0 || pose.distance < 9) ? 1 : 0
    }
  }
}

// Names over the two clouds while they are compared.
export function createTags(root) {
  const [a, b] = [0, 1].map(() => root.appendChild(document.createElement('div')))
  let named = null, over = 0
  return (trip, wide, place, nameOf) => {
    root.style.opacity = wide
    if (!trip?.far) return
    const pair = [[a, trip.from, trip.tags[0]], [b, trip.to, trip.tags[1]]]
    if (named !== trip) {
      named = trip
      over = root.parentNode.offsetTop - cover.lift   // the picture can start above the window
      for (const [e, {state, alt}] of pair) {
        const size = alt.top - alt.base
        e.innerHTML = '<strong></strong><span></span>'
        e.firstChild.textContent = nameOf(state)
        e.lastChild.textContent = isLayer(state) ? `${km(alt.base)} – ${km(alt.top)} up` : isRoll(state) ? `${Math.round(rollLength(state, alt) / 5) * 5} km long` : `${km(size)} ${size > TOWER && /^(cumul|super)/.test(state.cloud) ? 'tall' : 'thick'}`
      }
    }
    const put = pair.map(([e, {state}, spot]) => {
      let [px, py] = place(spot)
      // A layer wears its name, halfway between its edge and the horizon.
      if (isLayer(state)) py = (py + place([spot[0], spot[1], spot[2] + 1e4])[1]) / 2 + 14 + e.offsetHeight / 2
      const half = e.offsetWidth / 2 + 12, cx = Math.max(half, Math.min(root.clientWidth - half - 70, px))
      // In the window, and below the buttons in the top corner.
      const least = e.offsetHeight + (small.matches ? 76 : cx + half > root.clientWidth - 190 ? 58 : 14) - over
      return {e, half, cx, cy: Math.max(least, py - 14), least, layer: isLayer(state)}
    })
    // With no room beside a cloud, the layer's name goes above the cloud's.
    const [l, c] = put[0].layer ? put : [put[1], put[0]]
    if (l.layer && !c.layer && Math.abs(l.cx - c.cx) < l.half + c.half - 16) l.cy = Math.max(l.least, Math.min(l.cy, c.cy - c.e.offsetHeight - 8))
    // On a phone two names can meet anywhere. The lower one makes way downward.
    const [up, down] = put[0].cy <= put[1].cy ? put : [put[1], put[0]]
    if (small.matches && Math.abs(up.cx - down.cx) < up.half + down.half - 24) down.cy = Math.max(down.cy, up.cy + down.e.offsetHeight + 6)
    for (const {e, cx, cy} of put) e.style.transform = `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px) translate(-50%, -100%)`
  }
}

// A length at the cloud's distance, rounded to a familiar number.
export function createScaleBar(root) {
  const bar = root.querySelector('i'), text = root.querySelector('span')
  return (pose, height) => {
    const px = height / (2 * Math.tan(pose.fov * Math.PI / 360) * pose.distance)
    // In a wide window it stands beside the dock (see style.css), and has what is left there.
    const room = small.matches ? 110 : innerWidth < 1420 ? 170 : Math.min(170, (innerWidth - 1120) / 2 - 68)
    const size = [10, 5, 2, 1, .5, .2, .1, .05, .02, .01].find(k => k * px <= room) ?? .01
    bar.style.width = `${(size * px).toFixed(1)}px`
    const label = size < 1 ? `${size * 1000} m` : `${size} km`
    if (text.textContent !== label) text.textContent = label
  }
}
