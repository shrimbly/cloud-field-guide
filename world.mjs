// One world in real kilometres. Every cloud has a place in it, and the camera
// moves through it, so sizes on screen can be compared at any moment.
import {clouds, direction, lighting, marks, resolve} from './vendor/engine/index.mjs'
import {grid} from './vendor/engine/forms.mjs'
import {shapeOf} from './vendor/engine/shapes.mjs'
import {small} from './screen.mjs'

// A pose looks at a point from a distance. Poses blend; cameras do not.
export function eyeOf(p) {
  const f = direction(p.yaw, p.pitch)
  return p.target.map((x, i) => x - p.distance * f[i])
}
const lerp = (a, b, k) => a + (b - a) * k
export function blend(a, b, k) {
  const turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw))
  return {
    target: a.target.map((x, i) => lerp(x, b.target[i], k)),
    // Equal steps in ratio, so growing and shrinking feel steady.
    distance: a.distance * (b.distance / a.distance) ** k,
    yaw: a.yaw + turn * k, pitch: lerp(a.pitch, b.pitch, k), fov: lerp(a.fov, b.fov, k)
  }
}
// Along a straight line, for passing under or over the edge of a layer.
export function glide(a, b, k) {
  const p = blend(a, b, k), f = direction(p.yaw, p.pitch), from = eyeOf(a), to = eyeOf(b)
  const r = Math.max(.02, Math.min(50, b.distance / a.distance)), s = Math.abs(r - 1) < .01 ? k : (1 - r ** k) / (1 - r)
  return {...p, target: from.map((v, i) => lerp(v, to[i], s) + f[i] * p.distance)}
}
// From one view to another with an eye on one thing. Blending two poses can lose
// it: the distance shrinks by ratio while the target moves by length, so closing in
// from afar the camera is near before it has arrived. Here `at`, a world point, goes
// straight from its place on screen in one view to its place in the other, while the
// distance to it changes by equal ratios.
export function track(a, b, at, k) {
  const place = p => {
    const eye = eyeOf(p), d = at.map((v, i) => v - eye[i]), half = Math.tan(p.fov * Math.PI / 360)
    const ahead = Math.max(.02, d[0] * Math.sin(p.yaw) + d[2] * Math.cos(p.yaw)), aside = d[0] * Math.cos(p.yaw) - d[2] * Math.sin(p.yaw)
    return {ahead, y: eye[1], over: Math.tan(Math.atan2(d[1], ahead) - p.pitch) / half, across: aside / (ahead * Math.cos(p.pitch) + d[1] * Math.sin(p.pitch)) / half}
  }
  const from = place(a), to = place(b), p = blend(a, b, k), half = Math.tan(p.fov * Math.PI / 360)
  const r = to.ahead / from.ahead, ahead = from.ahead * r ** k
  // The height follows the distance, so the eye never dips below either end.
  const rise = at[1] - lerp(from.y, to.y, Math.abs(r - 1) < .01 ? k : (r ** k - 1) / (r - 1))
  const pitch = Math.atan2(rise, ahead) - Math.atan(lerp(from.over, to.over, k) * half)
  const aside = lerp(from.across, to.across, k) * half * (ahead * Math.cos(pitch) + rise * Math.sin(pitch))
  const eye = [at[0] - ahead * Math.sin(p.yaw) - aside * Math.cos(p.yaw), at[1] - rise, at[2] - ahead * Math.cos(p.yaw) + aside * Math.sin(p.yaw)]
  return {...p, pitch, target: direction(p.yaw, pitch).map((f, i) => eye[i] + f * p.distance)}
}
export const toWorld = (p, {x, z, alt: a}) => [x + p[0] * a.scale, a.base + (p[1] - a.y0) * a.scale, z + p[2] * a.scale]
export const toScene = (p, {x, z, alt: a}) => [(p[0] - x) / a.scale, (p[1] - a.base) / a.scale + a.y0, (p[2] - z) / a.scale]
// Where a world point lands on screen, in pixels.
export function project(pose, eye, p, w, h) {
  const d = p.map((v, i) => v - eye[i]), f = direction(pose.yaw, pose.pitch)
  const right = [Math.cos(pose.yaw), 0, -Math.sin(pose.yaw)]
  const up = [-Math.sin(pose.yaw) * Math.sin(pose.pitch), Math.cos(pose.pitch), -Math.cos(pose.yaw) * Math.sin(pose.pitch)]
  const dot = v => v[0] * d[0] + v[1] * d[1] + v[2] * d[2]
  const s = h / 2 / Math.tan(pose.fov * Math.PI / 360) / Math.max(.01, dot(f))
  return [w / 2 + dot(right) * s, h / 2 - dot(up) * s]
}

