// Times four versions of the cloud drawing on this device, turn by turn in the same views.
// A phone short of memory reloads the page: what was measured is kept, and the next try holds two versions.
const kept = (() => { try { return localStorage.getItem('speed-test-kept') } catch {} })(), light = !!kept || new URLSearchParams(location.search).has('light')
const keep = t => { try { t ? localStorage.setItem('speed-test-kept', t) : localStorage.removeItem('speed-test-kept') } catch {} }
const VERSIONS = light ? {a: 'Live', c: 'New, trimmed'} : {a: 'Live', b: 'New', c: 'New, trimmed', d: 'Live, trimmed'}
const SCENES = {
  humilis: ['Cumulus humilis', {cloud: 'cumulus', species: 'humilis'}], congestus: ['Cumulus congestus', {cloud: 'cumulus', species: 'congestus'}],
  cumulonimbus: ['Cumulonimbus', {cloud: 'cumulonimbus'}], supercell: ['Supercell', {cloud: 'supercell'}], mamma: ['Mamma', {feature: 'mamma'}],
  stratocumulus: ['Stratocumulus', {cloud: 'stratocumulus'}], altocumulus: ['Altocumulus', {cloud: 'altocumulus'}], floccus: ['Altocumulus floccus', {cloud: 'altocumulus', species: 'floccus'}],
  stratus: ['Stratus', {cloud: 'stratus'}]
}
const q = new URLSearchParams(location.search), TURNS = +(q.get('turns') ?? 8), LONG = +(q.get('ms') ?? 160), only = q.get('only')?.split(',')
const names = Object.keys(SCENES).filter(n => !only || only.includes(n))
const box = document.createElement('section'); box.id = 'test'
box.innerHTML = `<div><h1>Cloud speed test</h1><p id="say">This takes about two minutes. Keep this page open and the phone still. If you can, turn off Low Power Mode first.</p><progress max="1" value="0" hidden></progress><button>Start</button><div id="out"></div></div>`
document.body.append(box)
if (kept) box.querySelector('#say').textContent = 'The page reloaded before it finished, most likely because the phone ran short of memory. Tap Start for a lighter version of the test.'
const $ = s => box.querySelector(s), say = t => $('#say').textContent = t, rest = (ms = 0) => new Promise(r => setTimeout(r, ms))
const mid = (a, k = .5) => { const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * k, l = Math.floor(i); return s[l] + (s[Math.ceil(i)] - s[l]) * (i - l) }
const percent = r => `${r >= 1 ? '+' : '−'}${Math.abs((r - 1) * 100).toFixed(0)}%`
const lines = kept ? ['Earlier try stopped early:', ...kept.split('\n'), ''] : [], rivals = Object.keys(VERSIONS).slice(1)
let done = false, hidden = 0
const failed = why => { if (done) return; done = true; say('The test stopped. Send me the text below, or a screenshot.'); finish('Stopped: ' + why) }
addEventListener('error', e => failed(e.message)); addEventListener('unhandledrejection', e => failed(e.reason?.message ?? e.reason))
document.addEventListener('visibilitychange', () => { if (document.hidden) hidden++ })
function finish(note) {
  keep('')
  if (note) lines.push(note)
  $('progress').hidden = true
  const text = document.createElement('p'); text.style.cssText = 'font: 12px/1.5 ui-monospace, monospace; white-space: pre-wrap'; text.textContent = lines.join('\n')
  const b = $('button'); b.hidden = b.disabled = false; b.textContent = 'Copy result'
  b.onclick = async () => { try { await navigator.clipboard.writeText(lines.join('\n')); b.textContent = 'Copied' } catch { getSelection().selectAllChildren(text); b.textContent = 'Select the text below and copy it' } }
  $('#out').append(text); window.RESULT = lines.join('\n')
}
$('button').onclick = async () => {
  $('button').hidden = true; $('progress').hidden = false
  navigator.wakeLock?.request('screen').catch(() => {})
  say('Loading the clouds and the land.'); keep('No results yet')
  const since = performance.now()
  while (!window.B?.ready) { if (performance.now() - since > 180000) return failed('the app did not load'); await rest(200) }
  window.STOP = true
  while (!window.STOPPED) await rest(50)
  window.B.drop(); await rest(300)
  const first = window.B.first(), made = {}
  for (const v of Object.keys(VERSIONS)) { say(`Preparing version ${Object.keys(made).length + 1} of ${rivals.length + 1}.`); made[v] = await (await import(`./${v}/stage.mjs`)).createLayer(undefined, first); made[v].canvas.addEventListener('webglcontextlost', () => failed('the phone ran out of graphics memory')) }
  const g = made.a.canvas.getContext('webgl2'), card = g.getParameter(g.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? g.RENDERER)
  lines.push(`Cloud speed test 1`, `${navigator.userAgent.replace(/^Mozilla\/5.0 /, '')}`, `${card}, ${B.size.join('x')} px, screen ${innerWidth}x${innerHeight} at ${devicePixelRatio}`, `ms a frame: cloud a, land | against a: ${rivals.join(', ')} (middle half)`)
  const table = document.createElement('table'); table.innerHTML = `<tr><th>Cloud</th><th>Live, ms</th>${rivals.map(v => `<th>${VERSIONS[v]}</th>`).join('')}</tr>`; $('#out').append(table)
  const lists = () => Object.fromEntries(rivals.map(v => [v, []])), all = lists(), keys = Object.keys(made)
  for (const [k, name] of names.entries()) {
    const [title, what] = SCENES[name]
    say(`${title}, ${k + 1} of ${names.length}. Keep this page open.`); await rest(30)
    B.put(what)
    for (const v of keys) { while (!made[v].engine.warm(B.first())) await rest(8); B.cloud(made[v], 0, 2); await rest(20) }
    // As many frames in a turn as make its length easy to measure with a coarse clock.
    const one = B.cloud(made.a, 0, 4) / 4, n = Math.max(2, Math.min(80, Math.ceil(LONG / one))), ratio = lists(), ms = []
    for (let turn = 0; turn < TURNS; turn++) {
      const got = {}
      // Each goes first, second, third and last equally often.
      const order = keys.length === 2 ? [[0, 1], [1, 0]] : [[0, 1, 3, 2], [1, 2, 0, 3], [2, 3, 1, 0], [3, 0, 2, 1]]
      for (const i of order[turn % order.length]) { const v = keys[i]; got[v] = B.cloud(made[v], turn * 3, n); await rest() }
      ms.push(got.a / n); for (const v of rivals) ratio[v].push(got[v] / got.a)
      $('progress').value = (k + (turn + 1) / TURNS) / names.length
    }
    const land = B.land(made.a, 0, 12) / 12, cell = v => percent(mid(ratio[v]))
    for (const v of rivals) all[v].push(mid(ratio[v]))
    table.insertAdjacentHTML('beforeend', `<tr><td>${title}</td><td>${mid(ms).toFixed(1)}</td>${rivals.map(v => `<td>${cell(v)}</td>`).join('')}</tr>`)
    lines.push(`${name}: ${mid(ms).toFixed(2)} (first ${ms[0].toFixed(2)}, last ${ms.at(-1).toFixed(2)}), ${land.toFixed(2)} | ${rivals.map(v => `${v} ${percent(mid(ratio[v]))} (${percent(mid(ratio[v], .25))} to ${percent(mid(ratio[v], .75))})`).join(', ')}`)
    keep(lines.join('\n'))
    window.CHECK?.(name, made)
  }
  done = true
  say('Done. Tap Copy result and paste it in the chat, or send a screenshot. A minus means faster than the live version.')
  finish(`all: ${rivals.map(v => `${v} ${percent(Math.exp(all[v].reduce((s, r) => s + Math.log(r), 0) / all[v].length))}`).join(', ')}${hidden ? `; page hidden ${hidden} times` : ''}`)
}
