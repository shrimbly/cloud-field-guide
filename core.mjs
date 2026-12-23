// Everything behind the interface: the scene and its URL, the camera, the
// journeys between clouds, the renders and their thumbnails. The controls reach
// it only through `api`.
import {clouds, lighting, scene, frame, classification, resolve, varietiesFor, given, homes, marks, clash, genera, exclusive as EXCLUSIVE,
  species as SPECIES, varieties as VARIETIES, features as FEATURES} from './vendor/engine/index.mjs'
import {altitudeOf, lit, scaleOf, skyAt} from './altitude.mjs'
import {shapeReady} from './vendor/engine/shapes.mjs'
import {createLayer, createStage} from './stage.mjs'
import {blend, eyeOf, fit, glide, isLayer, isRoll, overview, project, slabOf, toScene, toWorld, track} from './world.mjs'
import {createMeter, createRuler, createScaleBar, createTags} from './meter.mjs'
import {loadLand, placeOf} from './ground.mjs'
import {createPointer} from './pointer.mjs'
import {cover, small} from './screen.mjs'
import {showPicture, workOnPictures} from './thumbs.mjs'
export {clouds, lighting, genera, SPECIES, VARIETIES, FEATURES, varietiesFor, altitudeOf}

// Atlas levels (étages), in the Atlas's own order.
export const LEVELS = [
  ['High', ['cirrus', 'cirrocumulus', 'cirrostratus']],
  ['Middle', ['altocumulus', 'altostratus', 'nimbostratus']],
  ['Low', ['stratocumulus', 'stratus', 'cumulus', 'cumulonimbus']]
]
// Families that are scenes of a genus rather than the genus itself. The engine's
// 'sea' is not offered: it was stratocumulus stratiformis over again, from above.
export const scenesOf = g => Object.keys(clouds).filter(id => id !== g && id !== 'sea' && clouds[id].taxon?.genus === g)
export const genusOf = id => clouds[id].taxon.genus
export {EXCLUSIVE}
// Supplementary features and accessory clouds belong to a cloud, so each has one
// example: the cloud that shows it best, with whatever else that cloud usually has.
export const EXAMPLES = Object.fromEntries(Object.keys(FEATURES).sort((a, b) => !!FEATURES[a].accessory - !!FEATURES[b].accessory).map(id => {
  const [cloud, species, company = given(cloud, species)] = homes[id]
  return [id, {cloud, species: species ?? undefined, varieties: [], features: [...company.filter(f => f !== id && !clash(f, id)), id], example: id}]
}))
const build = s => ({...scene(s), example: s.example})
const $ = s => document.querySelector(s)
const sky = $('#sky'), status = $('#status')

// ---- State -----------------------------------------------------------------
const q = new URLSearchParams(location.search)
// Mamma were once a scene of their own. Old links open the example.
if (q.get('cloud') === 'mammatus') { q.delete('cloud'); q.set('feature', 'mamma') }
// The sea of clouds was a scene too. Old links open the cloud it was made of.
if (q.get('cloud') === 'sea') q.set('cloud', 'stratocumulus')
let state = build({
  cloud: q.get('cloud') ?? 'cumulus', lighting: q.get('lighting') ?? 'alpine', seed: +(q.get('seed') ?? 18),
  species: q.get('species') || undefined, varieties: (q.get('variety') || '').split(',').filter(Boolean),
  ...EXAMPLES[q.get('feature')]
})
// 'High altitude' reads as a place next to an altitude bar. It is a bright, clear day.
export const lightName = id => id === 'alpine' ? 'Clear day' : lighting[id].name
let paused = matchMedia('(prefers-reduced-motion: reduce)').matches
let yaw = 0, pitch = 0, zoom = 1, base

