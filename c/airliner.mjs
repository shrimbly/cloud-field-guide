// The airliner up close: a Boeing 787-9 in the colours of Air New Zealand, built here from
// its real measures in metres: x to its right, y up, z ahead, with the middle at zero.
// It is drawn as a mesh into a small picture of its own, just as large as the plane is on
// screen, which the sky then lays over everything behind it (see planes.mjs).
import {build} from './ground.mjs'

export const LENGTH = 62.8, SPAN = 60.1
const NOSE = LENGTH / 2, WIDE = 2.885, TALL = 2.985
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k
// Runs through [at, value] pairs.
const along = (list, x) => { let i = 1; while (i < list.length - 1 && x > list[i][0]) i++; const [a, p] = list[i - 1], [b, q] = list[i]; return mix(p, q, clamp((x - a) / (b - a), 0, 1)) }
const round = (d, long, power) => (1 - (1 - clamp(d / long, 0, 1)) ** 2) ** power

// The body: how high its top and bottom are and how wide it is, by the distance from the nose.
export function bodyAt(d) {
  const tip = -.75, e = clamp((d - 41) / (LENGTH - 41), 0, 1), rise = e * e * (1.9 - .9 * e)
  return {
    top: tip + (TALL - tip) * round(d, 10.5, .68) - .95 * e ** 2.4,
    foot: tip - (TALL + tip) * round(d, 6.5, .52) + (TALL + 1.35) * rise,
    half: WIDE * round(d, 8.5, .56) * (1 - .93 * e ** 1.9)
  }
}
// The wing by the distance from the middle: its front edge, its chord and its height. It bends up in flight.
const FRONT = [[0, 12.7], [2.9, 10.8], [26.6, -5.6], [28.6, -8.1], [30.05, -10.9]], CHORD = [[0, 14.2], [2.9, 12.6], [10, 7.9], [26.6, 2.5], [28.6, 1.7], [30.05, .45]]
export const wingHeight = x => -1.75 + .05 * Math.max(0, x - 2.9) + .0034 * Math.max(0, x - 2.9) ** 2
const ENGINE = {x: 9.9, y: -3.35}
// The front edge of the fin: [height, z] at its foot and its top.
const RAKE = [[1.6, -18.9], [11.6, -28.5]]
export const PART = {body: 0, fin: 1, wing: 2, cowl: 3, dark: 4, metal: 5, tail: 6}

