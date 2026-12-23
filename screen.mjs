// A phone: narrow when held upright, short when held sideways. style.css asks the
// same two questions.
export const small = matchMedia('(max-width: 760px), (max-height: 480px)')
export const short = matchMedia('(max-height: 480px)')
// What the sheet on a phone takes from the sky while it is up: how far the picture has
// moved, and the heights in it that words can be between. Set by sheet.mjs.
export const cover = {lift: 0, edges: null}
