// Shows which part of the cloud a supplementary feature is: a small ring on it,
// and its name with a few plain words beside it. For the examples only.
import {direction, marks, resolve} from './vendor/engine/index.mjs'
import {grid} from './vendor/engine/forms.mjs'
import {shapeOf} from './vendor/engine/shapes.mjs'
import {eyeOf, project, toScene, toWorld} from './world.mjs'

// `at` gives the spot in the engine's own units, from what the recipe recorded
// about this very cloud. `to` is where the words go from there, in pixels.
// On a phone the ring goes round the whole part: `round` is its middle, if that is not
// `at`, and `size` how wide and high it is, in the same units.
// `seen`: found in the picture, at this height, since the sky is laid in patches.
const PARTS = {
  incus: {text: 'The anvil: a flat top of ice, spread by the wind', at: () => [-4.6, 8.7, -3.6], to: [-150, 150], round: () => [-3.1, 8.95, -1], size: [18.5, 3]},
  mamma: {text: 'Pouches that hang from the underside of the anvil', at: () => [-3.6, 8, -2.6], to: [-300, 215], round: () => [-5.4, 7.15, -2], size: [7.6, 2.3]},
  virga: {text: 'Trails of ice or rain that dry up before the ground', seen: .7, to: [180, 100], size: [1.4, .5]},
  praecipitatio: {text: 'Rain that reaches the ground', at: () => [2.6, -.35, -2.6], to: [-230, -10], size: [6, 1.6]},
  arcus: {text: 'The shelf cloud: a low ledge along the front of the storm', at: () => [.5, .85, -5.8], to: [-170, -170], round: () => [-.8, .8, -5], size: [8.4, 1.4]},
  tuba: {text: 'A funnel that hangs from the base', at: ({extras: {tube: [x, z, a, b]}}) => [x, a + (b - a) * .45, z], to: [190, 30], size: [1.5, 1.7]},
  asperitas: {text: 'An underside like a rough sea', at: () => [-.6, .7, -1], to: [170, -110], round: () => [0, .7, -1], size: [1.7, .5]},
  fluctus: {text: 'Crests that curl over like breaking waves', at: c => c.highest([-3, 3]), to: [120, -110], size: [2.2, 1.2]},
  cavum: {text: 'A hole, often made by a passing plane, where the droplets froze and fell out', at: ({style: {hole: [x, z]}, level}) => [x, level, z], to: [230, -130], size: [4.7, 1.6]},
  murus: {text: 'The wall cloud: a part of the base that hangs lower', at: ({extras: {sunk: [x, z]}}) => [x, -.2, z - 1.2], to: [200, 60], size: [4.4, 1.3]},
  cauda: {text: 'A tail of low cloud, from the rain to the wall cloud', at: ({extras: {sunk: [x, z]}}) => [x - 3.2, -.45, z - .2], to: [-120, 110], size: [5, .9]},
  pileus: {text: 'A thin, smooth cap over a rising top', at: ({extras: {cap: [x, y, z, r]}}) => [x + .45 * r, y, z - .2 * r], to: [200, -20], size: [2.4, 1]},
  velum: {text: 'A thin veil the cloud has grown through', at: ({extras: {sail: [x, y, z, r]}}) => [x - .62 * r, y, z - .2 * r], to: [-60, -110], round: ({extras: {sail: [x, y, z]}}) => [x, y, z], size: [10.4, 1.2]},
  pannus: {text: 'Ragged scraps in the damp air under the base', at: c => c.thickest([2.5, -.3, -2.5], p => p[1] < -.2 && p[2] < .5), to: [-150, -170], round: () => [5.6, -.38, -2], size: [6, 1.1]},
  flumen: {text: 'Bands of low cloud that feed the storm', at: () => [10.6, .66, -4], to: [60, 130], round: () => [9.6, .7, -3.6], size: [10.5, 1.2]}
}

