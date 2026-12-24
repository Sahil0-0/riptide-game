import * as T from 'three'
import { ocean } from '../ocean'
import { surfaceHeight, swellShader, waves } from '../swell'
import { createWaterFX } from '../water-lab/water-fx'
import { dress } from './look'
import type { Surfer } from '../girl-surfing'
import { addBoardLooks } from './board-looks'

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

export function inspectBoard(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera, spec: Board, surfer?: { rider: Surfer; x: number; ratio: number; focus?: number; looks?: boolean }) {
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
  board.rotation.order = 'YXZ'
  const deck = new T.Box3().setFromObject(board)
  const pivot = (surfer?.x ?? 0) * k - 0.23
  scene.add(board)
  if (surfer?.looks) addBoardLooks(board, uniforms, spec.jet)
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
  const hull = new T.Box3()
  const hover = 0.08
  let last = 0, nextRing = 0, nextWake = 0, boosting = false
  return (distance: number, yaw: number, pitch: number, time: number) => {
    const dt = last ? Math.min(0.05, time - last) : 0
    last = time
    flipT = T.MathUtils.damp(flipT, flipped ? 1 : 0, 5, dt)
    const samples = spec.lift.map((x) => fx.height(x * k, 0, time))
    const nose = samples[0], tail = samples[samples.length - 1]
    board.position.y = samples.reduce((a, b) => a + b) / samples.length + (spec.clearance - spec.outlet + 0.45 * flipT) * k
    floating.position.y = 0.012 * Math.sin(time * 1.7)
    board.rotation.set(flipT * -2.35, 0, Math.atan2(tail - nose, (spec.lift[spec.lift.length - 1] - spec.lift[0]) * k) * (1 - flipT))
    board.position.x = 0
    board.position.z = 0
    holder.position.copy(board.position)
    holder.quaternion.copy(board.quaternion)
    const motion = surfer?.rider.update(time, T.MathUtils.clamp(0.5 + (0.5 * lift(time)) / limit, 0, 1))
    if (surfer) surfer.rider.group.visible = flipT < 0.02
    const surface = (x: number, z: number) => surfaceHeight(x, z, time)
    const upright = 1 - flipT
    const turn = (motion?.yaw ?? 0) * upright
    const boost = (motion?.boost ?? 0) * upright
    if (motion) {
      board.position.x = pivot * (1 - Math.cos(turn)) - motion.surge * upright
      board.position.z = pivot * Math.sin(turn)
      board.rotation.x += motion.roll * upright
      board.rotation.y = turn
      board.updateMatrixWorld(true)
      if (upright > 0.98) {
        hull.setFromObject(board)
        const swell = Math.max(...[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const at = board.localToWorld(new T.Vector3(T.MathUtils.lerp(deck.min.x, deck.max.x, t) / k, 0, 0))
          return surface(at.x, at.z)
        }))
        const rise = swell + hover - hull.min.y
        if (rise > 0) board.position.y += rise
      }
      holder.position.copy(board.position)
      holder.quaternion.copy(board.quaternion)
      board.updateMatrixWorld(true)
    }
    const slip = (motion?.drift ?? 0) * upright
    if (Math.abs(slip) > 0.3) {
      const outer = -Math.sign(slip)
      const away = new T.Vector3(0, 0, outer).applyAxisAngle(new T.Vector3(0, 1, 0), turn)
      for (let i = 0; i < Math.round(Math.min(1, Math.abs(slip)) * 22); i++) {
        const along = surfer!.x * k + Math.random() * (deck.max.x - surfer!.x * k)
        const from = board.localToWorld(new T.Vector3(along / k, 0, outer * deck.max.z * 0.8 / k))
        from.y = surface(from.x, from.z)
        const speed = 0.7 + Math.random() * 1.1
        fx.spray(from.x, from.y + 0.02, from.z, away.x * speed + 0.6 + Math.random(), 1.6 + Math.random() * 1.9, away.z * speed, 0.022 + Math.random() * 0.032)
        if (i === 0 && time >= nextWake) fx.ripple(from.x, from.z, 0.05)
      }
    }
    if (time >= nextWake) nextWake = time + 0.09
    if (boost > 0 && !boosting) {
      const tail = board.localToWorld(new T.Vector3(deck.max.x / k, -0.1 / k, 0))
      for (const side of [0.4, -0.4]) {
        for (let i = 0; i < 24; i++) {
          fx.spray(tail.x + (Math.random() - 0.5) * 0.08, tail.y + 0.02, tail.z + (Math.random() - 0.5) * 0.08,
            2.6 * (0.6 + Math.random()), 0.5 + Math.random() * 1.1, side * (0.3 + Math.random() * 0.9), 0.018 * (0.6 + Math.random() * 0.8))
        }
      }
    }
    boosting = boost > 0
    proxy.position.copy(board.position)
    proxy.quaternion.copy(board.quaternion)
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.4)
    uniforms.lamp.value = pulse
    const jetTarget = spooled ? 0.86 + 0.09 * Math.sin(time * 16) : 0
    uniforms.jet.value = T.MathUtils.damp(uniforms.jet.value, Math.max(jetTarget, Math.min(1, boost * 1.6)), boost > 0 ? 14 : 4, dt)
    glow.strength = 0.5 + 0.25 * pulse + boost * 0.8
    const loose = 1 - 0.8 * uniforms.jet.value
    bones.forEach((bone, i) => {
      bone.rotation.y = loose * (0.012 + 0.0055 * i) * Math.sin(time * 1.9 - i * 0.5)
      bone.rotation.z = loose * 0.011 * Math.sin(time * 1.1 - i * 0.35)
    })

    focus.y = board.position.y + (surfer ? (surfer.focus ?? 0.3) : 0)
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