function mesh() {
  const at = [], faces = []
  // A patch of nu by nv, bent by f. Normals come from its slopes.
  const patch = (nu, nv, part, f) => {
    const first = at.length / 7
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv, p = f(u, v), h = 1e-3, [a, b, c, d] = [f(Math.min(1, u + h), v), f(Math.max(0, u - h), v), f(u, v + h), f(u, v - h)]
      const s = a.map((x, k) => x - b[k]), t = c.map((x, k) => x - d[k])
      const n = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]], long = Math.hypot(...n) || 1
      at.push(...p, ...n.map(x => x / long), part)
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = first + i * (nv + 1) + j, b = a + nv + 1; faces.push(a, b, a + 1, a + 1, b, b + 1) }
  }
  const turn = 2 * Math.PI
  patch(110, 48, PART.body, (u, v) => {
    // Rings stand close together at both ends, where the shape changes.
    const d = LENGTH * (u < .3 ? .16 * (u / .3) ** 1.8 : .16 + .84 * (u - .3) / .7), {top, foot, half} = bodyAt(d), a = v * turn
    return [half * Math.sin(a), (top + foot) / 2 + (top - foot) / 2 * Math.cos(a), NOSE - d]
  })
  // The fairing where the wings meet the body.
  patch(24, 24, PART.body, (u, v) => { const s = Math.cos(u * Math.PI), r = Math.sqrt(Math.max(0, 1 - s * s)) ** .7, a = v * turn; return [3.15 * r * Math.sin(a), -2.05 + 1.5 * r * Math.cos(a), 3.6 + 11.5 * s] })
  // A blade with the section of a wing. where(s) gives the front edge, the chord, and how thick it is.
  const blade = (n, part, where) => patch(n, 28, part, (s, v) => {
    const {front, chord, thick, side} = where(s), c = .5 * (1 + Math.cos(v * turn)), up = v % 1 < .5 && v > 0 ? 1 : -1
    const t = 5 * thick * (.2969 * Math.sqrt(c) - .126 * c - .3516 * c * c + .2843 * c ** 3 - .1036 * c ** 4) * up
    return front.map((x, k) => x + side[k] * t * chord - (k === 2 ? c * chord : 0))
  })
  for (const side of [-1, 1]) {
    blade(48, PART.wing, s => { const x = 30.05 * (1 - (1 - s) ** 1.25); return {front: [side * x, wingHeight(x), along(FRONT, x)], chord: along(CHORD, x), thick: mix(.13, .09, s), side: [0, 1, 0]} })
    blade(12, PART.tail, s => ({front: [side * (.6 + 9.3 * s), 1.35 + .95 * s, mix(-22.6, -28.9, s) - (s > .96 ? 8 * (s - .96) : 0)], chord: mix(6.2, 2.3, s) - (s > .96 ? 8 * (s - .96) : 0), thick: .1, side: [0, 1, 0]}))
    // Engines: the cowl with its lip, the dark inside with the fan, and the core behind.
    const ring = (part, n, list) => patch(n, 40, part, (u, v) => { const [z, r] = [0, 1].map(k => along(list.map((p, i) => [i / (list.length - 1), p[k]]), u)), a = v * turn; return [side * ENGINE.x + r * Math.sin(a), ENGINE.y + r * Math.cos(a), z] })
    ring(PART.metal, 6, [[11.5, 1.42], [11.85, 1.5], [11.95, 1.58], [11.85, 1.67], [11.55, 1.75]])
    ring(PART.cowl, 14, [[11.55, 1.75], [10.8, 1.85], [9.8, 1.9], [8.8, 1.88], [7.6, 1.76], [6.6, 1.6], [5.8, 1.45]])
    ring(PART.dark, 4, [[11.5, 1.42], [10.4, 1.38], [10.35, .35]])
    ring(PART.cowl, 4, [[10.35, .42], [10.7, .3], [10.95, .14], [11, .001]])
    ring(PART.dark, 3, [[5.8, 1.45], [6.4, 1.35], [6.5, .9]])
    ring(PART.dark, 6, [[6.5, 1.02], [5.6, .9], [4.8, .68], [4.8, .45], [3.7, .02]])
    // The pylon.
    patch(8, 12, PART.cowl, (u, v) => { const a = v * turn, z = mix(10, 1.8, u); return [side * ENGINE.x + .24 * Math.sin(a) * Math.sin(Math.PI * Math.min(1, u + .12)), mix(ENGINE.y + mix(1.8, 1.55, u), wingHeight(9.9) + (z > 6 ? -.35 - .1 * (z - 6) : -.15), .5 + .5 * Math.cos(a)), z] })
  }
  blade(20, PART.fin, s => ({front: [0, mix(RAKE[0][0], RAKE[1][0], s), mix(RAKE[0][1], RAKE[1][1], s) - (s > .95 ? 14 * (s - .95) : 0)], chord: mix(8.6, 2.6, s) - (s > .95 ? 14 * (s - .95) : 0), thick: .1, side: [1, 0, 0]}))
  return {at: new Float32Array(at), faces: new Uint16Array(faces)}
}

