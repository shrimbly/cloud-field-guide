// Times a frame while the camera moves, for one or more copies of the app side by side:
//   node scripts/bench.mjs . ../other-copy
// It drags the view of each cloud round and reports, in ms, the median cost of drawing the
// cloud and of drawing the land and laying the cloud on it. Each frame is waited for, so
// this is the work of the graphics card and not the rate of the screen.
// SIZE=1265x790 FRAMES=40 ONLY=cumulus,cirrus SHOTS=folder change what is drawn.
import {createServer} from 'node:http'
import {globSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {dirname, extname, join, resolve} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {homedir} from 'node:os'
const root = dirname(dirname(fileURLToPath(import.meta.url))), copies = (process.argv.length > 2 ? process.argv.slice(2) : ['.']).map(p => resolve(p))
// Playwright is found as in make-pictures.mjs.
const pw = process.env.PLAYWRIGHT_CORE ?? globSync(join(dirname(root), '*/node_modules/playwright-core')).concat(globSync(join(dirname(root), '../*/node_modules/playwright-core'))).sort().at(-1)
const shell = process.env.HEADLESS_SHELL ?? globSync(join(homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')).sort().at(-1)
const {chromium} = (await import(pathToFileURL(join(pw, 'index.js')).href)).default
const [W, H] = (process.env.SIZE ?? '1265x790').split('x').map(Number), N = +(process.env.FRAMES ?? 40), shots = process.env.SHOTS
const SCENES = {
  humilis: {cloud: 'cumulus', species: 'humilis'}, congestus: {cloud: 'cumulus', species: 'congestus'}, cumulonimbus: {cloud: 'cumulonimbus'}, supercell: {cloud: 'supercell'},
  stratocumulus: {cloud: 'stratocumulus'}, stratus: {cloud: 'stratus'}, nimbostratus: {cloud: 'nimbostratus'}, altostratus: {cloud: 'altostratus'}, altocumulus: {cloud: 'altocumulus'},
  floccus: {cloud: 'altocumulus', species: 'floccus'}, cirrus: {cloud: 'cirrus'}, cirrocumulus: {cloud: 'cirrocumulus'}, cirrostratus: {cloud: 'cirrostratus'},
  asperitas: {feature: 'asperitas'}, mamma: {feature: 'mamma'}
}
const names = process.env.ONLY?.split(',') ?? Object.keys(SCENES)
// The app keeps its insides to itself, so a door is put in as it is served.
const DOOR = `window.B = {
  put(o) { chase = trip = null; state = build({cloud: 'cumulus', lighting: 'alpine', seed: 18, ...o.feature ? EXAMPLES[o.feature] : o}); here = {state, x: 0, z: 0, alt: altitudeOf(state), since: 0}; resetCamera(); t = 3; shown = ''; this.y = yaw },
  size(w, h) { sky.width = w; sky.height = h; shown = '' }, get ready() { return stage?.settled && layers.live[0] }, idle() { drawView(performance.now()) },
  at(i) { yaw = this.y + .012 * i; pan = [.02 * i, .02 * i, 0]; resting = restPose(here); home = homePose(here); air = mixed(here.alt, here.alt, 0); centre = [here.x + resting.target[0] - home.target[0], here.z + resting.target[2] - home.target[2]] },
  // Passes made for the scene are started by a still view, and take a while.
  rested() { const L = layers.live[0]; this.at(0); render(L, here, resting, 1, 1); return L.engine.fitted ?? true },
  time(from, n) {
    const L = layers.live[0], a = L.canvas.getContext('webgl2'), b = sky.getContext('webgl2'), px = new Uint8Array(4), out = [[], []]
    for (let i = from; i < from + n; i++) {
      this.at(i)
      const t0 = performance.now(), c = render(L, here, resting, 0, 1); a.readPixels(0, 0, 1, 1, a.RGBA, a.UNSIGNED_BYTE, px)
      const t1 = performance.now(); show([c, null], 0, resting, here.state); b.readPixels(0, 0, 1, 1, b.RGBA, b.UNSIGNED_BYTE, px)
      out[0].push(t1 - t0); out[1].push(performance.now() - t1)
    }
    return out
  }
}
export async function start()`
const types = {'.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.jpg': 'image/jpeg', '.webp': 'image/webp'}
const serve = async folder => {
  const s = createServer((q, r) => {
    let p = new URL(q.url, 'http://x').pathname; if (p === '/') p = '/index.html'
    try {
      if (p.includes('..')) throw 0
      let body = readFileSync(join(folder, p))
      if (p === '/core.mjs') body = body.toString().replace('Math.sqrt(1e6 /', 'Math.sqrt(3e3 /').replace('export async function start()', DOOR).replace(/workOnPictures\(\)\s+requestAnimationFrame\(tick\)/, ';\n      if (!window.STOP) requestAnimationFrame(tick)').replace(/await cleared\n[^\n]*createLayer\([^\n]*\n/, 'await cleared; return\n')
      r.writeHead(200, {'content-type': types[extname(p)] ?? 'application/octet-stream'}); r.end(body)
    } catch { r.writeHead(404); r.end() }
  }).listen(0, '127.0.0.1')
  await new Promise(r => s.on('listening', r))
  return s
}
const servers = await Promise.all(copies.map(serve))
const b = await chromium.launch({executablePath: shell, args: process.env.SOFTWARE ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']})
try {
  const pages = await Promise.all(servers.map(async s => {
    const p = await b.newPage({viewport: {width: 1000, height: 640}, reducedMotion: 'reduce'})
    p.on('pageerror', e => { console.log('ERROR', e.stack); process.exit(1) })
    p.on('console', m => /error|warn/.test(m.type()) && !/404|GPU stall/.test(m.text()) && console.log(m.text().slice(0, 300)))
    await p.addInitScript(() => localStorage.setItem('cloud-field-guide-entered', 'yes'))
    // Drawing in software has no way to compile in the background, so the app would leave out
    // the passes it makes that way. Here it says that everything is done at once.
    if (process.env.SOFTWARE) await p.addInitScript(() => {
      const P = WebGL2RenderingContext.prototype, {getExtension, getProgramParameter} = P, DONE = 0x91B1
      P.getExtension = function (n) { return n === 'KHR_parallel_shader_compile' ? {COMPLETION_STATUS_KHR: DONE} : getExtension.call(this, n) }
      P.getProgramParameter = function (prog, what) { return what === DONE || getProgramParameter.call(this, prog, what) }
    })
    await p.goto(`http://127.0.0.1:${s.address().port}/`, {timeout: 120000})
    await p.waitForFunction(() => window.B?.ready !== undefined && document.querySelector('#status').hidden, null, {timeout: 120000, polling: 200})
    await p.evaluate(() => { window.STOP = 1; B.size(64, 40) })
    await p.waitForFunction(() => { B.idle(); return B.ready }, null, {timeout: 120000, polling: 60})
    return p
  }))
  console.log(await pages[0].evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); return g.getParameter(g.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? g.RENDERER) }), `${W}x${H}, ${N} frames`)
  const at = (a, k) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * k))], percent = v => `${v < 1 ? '' : '+'}${((v - 1) * 100).toFixed(1)}%`
  const mid = a => [...a].sort((x, y) => x - y)[a.length >> 1]
  for (const name of names) {
    for (const p of pages) await p.evaluate(([o, w, h]) => { B.put(o); B.size(64, 40); B.time(0, 3); B.size(w, h); B.time(0, 3); B.size(64, 40) }, [SCENES[name], W, H])
    for (const p of pages) await p.waitForFunction(() => B.rested(), null, {timeout: 120000, polling: 100})
    for (const p of pages) await p.evaluate(([w, h]) => { B.size(w, h); B.time(0, 1) }, [W, H])
    // Turn by turn, so that a warm machine slows all of them alike.
    const got = pages.map(() => [[], []]), part = Math.max(1, Math.min(4, N)), ratios = pages.map(() => [])
    for (let k = 0, turn = 0; k < N; k += part, turn++) {
      const sums = []
      // The order changes every time, so that none of them always goes first.
      for (const i of [...pages.keys()].sort((a, b) => turn % 2 ? b - a : a - b)) {
        const times = await pages[i].evaluate(([k, n]) => B.time(k, n), [k, part])
        times.forEach((a, j) => got[i][j].push(...a)); sums[i] = mid(times[0].map((v, f) => v + times[1][f]))
      }
      sums.forEach((v, i) => ratios[i].push(v / sums[0]))
    }
    if (shots) for (const [i, p] of pages.entries()) { mkdirSync(join(shots, String(i)), {recursive: true}); writeFileSync(join(shots, String(i), name + '.png'), Buffer.from((await p.evaluate(n => { B.time(n, 1); return document.querySelector('#sky').toDataURL('image/png') }, N)).split(',')[1], 'base64')) }
    console.log(name.padEnd(14), got.map(([c, l]) => { const [x, y] = [mid(c), mid(l)]; return `cloud ${x.toFixed(2)} land ${y.toFixed(2)} all ${(x + y).toFixed(2)}` }).join('  |  '),
      // Against the first copy, turn by turn: the middle, and the range that holds half of the turns.
      ratios.slice(1).map(q => `  ${percent(at(q, .5))} (${percent(at(q, .25))} to ${percent(at(q, .75))})`).join(''))
  }
} finally { await b.close(); servers.forEach(s => s.close()) }