export const isLayer = s => [5, 7, 8, 9, 11, 12].includes(resolve(s.cloud, s.species, marks(s)).kind)
// The skin of a cloud with sides: the top and bottom of every column of it, in
// scene km.
const outlines = new Map()
export function outline({cloud, seed, species, varieties = [], features}) {
  const key = [cloud, seed, species, varieties, features].join('|')
  if (outlines.has(key)) return outlines.get(key)
  const {data} = shapeOf(cloud, seed, {species, varieties, features}), [nx, ny, nz] = grid, out = []
  const {span, center} = resolve(cloud, species, [...varieties, ...features ?? []]), at = (i, n, a) => ((i + .5) / n - .5) * span[a]
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    let low = -1, high = -1
    for (let y = 0; y < ny; y++) if (data[(z * ny + y) * nx + x] > 110) { if (low < 0) low = y; high = y }
    if (low >= 0) for (const y of [low, high]) out.push([at(x, nx, 0), at(y, ny, 1) + center, at(z, nz, 2)])
  }
  if (outlines.size > 5) outlines.delete(outlines.keys().next().value)
  outlines.set(key, out)
  return out
}
// A feature can bring a view of its own, close up on the part it is about. A
// pileus sits on the very top of its cloud, so that one is shown whole.
const closeUp = s => marks(s).some(v => { if (v === 'pileus') return false; const f = clouds[s.cloud].variants?.forms?.[`${s.species ?? ''}+${v}`]; return f && ['focus', 'distance', 'gaze'].some(k => k in f) })
// Views the app gives an example of its own. `tall` is for a screen that is taller than
// wide, where the engine would stand far back to fit the whole cloud in: it goes up to the
// part instead, so that `across` km of the scene fill the width, with `focus` in the middle.
const VIEWS = {
  incus: {tall: {focus: [-3.1, 8.2, 0], across: 21, gaze: .16}},
  mamma: {tall: {focus: [-4.9, 7.3, -1], across: 10.5, gaze: .3}},
  arcus: {wide: {focus: [1.4, 2.3, 0], distance: 16, pitch: .09, gaze: .09}, tall: {focus: [-.8, 1.5, -4], across: 11.5, gaze: .06}},
  praecipitatio: {wide: {focus: [2.6, 2, 0], distance: 17, pitch: .08, gaze: .08}, tall: {focus: [2.4, .6, 0], across: 13, gaze: .05}},
  pannus: {tall: {focus: [4.8, .1, -2], across: 8.5, gaze: .05}},
  murus: {tall: {focus: [6.2, .1, -1.2], across: 8.5, gaze: .06}},
  cauda: {tall: {focus: [4.4, -.1, -1], across: 9.5, gaze: .05}},
  tuba: {tall: {focus: [6, .1, -2], across: 6.5, gaze: .06}},
  flumen: {wide: {focus: [8.4, 2.2, -1], distance: 18, pitch: .135, gaze: .1}, tall: {focus: [9.4, 1.2, -3], across: 14, gaze: .07}},
  pileus: {tall: {focus: [.4, 7.2, 0], across: 7, gaze: .2}},
  fluctus: {tall: {focus: [1.1, 1.3, 0], across: 6.8, gaze: .05}},
  asperitas: {tall: {gaze: .3}}
}
// Two examples that are the same cloud differ in their pictures by this.
export const ownView = s => VIEWS[s.example]?.wide
// How a cloud is looked at: as the engine has it, or as its example asks.
export const lookOf = (s, aspect) => ({...resolve(s.cloud, s.species, marks(s)), ...VIEWS[s.example]?.[aspect < 1 ? 'tall' : 'wide']})
const WIDER = 1.35  // how much more a layer shows of itself above the open sheet
const SIDE = .04   // room at each side of a tall screen, of its width
// The controls cover the lower part of the sky, so a cloud is centred in what they
// leave free. `area` is the free part, from 0 at the top of the picture to 1.
// `pose(far, tilt)` is the view from `far` times the usual distance, turned up by
// `tilt`. Turning moves the cloud and its horizon together and the eye not at all.
// On a tall screen it has to fit from side to side as well: `aspect` is width to height.
// `tight` is the part above the open sheet of a phone, when the view is for that.
export function fit(at, pose, area, aspect = 1, tight) {
  let [top, bottom] = tight ?? area
  const s = at.state, still = {far: 1, tilt: 0}
  // A roll crosses the whole view, higher at its near end.
  if (isRoll(s) && !tight) return {far: 1, tilt: .045}
  const first = pose(1, 0), half = Math.tan(first.fov * Math.PI / 360), angle = y => Math.atan((1 - 2 * y) * half)
  // What is in the middle of the whole sky goes to the middle of the part that is left.
  const middle = ([a, b]) => (a + b) / 2, moved = tight && angle(middle(area)) - angle(middle(tight))
  if (isRoll(s)) return {far: 1, tilt: .045 + moved}
  // The part an example is about goes to the middle of what the controls leave free.
  if (lookOf(s, aspect).across) return {far: 1, tilt: -angle(middle(tight ?? area))}
  if (isLayer(s)) {
    // Overhead, the horizon belongs in the picture. Looking down, or up at a halo
    // or a hole, it does not.
    const {gaze, hole} = resolve(s.cloud, s.species, marks(s))
    if (tight && first.pitch > 0) {
      // A wider lens, so that the low strip above the sheet still holds a stretch of the
      // layer, from the horizon up. A halo has the sun in the middle instead.
      const lens = pose(1, 0, 0, WIDER), half = Math.tan(lens.fov * Math.PI / 360), angle = y => Math.atan((1 - 2 * y) * half)
      if (clouds[s.cloud].sunward) return {far: 1, tilt: lighting[s.lighting].elevation * Math.PI / 180 - angle(middle(tight)) - first.pitch, wide: WIDER}
      if (gaze !== undefined && hole) return {far: 1, tilt: angle(middle(area)) - angle(middle(tight)), wide: WIDER}
      // Thin ice pales in the haze low in the sky, so there the horizon is let go.
      return {far: 1, tilt: -angle(bottom + (at.alt.base > 5 ? .14 : -.04)) - first.pitch, wide: at.alt.base > 5 ? 1 : WIDER}
    }
    if (first.pitch <= 0 || gaze !== undefined || clouds[s.cloud].sunward) return still
    // Close under stratocumulus a tall screen would be filled by the one cloud overhead,
    // so there it looks further out along the layer.
    const land = s.cloud === 'stratocumulus' && aspect < 1 ? .17 : .05
    return {far: 1, tilt: Math.min(0, -angle(bottom - land) - first.pitch)}
  }
  const skin = outline(s).map(p => toWorld(p, at))
  const reach = p => { const eye = eyeOf(p); let a = 9, b = -9; for (const q of skin) { const y = project(p, eye, q, 1, 1)[1]; if (y < a) a = y; if (y > b) b = y } return [a, b] }
  // Air above it, and a little less below: a cloud that fills the sky to its top edge,
  // or hangs in the upper half of it, looks too high.
  const sky = bottom - top
  top += .13 * sky; bottom -= .03 * sky
  // Room for the cap and its label.
  if (marks(s).includes('pileus')) top += .07
  const [a, b] = reach(first)
  if ((closeUp(s) || VIEWS[s.example]?.wide && aspect >= 1) && (a < 0 || b > 1)) return tight ? {far: 1, tilt: moved} : still
  let far = 1, tilt = 0, turn = 0
  // From side to side, only where it is thick enough to stand out: not the thin rim of
  // an anvil. The skin holds the bottom and the top of each column in turn.
  const tall = (Math.max(...skin.map(q => q[1])) - Math.min(...skin.map(q => q[1]))) * .06, solid = skin.filter((q, i) => Math.abs(q[1] - skin[i ^ 1][1]) > tall)
  const wide = p => { const eye = eyeOf(p); let a = 9, b = -9; for (const q of solid) { const x = project(p, eye, q, aspect, 1)[0] / aspect; if (x < a) a = x; if (x > b) b = x } return [a, b] }
  const [l, r] = aspect < 1 ? wide(first) : [.5, .5], spills = l < SIDE || r > 1 - SIDE
  for (let i = 0; i < 8; i++) {
    if (spills) {
      const [l, r] = wide(pose(far, tilt, turn)), x = v => Math.atan((2 * v - 1) * half * aspect)
      far = Math.max(1, far * (r - l) / (1 - 2 * SIDE))
      turn += (x(l) + x(r)) / 2
    }
    const [a, b] = reach(pose(far, tilt, turn))
    if (!spills || b - a > bottom - top) far = Math.max(1, far * (b - a) / (bottom - top))
    tilt += (angle(a) + angle(b) - angle(top) - angle(bottom)) / 2
  }
  return {far, tilt, turn}
}
// A volutus is over a hundred km long and runs across the view.
// A layer that is seen from above. None on offer is: stratocumulus is met from below.
export const fromAbove = s => resolve(s.cloud, s.species, marks(s)).pitch < 0 && s.cloud !== 'stratocumulus'
export const isRoll = s => s.species === 'volutus'
// From one end to the other, km, where it is thick enough to see.
export function rollLength({cloud, seed, species, varieties = [], features}, alt) {
  const {data, extras} = shapeOf(cloud, seed, {species, varieties, features}), [nx] = grid
  let from = nx, to = 0
  for (let i = 0; i < data.length; i++) if (data[i] > 127) { const x = i % nx; if (x < from) from = x; if (x > to) to = x }
  return (to - from + 1) / nx * resolve(cloud, species, [...varieties, ...features ?? []]).span[0] * Math.hypot(1, extras.course[0]) * alt.scale
}
// How far off the side of a roll is, km.
export function besideRoll({state: s, x, z, alt}, eye) {
  const [slope, swing, wave, phase] = shapeOf(s.cloud, s.seed, s).extras.course, u = (eye[0] - x) / alt.scale
  return (Math.abs((eye[2] - z) / alt.scale - slope * u - swing * Math.sin(wave * u + phase)) - 1.5) * alt.scale
}
// The heights a layer fills in the engine's own units, with room for its slow
// swell and its frayed skin. The empty air beyond is never searched.
export const slabOf = (state, alt) => {
  const {kind, span} = resolve(state.cloud, state.species, marks(state)), room = .22 + (kind === 8 ? .08 : .34 * Math.min(1, span[0] / 21))
  return [alt.y0 - room - (kind === 11 || kind === 12 ? .7 : 0) - (state.features.includes('mamma') || state.features.includes('asperitas') ? 1.4 * span[0] / 21 : state.features.includes('pannus') ? .35 : 0), alt.y0 + (alt.top - alt.base) / alt.scale + room + (kind === 7 ? .5 : kind === 11 || kind === 12 ? .5 + (state.varieties.includes('duplicatus') ? .9 : 0) : 0)]
}
// Of a roll, the part that has to fit in the view.
const widthOf = ({state: s, alt}) => isRoll(s) ? 9 * alt.scale : resolve(s.cloud, s.species, marks(s)).span[0] * alt.scale *
  (s.cloud === 'cumulonimbus' && s.species === 'capillatus' ? .95 : .72)
