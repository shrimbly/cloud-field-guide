// Cloud Field Guide: a browser for the clouds, drawn by an engine based on Cloud Lab.
// core.mjs draws the sky. dock.mjs lays the controls over it, and on a phone sheet.mjs.
import {start} from './core.mjs'
import {closePop, ICON, setBare} from './controls.mjs'
import {mountDock} from './dock.mjs'
import {mountSheet} from './sheet.mjs'
import {small} from './screen.mjs'
import './sound.mjs'

const restore = document.querySelector('#restore')
restore.innerHTML = ICON.hide
restore.onclick = () => setBare(false)
// Each is made when it is first needed, as when a window becomes narrow.
const ui = document.querySelector('#ui'), sides = {}
const sky = document.querySelector('#sky'), byMouse = sky.getAttribute('aria-label')
const arrange = () => {
  const phone = small.matches
  sky.setAttribute('aria-label', phone ? 'Cloud. Drag to look around, pinch to zoom.' : byMouse)
  closePop(); sides.phone?.made.rest()
  const [side, mount] = phone ? ['phone', mountSheet] : ['desk', mountDock]
  for (const s of Object.values(sides)) s.box.hidden = true
  if (!sides[side]) { const box = document.createElement('div'); ui.append(box); sides[side] = {box, made: mount(box)} }
  sides[side].box.hidden = false
}
arrange(); small.addEventListener('change', arrange)
start()