function set(next, {keepCamera = false} = {}) {
  const before = state
  const lightChanged = next.lighting && next.lighting !== state.lighting
  const merged = {...state, ...next}
  if (lightChanged) { delete merged.bearing; delete merged.elevation }
  // Choosing a cloud leaves the examples, and it has the features it usually has.
  if ('cloud' in next && !next.example) { delete merged.features; delete merged.example }
  state = build(merged)
  if ((resized(before, state) || reframed(before, state)) && !keepCamera) resetCamera()
  const p = {...state.example ? {feature: state.example} : {cloud: state.cloud}, lighting: state.lighting, seed: state.seed}
  if (!state.example && state.species && state.species !== clouds[state.cloud].taxon.species) p.species = state.species
  if (state.varieties.length) p.variety = state.varieties.join(',')
  try { history.replaceState(history.state, '', '?' + new URLSearchParams(p)) } catch {}
  emit()
}
function sunOf(id) { const {bearing, elevation} = lighting[id]; return {bearing, elevation} }
const aspect = () => (sky.clientWidth || innerWidth) / (sky.clientHeight || innerHeight)
// Storms are met from near the ground, where their height is felt.
const LOOK_UP = new Set(['cumulonimbus', 'supercell'])
// Layers overhead are met with the horizon in view, so their height shows.
const restPitch = () => resolve(state.cloud, state.species, marks(state)).gaze ?? (LOOK_UP.has(state.cloud) ? .18 : isLayer(state) && base.pitch > .28 ? (clouds[state.cloud].sunward ? .47 : .42) : base.pitch)
function resetCamera() { base = frame(state.cloud, aspect(), state.species, state.bearing ?? lighting[state.lighting].bearing, marks(state)); if (isLayer(state) && base.pitch > .28) base.fov = Math.max(62, base.fov)
  // The app opens on a fair-weather cumulus, met from low over the plain and farther
  // off than others, so that Rangitumau stands up on the horizon below it.
  // On a tall screen the lens is wider instead of the eye farther back, or nearer
  // hills would hide it.
  if (overHill()) {
    const {focus, distance} = resolve(state.cloud, state.species), far = distance * OPEN.far / Math.hypot(...base.position.map((v, i) => v - focus[i]))
    base = {...base, pitch: OPEN.pitch, position: focus.map((v, i) => v + (base.position[i] - v) * far),
      fov: 2 / rad * Math.atan(Math.tan(OPEN.fov * rad / 2) * Math.max(1, .95 / aspect()))}
  }
  yaw = base.yaw; pitch = restPitch(); zoom = 1 }
const rad = Math.PI / 180, OPEN = {far: 1.6, pitch: .19, fov: 33, sky: .8}, overHill = () => state.cloud === 'cumulus' && state.species === 'humilis' && !marks(state).length
let stage, layers, t = 0, last, meter, ruler, scaleBar, tags, pointer

// ---- The journey between clouds ------------------------------------------------
// Both clouds stand in one world at their real size. The camera backs away
// until it holds the pair, over the ground they share, waits a moment, and
// closes in on the new one. Only the camera moves. Clouds never do: one that is
// not in view yet, or no longer, fades in or out where it stands.
// Changes that keep the size only dissolve.
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const same = (a, b) => ['cloud', 'species', 'seed', 'lighting'].every(k => a[k] === b[k]) && marks(a).join() === marks(b).join()
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const ramp = (v, a, b) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k) }
const ease = k => k * k * k * (k * (6 * k - 15) + 10)
const TOWERS = ['cumulus', 'cumulonimbus']
let here = {state, x: 0, z: 0, alt: altitudeOf(state)}   // the cloud on show and its place
let trip = null, bar
// How long frames take, ms: the middle one of the last few, so that a single stall
// does not count. In motion the clouds are drawn with fewer pixels, and with fewer
// still on a machine that does not keep up.
const beats = [], SHARP = .72, SOFT = .4
let sharpness = SHARP
const beat = () => beats.length ? [...beats].sort((a, b) => a - b)[beats.length >> 1] : 16

