// Where each cloud sits in the real sky, and what that does to the light.
// The engine draws every cloud near its own origin, in kilometres. Here the
// drawn volume is measured and lifted to a typical height for its genus, so
// heights follow the drawn shape. The bases and scales below are authored.
import {lighting, resolve} from './vendor/engine/index.mjs'
import {grid} from './vendor/engine/forms.mjs'
import {shapeOf} from './vendor/engine/shapes.mjs'

// WMO levels for temperate regions. They overlap between 5 and 7 km.
// https://cloudatlas.wmo.int/en/some-useful-concepts-levels.html
export const LEVEL_KM = {High: [5, 13], Middle: [2, 7], Low: [0, 2]}

// Typical base of each family, km above the ground.
const BASE = {
  cirrus: 8.5, cirrocumulus: 7.5, cirrostratus: 8,
  altocumulus: 3.8, lenticular: 4, altostratus: 3.5, nimbostratus: 1.5,
  stratocumulus: 1, sea: .8, stratus: .2, cumulus: 1,
  cumulonimbus: .8, supercell: .8
}

// Real km per scene km. The engine draws fair-weather cumulus, shallow layers
// and lenses larger than life to fill the view; deep convection is life size,
// and so is the great roll of a volutus. A supercell is half as large again as
// drawn: its top stands well above the planes, near 16 km.
const SCALE = {
  supercell: 1.5,
  cumulus: {humilis: .35, mediocris: .5, congestus: .75, fractus: .4},
  stratocumulus: {volutus: 1, other: .5}, sea: .5, lenticular: .5, altocumulus: {lenticularis: .6, volutus: .6}
}
export const scaleOf = (cloud, species) => {
  const s = SCALE[cloud]
  return typeof s === 'number' ? s : s?.[species] ?? s?.other ?? 1
}

const HANGING = ['murus', 'cauda', 'pannus', 'flumen']
const measured = new Map()
// {base, top}: km above the ground. {y0}: the scene height of that base.
// {scale}: real km per scene km.
export function altitudeOf({cloud, species, varieties = [], features, seed = 18}) {
  const key = [cloud, species, varieties, features, seed].join('|')
  if (measured.has(key)) return measured.get(key)
  // What hangs below the base of a storm does not raise it, so it stands still from one
  // feature to the next.
  const own = cloud === 'cumulonimbus' ? features?.filter(f => !HANGING.includes(f)) : features
  const {data} = shapeOf(cloud, seed, {species, varieties, features: own})
  const {span, center, base: high} = resolve(cloud, species, [...varieties, ...features ?? []]), [nx, ny] = grid
  const rows = new Float64Array(ny)
  let total = 0
  for (let i = 0; i < data.length; i++) if (data[i] > 127) { rows[Math.floor(i / nx) % ny]++; total++ }
  const height = j => ((j + .5) / ny - .5) * span[1] + center
  // Ignore stray wisps: 1% of the volume below, 0.1% above.
  let sum = 0, y0 = null, y1 = height(ny - 1)
  for (let j = 0; j < ny; j++) {
    sum += rows[j]
    if (y0 === null && sum > .01 * total) y0 = height(j)
    if (sum >= .999 * total) { y1 = height(j); break }
  }
  y0 ??= center
  const base = high ?? BASE[cloud] ?? 1, scale = scaleOf(cloud, species)
  const out = {base, top: base + Math.max(.1, (y1 - y0) * scale), y0, scale}
  measured.set(key, out)
  return out
}

// Sky multipliers at the ground, in the middle level and near the tropopause.
// Thick low air is pale and milky; thin high air is dark and saturated.
const STOPS = [
  {km: 0,  zenith: [5, 3, 1.7],      horizon: [1.3, 1.04, .84], below: [2.3, 1.5, .8],  mist: 1.35, pale: .2},
  {km: 4.5, zenith: [1.3, 1.2, 1.1], horizon: [.92, .95, .97],  below: [1, 1, 1],       mist: 1,    pale: .03},
  {km: 12, zenith: [.35, .3, .36],   horizon: [.3, .45, .68],   below: [.4, .55, .82],  mist: .6,   pale: 0}
]
const mix = (a, b, k) => Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * k) : a + (b - a) * k
function air(km, part) {
  const i = km < STOPS[1].km ? 0 : 1, a = STOPS[i], b = STOPS[i + 1]
  return mix(a[part], b[part], Math.max(0, Math.min(1, (km - a.km) / (b.km - a.km))))
}
const times = (a, b) => a.map((x, i) => x * b[i])

// The sky behind a cloud reaching from base to top. Overhead takes the air at
// its top and the view down takes the air at its base, so a tall cloud stands
// in the whole gradient while a thin layer has the sky of its own height.
// Above the weather the sky darkens with the air that is left over the eye.
export function skyAt(id, base, top, eye = 0) {
  const lamp = lighting[id], mid = (base + top) / 2, pale = air(top, 'pale'), left = Math.exp(-Math.max(0, eye - 12) / 9)
  return {...lamp,
    zenith: times(lamp.zenith, air(top, 'zenith')).map((x, i) => (x + lamp.sky[i] * pale) * left),
    horizon: times(lamp.horizon, air(mid, 'horizon')),
    below: times(lamp.below, air(base, 'below')),
    mist: lamp.mist * air(mid, 'mist')}
}
// The engine looks lights up by name in its catalog. These two private slots
// are not enumerable, so they never show up as a lighting choice.
for (const slot of ['viewer-sky', 'viewer-thumb'])
  Object.defineProperty(lighting, slot, {value: {...lighting.alpine}, writable: true, configurable: true})
export function lit(state, slot, base, top, eye) {
  lighting[slot] = skyAt(state.lighting, base, top, eye)
  return {...state, lighting: slot}
}
