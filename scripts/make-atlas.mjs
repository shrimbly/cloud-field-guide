// Reads the International Cloud Atlas and writes atlas-data.mjs: which page and which
// photo goes with each cloud here. Text only; no photo is copied.
// Run: node scripts/make-atlas.mjs
import {writeFileSync} from 'node:fs'
import {genera} from '../vendor/engine/taxonomy.mjs'
const SITE = 'https://cloudatlas.wmo.int/', SHORT = {cirrus: 'ci', cirrocumulus: 'cc', cirrostratus: 'cs', altocumulus: 'ac', altostratus: 'as', nimbostratus: 'ns', stratocumulus: 'sc', stratus: 'st', cumulus: 'cu', cumulonimbus: 'cb'}
const ACCESSORY = ['pileus', 'velum', 'pannus', 'flumen']
// The photo on the page is of another cloud than the one in the example here, or a worse match.
const BETTER = {praecipitatio: 4752, asperitas: 4715, fluctus: 5137, pileus: 5740, 'altocumulus/stratiformis': 5172, 'stratus/nebulosus': 5875, 'cumulonimbus/capillatus': 5993}
const SCENES = {lenticular: ['altocumulus/lenticularis'], supercell: ['cumulonimbus/capillatus', 5566]}
const text = async path => { const r = await fetch(SITE + 'en/' + path); if (!r.ok) throw Error(r.status + ' ' + path); return r.text() }
const tidy = s => s.replace(/<[^>]+>/g, '').replace(/&#169;|©/g, '').replace(/&amp;/g, '&').replace(/&deg;/g, '°').replace(/\s+/g, ' ').trim()

const pages = {}, photos = {}
async function add(key, page) {
  const html = await text(page), body = html.slice(html.indexOf('printableArea'))
  // Pictures shown on the page itself, not the ones its words link to.
  const id = body.match(/imgviewer-(\d+)\.txt'[^>]*>\s*<img/)?.[1]
  const photo = BETTER[key] ?? (id && +id)
  pages[key] = photo ? [page.replace('.html', ''), photo] : [page.replace('.html', '')]
}
for (const [g, abbr] of Object.entries(SHORT)) {
  await add(g, `${g}-${abbr}.html`)
  for (const [kind, sep] of [['species', '/'], ['varieties', '+']]) {
    const index = await text(`${kind}-${g}-${abbr}.html`)
    for (const [, page, name] of index.matchAll(new RegExp(`href="\\./(${kind}-${g}-([a-z]+)-${abbr}-[a-z]+\\.html)"`, 'g'))) if (!pages[g + sep + name]) await add(g + sep + name, page)
  }
}
for (const f of genera.cumulonimbus.features.concat(['asperitas', 'fluctus', 'cavum'])) await add(f, ACCESSORY.includes(f) ? `clouds-accessory-${f}.html` : `clouds-supplementary-features-${f}.html`)
for (const [id, [like, photo]] of Object.entries(SCENES)) pages[id] = [pages[like][0], photo ?? pages[like][1]]
for (const id of new Set(Object.values(pages).map(p => p[1]).filter(Boolean))) {
  const html = await text(`imgviewer-${id}.txt`), get = re => tidy(html.match(re)?.[1] ?? '')
  const place = get(/id="loc1"[^>]*>(.*?)<\/div>/s).replace(/United Kingdom of Great Britain and Northern Ireland/, 'UK').replace(/United States of America\.?/, 'USA').replace('Russian Federation', 'Russia').split(/,\s*/)
  photos[id] = {file: html.match(/id="img1" src="\.\.\/images\/compressed\/([^"]+)"/)[1], title: get(/<h1 class="img_title">(.*?)<\/h1>/s), by: get(/id="takenby1"[^>]*>(.*?)<\/div>/s),
    place: [...new Set([place.includes('Hong Kong') ? 'Hong Kong' : place[0], place.at(-1)])].join(', ').replace(/^[\d ]+|^g\. |( [A-Z]{2,3})? \d{4}\b|\. Tasmania/g, ''), year: +html.match(/id="photodate1"[^>]*>[^<]*?(\d{4})/)[1]}
}
writeFileSync(new URL('../atlas-data.mjs', import.meta.url), `// Made by make-atlas.mjs from ${SITE}
// Genus, 'genus/species', 'genus+variety', feature or scene: [page, photo].
export const pages = ${JSON.stringify(pages, null, 1)}
export const photos = ${JSON.stringify(photos, null, 1)}
`)
console.log(Object.keys(pages).length, 'pages', Object.keys(photos).length, 'photos;', 'no photo:', Object.keys(pages).filter(k => !pages[k][1]).join(', '))
