// Cloud Field Guide: a browser for the clouds, drawn by an engine based on Cloud Lab.
// core.mjs draws the sky, dock.mjs lays the controls over it.
import {start} from './core.mjs'
import {ICON, setBare} from './controls.mjs'
import {mountDock} from './dock.mjs'

const restore = document.querySelector('#restore')
restore.innerHTML = ICON.hide
restore.onclick = () => setBare(false)
mountDock(document.querySelector('#ui'))
start()