// The cloud as the recipes see it, and ways to find a part that no seed puts in
// the same place twice.
function cloudOf(state) {
  const form = shapeOf(state.cloud, state.seed, state), style = resolve(state.cloud, state.species, marks(state))
  const {span, center} = style, [nx, ny, nz] = grid
  const dense = []
  for (let i = 0; i < form.data.length; i++) if (form.data[i] > 140)
    dense.push([((i % nx + .5) / nx - .5) * span[0], ((Math.floor(i / nx) % ny + .5) / ny - .5) * span[1] + center, ((Math.floor(i / nx / ny) + .5) / nz - .5) * span[2], form.data[i]])
  const least = (list, cost) => list.reduce((best, p) => { const c = cost(p); return c < best[1] ? [p, c] : best }, [null, 1e9])[0]
  return {
    ...form, style, level: center,
    thickest: (q, ok) => least(dense.filter(ok), p => 2.5 * Math.hypot(...q.map((v, i) => v - p[i])) - p[3])?.slice(0, 3) ?? q,
    highest: ([a, b]) => least(dense.filter(p => p[0] > a && p[0] < b), p => -p[1] + .02 * p[2])?.slice(0, 3).map((v, i) => i === 1 ? v - .12 : v) ?? [0, center, 0]
  }
}

// A trail in the picture of the cloud: a streak that is see-through all along,
// where a tuft is solid and the sky is empty. The one nearest the middle wins.
const small = document.createElement('canvas'), pen = small.getContext('2d', {willReadFrequently: true})
function trailIn(picture) {
  const w = small.width = 480, h = small.height = Math.round(480 * picture.height / picture.width)
  pen.clearRect(0, 0, w, h); pen.drawImage(picture, 0, 0, w, h)
  // The layer's alpha is how much of the sky shows through.
  const {data} = pen.getImageData(0, 0, w, h), cover = (x, y) => 1 - data[4 * (y * w + x) + 3] / 255
  let best = null, most = 0
  for (let y = Math.round(h * .22); y < h * .6; y++) for (let x = Math.round(w * .15); x < w * .8; x++) {
    if (cover(x, y) < .05) continue
    for (const slope of [-.3, 0, .2, .35, .5]) {
      let low = 1, high = 0, sum = 0, beside = 0
      for (let i = -12; i < 13; i += 3) {
        const up = y + Math.round(i * slope), a = (cover(x + i, up - 1) + cover(x + i, up) + cover(x + i, up + 1)) / 3
        low = Math.min(low, a); high = Math.max(high, a); sum += a / 9
        beside += (cover(x + i, up - 8) + cover(x + i, up + 8)) / 18
      }
      if (low < .035 || high > .42 || beside > .6 * sum) continue
      const score = 1 + Math.min(sum, .2) - .4 * Math.hypot(x / w - .46, (y / h - .42) * .7)
      if (score > most) { most = score; best = [x / w, y / h] }
    }
  }
  return best
}
// The point of a level that shows at a place in the view.
function under([u, v], y, pose, w, h) {
  const eye = eyeOf(pose), t = Math.tan(pose.fov * Math.PI / 360), a = (2 * u - 1) * t * w / h, b = (1 - 2 * v) * t
  const f = direction(pose.yaw, pose.pitch), [sy, cy, sp, cp] = [Math.sin(pose.yaw), Math.cos(pose.yaw), Math.sin(pose.pitch), Math.cos(pose.pitch)]
  const d = [f[0] + a * cy - b * sy * sp, f[1] + b * cp, f[2] - a * sy - b * cy * sp], k = (y - eye[1]) / d[1]
  return eye.map((e, i) => e + d[i] * k)
}