// The part of the picture that the controls leave free, from 0 at its top to 1.
let area = [0, 1], edges
function measureArea() {
  // Not where the picture is now, but where it is with the sheet of a phone at rest.
  const box = name => [...document.querySelectorAll(name)].map(e => e.getBoundingClientRect()).find(r => r.height)
  const top = sky.parentNode.offsetTop, height = sky.clientHeight, row = box('.dk-bar, .sh-rest')
  // On a phone, words on the sky keep between the tools and the scale bar.
  const tools = box('.sh-more')
  edges = tools?.height && row?.height ? [tools.bottom + 8 - top, row.top - 36 - top] : undefined
  area = [(Math.max(0, -top) + 24) / height, ((row?.height ? row.top : innerHeight) - 16 - top) / height]
}
// The orbit camera of a cloud at rest, in world kilometres. Looking up, the eye
// comes down round the cloud, slower and slower, and near the ground it only turns:
// it never slides along the ground. Under a layer it turns on the spot from the start.
const FLOOR = .07               // the lowest the eye gets, km
function orbitPose(at, {far, tilt, turn = 0}, yaw, pitch, zoom) {
  const {focus, hole} = resolve(at.state.cloud, at.state.species, marks(at.state)), target = toWorld(focus, at)
  let distance = Math.hypot(...base.position.map((v, i) => v - focus[i])) * far * zoom * at.alt.scale
  const first = restPitch(), under = isLayer(at.state) && first > 0
  // A hole in a layer is a thing to look at. From far off it would be a mere slit.
  const aimed = !under || hole
  if (under && hole) distance = Math.min(distance, 1.5 * zoom * target[1] / Math.sin(first))
  // How steeply the eye can look up at the cloud from a height. At rest it stands
  // well clear of the ground, though never close to the base of a layer. Under
  // nimbostratus it stays low, or sunlit hills far away show below the dark.
  const from = height => Math.asin(clamp((target[1] - height) / distance, -1, 1))
  const start = Math.min(first, from(at.state.cloud === 'nimbostratus' ? FLOOR : under ? clamp(.3 * at.alt.base, FLOOR, .3) : clamp(.02 * distance, .3, 2.5))), room = under ? 0 : Math.max(0, from(FLOOR) - start), more = pitch - first
  const orbit = more <= 0 ? Math.max(-1.4, start + more) : room > 0 ? start + room * (1 - Math.exp(-more / room)) : start
  const eye = eyeOf({target, distance, yaw, pitch: orbit}), pose = {distance, yaw: yaw + turn, pitch: pitch + tilt + (aimed ? start - first : 0), fov: base.fov}
  return {...pose, target: eye.map((v, i) => 2 * v - eyeOf({...pose, target: eye})[i])}
}
// Fitting reads the whole shape, so it is done once for each view.
let fitted = {}
function restPose(at) {
  const key = [at.state.cloud, at.state.species, at.state.seed, marks(at.state), base.position, base.fov, area, aspect() < 1 && aspect()].join('|')
  if (fitted.key !== key) fitted = {key, ...fit(at, (far, tilt, turn) => orbitPose(at, {far, tilt, turn}, base.yaw, restPitch(), 1), overHill() ? [area[0], area[0] + (area[1] - area[0]) * OPEN.sky] : area, aspect())}
  return orbitPose(at, fitted, yaw, pitch, zoom)
}
const SETTLED = 48              // frames until the grain has averaged out
let shown = '', alike = 0
let resting                     // the last pose drawn with nothing in motion
// The order of the clouds in the dock and in the menus above it. What lies further
// along comes in from the right, so going back is going back the way you came.
const dock = LEVELS.flatMap(([, ids]) => ids), pick = (list, id) => Math.max(0, list.indexOf(id)) / 100
const order = s => s.example ? dock.length + pick(Object.keys(EXAMPLES), s.example)
  : dock.indexOf(genusOf(s.cloud)) + (genusOf(s.cloud) === s.cloud ? pick(clouds[s.cloud].variants?.species ?? [], s.species) : .5)
