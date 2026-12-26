// What the browser is told to keep, or to fetch ahead, has to match the files.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readdirSync, readFileSync} from 'node:fs'
import {dirname, join, normalize} from 'node:path'
import {fileURLToPath} from 'node:url'
const root = dirname(dirname(fileURLToPath(import.meta.url))), read = f => readFileSync(join(root, f)), text = f => read(f).toString()
const sum = files => { const h = createHash('sha256'); for (const f of files) h.update(f).update(read(f)); return h.digest('hex').slice(0, 12) }

// Browsers keep these for a year under the number in their address. When one of these
// tests fails, put that number up by one and the new sum here.
test('The maps have a new number when they change', () => {
  const maps = readdirSync(join(root, 'ground')).sort().map(f => 'ground/' + f)
  assert.deepEqual([+text('ground.mjs').match(/const MAPS = (\d+)/)[1], sum(maps)], [1, 'ee0437276549'])
})
test('The sounds have a new number when they change, and are all there', () => {
  const files = readdirSync(join(root, 'sound')).sort()
  assert.deepEqual([+text('sound.mjs').match(/const FILES = (\d+)/)[1], sum(files.map(f => 'sound/' + f))], [1, '53d14bec7620'])
  const loops = [...text('sound.mjs').matchAll(/^  (\w+): \{long/gm)].map(m => m[1])
  assert.deepEqual(files, ['day', 'night', ...loops].map(f => f + '.m4a').sort())
})
test('The noise has a new number when it changes', () => {
  assert.deepEqual([+text('vendor/engine/index.mjs').match(/cells\.gz\?v=(\d+)/)[1], sum(['vendor/engine/cells.gz'])], [1, 'd340846d54e3'])
  assert.equal(+text('vendor/engine/index.mjs').match(/cellBytes=(\d+)/)[1], read('vendor/engine/cells.gz').length)
})

test('index.html fetches ahead every module that the app imports, and what the engine reads', () => {
  const found = new Set()
  const follow = f => {
    if (found.has(f)) return
    found.add(f)
    for (const [, to] of text(f).matchAll(/^\s*(?:import|export|species)[^\n]*from\s*'(\.[^']+)'/gm)) follow(normalize(join(dirname(f), to)))
  }
  follow('viewer.mjs'); found.delete('viewer.mjs')
  const page = text('index.html'), links = kind => [...page.matchAll(/<link rel="(\w+)"[^>]*?href="([^"]+)"/g)].filter(m => m[1] === kind).map(m => m[2]).sort()
  assert.deepEqual(links('modulepreload').filter(f => !f.includes('?')), [...found].sort())
  assert.ok(links('modulepreload').includes(page.match(/src="(viewer\.mjs\?v=\d+)"/)[1]))
  const engine = [...text('vendor/engine/index.mjs').matchAll(/'((?:\w+\.glsl)|cells\.gz\?v=\d+)'/g)].map(m => 'vendor/engine/' + m[1])
  assert.deepEqual(links('preload'), [...new Set(engine)].sort())
})

test('What search engines and AI agents read matches the app', async () => {
  const {clouds, features, genera, homes, lighting, species, varieties} = await import('../vendor/engine/index.mjs')
  const page = text('index.html'), list = text('llms.txt'), home = page.match(/rel="canonical" href="([^"]+)"/)[1]
  assert.ok(text('sitemap.xml').includes(`<loc>${home}</loc>`))
  assert.ok(text('robots.txt').includes(`Sitemap: ${home}sitemap.xml`))
  for (const node of JSON.parse(page.match(/<script type="application\/ld\+json">([^]+?)<\/script>/)[1])['@graph']) assert.equal(node.url, home)
  const links = [...list.matchAll(/\]\((https:\/\/www\.cloudfieldguide\.app\/\?[^)]+)\)/g)].map(m => new URL(m[1]).searchParams), all = k => links.map(q => q.get(k)).filter(Boolean)
  assert.deepEqual([...new Set(all('cloud'))].sort(), Object.keys(genera).sort())
  assert.deepEqual(all('feature').sort(), Object.keys(homes).sort())
  for (const q of links) assert.ok((!q.has('cloud') || clouds[q.get('cloud')]) && (!q.has('species') || genera[q.get('cloud')].species.includes(q.get('species'))))
  for (const {name} of [species, varieties, features].flatMap(Object.values)) assert.match(list, new RegExp(`^- \\[?${name}\\b`, 'm'))
  for (const id of Object.keys(lighting)) assert.ok(list.includes(`\`${id}\` (`))
})