const FOV = 42, TAN = 2 * Math.tan(FOV * Math.PI / 360)
const posed = (eye, pitch, distance) => ({target: direction(0, pitch).map((f, i) => eye[i] + f * distance), distance, yaw: 0, pitch, fov: FOV})
// The skin of a cloud in the world. Of a roll, only the stretch that has to fit.
const skinOf = at => {
  if (!isRoll(at.state)) return outline(at.state).map(p => toWorld(p, at))
  const w = widthOf(at) / 2
  return [-w, w].flatMap(x => [at.alt.base, at.alt.top].map(y => [at.x + x, y, at.z]))
}
// Moves a view until `points` stand between `top` and `bottom` of the picture: it
// turns up or down, and backs away along the ground if they are too tall for that.
// `centred` puts them in the middle, otherwise it turns no more than it must.
const angleAt = y => Math.atan((1 - 2 * y) * TAN / 2)
function settle(pose, points, [top, bottom], centred) {
  for (let i = 0; i < 6; i++) {
    const eye = eyeOf(pose)
    let a = 9, b = -9
    for (const q of points) { const y = project(pose, eye, q, 1, 1)[1]; if (y < a) a = y; if (y > b) b = y }
    const tight = (b - a) / (bottom - top), back = tight > 1 ? pose.distance * (tight - 1) : 0
    const down = angleAt(a) - angleAt(top), up = angleAt(b) - angleAt(bottom)
    const turn = centred || back ? (down + up) / 2 : down > 0 ? down : Math.min(0, up)
    if (!back && Math.abs(turn) < 1e-4) break
    pose = posed([eye[0], eye[1], eye[2] - back], pose.pitch + turn, pose.distance + back)
  }
  return pose
}
// Where the name of a cloud with sides belongs: at its highest point on screen.
function peak(skin, pose) {
  const eye = eyeOf(pose)
  let best = null, high = Infinity
  for (const q of skin) { const y = project(pose, eye, q, 1, 1)[1]; if (y < high) { high = y; best = q } }
  return best
}
const NAME = .1    // room for a name above a cloud, of the height of the picture
const INSIDE = 3   // how far past its edge a layer is entered, km

