// Draws every picture the dock, its menus and the sheet can show, in every light, into pictures/:
//   node scripts/make-pictures.mjs
// Run it after changing how clouds look. Until then each browser redraws them for itself.
// Pictures that are still right are kept.
import {createServer} from 'node:http'
import {globSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {basename, dirname, extname, join} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {homedir} from 'node:os'
const root = dirname(dirname(fileURLToPath(import.meta.url))), out = join(root, 'pictures')
// Playwright is not a dependency of the viewer. Any copy in a folder next to it will do.
const pw = process.env.PLAYWRIGHT_CORE ?? globSync(join(dirname(root), '*/node_modules/playwright-core')).concat(globSync(join(dirname(root), '../*/node_modules/playwright-core'))).sort().at(-1)
const shell = process.env.HEADLESS_SHELL ?? globSync(join(homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')).sort().at(-1)
const {chromium} = (await import(pathToFileURL(join(pw, 'index.js')).href)).default
const types = {'.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.jpg': 'image/jpeg'}
const server = createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname
  try { if (p.includes('..')) throw 0; const body = readFileSync(join(root, p === '/' ? 'index.html' : p)); r.writeHead(200, {'content-type': types[extname(p === '/' ? '.html' : p)] ?? (p === '/' ? 'text/html' : 'application/octet-stream')}); r.end(body) } catch { r.writeHead(404); r.end() }
}).listen(0, '127.0.0.1')
await new Promise(r => server.on('listening', r))
const b = await chromium.launch({executablePath: shell, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']})
try {
  const have = globSync(join(out, '*.jpg')).map(f => basename(f))
  const p = await b.newPage({reducedMotion: 'reduce'})
  await p.goto(`http://127.0.0.1:${server.address().port}/`); await p.click('#loading button'); await p.waitForFunction(() => document.querySelector('#status').hidden)
  const {look, list} = await p.evaluate(async have => {
    const T = await import('/thumbs.mjs'), W = await import('/world.mjs'), {everyLook} = await import('/controls.mjs'), E = await import('/vendor/engine/index.mjs'), {drawn} = await import('/pictures/index.mjs').catch(() => ({drawn: {}})), look = await T.lookNow, list = [], seen = new Set()
    for (const what of everyLook()) for (const lighting of Object.keys(E.lighting)) {
      const s = E.scene({...what, lighting, seed: E.defaults.seed})
      const key = T.keyOf(s)
      if (seen.has(key)) continue
      seen.add(key)
      const file = [s.cloud, s.species, ...E.marks(s), W.ownView(s) && `${s.example}-view`, lighting].filter(Boolean).join('-') + '.jpg'
      list.push({key, file, url: drawn.look === look && drawn.files[key] === file && have.includes(file) ? null : await T.paint(s)})
    }
    return {look, list}
  }, have)
  if (new Set(list.map(x => x.file)).size !== list.length) throw Error('Two pictures have one name.')
  mkdirSync(out, {recursive: true})
  for (const old of have) if (!list.some(x => x.file === old && !x.url)) rmSync(join(out, old))
  for (const {file, url} of list) if (url) writeFileSync(join(out, file), Buffer.from(url.split(',')[1], 'base64'))
  writeFileSync(join(out, 'index.mjs'), `// Made by scripts/make-pictures.mjs\nexport const drawn = ${JSON.stringify({look, files: Object.fromEntries(list.map(x => [x.key, x.file]))}, null, 1)}\n`)
  console.log(list.length, 'pictures, look', look)
} finally { await b.close(); server.close() }
