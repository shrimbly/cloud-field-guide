// The sky in the light controls: the whole horizon unrolled, as the app itself lights
// it, with the real hills around the view along the bottom. It is drawn on a small 2D
// canvas and only when something in it changes, so it costs the clouds nothing.
import {lighting} from './vendor/engine/index.mjs'

const rad = Math.PI / 180
const LEVEL = .84                // how far down the horizon lies, in parts of the height
// Most of the height goes to the low sun, where a degree changes the light the most.
const LOW = 12, TOP = 85, WHOLE = Math.log(1 + TOP / LOW)
export const riseOf = elevation => LEVEL * (1 - Math.log(1 + elevation / LOW) / WHOLE)
export const elevationAt = y => LOW * (Math.exp((1 - y / LEVEL) * WHOLE) - 1)

// The engine's own film curve and sky, so that the colours are those of the view.
const film = x => 255 * Math.min(1, Math.max(0, x * (1.32 * x + .159) / (x * (1.32 * x + .95) + .224)) ** .48)
const css = (c, a = 1) => `rgb(${c.map(x => Math.round(film(x))).join(' ')} / ${a})`
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k)

// The hills all round a place, as the angle each stands at: a far and a near range.
// `heightAt` takes km east and north, and `bearing` is that of the middle of the strip.
const STEPS = 360, RANGES = [[14, 70, 1.4], [2.5, 14, .5]], EYE = .25
export function skylineOf(heightAt, [east, north, bearing]) {
  return RANGES.map(([from, to, step]) => Float32Array.from({length: STEPS}, (_, i) => {
    const a = bearing + i * rad, s = Math.sin(a), c = Math.cos(a)
    let top = -.4
    for (let d = from; d < to; d += step) top = Math.max(top, (heightAt(east + s * d, north + c * d) - EYE - d * d / 12742) / d / rad)
    return top
  }))
}