// How far apart two clouds with sides stand to be compared: side by side at every
// height that both reach, with a small gap. A low cloud can stand under an anvil.
function beside(a, b, side) {
  const reach = (skin, way) => { const m = new Map(); for (const [x, y] of skin) { const k = Math.round(y * 2); m.set(k, Math.max(m.get(k) ?? -Infinity, x * way)) } return m }
  const p = reach(a, side), q = reach(b, -side)
  let far = -Infinity
  for (const [k, v] of p) for (const j of [k - 1, k, k + 1]) if (q.has(j)) far = Math.max(far, v + q.get(j))
  // With no height in common, the higher one stands partly above the lower one.
  return far > -Infinity ? far : (Math.max(...p.values()) + Math.max(...q.values())) / 2
}

// Plan the view that holds both clouds, and where the new one stands. `now` is the
// view of the old cloud and `restAt(to)` that of the new one. Of two clouds with
// sides, the new one stands close to one `side`. Neither moves: one
// fades in as the camera backs away, and the other fades out as it closes in. A layer runs to the horizon
// from a ragged edge level with the other cloud, so it reads as a level in the sky
// rather than an object. `area` is the part of the picture the controls leave free.
export function overview(from, to, now, restAt, aspect, area, side, tight) {
  const layers = [from, to].map(c => isLayer(c.state)), goal = restAt({...to, x: 0, z: 0}), rest = eyeOf(goal), eye = eyeOf(now), yaw = now.yaw
  const [top0, bottom] = area, named = [top0 + NAME, bottom - .02]
  // The new cloud stands beside the old one, wherever that is. Only when the old one is
  // far from the middle of the map does the new one go on the side towards the middle.
  const astray = Math.abs(from.x) > 12, inward = -Math.sign(from.x)
  if (!layers[0] && !layers[1]) {
    if (astray) side = inward
    const a = widthOf(from), b = widthOf(to), rolls = [from, to].map(c => isRoll(c.state))
    // A roll passes behind the other cloud, or beyond the roll that was there.
    let gap = (rolls[0] ? b : a) * .5 + 4
    // Every roll left behind is a step back, so far back the next one stands further on.
    if (rolls[1] && !rolls[0]) gap = Math.max(gap, Math.min(20, -12 - from.z))
    // Beyond z = 8 stand the Tararuas, which reach higher than the base of a roll.
    const z = from.z + (rolls[0] ? -gap : rolls[1] ? Math.min(gap, Math.max(8, 8 - from.z)) : 0)
    const skins = [skinOf(from), skinOf({...to, x: from.x, z})]
    const centred = skins.map(k => k.map(q => [q[0] - from.x, q[1]]))
    const apart = rolls[0] || rolls[1] ? (a + b) * .54 : beside(...centred, side) + .1 + .06 * Math.min(a, b)
    const x = from.x + side * apart
    for (const q of skins[1]) q[0] += side * apart
    const all = skins.flat(), T = TAN / 2 * aspect * .9
    let near = Infinity, l = -Infinity, r = -Infinity, high = 0
    for (const q of all) { near = Math.min(near, q[2]); high = Math.max(high, q[1]) }
    for (const q of all) { l = Math.max(l, -q[0] / T - q[2] + near); r = Math.max(r, q[0] / T - q[2] + near) }
    const distance = (l + r) / 2, foot = [from.x, 0, near]
    const pose = settle(posed([T * (r - l) / 2, Math.min(.5, high * .1), near - distance], .1, distance), [...all, foot], named, true)
    return {x, z, pose, tags: [rolls[0] ? [from.x, from.alt.top, from.z] : peak(skins[0], pose), rolls[1] ? [x, to.alt.top, z] : peak(skins[1], pose)]}
  }
  if (layers[0] && layers[1]) {
    const edge = eye[2] - INSIDE, x = eye[0], [low, high] = from.alt.base < to.alt.base ? [from, to] : [to, from]
    const gap = high.alt.base - low.alt.top, place = {x: x - rest[0], z: edge + INSIDE - rest[2], edge, plane: edge + 3}
    if (gap > .8) {
      // One above the other: look between them.
      const y = (low.alt.top + high.alt.base) / 2
      // Above the open sheet there is less height for the pair: from farther back.
      let distance = clamp(gap * 3, 8, 20), tilt = 0
      if (tight) {
        const up = angleAt(top0 + .05) - angleAt(bottom - .03)
        distance = Math.max(distance, (high.alt.top - low.alt.base) / 2 / Math.tan(up / 2)); tilt = -(angleAt(top0 + .05) + angleAt(bottom - .03)) / 2
      }
      const tag = c => [x + (c === from ? -1 : 1) * distance * TAN * aspect * .22, c.alt.top, edge + 1]
      return {...place, pose: posed([x, y, edge - distance], tilt, distance), tags: [tag(from), tag(to)]}
    }
    // At the same level: side by side, with a front between them.
    const down = [from, to].some(c => fromAbove(c.state))
    const distance = 9, y = down ? high.alt.top + 2 : Math.max(.3, low.alt.base - 2.4), top = Math.max(from.alt.top, to.alt.top)
    const side = distance * TAN * aspect * .29
    // Above the open sheet, the horizon stands at the foot of what is left.
    const tilt = tight ? -angleAt(bottom - .04) : down ? -.1 : .12
    return {...place, front: x, pose: posed([x, y, edge - distance], tilt, distance), tags: [[x - side, top, edge + 1], [x + side, top, edge + 1]]}
  }
  const [solid, layer] = layers[0] ? [to, from] : [from, to], a = widthOf(solid), {base, top} = layer.alt
  side = astray ? inward * (layers[0] ? -1 : 1) : yaw < -.3 ? -1 : 1
  // Far enough aside that the cloud leaves the view as the layer is entered.
  const aside = side * (a * .5 + a * .45 * .55 * aspect)
  let distance = a * 1.12 / TAN / aspect + a * .3, y
  if (base > 3 && solid.alt.base > base - .3) y = base * .5     // up at both, the layer behind and lower
  else if (solid.alt.top > base || top < solid.alt.base) {
    // Down on a floor of cloud. A phone looks along under it instead, and so does any
    // screen for stratocumulus: no climb over the layer, and no dive through it.
    y = (small.matches || layer.state.cloud === 'stratocumulus') && !fromAbove(layer.state) ? clamp(base * .5, .3, 2) : top + distance * .15
  }
  else { distance = Math.max(distance, base * 1.7); y = Math.min(base * .3, solid.alt.base + .3) }   // up at a ceiling
  // The edge shows a little inside its line, level with the cloud's near side.
  const face = a * .13, start = face + 3
  const at = layers[0] ? {x: eye[0] - aside, z: eye[2] - INSIDE + start} : {x: from.x, z: from.z}, edge = at.z - start
  const floor = y > top, high = Math.atan((Math.max(solid.alt.top, floor ? y : top) - y) / distance), low = Math.atan(-y / distance)
  const middle = at.x + side * a * .14, skin = skinOf({...solid, ...at})
  const pose = settle(posed([middle, y, at.z - distance], (high + low) / 2 + .03, distance), skin, named)
  const tags = [isRoll(solid.state) ? [at.x, solid.alt.top, at.z] : peak(skin, pose), [middle + side * pose.distance * TAN * aspect * .27, top, at.z - face]]
  return {...(layers[0] ? at : {x: at.x + aside - rest[0], z: edge + INSIDE - rest[2]}), edge, plane: at.z - face, pose, tags: layers[0] ? tags.reverse() : tags}
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
