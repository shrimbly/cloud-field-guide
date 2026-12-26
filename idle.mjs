// Turns the view by itself, very slowly, while nobody touches it. core.mjs says how far it may
// go and adds the steps to the view. No steps are ever sudden: the speed itself is eased.
const FIRST = 1000, LATER = 8000     // how long nothing has to happen, ms: after the page opens, and after that
const rad = Math.PI / 180
const TURN = .7 * rad                // how fast it turns at most, radians a second
export const RISE = 4 * rad                 // how far it goes up and down from where it was left, radians
const EASE = 2                       // the speed follows what is wanted through two of these, s

export function createIdle(heads = Math.random() < .5 ? -1 : 1) {
  let wait = FIRST, since = null, on = false
  let clock = 0, middle = 0, want = [0, 0], speed = [0, 0]
  return {
    get on() { return on },
    // One frame. off: how far the view is turned from its first bearing. sides: how far it may
    // be to the left and to the right. band: the lowest and the highest pitch it may have, or
    // null to leave that alone. Gives what to add to the yaw and the pitch.
    step(now, dt, {off, sides: [left, right], pitch, band}) {
      since ??= now
      if (now - since < wait) return [0, 0]
      const rise = band ? Math.max(0, Math.min(RISE, (band[1] - band[0]) / 2)) : 0
      if (!on) { on = true; wait = LATER; clock = 0; middle = pitch }
      clock += dt
      // Round again before the end. Where it was dragged farther than that, it comes back.
      // With little room it goes slower, and with none it does not turn.
      const top = TURN * Math.max(0, Math.min(1, (right - left) / (20 * rad))), room = 2 * EASE * top
      if (heads > 0 ? off > right - room : off < left + room) heads = -heads
      const pace = .8 + .13 * Math.sin(clock / 7.3) + .07 * Math.sin(clock / 3.1)
      let climb = 0
      if (rise > 0) {
        const goal = Math.max(band[0] + rise, Math.min(band[1] - rise, middle)) + .9 * rise * (.7 * Math.sin(clock / 11) + .3 * Math.sin(clock / 6.1))
        climb = Math.max(-TURN / 2, Math.min(TURN / 2, (goal - pitch) / 6))
      }
      const k = 1 - Math.exp(-dt / EASE)
      want = [heads * top * pace, climb].map((v, i) => want[i] + (v - want[i]) * k)
      speed = speed.map((v, i) => v + (want[i] - v) * k)
      return speed.map(v => v * dt)
    },
    // It has to keep still: it is not time yet, or, with touch, someone moves the view. That
    // takes the view over at once.
    hold() { since = null; on = false; want = [0, 0]; speed = [0, 0] },
    touch() { wait = LATER; this.hold() }
  }
}