const small = document.createElement('canvas'), pen = small.getContext('2d')
let pixels
// turn: where the sun stands from the middle, in degrees. yaw: which way the middle looks.
// wide: how much of the strip the picture shows, up to 1. The rest is a little darker,
// but never the sun, which would look dull.
const SHADE = .18, SOFT = 7      // px
export function paintSky(canvas, {light, turn, elevation, yaw, wide, skyline}) {
  const scale = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight
  if (!w || !h) return
  const W = Math.round(w * scale), H = Math.round(h * scale)
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
  const g = canvas.getContext('2d'), lamp = lighting[light], night = light === 'moon'
  const sun = [(turn / 360 + .5) * w, riseOf(elevation) * h], level = LEVEL * h
  // The sky is smooth, so a quarter of the pixels each way is plenty.
  const n = Math.ceil(w / 4), m = Math.ceil(h / 3)
  if (small.width !== n || small.height !== m) { small.width = n; small.height = m; pixels = pen.createImageData(n, m) }
  const {data} = pixels, glow = lamp.halo * (night ? .5 : 1)
  const half = wide * w / 2, shade = x => SHADE * Math.min(1, Math.max(0, (Math.abs(x - w / 2) - half) / SOFT + .5))
  for (let y = 0, i = 0; y < m; y++) {
    const py = (y + .5) / m * h, up = Math.max(0, 1 - py / level), clear = Math.exp(-3.4 * up)
    const air = mix(lamp.zenith, lamp.horizon, clear)
    // Low in the sky the light spreads out along the horizon.
    const flat = 1 - .55 * Math.exp(-5 * up)
    for (let x = 0; x < n; x++, i += 4) {
      const px = (x + .5) / n * w, dim = 1 - shade(px)
      let dx = Math.abs(px - sun[0]); dx = Math.min(dx, w - dx)
      const d = Math.hypot(dx * flat, py - sun[1]) / 88
      const lit = glow * (.05 * Math.exp(-2.2 * d) + .2 * Math.exp(-7 * d) + .55 * Math.exp(-19 * d))
      for (let c = 0; c < 3; c++) data[i + c] = film(air[c] + lamp.direct[c] * lit) * dim
      data[i + 3] = 255
    }
  }
  pen.putImageData(pixels, 0, 0)
  g.setTransform(scale, 0, 0, scale, 0, 0)
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'
  g.drawImage(small, 0, 0, w, h)

  // The strip joins up at its ends, so near one of them the sun shows at both.
  for (const x of [sun[0] - w, sun[0], sun[0] + w]) if (x > -60 && x < w + 60) night ? moon(g, x, sun[1], lamp) : disc(g, x, sun[1], lamp, elevation)

  // The hills, paler with distance and brighter towards the sun.
  const [far, near] = skyline ?? [], start = yaw / rad - 180
  const veil = g.createLinearGradient(0, 0, w, 0)
  for (const x of [0, w / 2 - half - SOFT / 2, w / 2 - half + SOFT / 2, w / 2 + half - SOFT / 2, w / 2 + half + SOFT / 2, w])
    veil.addColorStop(Math.min(1, Math.max(0, x / w)), `rgb(0 0 0 / ${shade(x)})`)
  const range = (tops, colour, lift) => {
    g.beginPath(); g.moveTo(0, h)
    for (let x = 0; x <= w; x++) {
      const a = (((start + x / w * 360) % 360) + 360) % 360, i = a | 0, k = a - i
      const e = tops ? tops[i % STEPS] * (1 - k) + tops[(i + 1) % STEPS] * k : 0
      g.lineTo(x, riseOf(Math.max(-3, e)) * h + lift)
    }
    g.lineTo(w, h); g.closePath(); g.fillStyle = colour; g.fill(); g.fillStyle = veil; g.fill()
  }
  const dark = lamp.below.map((v, i) => .32 * v + .05 * lamp.sky[i])
  const toned = k => {
    const base = mix(dark, lamp.horizon, k), bright = base.map((v, i) => v + lamp.direct[i] * lamp.halo * .06 * (1 + 2 * k))
    const f = g.createRadialGradient(sun[0], level, 0, sun[0], level, 110)
    f.addColorStop(0, css(bright)); f.addColorStop(1, css(base))
    return f
  }
  range(far, toned(.3), 0); range(near, toned(.07), 2)
}
// The colour a light has around its white middle.
const tint = ({direct}) => { const top = Math.max(...direct); return direct.map(v => Math.round(255 * (v / top) ** .5)).join(' ') }
function disc(g, x, y, lamp, elevation) {
  // Through more air the sun is redder, larger and less blinding.
  const low = Math.exp(-Math.max(0, elevation) / 9), r = 6.5 + 1.5 * low, rgb = tint(lamp)
  // Never a hard edge: white in the middle, and a little of its colour at the rim.
  const rim = rgb.split(' ').map(v => Math.round(255 - (255 - v) * .5 * low)).join(' ')
  const shine = (radius, stops) => {
    const f = g.createRadialGradient(x, y, 0, x, y, radius)
    for (const [at, a, c = rgb] of stops) f.addColorStop(at, `rgb(${c} / ${a})`)
    g.fillStyle = f; g.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
  }
  g.globalCompositeOperation = 'screen'
  shine(46, [[0, .5], [.2, .3], [.5, .08], [1, 0]])
  shine(20, [[0, .95], [.4, .7], [.7, .18], [1, 0]])
  g.globalCompositeOperation = 'source-over'
  shine(r + 1, [[0, 1, '255 255 255'], [.5, 1, '255 255 250'], [.84, 1, rim], [1, 0, rim]])
}
// Dark plains as [across, down, size], in parts of the radius.
const SEAS = [[-.32, -.34, .34], [.22, -.3, .26], [.42, -.02, .24], [-.46, .1, .3], [-.1, .3, .22]]
function moon(g, x, y, lamp) {
  const r = 8, halo = g.createRadialGradient(x, y, r * .8, x, y, 34)
  halo.addColorStop(0, `rgb(${tint(lamp)} / .42)`); halo.addColorStop(.35, `rgb(${tint(lamp)} / .13)`); halo.addColorStop(1, `rgb(${tint(lamp)} / 0)`)
  g.fillStyle = halo; g.fillRect(x - 34, y - 34, 68, 68)
  g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip()
  const f = g.createRadialGradient(x, y, 0, x, y, r)
  f.addColorStop(0, '#fbfaf4'); f.addColorStop(.75, '#eceae2'); f.addColorStop(1, '#c9cad0')
  g.fillStyle = f; g.fillRect(x - r, y - r, 2 * r, 2 * r)
  for (const [a, b, s] of SEAS) {
    const [cx, cy, cr] = [x + a * r, y + b * r, s * r * 1.35], q = g.createRadialGradient(cx, cy, 0, cx, cy, cr)
    q.addColorStop(0, 'rgb(128 134 150 / .55)'); q.addColorStop(.6, 'rgb(128 134 150 / .34)'); q.addColorStop(1, 'rgb(128 134 150 / 0)')
    g.fillStyle = q; g.fillRect(cx - cr, cy - cr, 2 * cr, 2 * cr)
  }
  g.restore()
}
