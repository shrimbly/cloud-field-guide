// A phone: narrow when held upright, short when held sideways. style.css asks the
// same two questions.
export const small = matchMedia('(max-width: 760px), (max-height: 480px)')
export const short = matchMedia('(max-height: 480px)')
// What the sheet on a phone takes from the sky while it is up: `edges` are the heights in
// the picture that words can be between, or null with the sheet down. Set by sheet.mjs.
// `free` is the part of the picture, in pixels, that the open sheet leaves for the cloud,
// and `up()` how far the sheet is up right now, from 0 to 1.
export const cover = {edges: null, free: null, up: () => 0}
