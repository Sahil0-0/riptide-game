import type * as T from 'three'
import { FRINGE_LAYER } from './boards/comic-live.js'
import { characterViews } from './spin'

export function createOutline(view: string | null, camera: T.Camera, modelCamera: T.Camera) {
  camera.layers.enable(FRINGE_LAYER)
  modelCamera.layers.enable(FRINGE_LAYER)
  if (!characterViews.includes(view ?? '')) return
  let shown = new URLSearchParams(location.search).get('outline') !== 'off'
  const bar = document.createElement('div')
  bar.id = 'outline'
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = 'Blue outline'
  button.title = 'Blue outline (B)'
  button.setAttribute('aria-keyshortcuts', 'B')
  const apply = () => {
    button.setAttribute('aria-pressed', String(shown))
    if (shown) modelCamera.layers.enable(FRINGE_LAYER)
    else modelCamera.layers.disable(FRINGE_LAYER)
  }
  const toggle = () => {
    shown = !shown
    apply()
    const url = new URL(location.href)
    if (shown) url.searchParams.delete('outline')
    else url.searchParams.set('outline', 'off')
    history.replaceState(history.state, '', url)
  }
  button.onclick = () => {
    button.blur()
    toggle()
  }
  apply()
  bar.append(button)
  document.querySelector('#props')!.append(bar)
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'b' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    if (['5', '6'].includes(document.body.dataset.mode ?? '') && getComputedStyle(bar).display !== 'none') toggle()
  })
}