// ---- The paint ---------------------------------------------------------------------
// One picture for all of it: the left side of the body on top, the right side under it, and
// the fin below, both as seen from the side.
const PX = 48, W = 3072, ROW = 312, HIGH = 1152, FIN = {z: -31.5, y: 1.5, wide: 16, high: 10.5}
export const SHEET = {PX, W, ROW, HIGH, FIN}
// Capitals in a box 1 high, each [width, thick strokes, thin strokes], as the name has them.
const LETTERS = {
  A: [.98, 'M.5 .97L.86 0', 'M.03 0L.46 1M.17 .3L.74 .3'], I: [.2, 'M.1 0L.1 1', ''], R: [.76, 'M.1 0L.1 1M.36 .48L.72 0', 'M.1 .95L.36 .95C.72 .95 .72 .5 .36 .5L.1 .5'],
  N: [.92, 'M.1 .98L.82 .02', 'M.06 0L.06 1M.86 0L.86 1'], E: [.64, 'M.1 0L.1 1', 'M.1 .95L.62 .95M.1 .52L.56 .52M.1 .05L.62 .05'], W: [1.3, 'M.08 1L.38 0M.66 1L.94 0', 'M.36 0L.66 1M.94 0L1.26 1'],
  Z: [.8, 'M.7 .97L.1 .03', 'M.06 .95L.74 .95M.04 .05L.78 .05'], L: [.6, 'M.1 0L.1 1', 'M.1 .05L.6 .05'], D: [.88, 'M.1 0L.1 1', 'M.1 .95L.3 .95C1 .95 1 .05 .3 .05L.1 .05'], ' ': [.3, '']
}
function write(c, text, x, y, high) {
  c.lineJoin = 'miter'; c.miterLimit = 3; c.lineCap = 'butt'
  for (const l of text) {
    const [wide, ...pens] = LETTERS[l]
    pens.forEach((d, i) => { const path = new Path2D(); path.addPath(new Path2D(d), new DOMMatrix([high, 0, 0, high, x, y])); c.lineWidth = high * [.2, .1][i]; c.stroke(path) })
    x += (wide + .13) * high
  }
}
const BLACK = '#08090a', WHITE = '#f4f5f5'
export function paint() {
  const canvas = Object.assign(document.createElement('canvas'), {width: W, height: HIGH}), c = canvas.getContext('2d')
  c.fillStyle = WHITE; c.fillRect(0, 0, W, HIGH)
  for (const side of [0, 1]) {
    c.save(); c.beginPath(); c.rect(0, side * ROW, W, ROW); c.clip()
    // Metres, y up, z ahead to the right, as the right side shows it.
    c.translate(W / 2, (side + .5) * ROW); c.scale(PX, -PX)
    body(c)
    // The name reads from left to right on both sides.
    c.save(); c.strokeStyle = BLACK
    if (side) write(c, 'AIR NEW ZEALAND', 4.6, 1.05, 1.24); else { c.scale(-1, 1); write(c, 'AIR NEW ZEALAND', -22.4, 1.05, 1.24) }
    c.restore(); c.restore()
  }
  c.save(); c.beginPath(); c.rect(0, 2 * ROW, FIN.wide * PX, FIN.high * PX); c.clip()
  c.translate(-FIN.z * PX, 2 * ROW + (FIN.y + FIN.high) * PX); c.scale(PX, -PX); fin(c)
  c.restore()
  return canvas
}
// The marks, measured from a photo of the real plane: [z, height above the middle], as it
// shows from the side and LEAN radians below. LEAVES: both ends of the foot, and the tip.
const LEAN = .3
const EDGE = [[-12.49, 3.06], [-9.4, 1.52], [-6.32, -0.41], [-3.08, -1.87]]
const STEM = [[-10.05, -2.91], [-11.68, -1.65], [-13.46, -0.67], [-15.41, 0.12], [-17.35, 0.73], [-19.14, 1.3], [-20.6, 1.78], [-22.06, 2.53], [-22.79, 3.23], [-23.03, 3.52], [-23.06, 3.24], [-22.62, 2.69], [-21.97, 2.12], [-20.6, 1.5], [-18.49, 0.67], [-17.03, 0.2], [-15.89, -0.1], [-14.76, -0.62], [-13.3, -1.41], [-12.32, -2.35], [-11.19, -2.95]]
const ARCH = [[-11.72, -1.65], [-11.77, 0.63], [-12.03, 2.34], [-12.81, 2.66], [-14.43, 2.94], [-16.05, 2.97], [-17.68, 2.86], [-19.3, 2.69], [-20.6, 2.67], [-21.73, 2.84], [-22.54, 3.37], [-23.19, 4.18], [-23.42, 4.48], [-23.48, 3.78], [-23.19, 3.12], [-22.9, 3.43]]
const SPIKES = [[-11.72, -1.65], [-13.14, -0.85], [-14.56, -0.1], [-15.86, 0.37], [-17.06, 0.72], [-17.92, 0.97], [-18.78, 1.25], [-19.54, 1.49], [-20.3, 1.73], [-20.92, 1.97], [-21.49, 2.24], [-22.02, 2.56], [-22.51, 2.96], [-22.9, 3.43]]
const TOPS = [[-12.49, 2.12], [-14.11, 2.56], [-15.49, 2.72], [-16.62, 2.68], [-17.56, 2.61], [-18.36, 2.53], [-19.17, 2.47], [-19.95, 2.48], [-20.68, 2.53], [-21.2, 2.6], [-21.76, 2.78], [-22.3, 3.16], [-22.74, 3.54]]
const LEAVES = [[-12.24, -2.4, -13.46, -1.34, -13.82, -3.04], [-13.7, -1.23, -14.89, -0.59, -15.08, -2.98], [-15.16, -0.44, -16.05, -0.11, -16.62, -2.66], [-16.51, 0.01, -17.22, 0.24, -17.76, -1.84], [-17.45, 0.32, -18.26, 0.6, -18.68, -1.23], [-18.46, 0.67, -19.1, 0.87, -19.49, -0.71], [-19.3, 0.91, -19.88, 1.15, -20.39, -0.13], [-20.03, 1.22, -20.53, 1.44, -21.12, 0.35], [-20.6, 1.5, -21.21, 1.74, -21.76, 0.83], [-21.31, 1.77, -21.81, 2.02, -22.38, 1.27], [-21.83, 2.05, -22.25, 2.3, -22.87, 1.69], [-22.28, 2.33, -22.61, 2.61, -23.24, 2.15], [-22.61, 2.61, -22.82, 2.84, -23.32, 2.48], [-22.79, 2.83, -22.96, 3.08, -23.35, 2.76]]
// The koru in two halves, each a straight bar and a frond of curves, three spots to a curve.
const KORU = [
  [[-24.73, 6.11], [-25.3, 6.92], [-25.95, 8.04], [-26.52, 8.39], [-27, 8.74], [-28.09, 8.71], [-28.41, 8.16], [-28.74, 7.57], [-28.46, 6.94], [-27.86, 6.88], [-27.41, 6.86], [-27.17, 7.12], [-27.23, 7.5], [-27.29, 7.81], [-27.65, 7.88], [-27.93, 7.53], [-28.14, 7.82], [-27.9, 8.18], [-27.49, 8.16], [-27, 8.14], [-26.68, 7.75], [-26.44, 7.41], [-25.79, 6.6], [-29, 6.51], [-28.79, 6]],
  [[-24.65, 5.87], [-28.71, 5.77], [-28.5, 5.27], [-25.46, 5.37], [-25.59, 4.7], [-25.87, 4.06], [-26.31, 3.9], [-26.68, 3.81], [-26.92, 4.11], [-26.81, 4.35], [-26.6, 4.14], [-26.19, 4.24], [-26.14, 4.59], [-26.14, 4.97], [-26.68, 5.11], [-27, 4.93], [-27.38, 4.7], [-27.44, 4.05], [-27.12, 3.71], [-26.68, 3.29], [-26.03, 3.39], [-25.71, 3.81], [-25.22, 4.43], [-24.98, 5.15], [-24.65, 5.87]]
]
// From what the photo shows to the height on the plane: round the body, or straight up the fin.
const onBody = ([z, h]) => { const {top, foot} = bodyAt(NOSE - z), mid = (top + foot) / 2, r = (top - foot) / 2; return [z, mid + r * Math.sin(Math.max(-Math.PI / 2, Math.asin(clamp((h - mid) / r, -1, 1)) - LEAN))] }
const onFin = ([z, h]) => [z, h / Math.cos(LEAN)]
// A smooth line on through the spots.
const thread = (c, spots) => spots.slice(1).forEach((b, i) => { const a = spots[i], o = spots[i - 1] ?? a, d = spots[i + 2] ?? b; c.bezierCurveTo(a[0] + (b[0] - o[0]) / 6, a[1] + (b[1] - o[1]) / 6, b[0] - (d[0] - a[0]) / 6, b[1] - (d[1] - a[1]) / 6, ...b) })
// The silver fern: a bent stem, a row of leaves under it, and over it the gaps between the leaves.
function fern(c, on) {
  c.fillStyle = WHITE
  const stem = STEM.map(on)
  c.beginPath(); c.moveTo(...stem[0]); thread(c, stem.slice(0, 10)); thread(c, stem.slice(9)); c.fill()
  for (const [a, b, p, q, x, y] of LEAVES) {
    const [from, to, tip, near, far] = [[a, b + .14], [p, q + .14], [x, y], [a + (x - a) * .1, b + (y - b) * .55], [p + (x - p) * 1.15, q + (y - q) * .55]].map(on)
    c.beginPath(); c.moveTo(...from); c.quadraticCurveTo(...near, ...tip); c.quadraticCurveTo(...far, ...to); c.fill()
  }
  c.beginPath(); c.moveTo(...on(ARCH[0])); thread(c, ARCH.slice(0, 13).map(on)); thread(c, ARCH.slice(12).map(on))
  for (let i = TOPS.length - 1; i >= 0; i--) {
    const [a, b] = [SPIKES[i], SPIKES[i + 1]], top = TOPS[i], gap = b[0] - a[0], low = (a[1] + b[1]) / 2, y = low + (top[1] - low) * .75
    c.lineTo(...on([b[0] - .1 * gap, b[1]]))
    c.quadraticCurveTo(...on([b[0] + .16 * gap, y]), ...on(top)); c.quadraticCurveTo(...on([a[0] + .08 * gap, y]), ...on([a[0] + .1 * gap, a[1]]))
  }
  c.fill()
}
function body(c) {
  const edge = EDGE.map(onBody)
  c.fillStyle = BLACK; c.beginPath(); c.moveTo(edge[0][0] - .6, 3.4); c.lineTo(...edge[0]); thread(c, edge); c.lineTo(-1.2, -3.4); c.lineTo(-33, -3.4); c.lineTo(-33, 3.4); c.fill()
  fern(c, onBody)
  // The bare metal of the tail cone.
  c.fillStyle = '#8d8a86'; c.fillRect(-33, -4, 3.1, 8)
  // Doors, and the windows of the flight deck.
  c.strokeStyle = '#a9aeb2'; c.lineWidth = .035
  for (const z of [24.4, 11.9, -5.9, -19.8]) { c.beginPath(); c.roundRect(z - .55, -.75, 1.1, 2.05, .2); c.stroke() }
  c.fillStyle = '#0b0d10'
  c.beginPath(); c.moveTo(30.05, .62); c.lineTo(29.0, 1.52); c.lineTo(28.55, 1.6); c.lineTo(28.5, .72); c.lineTo(29.2, .6); c.fill()
  c.beginPath(); c.moveTo(28.38, 1.6); c.lineTo(27.5, 1.62); c.quadraticCurveTo(26.75, 1.45, 26.6, 1.0); c.lineTo(28.33, .74); c.fill()
}
function fin(c) {
  c.fillStyle = BLACK; c.fillRect(-40, 0, 60, 20)
  fern(c, onFin)
  // The bare front edge.
  c.fillStyle = '#9a9da0'; c.beginPath(); [0, 1].forEach(k => [0, 1].forEach(i => { const j = i ^ k, [y, z] = RAKE[j]; c.lineTo(z - .34 * k, y) })); c.fill()
  c.fillStyle = WHITE
  KORU.forEach((mark, i) => {
    const m = mark.map(onFin), bends = [[1, 22], [4, 25]][i]
    c.beginPath(); c.moveTo(...m[0])
    for (let j = 1; j < m.length;) if (j >= bends[0] && j < bends[1]) { c.bezierCurveTo(...m[j], ...m[j + 1], ...m[j + 2]); j += 3 } else c.lineTo(...m[j++])
    c.fill()
  })
}
// ---- Drawing -----------------------------------------------------------------------
const VERTEX = `#version 300 es
layout(location=0) in vec3 at;layout(location=1) in vec3 normal;layout(location=2) in float part;
uniform vec3 eye;                        // in metres, in the frame of the plane
uniform mat3 view;                       // from that frame to right, up and ahead of the camera
uniform vec4 lens;                       // the scale of the picture across and up, the near and far plane
out vec3 p;out vec3 n;flat out int kind;
void main(){
  p=at;n=normal;kind=int(part+.5);
  vec3 q=view*(at-eye);
  gl_Position=vec4(q.x*lens.x,q.y*lens.y,(q.z*(lens.w+lens.z)-2.*lens.w*lens.z)/(lens.w-lens.z),q.z);
}`
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D paintTex;
uniform vec3 eye,sun,beam,skylight,zenith,horizon,below;
uniform float night;
in vec3 p;in vec3 n;flat in int kind;
out vec4 frag;
vec3 film(vec3 x){vec3 v=x*(1.32*x+.159)/(x*(1.32*x+.95)+.224);return pow(max(v,vec3(0)),vec3(.48));}
vec3 linear(vec3 c){return pow(c,vec3(2.2));}
// A soft edge a pixel wide.
float inside(float d){return clamp(.5-d/max(1e-4,fwidth(d)),0.,1.);}
void main(){
  vec3 v=normalize(p-eye),m=normalize(n);
  if(dot(m,v)>0.)m=-m;
  vec3 paint=vec3(.8);float gloss=1.,glow=0.;
  if(kind==${PART.body}){
    vec2 uv=vec2(p.z*${PX}.+${W / 2}.,(p.x>0.?1.5:.5)*${ROW}.-p.y*${PX}.)/vec2(${W}.,${HIGH}.);
    paint=linear(texture(paintTex,uv).rgb);
    // Windows, .61 m apart, but not where the doors and the wing box are.
    float cell=(fract(p.z/.61)-.5)*.61;
    vec2 d=abs(vec2(cell,p.y-.6))-vec2(.07,.15);
    float hole=inside(length(max(d,0.))-.075),row=step(-21.5,p.z)*step(p.z,24.6)*step(1.5,abs(p.x));
    for(int i=0;i<4;i++)row*=step(.85,abs(p.z-vec4(24.4,11.9,-5.9,-19.8)[i]));
    // Too small to tell apart, they are a faint line.
    float fine=smoothstep(.5,.15,fwidth(p.z));
    hole=mix(.32*inside(abs(p.y-.6)-.22),hole,fine)*row;
    paint=mix(paint,vec3(.012,.014,.018),hole);glow=hole*step(.32,fract(sin(floor(p.z/.61)*12.9+step(0.,p.x)*7.)*437.5));
  }else if(kind==${PART.fin}){
    vec2 uv=vec2((p.z-(${FIN.z}))*${PX}.,${2 * ROW}.+(${(FIN.y + FIN.high).toFixed(1)}-p.y)*${PX}.)/vec2(${W}.,${HIGH}.);
    paint=linear(texture(paintTex,uv).rgb);
  }else if(kind==${PART.wing}){
    paint=vec3(.42,.44,.46);gloss=.6;
    // The seams of the flaps and ailerons.
    float x=abs(p.x);
    paint*=1.-.35*inside(abs(fract((x-3.)/6.7)-.5)*6.7-.03)*step(4.,x)*step(m.y,2.);
  }else if(kind==${PART.dark}){
    float a=atan(p.y+${-ENGINE.y},abs(p.x)-${ENGINE.x});
    paint=vec3(.03)*(1.+.6*sin(a*18.));gloss=.2;
  }else if(kind==${PART.metal}){paint=vec3(.55,.55,.56);gloss=3.;}
  else if(kind==${PART.tail})paint=vec3(.6);
  else paint=vec3(.8);
  float face=max(0.,dot(m,sun));
  // The wings shade what is under them, and the body shades itself.
  float shade=1.;
  if(kind!=${PART.wing}&&p.y<-1.5&&p.z<9.&&p.z>-9.)shade=mix(1.,.35,step(.2,sun.y));
  vec3 around=mix(below*.9+beam*max(0.,sun.y)*.16,skylight*.75,.5+.5*m.y);
  vec3 light=beam*face*shade*.62+around*mix(1.,.8,1.-shade);
  vec3 c=paint*light;
  // The clear coat mirrors the sky and the sun.
  vec3 r=reflect(v,m);
  float f=.04+.8*pow(1.-max(0.,-dot(v,m)),5.);
  vec3 mirror=r.y>0.?mix(horizon,zenith,smoothstep(0.,.5,r.y)):mix(horizon,below+beam*.12,smoothstep(0.,-.3,r.y));
  c+=min(.9,f*gloss)*mirror*.8;
  float s=max(0.,dot(r,sun));
  c+=beam*gloss*shade*(pow(s,900.)*3.+pow(s,60.)*.05);
  vec3 seen=film(c);
  seen=mix(seen,vec3(1.,.84,.58),glow*night*.85);
  frag=vec4(seen,1.);
}`

export function createAirliner(gl) {
  const {at, faces} = mesh(), prog = gl.createProgram()
  gl.attachShader(prog, build(gl, gl.VERTEX_SHADER, VERTEX)); gl.attachShader(prog, build(gl, gl.FRAGMENT_SHADER, FRAGMENT)); gl.linkProgram(prog)
  const U = Object.fromEntries(['eye', 'view', 'lens', 'paintTex', 'sun', 'beam', 'skylight', 'zenith', 'horizon', 'below', 'night'].map(n => [n, gl.getUniformLocation(prog, n)]))
  const array = gl.createVertexArray()
  gl.bindVertexArray(array)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, at, gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW)
  ;[[3, 0], [3, 12], [1, 24]].forEach(([n, from], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, from) })
  gl.bindVertexArray(null)
  const T = gl.TEXTURE_2D, texture = (unit, filter) => {
    const t = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(T, t)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, unit === 14 ? gl.LINEAR : filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(T, k, v)
    return t
  }
  // Unit 13 holds the finished picture, 14 the paint.
  const picture = texture(13, gl.NEAREST)
  gl.texImage2D(T, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  texture(14, gl.LINEAR_MIPMAP_LINEAR)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(T, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paint()); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  gl.generateMipmap(T)
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic')
  if (sharp) gl.texParameterf(T, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8)
  // Smooth edges come from four samples a pixel.
  const [colour, depth] = [0, 1].map(() => gl.createRenderbuffer()), [rough, done] = [0, 1].map(() => gl.createFramebuffer())
  let wide = 0, high = 0
  function room(w, h) {
    if (w <= wide && h <= high) return
    wide = Math.max(wide, Math.ceil(w / 128) * 128); high = Math.max(high, Math.ceil(h / 128) * 128)
    gl.activeTexture(gl.TEXTURE13); gl.bindTexture(T, picture); gl.texImage2D(T, 0, gl.RGBA8, wide, high, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    for (const [b, format, spot] of [[colour, gl.RGBA8, gl.COLOR_ATTACHMENT0], [depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, format, wide, high)
      gl.bindFramebuffer(gl.FRAMEBUFFER, rough); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, spot, gl.RENDERBUFFER, b)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, done); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T, picture, 0)
  }
  // Draws the plane as the camera sees it. off: from the eye to the plane, km. way: where it
  // is going. Returns the part of the view it fills, [x, y, width, height] in pixels from the
  // lower left, or null. The program and the framebuffer are left changed.
  return ({off, way, yaw, pitch, fov, w, h, sun, lamp, night}) => {
    const [ux, uz] = way, sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), tan = Math.tan(fov * Math.PI / 360)
    // World to plane: right is (uz, 0, -ux) and ahead (ux, 0, uz).
    const own = ([x, y, z]) => [x * uz - z * ux, y, x * ux + z * uz]
    const axes = [[cy, 0, -sy], [-sy * sp, cp, -cy * sp], [sy * cp, sp, cy * cp]], [X, Y, Z] = axes.map(a => a.reduce((s, v, i) => s + v * off[i], 0) * 1000)
    if (Z < 1) return null
    const k = h / 2 / tan / Z, mx = w / 2 + X * k, my = h / 2 + Y * k, r = 34 * h / 2 / tan / Math.max(8, Z - 34) + 2
    const x0 = Math.max(0, Math.floor(mx - r)), y0 = Math.max(0, Math.floor(my - r)), x1 = Math.min(w, Math.ceil(mx + r)), y1 = Math.min(h, Math.ceil(my + r))
    if (x1 <= x0 || y1 <= y0) return null
    const size = [x1 - x0, y1 - y0]
    room(...size)
    gl.bindFramebuffer(gl.FRAMEBUFFER, rough)
    gl.viewport(-x0, -y0, w, h); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.enable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.useProgram(prog)
    const v = axes.map(own)
    gl.uniform3fv(U.eye, own(off).map(x => -1000 * x)); gl.uniformMatrix3fv(U.view, false, [0, 1, 2].flatMap(i => v.map(a => a[i])))
    gl.uniform4f(U.lens, h / w / tan, 1 / tan, Math.max(1, Z - 45), Z + 45); gl.uniform1i(U.paintTex, 14)
    gl.uniform3fv(U.sun, own(sun)); gl.uniform3fv(U.beam, lamp.direct); gl.uniform3fv(U.skylight, lamp.sky)
    for (const n of ['zenith', 'horizon', 'below']) gl.uniform3fv(U[n], lamp[n])
    gl.uniform1f(U.night, night)
    gl.bindVertexArray(array); gl.drawElements(gl.TRIANGLES, faces.length, gl.UNSIGNED_SHORT, 0); gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rough); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, done)
    gl.blitFramebuffer(0, 0, ...size, 0, 0, ...size, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT])
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    return [x0, y0, ...size]
  }
}