export function createPointer(root, nameOf) {
  root.innerHTML = '<i class="line"></i><i class="ring"></i><p><strong></strong><span></span></p>'
  const [line, ring, note] = root.children
  let known, spot, middle, size, drawn = 0
  // Called every frame. `at` is the cloud at rest, or null while it changes.
  // `picture` is the cloud as drawn in this frame, if it was.
  // `edges`: on a phone, the heights in the view that the words keep between.
  return (at, pose, w, h, picture, edges) => {
    const part = at && PARTS[at.state.example]
    if (!part) { root.classList.remove('on'); return }
    const {state} = at, key = [state.example, state.seed].join()
    if (known !== key) {
      // The grain of the first frames would hide a trail.
      if (part.seen && (!picture || ++drawn < 12)) { root.classList.remove('on'); return }
      drawn = 0
      known = key
      if (part.seen) {
        const found = trailIn(picture)
        spot = found && toScene(under(found, toWorld([0, part.seen, 0], at)[1], pose, w, h), at)
        middle = null
      } else {
        const cloud = cloudOf(state)
        spot = part.at(cloud); middle = part.round?.(cloud)
      }
      note.firstChild.textContent = nameOf(state.example); note.lastChild.textContent = part.text
      size = null
    }
    if (!spot) { root.classList.remove('on'); return }
    if (!size || size.w !== w) size = {w, x: note.offsetWidth / 2, y: note.offsetHeight / 2}
    const eye = eyeOf(pose), p = toWorld(edges && middle || spot, at), f = direction(pose.yaw, pose.pitch)
    const ahead = p.reduce((sum, v, i) => sum + (v - eye[i]) * f[i], 0), [x, y] = project(pose, eye, p, w, h)
    // The dock and the tools cover the edges of the view.
    const [top, foot] = edges ?? [150, h - 184]
    const on = ahead > .05 && x > 8 && x < w - 8 && y > top - 50 && y < foot + 10
    // A phone shows less of the cloud. When the part is out of view, the words stay.
    root.classList.toggle('on', on || !!edges); root.classList.toggle('loose', !on && !!edges)
    // Above the open sheet there can be no room for words. The sheet has them too.
    let mute = !!edges && foot - top < 2 * size.y + 90
    if (!on) root.classList.toggle('mute', mute)
    if (!on && edges) note.style.transform = `translate(12px, ${(foot - 28 - 2 * size.y).toFixed(1)}px)`
    if (!on) return
    const near = Math.min(1, w / 900), hold = (v, a, b) => Math.max(a, Math.min(b, v))
    // On a phone the ring goes round the whole part, on a wide screen it is a dot on it.
    const km = h / 2 / Math.tan(pose.fov * Math.PI / 360) / Math.max(.05, ahead) * at.alt.scale
    const [rx, ry] = edges ? (part.size ?? [0, 0]).map((v, i) => hold(v * km / 2, 22, i ? h * .16 : w * .46)) : [7, 7]
    let cx = hold(x + part.to[0] * near, size.x + 12, w - size.x - (edges ? 12 : 60))
    let cy = hold(y + part.to[1], top + size.y, foot - size.y)
    if (edges) {
      // The words stand clear of the ring: above or below it, or beside it on a phone held sideways.
      const clear = ry + size.y + 30, room = [y - clear >= top + size.y, y + clear <= foot - size.y], up = part.to[1] < 0 ? room[0] || !room[1] : !room[1] && room[0]
      cy = y + (up ? -clear : clear)
      if (!room[0] && !room[1]) {
        cy = hold(y, top + size.y, foot - size.y)
        const beside = [x - rx - size.x - 30, x + rx + size.x + 30], fits = v => v > size.x + 6 && v < w - size.x - 6
        cx = (x > w / 2 ? beside : [beside[1], beside[0]]).find(fits) ?? cx
        mute ||= !beside.includes(cx)
      }
    }
    root.classList.toggle('mute', mute)
    // The line runs from the ring to the edge of the words.
    const dx = cx - x, dy = cy - y, far = Math.hypot(dx, dy)
    const edge = Math.max(0, far * (1 - Math.min(size.x / Math.max(1, Math.abs(dx)), size.y / Math.max(1, Math.abs(dy)))))
    const angle = Math.atan2(dy, dx), rim = 1 / Math.hypot(Math.cos(angle) / rx, Math.sin(angle) / ry)
    if (edges) { ring.style.width = `${(2 * rx).toFixed(1)}px`; ring.style.height = `${(2 * ry).toFixed(1)}px`; ring.style.margin = `${(-ry).toFixed(1)}px ${(-rx).toFixed(1)}px` } else ring.removeAttribute('style')
    ring.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
    root.classList.toggle('round', !!edges)
    note.style.transform = `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px) translate(-50%, -50%)`
    line.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${angle}rad) translateX(${rim.toFixed(1)}px)`
    line.style.width = `${Math.max(0, edge - rim).toFixed(1)}px`
  }
}
