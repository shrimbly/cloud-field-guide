// A phone: narrow when held upright, short when held sideways. style.css asks the
// same two questions.
export const small = matchMedia('(max-width: 760px), (max-height: 480px)')
export const short = matchMedia('(max-height: 480px)')