function depart(now) {
  const from = {...here}, to = {state, x: here.x, z: here.z, alt: altitudeOf(state)}
  const g = genusOf(from.state.cloud), h = genusOf(state.cloud)
  const changed = resized(from.state, state)
  const far = !calm.matches && changed && (g !== h || TOWERS.includes(g) || isLayer(from.state) !== isLayer(state))
  trip = {from, to, far, start: null, pose: resting, bar}
  sharpness = clamp(SHARP * Math.sqrt(36 / beat()), SOFT, SHARP)
  if (far) {
    const w = overview(from, to, resting, restPose, aspect(), area, order(state) < order(from.state) ? -1 : 1)
    Object.assign(to, {x: w.x, z: w.z})
    Object.assign(trip, {wide: w.pose, tags: w.tags, edge: w.edge, plane: w.plane, front: w.front})
    const time = (a, b) => clamp(1300 + 420 * Math.abs(Math.log(b / a)), 1600, 2400)
    trip.out = time(trip.pose.distance, w.pose.distance)
    // From one example to the next, the point is the feature, not the size.
    trip.hold = from.state.example && state.example ? 350 : 1300
    trip.back = time(w.pose.distance, restPose(to).distance) + 500
    // On a phone, from one species to the next is a short hop: a glance at the pair.
    if (small.matches && g === h && !state.example && !from.state.example) Object.assign(trip, {out: 650, hold: 250, back: 900})
    trip.total = trip.out + trip.hold + trip.back
  } else trip.total = calm.matches ? 300 : changed || reframed(from.state, state) ? 900 : 450
}

function size(layer, k) {
  const w = Math.round(sky.width * k), h = Math.round(sky.height * k)
  if (layer.canvas.width !== w || layer.canvas.height !== h) { layer.canvas.width = w; layer.canvas.height = h }
}
let centre = [0, 0]             // where the Earth is level: below the cloud
// The land and the clouds share one world and neither ever moves against the other:
// only the camera travels. The app opens here, looking north-west over Rangitumau.
const HOME = placeOf(1829.98, 5473.98, 325)
const placeAt = ([x, z]) => { const [e, n, a] = HOME, c = Math.cos(a), s = Math.sin(a); return [e + x * c + z * s, n + z * c - x * s, a] }
let air = {base: here.alt.base, top: here.alt.top}
const SEEN = 70                 // how far a layer can be seen, km
// edge: where a layer starts in z. front: where it meets another in x.
function render(layer, at, pose, quality, scale, {edge = -1e4, torn = 0, front = 0, side = 0} = {}) {
  layer.torn = torn
  size(layer, scale)
  layer.cut = [(edge - at.z) / at.alt.scale, (front - at.x) / at.alt.scale, side, (at.state.cloud === 'cirrostratus' ? SEEN * .8 : SEEN) / at.alt.scale]
  layer.slab = slabOf(at.state, at.alt)
  layer.height = Math.max(0, eyeOf(pose)[1])
  layer.engine.draw(lit(at.state, 'viewer-sky', air.base, air.top, layer.height),
    {position: toScene(eyeOf(pose), at), yaw: pose.yaw, pitch: pose.pitch, fov: pose.fov}, t, {quality, lightning: flicker(layer, at), ground: toScene([0, 0, 0], at)[1]})
  return layer.canvas
}
// Storms have lightning while one is on show by itself, not on a journey, not in an
// example that points something out, and never for someone who asked for less motion.
function flicker(layer, {state: s}) {
  const on = !trip && !calm.matches && !s.example
  return layer.flicker = clamp((layer.flicker ?? 0) + (on ? .1 : -.1), 0, calm.matches ? 0 : 1)
}
const mixed = (a, b, k) => ({base: a.base + (b.base - a.base) * k, top: a.top + (b.top - a.top) * k})

// Steady speed for the eye, gentle at both ends.
const soft = k => k * k * (3 - 2 * k)
// Once the camera has entered a layer (1) it has no edge any more.
const edged = k => k >= 1 ? {} : {edge: trip.edge, torn: 1 - ramp(k, .72, 1)}

