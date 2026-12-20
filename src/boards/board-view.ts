import * as T from 'three'
import { ocean } from '../ocean'
import { surfaceHeight, swellShader, waves } from '../swell'
import { createWaterFX } from '../water-lab/water-fx'
import { dress } from './look'
import type { Surfer } from '../girl-surfing'

type Finish = { flat?: boolean; glow?: number }
export type Board = {
  title: string
  slug: string
  rider: number
  lift: number[]
  outlet: number
  clearance: number
  jet: string
  light: number
  palette?: string
  bones?: [number, number, number][]
  recessed: string[]
  build(three: typeof T, material: (color: string, finish?: Finish) => T.Material): T.Group
}

function controls(onFlip: () => boolean, onJets: () => boolean) {
  const bar = document.createElement('div')
  bar.className = 'olive-controls'
  bar.setAttribute('role', 'group')
  bar.setAttribute('aria-label', 'Hoverboard controls')
  const make = (key: string, label: (on: boolean) => string, on: boolean, run: () => boolean) => {
    const b = document.createElement('button')
    b.setAttribute('aria-keyshortcuts', key.toUpperCase())
    const show = (v: boolean) => {
      b.textContent = `${label(v)}  (${key.toUpperCase()})`
    }
    show(on)
    b.onclick = () => show(run())
    window.addEventListener('keydown', (e) => {
      if (document.body.classList.contains('armed-preview') &&
        e.key.toLowerCase() === key && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) b.click()
    })
    bar.append(b)
  }
  make('j', (spooled) => (spooled ? 'Idle jets' : 'Spool jets'), false, onJets)
  make('u', (flipped) => (flipped ? 'Show top' : 'Show underside'), false, onFlip)
  document.body.append(bar)
}

export function inspectBoard(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera, spec: Board, surfer?: { rider: Surfer; x: number; ratio: number }) {
  const scene = new T.Scene()
  scene.fog = new T.Fog(0x96a4ee, 470, 2300)
  const water = ocean(scene, { sites: [], poses: [], scale: 1, update() {} }, renderer)
  for (const child of scene.children) {
    const material = (child as T.Mesh).material as T.ShaderMaterial
    if (material?.transparent) material.depthWrite = false
  }
  const fx = createWaterFX(renderer, scene, {
    height: surfaceHeight,
    heightGLSL: `#define WAVE_COUNT ${waves.length}\n${swellShader}
      float waterBase(vec2 p){return sampleSwell(p,0.).y;}`,
    uniforms: { swell: { value: waves } },
    style: 'comic-funk-verse',
    light: 'moonlit',
    size: 22,
  })
  const { board, floating, bones, uniforms } = dress(T, spec)
  const k = surfer ? (surfer.ratio * surfer.rider.height) / new T.Box3().setFromObject(board).getSize(new T.Vector3()).x : 1
  board.scale.setScalar(k)
  scene.add(board)
  const holder = new T.Group()
  if (surfer) {
    scene.add(holder)
    holder.add(surfer.rider.group)
    const ray = new T.Raycaster()
    const top = (x: number, z: number) => {
      board.updateMatrixWorld(true)
      holder.updateMatrixWorld(true)
      ray.set(holder.localToWorld(new T.Vector3(x, 5, z)), new T.Vector3(0, -1, 0).transformDirection(holder.matrixWorld))
      const hit = ray.intersectObject(board, true)[0]
      return hit ? holder.worldToLocal(hit.point).y : 0
    }
    surfer.rider.stand(top, surfer.x * k)
  }
  const heave = (time: number) => spec.lift.reduce((sum, x) => sum + surfaceHeight(x * k, 0, time), 0) / spec.lift.length
  const lift = (time: number) => (heave(time + 0.25) - 2 * heave(time) + heave(time - 0.25)) / 0.0625
  let limit = 1
  if (surfer) {
    const peaks: number[] = []
    for (let time = 1; time < 300; time += 0.1) peaks.push(Math.abs(lift(time)))
    limit = peaks.sort((a, b) => a - b)[Math.floor(peaks.length * 0.95)] || 1
  }

  const glow = {
    color: spec.light, radius: 0.68 * k, strength: 0.68,
    offsets: spec.lift.map((x) => new T.Vector3(x * k, spec.outlet * k, 0)),
  }
  const proxy = new T.Group().add(new T.Mesh(new T.BoxGeometry(3.1, 0.3, 1.3), new T.MeshBasicMaterial({ visible: false })))
  proxy.scale.setScalar(k)
  fx.add(proxy, { driven: true, glow })

  let flipped = false, spooled = false, flipT = 0
  controls(() => (flipped = !flipped), () => (spooled = !spooled))

  const focus = new T.Vector3()
  let last = 0, nextRing = 0
  return (distance: number, yaw: number, pitch: number, time: number) => {
    const dt = last ? Math.min(0.05, time - last) : 0
    last = time
    flipT = T.MathUtils.damp(flipT, flipped ? 1 : 0, 5, dt)
    const samples = spec.lift.map((x) => fx.height(x * k, 0, time))
    const nose = samples[0], tail = samples[samples.length - 1]
    board.position.y = samples.reduce((a, b) => a + b) / samples.length + (spec.clearance - spec.outlet + 0.45 * flipT) * k
    floating.position.y = 0.012 * Math.sin(time * 1.7)
    board.rotation.set(flipT * -2.35, 0, Math.atan2(tail - nose, (spec.lift[spec.lift.length - 1] - spec.lift[0]) * k) * (1 - flipT))
    proxy.position.copy(board.position)
    holder.position.copy(board.position)
    holder.quaternion.copy(board.quaternion)
    surfer?.rider.update(time, T.MathUtils.clamp(0.5 + (0.5 * lift(time)) / limit, 0, 1))
    if (surfer) surfer.rider.group.visible = flipT < 0.02
    proxy.quaternion.copy(board.quaternion)
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.4)
    uniforms.lamp.value = pulse
    const jetTarget = spooled ? 0.86 + 0.09 * Math.sin(time * 16) : 0
    uniforms.jet.value = T.MathUtils.damp(uniforms.jet.value, jetTarget, 4, dt)
    glow.strength = 0.5 + 0.25 * pulse
    const loose = 1 - 0.8 * uniforms.jet.value
    bones.forEach((bone, i) => {
      bone.rotation.y = loose * (0.012 + 0.0055 * i) * Math.sin(time * 1.9 - i * 0.5)
      bone.rotation.z = loose * 0.011 * Math.sin(time * 1.1 - i * 0.35)
    })

    focus.y = board.position.y + (surfer ? 0.3 : 0)
    camera.position.setFromSphericalCoords(distance, Math.PI / 2 + pitch, yaw).add(focus)
    camera.position.y = Math.max(camera.position.y, surfaceHeight(camera.position.x, camera.position.z, time) + 0.08)
    camera.lookAt(focus)
    camera.updateMatrixWorld()
    water(camera, time)
    fx.update(dt, time, camera, focus)
    if (time >= nextRing) {
      for (const x of spec.lift) fx.ripple(x * k, 0, 0.015)
      nextRing = time + 1.5
    }
    renderer.render(scene, camera)
  }
}
