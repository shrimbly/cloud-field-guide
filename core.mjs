// Everything behind the interface: the scene and its URL, the camera, the
// journeys between clouds, the renders and their thumbnails. The controls reach
// it only through `api`.
import {clouds, direction, lighting, scene, frame, orbit, classification, resolve, varietiesFor, given, homes, marks, clash, genera, exclusive as EXCLUSIVE,
  species as SPECIES, varieties as VARIETIES, features as FEATURES} from './vendor/engine/index.mjs'
import {altitudeOf, lit, scaleOf, skyAt} from './altitude.mjs'
import {shapeReady} from './vendor/engine/shapes.mjs'
import {createLayer, createStage} from './stage.mjs'
import {blend, eyeOf, fit, fromAbove, glide, isLayer, isRoll, lookOf, overview, project, slabOf, toScene, toWorld, track} from './world.mjs'
import {createMeter, createRuler, createScaleBar, createTags} from './meter.mjs'
import {heightAt, LAND, loadLand, nightOf, placeOf} from './ground.mjs'
import {skylineOf} from './horizon.mjs'
import {createIdle, RISE} from './idle.mjs'
import {createPointer} from './pointer.mjs'
import {planeNow, planesAt} from './planes.mjs'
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
// Their order is that of `homes`, where clouds change as seldom as they can.
export const EXAMPLES = Object.fromEntries(Object.keys(homes).map(id => {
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
  try { history.replaceState({...history.state, picked: 1}, '', '?' + new URLSearchParams(p)) } catch {}
  emit()
}
function sunOf(id) { const {bearing, elevation} = lighting[id]; return {bearing, elevation} }
const aspect = () => (sky.clientWidth || innerWidth) / (sky.clientHeight || innerHeight)
// Storms are met from near the ground, where their height is felt.
// How much farther back the engine stands on a narrow screen (`frame` in library.mjs).
const narrow = () => Math.max(1, 1.53 / aspect()) ** .68
const LOOK_UP = new Set(['cumulonimbus', 'supercell'])
// Layers overhead are met with the horizon in view, so their height shows.
const restPitch = () => lookOf(state, aspect()).gaze ?? (LOOK_UP.has(state.cloud) ? .18 : isLayer(state) && base.pitch > .28 ? (clouds[state.cloud].sunward ? .47 : .42) : base.pitch)
function resetCamera() { base = frame(state.cloud, aspect(), state.species, state.bearing ?? lighting[state.lighting].bearing, marks(state))
  // Stratocumulus is seen from just below like every other layer, so that no change of
  // cloud has to go down through one. The engine alone would look down on it.
  if (isLayer(state) && !fromAbove(state) && base.pitch < 0) {
    const {focus} = resolve(state.cloud, state.species, marks(state))
    base = orbit(focus, 8 * narrow(), base.yaw, .38, base.fov)
  }
  if (isLayer(state) && base.pitch > .28) base.fov = Math.max(62, base.fov)
  // An example can have a view of its own, close to the part it is about.
  if (state.example) {
    const {focus, distance, pitch, across} = lookOf(state, aspect())
    if (across) base = orbit(focus, across / 2 / Math.tan(base.fov * rad / 2) / aspect(), base.yaw, pitch, base.fov)
    else if (!isLayer(state)) base = orbit(focus, distance * narrow(), base.yaw, pitch, base.fov)
  }
  // The app opens on a fair-weather cumulus, met from low over the plain and farther
  // off than others, so that Rangitumau stands up on the horizon below it.
  // On a tall screen the lens is wider instead of the eye farther back, or nearer
  // hills would hide it.
  if (overHill()) {
    const {focus, distance} = resolve(state.cloud, state.species), far = distance * OPEN.far / Math.hypot(...base.position.map((v, i) => v - focus[i]))
    base = {...base, pitch: OPEN.pitch, position: focus.map((v, i) => v + (base.position[i] - v) * far),
      fov: 2 / rad * Math.atan(Math.tan(OPEN.fov * rad / 2) * Math.max(1, .95 / aspect()))}
  }
  // A storm larger than life would be left far out at sea on a tall screen, small and pale.
  // Most of the way back is traded for a wider lens there.
  if (LOOK_UP.has(state.cloud) && scaleOf(state.cloud, state.species) > 1 && !state.example && narrow() > 1) {
    const {focus} = resolve(state.cloud, state.species, marks(state)), k = narrow() ** -.8
    base = {...base, position: focus.map((v, i) => v + (base.position[i] - v) * k), fov: 2 / rad * Math.atan(Math.tan(base.fov * rad / 2) / k)}
  }
  yaw = base.yaw; pitch = restPitch(); zoom = 1; pan = [0, 0, 0]; focus = null }
const rad = Math.PI / 180, OPEN = {far: 1.6, pitch: .19, fov: 33, sky: .8}, overHill = () => state.cloud === 'cumulus' && state.species === 'humilis' && !marks(state).length
let pan = [0, 0, 0]             // how far the view has been moved over the land, and up, km
let stage, layers, t = 0, last, meter, ruler, scaleBar, tags, pointer

// ---- The journey between clouds ------------------------------------------------
// Both clouds stand in one world at their real size. The camera backs away
// until it holds the pair, over the ground they share, waits a moment, and
// closes in on the new one. Only the camera moves. Clouds never do: one that is
// not in view yet, or no longer, fades in or out where it stands.
// Changes that keep the size only dissolve.
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const same = (a, b) => ['cloud', 'species', 'seed', 'lighting', 'example'].every(k => a[k] === b[k]) && marks(a).join() === marks(b).join()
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

let eased = 0                   // when it was last lowered
function soften(now, least) {
  if (beats.length < 5 || beat() <= 21 || sharpness <= least || now - eased < 5 * beat()) return
  sharpness = Math.max(least, sharpness * clamp(Math.sqrt(17 / beat()), .7, .92)); eased = now
}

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
// comes down round the cloud, under a layer too. Only close to the ground does it slow
// down and then just turn: it never slides along the ground.
const FLOOR = .07               // the lowest the eye gets, km
const EASE = .15                // over how much of the way down it slows, radians
const CLOSE = .75               // how high the eye stands under stratocumulus, of its base
function standing(at, far, zoom) {
  const {focus, hole} = lookOf(at.state, aspect()), target = toWorld(focus, at)
  let distance = Math.hypot(...base.position.map((v, i) => v - focus[i])) * far * zoom * at.alt.scale
  const first = restPitch(), under = isLayer(at.state) && first > 0
  // A layer has no sides to fit in, and farther back would only be lower down. So a phone
  // looks up from as high as a wide screen does, but never from above 2 km: that keeps
  // the way down to a low cloud short.
  if (under && !hole && small.matches) distance = Math.max(distance / narrow(), (target[1] - 2) / Math.sin(first) * zoom)
  // A hole in a layer is a thing to look at. From far off it would be a mere slit.
  const aimed = !under || hole
  if (under && hole) distance = Math.min(distance, 1.5 * zoom * target[1] / Math.sin(first))
  // How steeply the eye can look up at the cloud from a height. At rest it stands
  // well clear of the ground, though never close to the base of a layer. Under
  // nimbostratus it stays low, or sunlit hills far away show below the dark. Every
  // stratocumulus is met from just below its base.
  const from = height => Math.asin(clamp((target[1] - height) / distance, -1, 1))
  const close = at.state.cloud === 'stratocumulus' && !hole && !at.state.example
  const start = close ? from(CLOSE * at.alt.base) : Math.min(first, from(at.state.cloud === 'nimbostratus' ? FLOOR : under ? clamp(.3 * at.alt.base, FLOOR, .3) : clamp(.02 * distance, .3, 2.5))), room = Math.max(0, from(FLOOR) - start)
  return {target, distance, first, under, aimed, from, start, room, slow: Math.min(EASE, room)}
}
function orbitPose(at, {far, tilt, turn = 0, wide = 1}, yaw, pitch, zoom) {
  const {target, distance, first, aimed, start, room, slow} = standing(at, far, zoom), more = pitch - first
  const orbit = more <= 0 ? Math.max(-1.4, start + more) : start + (more <= room - slow ? more : slow ? room - slow * Math.exp(-(more - room + slow) / slow) : 0)
  const eye = eyeOf({target, distance, yaw, pitch: orbit}), pose = {distance, yaw: yaw + turn, pitch: pitch + tilt + (aimed ? start - first : 0), fov: wide === 1 ? base.fov : 2 / rad * Math.atan(Math.tan(base.fov * rad / 2) * wide)}
  return {...pose, target: eye.map((v, i) => 2 * v - eyeOf({...pose, target: eye})[i])}
}
// Fitting reads the whole shape, so it is done once for each view. On a phone there are
// two: for the whole sky, and for what the open sheet leaves of it. The camera is
// anywhere between them while the sheet moves.
const fits = new Map()
let raised = 0                  // how far the sheet is up, 0 to 1
const freeArea = () => cover.free && cover.free.map(y => y / sky.clientHeight)
function fitted(at, tight) {
  const key = [at.state.cloud, at.state.species, at.state.seed, marks(at.state), at.state.example, at.state.lighting, base.position, base.fov, area, tight, aspect() < 1 && aspect()].join('|')
  if (!fits.has(key)) {
    if (fits.size > 8) fits.clear()
    const pose = (far, tilt, turn, wide) => orbitPose(at, {far, tilt, turn, wide}, base.yaw, restPitch(), 1)
    fits.set(key, fit(at, pose, overHill() && !tight ? [area[0], area[0] + (area[1] - area[0]) * OPEN.sky] : area, aspect(), tight))
  }
  return fits.get(key)
}
function framed(at) {
  const tight = freeArea(), k = tight ? raised : 0, a = k < 1 ? fitted(at) : null, b = k > 0 ? fitted(at, tight) : null
  const mix = (name, none) => { const [p, q] = [a ?? b, b ?? a].map(f => f[name] ?? none); return p + (q - p) * k }
  return {far: mix('far', 1), tilt: mix('tilt', 0), turn: mix('turn', 0), wide: mix('wide', 1)}
}
function homePose(at) {
  const view = framed(at), pose = orbitPose(at, view, yaw, pitch, zoom)
  if (pitch <= restPitch() && yaw === base.yaw) return pose
  // On the way down, or round the cloud, the hills count as ground too. Those around the
  // first view do not.
  const [x, y, z] = eyeOf(pose), [u, , w] = eyeOf(orbitPose(at, view, base.yaw, pitch, zoom))
  const down = pitch <= restPitch() ? 0 : eyeOf(orbitPose(at, view, yaw, restPitch(), zoom))[1] - y
  const lift = Math.max(0, landAt(x, z) + CLEAR - y) * Math.max(ramp(down, 0, .3), ramp(Math.hypot(x - u, z - w), 0, .2))
  return lift ? {...pose, target: [pose.target[0], pose.target[1] + lift, pose.target[2]]} : pose
}
// The same view moved over the land. It keeps its height, but clears the hills.
const CLEAR = .06               // how close over the land the eye may pass, km
// It rises ahead of a hill and sinks behind it at no more than this slope, rather than
// following every fold of the ground.
const SLOPE = .15, AROUND = [[0, 0]]
for (let r = .12; r < 4; r *= 1.35) for (let i = 0; i < 12; i++) AROUND.push([r * Math.cos(i * Math.PI / 6), r * Math.sin(i * Math.PI / 6)])
function landAt(x, z) {
  const [e, n] = placeAt([x, z])
  return AROUND.reduce((top, [a, b]) => Math.max(top, heightAt(e + a, n + b) - SLOPE * Math.hypot(a, b)), -1)
}
// The lowest the eye may be once moved. The hills around the first view do not count, or
// the first step would be a jump.
function floorAt([x, y, z], [dx, dz]) {
  const land = landAt(x + dx, z + dz) + CLEAR
  return land > y ? y + (land - y) * ramp(Math.hypot(dx, dz), 0, .5) : land
}
function restPose(at) {
  const pose = homePose(at)
  if (!pan.some(v => v)) return pose
  const eye = eyeOf(pose), lift = Math.max(eye[1] + pan[2], floorAt(eye, pan)) - eye[1]
  return {...pose, target: [pose.target[0] + pan[0], pose.target[1] + lift, pose.target[2] + pan[1]]}
}
// Moves the view, in km to its right, ahead and up, as far as the land goes and a little on.
const BEYOND = 10               // how far past the edge of the maps, km
const CEILING = 20              // the highest the view can be taken, km: well above every cloud
function move(right, ahead, up = 0) {
  if (trip || chase) return
  moved()
  const s = Math.sin(yaw), c = Math.cos(yaw), home = eyeOf(homePose(here)), [x, y, z] = home, to = [pan[0] + right * c + ahead * s, pan[1] - right * s + ahead * c]
  const [e0, n0] = placeAt([x, z]), [e, n] = placeAt([x + to[0], z + to[1]]), [w, o, u, v] = LAND
  // A view that starts out past the edge may stay there.
  const de = clamp(e, Math.min(e0, w - BEYOND), Math.max(e0, o + BEYOND)) - e, dn = clamp(n, Math.min(n0, u - BEYOND), Math.max(n0, v + BEYOND)) - n
  const a = HOME[2], C = Math.cos(a), S = Math.sin(a)
  const next = [to[0] + de * C - dn * S, to[1] + de * S + dn * C]
  // Up and down go from where the eye is, even when a hill has lifted it.
  const least = floorAt(home, next), rise = up ? clamp(Math.max(y + pan[2], least) + up, least, Math.max(CEILING, y)) - y : pan[2]
  pan = [...next, rise]
}
// While nobody moves the view it turns by itself (see idle.mjs): round the cloud to either
// side of where it is first met, but not over the top, and never so low that the eye would
// stop and tilt instead. An example keeps the part it is about in view.
const idle = createIdle(), ASIDE = Math.PI / 2, BESIDE = 25 * rad
const LOFT = .85                // how high it may take the eye under a layer, of its base
const BLUR = 70                 // over how long the grain is averaged out meanwhile, ms: less than at rest, or the view would smear
const turned = () => Math.atan2(Math.sin(yaw - base.yaw), Math.cos(yaw - base.yaw))
const HILL = .5                 // the highest hill it may be lifted over, km
let idled, ways = {}
const moved = () => idle.touch(performance.now())
const stays = () => idle.on && !resized(here.state, state) && !reframed(here.state, state)
// How far it may turn to the left and to the right of the first bearing, and up and down,
// from the pitch it was left at. High ground ends the way too, where the eye would have to
// go up into the layer to pass over it.
function waysOf(left) {
  const view = framed(here), key = [base.position, base.yaw, base.fov, pan, zoom, view.far, aspect(), state.example, left].join()
  if (ways.key === key) return ways
  const {first, under, from, start, room, slow} = standing(here, view.far, zoom), low = first + room - slow, high = under ? first + from(LOFT * here.alt.base) - start : -1
  // Where it was left tilted up or high above, it stays at that.
  const band = left >= high && left <= low + 1e-6 ? [Math.max(high, left - 2 * RISE), Math.min(low, left + RISE)] : null
  const most = state.example ? BESIDE : ASIDE, step = 2 * rad, off = turned()
  const at = a => eyeOf(orbitPose(here, view, base.yaw + a, band ? band[1] : left, zoom)), land = a => { const [x, , z] = at(a); return landAt(x + pan[0], z + pan[1]) + CLEAR }
  const top = Math.max(under ? LOFT * here.alt.base : at(off)[1] + pan[2] + HILL, land(off) + .02)
  const reach = way => { let a = off; while (way * a < most && land(a + way * step) <= top) a += way * step; return Math.min(most, way * a) * way }
  return ways = {key, left, band, sides: [reach(-1), reach(1)]}
}
function drift(now) {
  const dt = Math.min(.05, (now - (idled ?? now)) / 1000)
  idled = now
  // Other light, or a variety, dissolves over the view, and that goes on turning.
  if (!up || calm.matches || paused || chase || focus || drag || held.size || (trip ? !trip.stays : !same(here.state, state) && !stays())) return idle.hold()
  const {sides, band} = waysOf(idle.on ? ways.left : pitch), [a, b] = idle.step(now, dt, {off: turned(), sides, pitch, band})
  yaw += a; pitch += b
}
// The cloud is lost from view, or so far off that the way back would be a long flight.
function astray(pose, home) {
  const off = Math.hypot(...eyeOf(pose).map((v, i) => v - eyeOf(home)[i]))
  if (off < .01) return false
  if (isLayer(here.state)) return off > 15
  const [x, y] = project(pose, eyeOf(pose), home.target, aspect(), 1), f = direction(pose.yaw, pose.pitch)
  const ahead = home.target.reduce((sum, v, i) => sum + (v - eyeOf(pose)[i]) * f[i], 0)
  return ahead <= 0 || x < 0 || x > aspect() || y < 0 || y > 1 || off > 2.5 * home.distance
}
// Lets go of the view on screen: it stays as a picture that fades over the next one.
const FADE = 500
function leave() {
  const past = $('#past')
  past.width = sky.width; past.height = sky.height
  stage.again()
  past.getContext('2d').drawImage(sky, 0, 0)
  past.getAnimations().forEach(a => a.cancel())
  past.animate({opacity: [1, 0]}, {duration: FADE, easing: 'ease-in-out'})
}
const SETTLED = 48              // frames until the grain has averaged out
let shown = '', alike = 0
let moving = false, place = ''  // whether the last frame moved the view
let resting                     // the last pose drawn with nothing in motion
let home                        // that view as it would be if it had not been moved
// The order of the clouds in the dock and in the menus above it. What lies further
// along comes in from the right, so going back is going back the way you came.
const dock = LEVELS.flatMap(([, ids]) => ids), pick = (list, id) => Math.max(0, list.indexOf(id)) / 100
const order = s => s.example ? dock.length + pick(Object.keys(EXAMPLES), s.example)
  : dock.indexOf(genusOf(s.cloud)) + (genusOf(s.cloud) === s.cloud ? pick(clouds[s.cloud].variants?.species ?? [], s.species) : .5)
function depart(now) {
  const from = {...here}, to = {state, x: here.x, z: here.z, alt: altitudeOf(state), since: t}   // since: when it came, for its plane
  const g = genusOf(from.state.cloud), h = genusOf(state.cloud)
  const changed = resized(from.state, state)
  // The pair is compared from where the old cloud is seen best. From close by, the way
  // out leads there. From farther off that view fades in first.
  const moves = changed || reframed(from.state, state), strayed = moves && home && (chase || astray(resting, home))
  // Another light, or variation of the cloud, leaves the plane in view.
  if (moves) chase = null
  if (!changed) to.since = from.since
  if (strayed) { leave(); resting = home }
  const far = !calm.matches && changed && (g !== h || TOWERS.includes(g) || isLayer(from.state) !== isLayer(state))
  trip = {from, to, far, start: null, pose: resting, bar, centre, wait: strayed ? FADE : 0, stays: stays()}
  const seen = home ?? resting
  sharpness = clamp(SHARP * Math.sqrt(36 / beat()), SOFT, SHARP)
  focus = null; sky.classList.remove('back')
  if (far) {
    const plan = (area, tight) => overview(from, to, seen, homePose, aspect(), area, order(state) < order(from.state) ? -1 : 1, tight)
    // The sheet can open or close on the way, so there is a view of the pair for both.
    const tight = freeArea(), up = tight && plan(tight, true), rest = plan(area), w = up && raised > .5 ? up : rest
    trip.views = up && [rest.pose, up.pose]
    Object.assign(to, {x: w.x, z: w.z})
    Object.assign(trip, {wide: w.pose, tags: w.tags, edge: w.edge, plane: w.plane, front: w.front})
    // A phone stands farther from clouds with sides, so it has farther to go: a little longer.
    const time = (a, b) => small.matches ? clamp(1300 + 460 * Math.abs(Math.log(b / a)), 1600, 2700) : clamp(1300 + 420 * Math.abs(Math.log(b / a)), 1600, 2400)
    trip.out = time(trip.pose.distance, w.pose.distance)
    // From one example to the next, the point is the feature, not the size.
    trip.hold = from.state.example && state.example ? 350 : 1300
    trip.hinge = seen.target
    trip.back = time(w.pose.distance, restPose(to).distance) + 500
    // On a phone, from one species to the next is a shorter hop, halfway between a glance
    // and the 5 seconds of a wide screen.
    if (small.matches && g === h && !state.example && !from.state.example) Object.assign(trip, {out: 1300, hold: 500, back: 1650})
    // From as far off as a storm needs on a phone, a layer is lost in the haze. With no
    // pair to look at, there is nothing to wait for.
    if (small.matches && aspect() < 1 && isLayer(from.state) !== isLayer(state) && w.pose.distance > 60) { trip.hold = 150; trip.out += 250; trip.back += 250 }
    trip.total = trip.out + trip.hold + trip.back
  // On one storm the camera goes over from part to part, which can be kilometres.
  } else trip.total = calm.matches ? 300 : from.state.example && state.example && reframed(from.state, state) ? 1500 : changed || reframed(from.state, state) ? 900 : 450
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
function render(layer, at, pose, quality, scale, {edge = -1e4, torn = 0, front = 0, side = 0} = {}, adrift = false) {
  layer.torn = torn
  size(layer, scale)
  layer.cut = [(edge - at.z) / at.alt.scale, (front - at.x) / at.alt.scale, side, (at.state.cloud === 'cirrostratus' ? SEEN * .8 : SEEN) / at.alt.scale]
  layer.slab = slabOf(at.state, at.alt)
  layer.height = Math.max(0, eyeOf(pose)[1])
  layer.engine.draw(lit(at.state, 'viewer-sky', air.base, air.top, layer.height),
    {position: toScene(eyeOf(pose), at), yaw: pose.yaw, pitch: pose.pitch, fov: pose.fov}, t, {quality, adrift, ...adrift ? {history: clamp(Math.exp(-beat() / BLUR), .4, .88)} : {}, known: torn || side ? '' : 'WHOLE', lightning: flicker(layer), ground: toScene([0, 0, 0], at)[1]})
  return layer.canvas
}
// Storms have lightning while one is on show by itself, not on a journey, and never
// for someone who asked for less motion.
function flicker(layer) {
  const on = !trip && !calm.matches
  return layer.flicker = clamp((layer.flicker ?? 0) + (on ? .1 : -.1), 0, calm.matches ? 0 : 1)
}
const mixed = (a, b, k) => ({base: a.base + (b.base - a.base) * k, top: a.top + (b.top - a.top) * k})

// Steady speed for the eye, gentle at both ends.
const soft = k => k * k * (3 - 2 * k)
// Once the camera has entered a layer (1) it has no edge any more.
const edged = k => k >= 1 ? {} : {edge: trip.edge, torn: 1 - ramp(k, .72, 1)}

function drawView(now) {
  raised = small.matches ? cover.up() : 0
  const due = !trip && !same(here.state, state)
  // Leave as soon as the size of the new cloud is known. The rest of it is built
  // piece by piece on the way.
  if (due && layers.ready) {
    if (!calm.matches && shapeReady(state.cloud, state.seed, state) || layers.live[1].engine.warm(state)) depart(now)
  }
  walk(now)
  drift(now)
  if (!trip) {
    // Dragging the sun changes the state without starting anything.
    if (!due) here.state = state
    // The camera already belongs to the new cloud.
    if (!due || !resting || stays()) { home = homePose(here); resting = chased(refocused(restPose(here), now), now) }
    const pose = resting, stands = JSON.stringify(pose)
    moving = stands !== place; place = stands
    air = mixed(here.alt, here.alt, 0)
    // The Earth is level below the view, wherever that has gone.
    centre = chase ? chase.centre : [here.x + pose.target[0] - home.target[0], here.z + pose.target[2] - home.target[2]]
    // With nothing changing, as when paused, the picture is done after a while.
    const look = JSON.stringify([here.state, pose, t, !!drag, !!focus, sky.width, sky.height])
    alike = look === shown ? alike + 1 : 0; shown = look
    let c
    if (alike < SETTLED || !stage.settled) {
      // Beside a plane the view never rests, and the clouds are close: they are drawn as on a journey.
      const ride = chase && (!paused || chase.near < 1)
      if (ride) soften(now, .3)
      c = render(layers.live[0], here, pose, drag || walking || focus || ride ? 0 : 1, ride ? sharpness : 1, {}, idle.on)
      show([c, null], 0, pose, here.state)
    }
    bar = here.alt
    meter(bar.base, bar.top); for (const f of frames) f(bar, pose)
    annotate(pose, null, 0)
    pointer(due || chase ? null : here, pose, sky.clientWidth, sky.clientHeight, c, cover.edges ?? edges)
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
  trip.start ??= now + trip.wait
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
  if (trip.warm) soften(now, SOFT)
  trip.seen = now
  const ms = now - trip.start, [A, B] = layers.live
  const came = (whole, least) => trip.warm ? clamp((ms - trip.late) / Math.max(least, whole - trip.late), 0, 1) : 0
  const k = trip.far ? clamp(ms / trip.total, 0, 1) : came(trip.total, Math.min(450, trip.total))
  const goal = chase ? chased(restPose(to), now) : same(to.state, state) || !resized(to.state, state) && !reframed(to.state, state) ? restPose(to) : (trip.goal ?? restPose(to))
  trip.goal = goal
  let pose, wide = 0
  if (trip.views) trip.wide = raised <= 0 ? trip.views[0] : raised >= 1 ? trip.views[1] : blend(...trip.views, raised)
  const shift = s => { centre = ['x', 'z'].map((d, i) => { const a = trip.wait ? from[d] : trip.centre[i]; return a + (to[d] - a) * s }) }
  if (!trip.far) {
    shift(k)
    const e = ease(clamp(ms / trip.total, 0, 1))
    pose = calm.matches ? null : chase ? goal : blend(trip.stays ? restPose(from) : trip.pose, goal, e)
    if (chase) centre = chase.centre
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
      : la ? glide(trip.pose, trip.wide, soft(u)) : track(trip.pose, trip.wide, trip.hinge, soft(u))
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
  resting = home = pose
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
    resting = goal; home = chase ? homePose(here) : goal
    layers.live.reverse()
    trip = null
  }
}
// A variety or a feature can ask for a view of its own.
const viewOf = s => { const {focus, distance, pitch, gaze, across} = lookOf(s, aspect()); return [focus, distance, pitch, gaze, across, scaleOf(s.cloud, s.species)].join() }
const reframed = (a, b) => isLayer(a) !== isLayer(b) || viewOf(a) !== viewOf(b)
const resized = (a, b) => a.cloud !== b.cloud || a.species !== b.species
// under: what throws a shadow on the ground.
function show(list, dissolve, pose, s = state, under = [here], alone, fades) {
  const eye = eyeOf(pose)
  planes = planesAt(t, eye, centre, under, chase?.plane)
  stage.show(list, dissolve, {...pose, eye, centre, place: placeAt(centre), t, planes}, skyAt(s.lighting, air.base, air.top, eye[1]), s, under, alone, fades)
}
function annotate(pose, journey, wide) {
  const w = sky.clientWidth, h = sky.clientHeight, eye = eyeOf(pose)
  ruler(pose, eye, journey ? wide : 0, w, h, journey?.plane)
  // Moved away, the scale is that of the cloud's new distance. Beside a plane it is the plane's.
  if (chase) { scaleBar(pose, h); return tags(journey, 0, () => [0, 0], nameOf) }
  const f = direction(pose.yaw, pose.pitch), ahead = !journey && home ? home.target.reduce((sum, v, i) => sum + (v - eye[i]) * f[i], 0) : pose.distance
  scaleBar(ahead > .2 * pose.distance && !isLayer(here.state) ? {...pose, distance: ahead} : pose, h)
  tags(journey, wide, p => project(pose, eye, p, w, h), nameOf)
}
const nameOf = s => { if (s.example) return `${FEATURES[s.example].name} on ${genera[genusOf(s.cloud)].name.toLowerCase()}`; const g = genera[genusOf(s.cloud)].name; return clouds[s.cloud].name === g ? [g, s.species].filter(Boolean).join(' ') : clouds[s.cloud].name }

// ---- Pictures of the other clouds (see thumbs.mjs) ----------------------------
export const shot = (img, opts) => showPicture(img, scene({seed: state.seed, lighting: state.lighting, ...opts}))

// ---- Pointer ----------------------------------------------------------------
// Dragging the sky orbits. Two fingers move the view over the land and zoom, and so does
// a trackpad. With a mouse, the right or middle button moves and the wheel zooms. The sun
// has its own control, or hold Shift.
let drag = null, apart = 0, sliding = false
const held = new Map()
const zoomBy = k => (moved(), chase) ? chase.zoom = clamp(chase.zoom * k, .5, 6) : zoom = Math.max(.3, Math.min(3, zoom * k))
// The middle of the fingers, and how far apart they are.
function grip() {
  const [a, b] = held.values()
  apart = b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0
  drag = a ? b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : a : null
}
// What is under the finger stays under it, at the distance of the cloud. Dragging down
// brings the land closer.
function slide(dx, dy) {
  const {distance, fov} = resting ?? base, k = 2 * Math.tan(fov * rad / 2) * distance / sky.clientHeight
  if (distance) move(-dx * k, dy * k)
}

// ---- Back to the cloud ----------------------------------------------------------
// Moving over the land leaves the point the view turns about somewhere else. A click or tap on
// the cloud puts it back there. The eye stays about where it is and turns to the cloud,
// and comes closer if it was far off. Under a layer the view turns on the spot, so there
// it only goes back to its height.
let focus = null
const placed = s => !isLayer(s) || !!s.example || !!resolve(s.cloud, s.species, marks(s)).hole
// Whether a click would change anything.
const drifted = () => !trip && !focus && !chase && same(here.state, state) && (placed(here.state) ? Math.hypot(...pan) : Math.abs(pan[2])) > .02
// Is there cloud within a few pixels of a place in the view?
const probe = document.createElement('canvas'), lens = probe.getContext('2d', {willReadFrequently: true})
// Far off, a cloud is a small thing to hit.
function onMiddle(x, y, r) {
  if (!placed(here.state) || !home) return false
  const eye = eyeOf(resting), f = direction(resting.yaw, resting.pitch), [a, b] = project(resting, eye, home.target, sky.clientWidth, sky.clientHeight)
  return home.target.reduce((sum, v, i) => sum + (v - eye[i]) * f[i], 0) > 0 && Math.hypot(a - x, b - y) < 14 + r
}
function onCloud(x, y, r) {
  const {canvas} = layers.live[0], w = sky.clientWidth, h = sky.clientHeight, k = canvas.width / w, n = probe.width = probe.height = 2 * r + 1
  if (onMiddle(x, y, r)) return true
  lens.drawImage(canvas, (x - r) * k, (y - r) * k, 2 * r * k, 2 * r * k, 0, 0, n, n)
  // The layer's alpha is how much of the sky shows through. Outside the picture there is none.
  const {data} = lens.getImageData(0, 0, n, n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const px = x - r + i, py = y - r + j
    if (px > 0 && py > 0 && px < w && py < h && data[4 * (j * n + i) + 3] < 215) return true
  }
  return false
}
// ---- Beside a plane ---------------------------------------------------------------
// A click or tap near a plane flies up to it and along with it. The view of the cloud
// waits where it was, and the next click goes back there.
let chase = null, planes = []
const LONG = .063               // a plane, km
function chased(rest, now) {
  if (!chase) return rest
  const c = chase, at = planeNow(c.plane, t), [e, n] = placeAt([at[0], at[2]]), [w, o, u, v] = LAND
  // Where the maps end, so does the ride.
  if (!c.back && (e < w || e > o || n < u || n > v)) unchase()
  const dt = now - (c.seen ?? now); c.seen = now
  if (!chase) return rest
  c.near = clamp(c.near + (c.back ? -1 : 1) * Math.min(50, dt) / c.ms, 0, 1)
  if (c.back && c.near <= 0) { chase = null; return rest }
  const fov = 36, distance = LONG / (.42 * 2 * Math.tan(fov * rad / 2) * Math.min(1.2, aspect())) * c.zoom, k = soft(c.near)
  // A little above the middle, clear of the controls.
  const close = {target: [at[0], at[1] - .06 * distance, at[2]], distance, yaw: c.yaw, pitch: c.pitch, fov}
  const level = [here.x + rest.target[0] - home.target[0], here.z + rest.target[2] - home.target[2]]
  c.centre = level.map((v, i) => v + (at[2 * i] - v) * k)
  return c.near >= 1 ? close : track(rest, close, at, k)
}
function startChase(plane) {
  const eye = eyeOf(resting), at = planeNow(plane, t), heading = Math.atan2(...plane.way)
  // From where it was seen, but not from right behind it or ahead of it.
  let yaw = resting.yaw
  const off = Math.atan2(Math.sin(yaw - heading), Math.cos(yaw - heading)), least = .6
  if (Math.abs(Math.sin(off)) < Math.sin(least)) yaw = heading + (Math.cos(off) > 0 ? least : Math.PI - least) * (off < 0 ? -1 : 1)
  if (calm.matches) leave()
  focus = null; speed = [0, 0, 0]; sky.classList.remove('back')
  // Up there the clouds cost two or three times as much to draw as from the ground.
  sharpness = clamp(.55 * Math.sqrt(24 / beat()), .3, .55)
  chase = {plane, yaw, pitch: -.1, zoom: 1, near: calm.matches ? 1 : 0, centre, ms: clamp(1100 + 260 * Math.log(Math.hypot(...at.map((v, i) => v - eye[i])) / .2), 1200, 3000)}
}
function unchase() {
  if (!chase || chase.back) return
  moved()
  // With the plane out of the view of the cloud, there is no way back that shows both.
  const rest = restPose(here), eye = eyeOf(rest), at = planeNow(chase.plane, t), f = direction(rest.yaw, rest.pitch), w = aspect()
  const ahead = at.reduce((sum, v, i) => sum + (v - eye[i]) * f[i], 0), [x, y] = project(rest, eye, at, w, 1)
  if (calm.matches || trip || ahead < 2 || x < -w / 2 || x > 1.5 * w || y < -.5 || y > 1.5) { leave(); chase = null } else chase.back = true
}
// The plane at a place in the view, or by the near part of its trail.
function planeBy(x, y, r) {
  if (trip || chase || !resting || !up) return null
  const w = sky.clientWidth, h = sky.clientHeight, eye = eyeOf(resting), f = direction(resting.yaw, resting.pitch)
  let best = null, least = 1
  for (const p of planes) {
    const d = p.at.map((v, i) => v - eye[i]), tail = Math.min(8, p.long * .4)
    const ahead = q => q.reduce((sum, v, i) => sum + (v - eye[i]) * f[i], 0), end = [p.at[0] - p.way[0] * tail, p.at[1], p.at[2] - p.way[1] * tail]
    if (p.weight < .5 || ahead(p.at) < .1) continue
    const [a, b] = project(resting, eye, p.at, w, h)
    if (a < 0 || b < 0 || a > w || b > h) continue
    let miss = Math.hypot(a - x, b - y) / r
    if (ahead(end) > .1) {
      const [u, v] = project(resting, eye, end, w, h), k = clamp(((x - a) * (u - a) + (y - b) * (v - b)) / ((u - a) ** 2 + (v - b) ** 2 + 1e-6), 0, 1)
      miss = Math.min(miss, Math.hypot(a + (u - a) * k - x, b + (v - b) * k - y) / r * 2.4)
    }
    // Not one that a cloud hides.
    const behind = isLayer(here.state) ? eye[1] < here.alt.base : !p.id.startsWith('storm') && Math.hypot(...d) > Math.hypot(...home.target.map((v, i) => v - eye[i]))
    if (miss < least && !(behind && clearAt(a, b) < .3)) { best = p; least = miss }
  }
  return best
}
// How much of the sky shows through at a place in the view.
function clearAt(x, y) {
  const {canvas} = layers.live[0], k = canvas.width / sky.clientWidth
  probe.width = probe.height = 1
  lens.drawImage(canvas, x * k - .5, y * k - .5, 1, 1, 0, 0, 1, 1)
  return lens.getImageData(0, 0, 1, 1).data[3] / 255
}
function refocus() {
  moved()
  const from = resting, eye = eyeOf(from), at = home.target
  if (placed(here.state)) {
    const [dx, dy, dz] = at.map((v, i) => v - eye[i]), bearing = Math.atan2(dx, dz)
    yaw += Math.atan2(Math.sin(bearing - yaw), Math.cos(bearing - yaw))
    pan = [0, 0, 0]; zoom = 1; pitch = restPitch()
    zoom = clamp(Math.hypot(dx, dy, dz) / homePose(here).distance, .5, 1.25)
    // The pitch that puts the eye at the height it has, but no lower than at rest.
    if (eye[1] > eyeOf(homePose(here))[1]) {
      let low = -1.2, high = pitch
      for (let i = 0; i < 20; i++) { pitch = (low + high) / 2; if (eyeOf(homePose(here))[1] > eye[1]) low = pitch; else high = pitch }
    }
  } else { pan = [pan[0], pan[1], 0]; pitch = restPitch() }
  if (calm.matches) return leave()
  const goal = restPose(here), way = Math.hypot(...eyeOf(goal).map((v, i) => v - eye[i])) / Math.max(1, goal.distance)
  focus = {from, start: null, ms: clamp(800 + 350 * way, 800, 1800)}
}
// The view on its way back. Whatever is dragged meanwhile changes where it is going.
function refocused(goal, now) {
  if (!focus) return goal
  focus.start ??= now
  const k = (now - focus.start) / focus.ms
  if (k >= 1) { focus = null; return goal }
  return placed(here.state) ? track(focus.from, goal, home.target, soft(k)) : glide(focus.from, goal, soft(k))
}
const placeIn = e => { const r = sky.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
let menu = false, felt = 0
addEventListener('pointerdown', () => menu = !!document.querySelector('.pop'), true)
sky.addEventListener('pointerup', e => {
  const finger = e.pointerType === 'touch'
  if (e.button || e.shiftKey || menu || !press) return
  if (Math.hypot(e.clientX - press[0], e.clientY - press[1]) > (finger ? 8 : 5) || e.timeStamp - press[2] > 400) return
  if (chase) { if (chase.back) chase.back = false; else unchase(); return }
  const plane = planeBy(...placeIn(e), finger ? 48 : 36)
  if (plane) return startChase(plane)
  if (!drifted() || !onCloud(...placeIn(e), finger ? 18 : 10)) return
  // The sheet of a phone stays up for this tap, and any other tap on the sky closes it.
  e.preventDefault(); sky.classList.remove('back'); refocus()
})
sky.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || held.size || e.timeStamp - felt < 90) return
  felt = e.timeStamp
  const at = placeIn(e), show = on => sky.classList.toggle('back', on)
  if (planeBy(...at, 36)) return show(true)
  if (!drifted()) return show(false)
  if (onMiddle(...at, 10)) return show(true)
  // Reading the picture at once would hold up every frame the GPU still has to do. The
  // cursor can wait for it.
  layers.live[0].peek(at[0] / sky.clientWidth, at[1] / sky.clientHeight, 10 / sky.clientWidth).then(clear => { if (felt === e.timeStamp && clear !== null) show(clear < 215 && drifted()) })
})

let press
sky.oncontextmenu = e => e.preventDefault()
sky.onpointerdown = e => { if (!held.size) { sliding = e.button === 1 || e.button === 2; sky.classList.toggle('moving', sliding); if (e.button === 1) e.preventDefault() } press = held.size ? null : [e.clientX, e.clientY, e.timeStamp]; held.set(e.pointerId, [e.clientX, e.clientY]); grip(); sky.setPointerCapture(e.pointerId) }
sky.onpointermove = e => {
  if (!held.has(e.pointerId)) return
  const [x, y] = drag ?? held.get(e.pointerId), gap = apart
  held.set(e.pointerId, [e.clientX, e.clientY]); grip()
  const dx = drag[0] - x, dy = drag[1] - y
  if (gap > 10 && apart > 10) zoomBy(gap / apart)
  if (sliding || held.size > 1) slide(dx, dy)
  else if (e.shiftKey) api.sun(state.bearing + dx * .25, state.elevation - dy * .15)
  // The near side of the cloud follows the pointer.
  else if (chase) { chase.yaw += dx * .004; chase.pitch = clamp(chase.pitch - dy * .004, -1.3, 1.3) }
  else { moved(); yaw += dx * .004; pitch = Math.max(-1.2, Math.min(1.2, pitch - dy * .004)) }
}
// On a phone, a tap on the sky hurries a journey along. With the sheet up it only
// puts the sheet away.
sky.addEventListener('pointerup', e => { if (small.matches && trip?.far && !cover.up() && press && Math.hypot(e.clientX - press[0], e.clientY - press[1]) < 8 && e.timeStamp - press[2] < 400) trip.rushed = true })
sky.onpointerup = sky.onpointercancel = e => { held.delete(e.pointerId); grip(); if (!held.size) { sliding = false; sky.classList.remove('moving') } }
// A mouse wheel turns in whole notches. A trackpad sends two fingers as a wheel without
// them, and a pinch as a wheel with Ctrl.
let notched = false, rolled = -1e4
sky.addEventListener('wheel', e => {
  e.preventDefault()
  if (e.timeStamp - rolled > 250) notched = e.deltaMode !== 0 || !e.deltaX && Math.abs(e.wheelDeltaY ?? 120) >= 120 && e.wheelDeltaY % 120 === 0
  rolled = e.timeStamp
  if (e.ctrlKey || e.metaKey) zoomBy(Math.exp(e.deltaY * .01))
  else if (notched) zoomBy(Math.exp(e.deltaY * (e.deltaMode ? 33 : 1) * .001))
  else slide(-e.deltaX, -e.deltaY)
}, {passive: false})
// W, A, S and D move the view over the land, and Q and E up and down, by where the keys are rather than what is
// printed on them. Faster with Shift.
const WAYS = {KeyW: [0, 1, 0], KeyS: [0, -1, 0], KeyA: [-1, 0, 0], KeyD: [1, 0, 0], KeyQ: [0, 0, .5], KeyE: [0, 0, -.5]}, keys = new Set()
let speed = [0, 0, 0], walked, walking = false
addEventListener('keydown', e => {
  if (!WAYS[e.code] || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input')) return
  keys.add(e.code); e.preventDefault()
})
addEventListener('keyup', e => { keys.delete(e.code); if (e.key === 'Meta') keys.clear(); fast = e.shiftKey })
addEventListener('keydown', e => fast = e.shiftKey)
addEventListener('blur', () => keys.clear())
addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.pop')) unchase() })
let fast = false
function walk(now) {
  const dt = Math.min(.05, (now - (walked ?? now)) / 1000), want = [0, 0, 0]
  walked = now
  for (const k of keys) WAYS[k].forEach((v, i) => want[i] += v)
  const long = Math.max(1, Math.hypot(...want)), pace = clamp(.4 * (resting?.distance ?? 5), .5, 12) * (fast ? 3 : 1) / long
  // It gathers speed and comes to rest rather than starting and stopping dead.
  const k = 1 - Math.exp(-dt / .14)
  speed = trip || chase ? [0, 0, 0] : speed.map((v, i) => v + (want[i] * pace - v) * k)
  walking = Math.hypot(...speed) > .002
  if (walking) move(...speed.map(v => v * dt)); else speed = [0, 0, 0]
}

// ---- What the controls may use ---------------------------------------------------
const watchers = new Set(), frames = new Set()
function emit() { for (const f of watchers) f() }
const SCALE_KEY = 'cloud-field-guide-scale'
let measured = true
try { measured = localStorage.getItem(SCALE_KEY) !== 'off' } catch {}
document.body.classList.toggle('plain', !measured)
export const api = {
  get state() { return state }, get yaw() { return chase ? chase.yaw : yaw }, get paused() { return paused }, get measured() { return measured },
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
  skyline: () => skylineOf(heightAt, placeAt(centre)),
  holdSun(on) { drag = on ? [0, 0] : null },
  shuffle: () => set({seed: Math.floor(Math.random() * 1000)}, {keepCamera: true}),
  pause() { paused = !paused; emit() },
  reset() { moved(); if (!trip && resting && home && astray(resting, home)) leave(); chase = null; resetCamera(); state = {...state, ...sunOf(state.lighting)} },
  measure() { measured = !measured; document.body.classList.toggle('plain', !measured); try { localStorage.setItem(SCALE_KEY, measured ? 'on' : 'off') } catch {}; emit() },
  still() {}
}

// ---- What there is to hear (see sound.mjs) ----------------------------------------
const SEA = -.118               // the sea lies this low, km, counted from the plain
const LOUD = .3, FAINT = .04    // a plane is at its loudest up to this far off, km, and below the second it is not heard
export function hearing() {
  if (!up || !resting) return null
  const eye = eyeOf(resting), f = direction(resting.yaw, resting.pitch), [e, n] = placeAt([eye[0], eye[2]]), land = heightAt(e, n)
  let plane = 0
  if (!paused) for (const p of planes) {
    const d = p.at.map((v, i) => v - eye[i]), far = Math.hypot(...d), ahead = d.reduce((sum, v, i) => sum + v * f[i], 0) / far
    // Behind the camera it is fainter than in the view.
    plane = Math.max(plane, p.weight * Math.min(1, LOUD / far) * (.5 + .5 * ramp(ahead, 0, .8)))
  }
  return {
    // The sun is down, or it is the moon. `night` comes on by degrees before that.
    dark: state.lighting === 'moon' || state.elevation < 0, night: state.lighting === 'moon' ? 1 : nightOf({direct: [1]}, state.elevation),
    // How high the camera is over the land, km. No birds sing out at sea.
    height: land < SEA ? Infinity : eye[1] - land,
    plane: Math.max(0, plane - FAINT) / (1 - FAINT)
  }
}

// ---- Run --------------------------------------------------------------------
// The loading screen (in index.html) clears once the first cloud has been drawn. Its words stay until a click.
// It shows the cloud that the app opens on, where that one stands: FILM is the middle of
// its picture and how wide that is, in parts of the height of the view when the lens is
// OPEN.fov. See scripts/make-loading.mjs.
const FILM = {at: [.0357, .0136], wide: .8586}
let up = false, seen = 0, asked = false, clear   // seen: when the view was
const cleared = new Promise(r => clear = r)
// The view shows behind the words first,
function unveil() {
  const picture = $('#veil div'), {height} = picture.firstElementChild.getBoundingClientRect()
  if (overHill() && !calm.matches) {
    // The two are a few pixels apart, depending on the window.
    const view = sky.getBoundingClientRect(), box = picture.getBoundingClientRect(), k = view.height * Math.tan(OPEN.fov * rad / 2) / Math.tan(resting.fov * rad / 2)
    const [x, y] = project(resting, eyeOf(resting), [0, 1.35, 0], view.width, view.height)
    picture.style.transform = `translate(${view.left + x + FILM.at[0] * k - box.left - box.width / 2}px, ${view.top + y - FILM.at[1] * k - box.top - height / 2}px) scale(${FILM.wide * k / box.width})`
    picture.style.transformOrigin = `50% ${picture.firstElementChild.clientHeight / 2}px`
  }
  window.loadingCloud?.postMessage('stop')
  seen = performance.now(); $('#loading').classList.add('seen')
  // The full maps of the land and the second engine keep the page busy. They come once this has faded.
  // With no click to wait for, they come after the controls instead.
  setTimeout(() => { window.loadingCloud?.terminate(); if (!entered) clear() }, 1100)
}
// The prompt is white, or dark on a pale sky. Called right after a frame is drawn, while the canvas still has it.
function inkOn() {
  const words = $('#loading button span')?.getBoundingClientRect(), view = sky.getBoundingClientRect(), k = sky.width / view.width
  if (!words) return
  const c = Object.assign(document.createElement('canvas'), {width: 16, height: 4}).getContext('2d', {willReadFrequently: true})
  c.drawImage(sky, (words.left - view.left) * k, (words.top - view.top) * k, words.width * k, words.height * k, 0, 0, 16, 4)
  const light = c.getImageData(0, 0, 16, 4).data.reduce((sum, v, i) => sum + (v / 255) ** 2.2 * [.2126, .7152, .0722, 0][i % 4], 0) / 64
  $('#loading').classList.toggle('pale', light > .4)
}
// and after the click the controls come. Later visits have no click.
function reveal() {
  const screen = $('#loading'), {classList} = document.body
  up = true; status.hidden = status.classList.contains('quiet'); $('#ui').inert = false
  classList.add('up', 'arriving'); screen.classList.add('done')
  setTimeout(() => { screen.remove(); classList.remove('arriving'); clear() }, 1850)
}
export async function start() {
  meter = createMeter($('#meter')); ruler = createRuler($('#ruler')); scaleBar = createScaleBar($('#scale')); tags = createTags($('#tags')); pointer = createPointer($('#pointer'), id => FEATURES[id].name)
  try {
    stage = createStage(sky)
    layers = {live: [], ready: false}
    // The code is about a seventh of the wait. The rest is almost all one file.
    loadingAt(.14)
    layers.live[0] = await createLayer(part => loadingAt(.14 + .84 * part), state)
    loadLand(cleared)
    function resize() {
      const w = sky.clientWidth, h = sky.clientHeight
      const s = Math.min(devicePixelRatio, Math.sqrt(1e6 / (w * h)))
      sky.width = Math.round(w * s); sky.height = Math.round(h * s)
      const p = pitch, y = yaw, z = zoom, moved = pan
      measureArea()
      resetCamera(); pitch = p; yaw = y; zoom = z; pan = moved; shown = ''
    }
    new ResizeObserver(resize).observe(sky)
    resize(); resetCamera(); emit()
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
      // The first frame takes the longest. The loading screen stays until the GPU has finished it.
      // On a fast connection it stays a little longer, to be read.
      if (last && !seen) {
        if (stage.waiting() && now - last < 3000) return requestAnimationFrame(tick)
        loadingAt(1)
        if (loadingHeld(SHOW)) { last = now; return requestAnimationFrame(tick) }
        unveil()
      }
      // Never more than two frames ahead of the GPU.
      if (stage.waiting() > 1 && now - last < 500) return requestAnimationFrame(tick)
      const ask = seen && !asked && !loadingHeld() && now - seen > 900
      if (ask) { asked = true; loadingReady(reveal) }
      if (last && (!trip || trip.warm) && beats.push(now - last) > 7) beats.shift()
      if (!paused && seen) t += Math.min(.1, (now - (last ?? now)) / 1000)
      last = now
      drawView(now)
      if (ask) inkOn()
      if (up && !drag && (!moving || idle.on) && !trip && layers.ready && same(here.state, state)) workOnPictures()
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    // The journeys need a second renderer. The first cloud need not wait.
    // Compiling it would make the loading screen stutter, so that is done while it waits for the click.
    await cleared
    layers.live[1] = await createLayer()
    layers.ready = true
  } catch (e) {
    if (!seen) return loadingFailed(e.message)
    status.hidden = false; status.classList.remove('quiet'); status.textContent = e.message
  }
}
