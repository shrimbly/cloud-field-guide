// The view that turns by itself: when it starts, how far it goes and that nothing is sudden.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createIdle} from '../idle.mjs'
const rad = Math.PI / 180, DT = 1 / 60
// Runs it for a while. yaw counts from the first bearing.
function run(idle, seconds, {from = 0, yaw = 0, pitch = .1, sides = [-90 * rad, 90 * rad], band = [-.2, .15], busy = () => false} = {}) {
  const path = []
  for (let i = 0; i < seconds * 60; i++) {
    if (busy(i * DT)) idle.touch((from + i * DT) * 1000)
    const [a, b] = idle.step((from + i * DT) * 1000, DT, {off: yaw, sides, pitch, band})
    yaw += a; pitch += b
    path.push({s: i * DT, yaw, pitch, turn: a / DT, climb: b / DT})
  }
  return path
}
const starts = path => path.find(p => p.turn)?.s

test('It starts at once, and 8 seconds after someone moved the view', () => {
  const path = run(createIdle(1), 60, {busy: s => s > 20 && s < 22}), again = path.filter(p => p.s >= 20.05)
  assert.ok(starts(path) < .05)
  assert.ok(path.find(p => p.s >= 2).turn > .25 * rad)
  assert.ok(Math.abs(starts(again) - 30) < .1)
})
test('Held for something else, it starts again at once, but not sooner after a move', () => {
  const idle = createIdle(1)
  run(idle, 5); idle.hold()
  assert.ok(starts(run(idle, 1, {from: 5})) < .05)
  idle.touch(6000); idle.hold()
  assert.ok(Math.abs(starts(run(idle, 20, {from: 6})) - 8) < .1)
})
for (const [name, left, right, band] of [['Wide', -90, 90, [-.2, .15]], ['Narrow', -25, 25, [.09, .11]], ['Uneven', -4, 60, [-.2, .1]], ['Tight', -3, 3, null]]) test(`${name}: it goes to both sides and stays inside, slowly and smoothly`, () => {
  const sides = [left * rad, right * rad], long = right - left
  for (const heads of [-1, 1]) {
    const path = run(createIdle(heads), 1800, {sides, band}), yaws = path.map(p => p.yaw), pitches = path.map(p => p.pitch)
    assert.ok(Math.max(...yaws) < right * rad && Math.max(...yaws) > (right - .15 * long) * rad)
    assert.ok(Math.min(...yaws) > left * rad && Math.min(...yaws) < (left + .15 * long) * rad)
    if (band) assert.ok(Math.min(...pitches) >= band[0] && Math.max(...pitches) <= band[1])
    else assert.ok(pitches.every(p => p === .1))
    for (let i = 1; i < path.length; i++) {
      assert.ok(Math.abs(path[i].turn) < .75 * rad && Math.abs(path[i].climb) < .4 * rad)
      // The speed changes by less than .4 degrees a second, each second.
      assert.ok(Math.hypot(path[i].turn - path[i - 1].turn, path[i].climb - path[i - 1].climb) / DT < .4 * rad)
    }
  }
})
test('With no room to turn, it does not', () => {
  assert.ok(run(createIdle(1), 60, {sides: [.5, .2], yaw: .3}).every(p => p.yaw === .3))
})
test('Dragged past the end, it only comes back', () => {
  const path = run(createIdle(1), 90, {yaw: 150 * rad})
  assert.ok(path.every((p, i) => !i || p.yaw <= path[i - 1].yaw))
  assert.ok(path.at(-1).yaw < 120 * rad)
})
