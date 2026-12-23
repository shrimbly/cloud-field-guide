// Films the first cloud as it forms, in every light, for the loading screen (loading/cloud.js):
//   node scripts/make-loading.mjs [light ...]
// Run it after changing how the clouds, the lights or the opening view look. It needs python3
// with Pillow and numpy, and cwebp. About twenty seconds for each light.
import {createServer} from 'node:http'
import {execFileSync} from 'node:child_process'
import {globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {dirname, extname, join} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {homedir, tmpdir} from 'node:os'
const root = dirname(dirname(fileURLToPath(import.meta.url))), lights = process.argv.slice(2)
const pw = process.env.PLAYWRIGHT_CORE ?? globSync(join(dirname(root), '*/node_modules/playwright-core')).sort().at(-1)
const shell = process.env.HEADLESS_SHELL ?? globSync(join(homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')).sort().at(-1)
const {chromium} = (await import(pathToFileURL(join(pw, 'index.js')).href)).default
const types = {'.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css'}
const server = createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html')
  try { if (p.includes('..')) throw 0; const body = readFileSync(join(root, p)); r.writeHead(200, {'content-type': types[extname(p)] ?? 'application/octet-stream'}); r.end(body) } catch { r.writeHead(404); r.end() }
}).listen(0, '127.0.0.1')
await new Promise(r => server.on('listening', r))
const FRAMES = 48
const b = await chromium.launch({executablePath: shell, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']})
try {
  mkdirSync(join(root, 'loading'), {recursive: true})
  for (const light of lights.length ? lights : ['alpine', 'silver', 'dawn', 'gold', 'ember', 'storm', 'moon']) {
    const p = await b.newPage({viewport: {width: 1440, height: 900}, reducedMotion: 'reduce'}), dir = mkdtempSync(join(tmpdir(), 'loading-'))
    await p.goto(`http://127.0.0.1:${server.address().port}/?lighting=${light}`); await p.click('#loading button'); await p.waitForFunction(() => document.body.classList.contains('up'))
    await p.evaluate(async () => {
      const {api, altitudeOf} = await import('/core.mjs'), {createLayer} = await import('/stage.mjs'), {lit} = await import('/altitude.mjs'), {eyeOf, slabOf, toScene} = await import('/world.mjs')
      const pose = await new Promise(r => { const off = api.frame((bar, q) => { off(); r(structuredClone(q)) }) }), s = api.state, at = {state: s, x: 0, z: 0, alt: altitudeOf(s)}
      const layer = await createLayer(), {canvas} = layer, sky = document.querySelector('#sky')
      canvas.width = sky.clientWidth; canvas.height = sky.clientHeight
      layer.slab = slabOf(s, at.alt); layer.height = Math.max(0, eyeOf(pose)[1])
      // gone: how far the cloud has evaporated. Far enough, only the sky is left.
      window.shoot = (gone, t, n = 6) => {
        layer.cut = [-1e4, 0, gone, 70 / at.alt.scale]
        for (let i = 0; i < n; i++) layer.engine.draw(lit(s, 'viewer-sky', at.alt.base, at.alt.top, layer.height), {position: toScene(eyeOf(pose), at), yaw: pose.yaw, pitch: pose.pitch, fov: pose.fov}, t, {quality: 1, accumulate: i > 0, history: 1, ground: toScene([0, 0, 0], at)[1]})
        return canvas.toDataURL('image/png')
      }
    })
    const save = async (name, ...how) => writeFileSync(join(dir, name + '.png'), Buffer.from((await p.evaluate(how => window.shoot(...how), how)).split(',')[1], 'base64'))
    await save('sky', 9, 0, 24)
    for (let i = 0; i < FRAMES; i++) { const k = i / (FRAMES - 1); await save(String(i).padStart(3, '0'), .62 * (1 - k) ** 1.7, 0, k === 1 ? 64 : 6) }
    execFileSync('python3', [join(root, 'scripts/make-loading.py'), dir, join(root, 'loading', light)], {stdio: 'inherit'})
    rmSync(dir, {recursive: true}); await p.close()
  }
} finally { await b.close(); server.close() }