function drawView(now) {
  const due = !trip && !same(here.state, state)
  // Leave as soon as the size of the new cloud is known. The rest of it is built
  // piece by piece on the way.
  if (due && layers.ready) {
    if (!calm.matches && shapeReady(state.cloud, state.seed, state) || layers.live[1].engine.warm(state)) depart(now)
  }
  if (!trip) {
    // Dragging the sun changes the state without starting anything.
    if (!due) here.state = state
    // The camera already belongs to the new cloud.
    const pose = due && resting ? resting : resting = restPose(here)
    air = mixed(here.alt, here.alt, 0)
    centre = [here.x, here.z]
    // With nothing changing, as when paused, the picture is done after a while.
    const now = JSON.stringify([here.state, pose, t, !!drag, sky.width, sky.height])
    alike = now === shown ? alike + 1 : 0; shown = now
    let c
    if (alike < SETTLED || !stage.settled) {
      c = render(layers.live[0], here, pose, drag ? 0 : 1, 1)
      show([c, null], 0, pose, here.state)
    }
    bar = here.alt
    meter(bar.base, bar.top); for (const f of frames) f(bar, pose)
    annotate(pose, null, 0)
    pointer(due ? null : here, pose, sky.clientWidth, sky.clientHeight, c, cover.edges ?? edges)
    return
  }
  shown = ''
  pointer(null)
  const {from, to} = trip
  // Another choice before the new cloud is there: go there instead, from here.
  if (!trip.warm && trip.pose !== resting && !same(to.state, state) && !same(from.state, state)) {
    trip = null; $('#meter').style.opacity = 1
    drawView(now)
    return
  }
  // The pictures change size in the first frame, which waits for all the work the GPU
  // has been given. So nothing is built in that one.
  const first = trip.start === null
  trip.start ??= now
  // late: when the new cloud was ready to be drawn. It enters from then on.
  if (!trip.warm && (!first || calm.matches) && layers.live[1].engine.warm(to.state)) { trip.warm = true; trip.late = now - trip.start; beats.length = 0 }
  // The way out ends where the camera can wait for it.
  if (!trip.warm && trip.far) trip.start = Math.max(trip.start, now - trip.out)
  // A newer choice hurries this journey along rather than cutting it off.
  if (!same(to.state, state) && !trip.rushed && resized(to.state, state)) { trip.rushed = true }
  if (trip.rushed) trip.start -= 2 * (now - (trip.seen ?? now))
  // Building volumes can stall a frame. Never jump over the gap. But a machine that is
  // always slow shows fewer frames, not a journey in slow motion.
  else if (trip.seen) {
    const gap = now - trip.seen, usual = trip.warm ? Math.min(250, beat()) : 34
    if (gap > Math.max(60, 2 * usual)) trip.start += gap - usual
  }
  // Keep the motion smooth on slower machines by drawing it a little softer.
  if (trip.warm && beats.length > 4 && beat() > 21 && sharpness > SOFT && now - (trip.eased ?? 0) > 5 * beat()) {
    sharpness = Math.max(SOFT, sharpness * clamp(Math.sqrt(17 / beat()), .7, .92)); trip.eased = now
  }
  trip.seen = now
  const ms = now - trip.start, [A, B] = layers.live
  const came = (whole, least) => trip.warm ? clamp((ms - trip.late) / Math.max(least, whole - trip.late), 0, 1) : 0
  const k = trip.far ? clamp(ms / trip.total, 0, 1) : came(trip.total, Math.min(450, trip.total))
  const goal = same(to.state, state) || !resized(to.state, state) && !reframed(to.state, state) ? restPose(to) : (trip.goal ?? restPose(to))
  trip.goal = goal
  let pose, wide = 0
  const shift = s => { centre = ['x', 'z'].map(d => from[d] + (to[d] - from[d]) * s) }
  if (!trip.far) {
    shift(k)
    const e = ease(clamp(ms / trip.total, 0, 1))
    pose = calm.matches ? null : blend(trip.pose, goal, e)
    air = mixed(from.alt, to.alt, e)
    // What cannot be seen is not drawn.
    const over = trip.warm ? ramp(k, .1, .9) : 0, crisp = sharpness
    const a = over < 1 ? render(A, from, pose ?? trip.pose, 0, crisp) : null, b = over > 0 ? render(B, to, pose ?? goal, 0, crisp) : null
    show([a, b], a && b ? over : 0, pose ?? goal, state, trip.warm ? [{...from, weight: 1 - over}, {...to, weight: over}] : [from])
    pose ??= goal
  } else {
    const u = clamp(ms / trip.out, 0, 1), q = came(trip.out, 700), v = clamp((ms - trip.out - trip.hold) / trip.back, 0, 1)
    const [la, lb] = [isLayer(from.state), isLayer(to.state)]
    // The land keeps still while the camera waits.
    shift(.5 * soft(q) + .5 * soft(v))
    pose = v > 0 ? lb ? glide(trip.wide, goal, soft(v)) : track(trip.wide, goal, goal.target, soft(v))
      : la ? glide(trip.pose, trip.wide, soft(u)) : track(trip.pose, trip.wide, trip.pose.target, soft(u))
    wide = trip.hold < 1000 ? 0 : Math.min(ramp(u, .7, .95), ramp(q, .65, 1), 1 - ramp(v, .02, .18))
    const sky0 = {base: 0, top: Math.max(from.alt.top, to.alt.top)}
    air = v > 0 ? mixed(sky0, to.alt, soft(v)) : mixed(from.alt, sky0, soft(u))
    let a = {}, b = {}
    if (trip.front !== undefined) {
      // Two layers at one level: each clears one side of the front between them, and
      // at the end the new one forms on both.
      a = {...edged(1 - u), front: trip.front, side: -ramp(q, .1, .8)}
      b = {...edged(v), front: trip.front, side: 1 - ramp(v, .05, .6)}
    } else {
      a = edged(v > 0 ? 0 : 1 - u)
      b = edged(v)
    }
    // The new cloud fades in as the camera backs away, and the old one fades out before
    // the camera closes in. A roll is too long to miss: it forms and evaporates. Next to
    // a layer the camera itself finds a cloud with sides and leaves it behind, so there
    // only one that is ready late has to fade in.
    const fades = [0, 0]
    if (lb) fades[0] = 1 - ramp(q, .1, .8)
    else if (la) fades[0] = 1 - ramp(ms - trip.late, 0, 400)
    if (la) fades[1] = trip.front === undefined ? ramp(v, .02, .5) : ramp(v, .05, .6)
    if (la || lb) { a.weight = 1 - fades[1]; b.weight = 1 - fades[0] }
    else {
      if (isRoll(to.state)) b.side = 1 - ramp(q, 0, .8); else fades[0] = 1 - ramp(q, .35, .95)
      if (isRoll(from.state)) a.side = ramp(v, .15, .7); else fades[1] = ramp(v, .02, .36)
      a.weight = 1 - (a.side ?? fades[1]); b.weight = 1 - (b.side ?? fades[0])
    }
    const rb = isRoll(to.state)
    // A cloud that has faded out, or not yet in, is not drawn.
    const A1 = fades[1] < 1 ? render(A, from, pose, 0, sharpness, a) : null
    const B1 = trip.warm && (fades[0] < 1 || !A1) ? render(B, to, pose, 0, sharpness, b) : null
    // Whatever has sides stands in front of a layer, and a roll behind the rest.
    show(la ? [A1, B1] : lb || rb ? [B1, A1] : [A1, B1], 0, pose, state, trip.warm ? [{...from, ...a}, {...to, ...b}] : [{...from, ...a}],
      // By itself at either end, a cloud looks just as it does at rest.
      ...(A1 && B1 ? [[1 - ramp(ms - trip.late, 0, 600), la && trip.front === undefined ? ramp(v, .35, .56) : ramp(v, .75, 1)], fades].map(k => la || !(lb || rb) ? k : k.reverse()) : []))
  }
  resting = pose
  bar = mixed(trip.bar, to.alt, ease(clamp((k - .15) / .7, 0, 1)))
  meter(bar.base, bar.top); for (const f of frames) f(bar, pose)
  annotate(pose, trip, wide)
  if (trip.far) {
    // The bar steps aside for the flight and changes while it is away.
    const p = ms / trip.total, seen = p < .5 ? 1 - ramp(ms, 0, 300) : ramp(ms, trip.total - 350, trip.total)
    $('#meter').style.opacity = seen
  }
  if (k >= 1 && trip.warm) {
    here = to
    resting = goal
    layers.live.reverse()
    trip = null
  }
}
// A variety or a feature can ask for a view of its own.
const viewOf = s => { const {focus, distance, pitch, gaze} = resolve(s.cloud, s.species, marks(s)); return [focus, distance, pitch, gaze, scaleOf(s.cloud, s.species)].join() }
const reframed = (a, b) => isLayer(a) !== isLayer(b) || viewOf(a) !== viewOf(b)
const resized = (a, b) => a.cloud !== b.cloud || a.species !== b.species
// under: what throws a shadow on the ground.
function show(list, dissolve, pose, s = state, under = [here], alone, fades) {
  const eye = eyeOf(pose)
  stage.show(list, dissolve, {...pose, eye, centre, place: placeAt(centre)}, skyAt(s.lighting, air.base, air.top, eye[1]), s, under, alone, fades)
}
function annotate(pose, journey, wide) {
  const w = sky.clientWidth, h = sky.clientHeight, eye = eyeOf(pose)
  ruler(pose, eye, journey ? wide : 0, w, h, journey?.plane)
  scaleBar(pose, h)
  tags(journey, wide, p => project(pose, eye, p, w, h), nameOf)
}
const nameOf = s => { if (s.example) return `${FEATURES[s.example].name} on ${genera[genusOf(s.cloud)].name.toLowerCase()}`; const g = genera[genusOf(s.cloud)].name; return clouds[s.cloud].name === g ? [g, s.species].filter(Boolean).join(' ') : clouds[s.cloud].name }

