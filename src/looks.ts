import * as T from 'three'
import { inkLine } from './look-shaders'

export type Look = 'current' | 'painterly' | 'comic'
export type LookMaterials = Record<Exclude<Look, 'current'>, T.Material>

const looks: { id: Look; label: string }[] = [
  { id: 'current', label: 'Current' },
  { id: 'painterly', label: 'Painterly' },
  { id: 'comic', label: 'Comic' },
]
const stencilState = [
  'stencilWrite', 'stencilRef', 'stencilFunc', 'stencilFuncMask', 'stencilWriteMask',
  'stencilZPass', 'stencilFail', 'stencilZFail', 'depthTest', 'depthWrite', 'transparent', 'side',
] as const

let active: Look = looks.find((look) => look.id === new URLSearchParams(location.search).get('look'))?.id ?? 'current'
const listeners: ((look: Look) => void)[] = []
let bar: HTMLElement | undefined

export function onLook(listener: (look: Look) => void) {
  listeners.push(listener)
  listener(active)
}

function choose(look: Look) {
  active = look
  const url = new URL(location.href)
  if (look === 'current') url.searchParams.delete('look')
  else url.searchParams.set('look', look)
  history.replaceState(history.state, '', url)
  bar!.querySelectorAll('button').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.look === look)))
  listeners.forEach((listener) => listener(look))
}

export function lookSwitch() {
  if (bar) return
  bar = document.createElement('div')
  bar.id = 'looks'
  bar.setAttribute('role', 'group')
  bar.setAttribute('aria-label', 'Choose an art style')
  for (const look of looks) {
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.look = look.id
    button.textContent = look.label
    button.setAttribute('aria-pressed', String(look.id === active))
    button.onclick = () => {
      button.blur()
      choose(look.id)
    }
    bar.append(button)
  }
  document.querySelector('#props')!.append(bar)
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'v' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    if (!['5', '6'].includes(document.body.dataset.mode ?? '')) return
    choose(looks[(looks.findIndex((look) => look.id === active) + 1) % looks.length].id)
  })
}

function matchState(material: T.Material, source: T.Material) {
  for (const key of stencilState) Object.assign(material, { [key]: source[key] })
  return material
}

export function addLooks(root: T.Object3D, surfaces: (mesh: T.Mesh) => LookMaterials) {
  const swaps: ((look: Look) => void)[] = []
  root.traverse((object) => {
    if (!(object instanceof T.Mesh)) return
    const current = object.material as T.ShaderMaterial
    const outline = object.userData.comicOutline as number | undefined
    if (outline === undefined) {
      const made = surfaces(object)
      matchState(made.painterly, current)
      matchState(made.comic, current)
      swaps.push((look) => { object.material = look === 'current' ? current : made[look] })
    } else if (outline < 3) {
      swaps.push((look) => { object.visible = look === 'current' })
    } else {
      const thin = matchState(inkLine(current.uniforms.px, current.uniforms.res), current)
      swaps.push((look) => {
        object.visible = look !== 'painterly'
        object.material = look === 'comic' ? thin : current
      })
    }
  })
  onLook((look) => swaps.forEach((swap) => swap(look)))
}
