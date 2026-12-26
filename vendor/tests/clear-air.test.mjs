// trace.glsl passes by the empty air round a cloud on the word of maps that index.mjs has
// made with room for how far the noise moves things. Both have to know the same distance.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read = f => readFileSync(new URL('../engine/' + f, import.meta.url)).toString()
test('The maps of clear air allow for all the noise that moves a cloud', () => {
  const trace = read('trace.glsl'), volume = read('volume.glsl'), index = read('index.mjs')
  const body = trace.slice(trace.indexOf('vec3 stirred('), trace.indexOf('vec4 swirls('))
  // w is all that the maps have to allow for, and it comes in twice: up and down by .11, and
  // every way by half of what stands before it.
  assert.deepEqual(body.match(/\bw\.\w+/g), ['w.r', 'w.rgb'])
  assert.ok(body.includes('.22*sin(t*1.67)*(.5+w.r)') && body.includes('textureStrength()*(.174+.21*flow.z*sin(.68*t))*(w.rgb-.5)'))
  assert.ok(index.includes('eddy=.5*strong*(.174+.21*Math.abs(s.swirl)), rise=.11*Math.abs(s.lift)'))
  const strong = Object.fromEntries([...volume.slice(volume.indexOf('float textureStrength'), volume.indexOf('const vec3 UP')).matchAll(/kind==(\d+)\)return (\.\d+)/g)].map(m => [m[1], +m[2]]))
  const blankets = [...volume.match(/bool blanket\(\)\{return ([^;]+)/)[1].matchAll(/\d+/g)].map(m => m[0])
  const known = Object.fromEntries([...index.match(/strong=\{([^}]+)\}/)[1].matchAll(/(\d+):(\.\d+)/g)].map(m => [m[1], +m[2]]))
  for (const [kind, most] of Object.entries(strong)) if (!blankets.includes(kind)) assert.equal(known[kind], most)
  assert.deepEqual(index.match(/repeats=\[([\d,]+)\]/)[1].split(','), blankets)
})