// ---- Pictures of the other clouds (see thumbs.mjs) ----------------------------
export const shot = (img, opts) => showPicture(img, scene({seed: state.seed, lighting: state.lighting, ...opts}))

// ---- Pointer ----------------------------------------------------------------
// Dragging the sky orbits, and two fingers also zoom. The sun has its own control,
// or hold Shift.
let drag = null, apart = 0
const held = new Map()
const zoomBy = k => zoom = Math.max(.3, Math.min(3, zoom * k))
// The middle of the fingers, and how far apart they are.
function grip() {
  const [a, b] = held.values()
  apart = b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0
  drag = a ? b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : a : null
}
let press
sky.onpointerdown = e => { press = held.size ? null : [e.clientX, e.clientY, e.timeStamp]; held.set(e.pointerId, [e.clientX, e.clientY]); grip(); sky.setPointerCapture(e.pointerId) }
sky.onpointermove = e => {
  if (!held.has(e.pointerId)) return
  const [x, y] = drag ?? held.get(e.pointerId), gap = apart
  held.set(e.pointerId, [e.clientX, e.clientY]); grip()
  const dx = drag[0] - x, dy = drag[1] - y
  if (gap > 10 && apart > 10) zoomBy(gap / apart)
  if (e.shiftKey) api.sun(state.bearing + dx * .25, state.elevation - dy * .15)
  // The near side of the cloud follows the pointer.
  else { yaw += dx * .004; pitch = Math.max(-1.2, Math.min(1.2, pitch - dy * .004)) }
}
// On a phone, a tap on the sky hurries a journey along. With the sheet up it only
// puts the sheet away.
sky.addEventListener('pointerup', e => { if (small.matches && trip?.far && !cover.lift && press && Math.hypot(e.clientX - press[0], e.clientY - press[1]) < 8 && e.timeStamp - press[2] < 400) trip.rushed = true })
sky.onpointerup = sky.onpointercancel = e => { held.delete(e.pointerId); grip() }
sky.addEventListener('wheel', e => { zoomBy(Math.exp(e.deltaY * .001)); e.preventDefault() }, {passive: false})

// ---- What the controls may use ---------------------------------------------------
const watchers = new Set(), frames = new Set()
function emit() { for (const f of watchers) f() }
const SCALE_KEY = 'cloud-field-guide-scale'
let measured = true
try { measured = localStorage.getItem(SCALE_KEY) !== 'off' } catch {}
document.body.classList.toggle('plain', !measured)
export const api = {
  get state() { return state }, get yaw() { return yaw }, get paused() { return paused }, get measured() { return measured },
  get travelling() { return !!trip || !same(here.state, state) }, set,
  watch(f) { watchers.add(f); return () => watchers.delete(f) },
  frame(f) { frames.add(f); return () => frames.delete(f) },
  pickGenus: g => !state.example && state.cloud === g || set({cloud: g, species: undefined, varieties: []}),
  pickSpecies(sp) { const g = genusOf(state.cloud); set({cloud: g, species: sp, varieties: state.cloud === g && !state.example ? state.varieties : []}) },
  toggleVariety(v) {
    const g = genusOf(state.cloud), vs = state.cloud === g ? state.varieties : []
    // Translucidus and opacus replace each other rather than one blocking the other.
    const rivals = EXCLUSIVE.filter(x => x.includes(v)).flat()
    set({cloud: g, varieties: vs.includes(v) ? vs.filter(x => x !== v) : [...vs.filter(x => !rivals.includes(x)), v]})
  },
  pickExample: id => state.example === id || set(EXAMPLES[id]),
  pickScene: id => set({cloud: id, species: undefined, varieties: []}),
  sun(bearing, elevation) { state = {...state, bearing, elevation: Math.max(-2, Math.min(85, elevation))} },
  holdSun(on) { drag = on ? [0, 0] : null },
  shuffle: () => set({seed: Math.floor(Math.random() * 1000)}, {keepCamera: true}),
  pause() { paused = !paused; emit() },
  reset() { resetCamera(); state = {...state, ...sunOf(state.lighting)} },
  measure() { measured = !measured; document.body.classList.toggle('plain', !measured); try { localStorage.setItem(SCALE_KEY, measured ? 'on' : 'off') } catch {}; emit() },
  still() {}
}

// ---- Run --------------------------------------------------------------------
export async function start() {
  meter = createMeter($('#meter')); ruler = createRuler($('#ruler')); scaleBar = createScaleBar($('#scale')); tags = createTags($('#tags')); pointer = createPointer($('#pointer'), id => FEATURES[id].name)
  try {
    stage = createStage(sky)
    layers = {live: [], ready: false}
    layers.live[0] = await createLayer()
    loadLand()
    function resize() {
      const w = sky.clientWidth, h = sky.clientHeight
      const s = Math.min(devicePixelRatio, Math.sqrt(1e6 / (w * h)))
      sky.width = Math.round(w * s); sky.height = Math.round(h * s)
      const p = pitch, y = yaw, z = zoom
      measureArea()
      resetCamera(); pitch = p; yaw = y; zoom = z; shown = ''
    }
    new ResizeObserver(resize).observe(sky)
    resize(); resetCamera(); emit()
    status.hidden = true; document.body.classList.add('up')
    api.still = () => {
      if (trip || !same(here.state, state)) return
      const [{canvas, engine}] = layers.live
      engine.still(lit(state, 'viewer-sky', air.base, air.top, eyeOf(resting)[1]), {yaw: resting.yaw, pitch: resting.pitch, fov: resting.fov, position: toScene(eyeOf(resting), here)}, t, 16)
      show([canvas, null], 0, resting)
      // A phone has a sheet of its own for keeping or sending a picture.
      const save = b => Object.assign(document.createElement('a'), {
        href: URL.createObjectURL(b), download: `cloud-field-guide-${state.cloud}-${classification(state).label.replace(/ /g, '-')}-${state.seed}.png`
      }).click()
      sky.toBlob(b => {
        const file = new File([b], `${nameOf(state)}.png`, {type: 'image/png'})
        if (!small.matches || !navigator.canShare?.({files: [file]})) return save(b)
        navigator.share({files: [file]}).catch(e => { if (e.name !== 'AbortError') save(b) })
      })
    }
    function tick(now) {
      // Never more than two frames ahead of the GPU.
      if (stage.waiting() > 1 && now - last < 500) return requestAnimationFrame(tick)
      if (last && (!trip || trip.warm) && beats.push(now - last) > 7) beats.shift()
      if (!paused) t += Math.min(.1, (now - (last ?? now)) / 1000)
      last = now
      drawView(now)
      if (!drag && !trip && same(here.state, state)) workOnPictures()
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    // The journeys need a second renderer. The first cloud need not wait.
    layers.live[1] = await createLayer()
    layers.ready = true
  } catch (e) { status.hidden = false; status.textContent = e.message }
}
