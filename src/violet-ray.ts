import * as T from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createBanditLean } from './bandit-lean'
import { addCharacterLooks, dressCharacter, type Face } from './character-looks'
import type { Character } from './character-tpose'
import type { Surfer } from './girl-surfing'
import { violetLeanPoses } from './violet-lean-poses'
import violetUrl from '../assets/characters/violet-ray/violet_ray_rigged_animated.glb?url'

const standingHeight = 3.1 / 1.8
const face: Face = { center: [0.03, 0.872, 0], radius: [0.06, 0.06, 0.062] }
const lookFace: Face = { center: [0.04, 0.868, 0], radius: [0.09, 0.09, 0.09], soft: 1 }
const soleDepth = 0.014
const soleSamples = 260

function loadViolet(onLoad: (gltf: GLTF) => void, onError: () => void) {
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(violetUrl, onLoad, undefined, onError)
}

export const violet: Character = { face: lookFace, load: loadViolet, dress: (root) => dressCharacter(root, face) }

export function createViolet(renderer: T.WebGLRenderer): Surfer {
  const group = new T.Group()
  group.name = 'Violet Ray'
  let mixer: T.AnimationMixer | undefined
  let lean: ReturnType<typeof createBanditLean> | undefined
  let soles: T.Vector3[][] = []
  let ground: { top: (x: number, z: number) => number; x: number } | undefined
  let duration = 1, phase = 0, last = -1, playing = true, dirty = true

  const bar = document.createElement('div')
  bar.id = 'motion'
  bar.innerHTML = '<button id="motion-play" aria-label="Play or pause" disabled>Loading…</button>' +
    '<input id="motion-scrub" type="range" min="0" max="1000" value="0" aria-label="Motion time" disabled />'
  document.body.append(bar)
  const play = bar.querySelector<HTMLButtonElement>('#motion-play')!
  const scrub = bar.querySelector<HTMLInputElement>('#motion-scrub')!
  const toggle = () => {
    playing = !playing
    play.textContent = playing ? 'Pause' : 'Play'
  }
  play.onclick = toggle
  scrub.oninput = () => {
    playing = false
    play.textContent = 'Play'
    phase = (+scrub.value / 1000) * duration
    dirty = true
  }
  window.addEventListener('keydown', (e) => {
    if (e.key !== ' ' || e.repeat || document.body.dataset.mode !== '6' || play.disabled) return
    if ((e.target as HTMLElement)?.closest('button, input, select')) return
    e.preventDefault()
    toggle()
  })

  function measureSoles(body: T.SkinnedMesh, root: T.Object3D, height: number) {
    const bones = body.skeleton.bones.map((bone) => bone.name)
    const index = body.geometry.attributes.skinIndex
    const weight = body.geometry.attributes.skinWeight
    const toModel = root.matrixWorld.clone().invert().multiply(body.matrixWorld)
    return ['Left', 'Right'].map((side) => {
      const pattern = new RegExp(`${side}(Foot|Toe)`)
      const points: T.Vector3[] = []
      for (let i = 0; i < index.count; i++) {
        let share = 0
        for (let k = 0; k < 4; k++) if (pattern.test(bones[index.getComponent(i, k)])) share += weight.getComponent(i, k)
        if (share > 0.5) points.push(body.getVertexPosition(i, new T.Vector3()).applyMatrix4(toModel))
      }
      if (!points.length) throw new Error('Violet Ray foot geometry is missing')
      const lowest = Math.min(...points.map((p) => p.y))
      return points.filter((p) => p.y <= lowest + height * soleDepth)
    })
  }

  function place() {
    if (!ground || !soles.length) return
    const scale = group.scale.x
    const [left, right] = soles.map((points) => new T.Box3().setFromPoints(points).getCenter(new T.Vector3()))
    const span = right.clone().sub(left)
    const yaw = Math.atan2(span.z, span.x)
    const turn = new T.Matrix4().makeRotationY(yaw)
    const middle = left.clone().add(right).multiplyScalar(0.5).applyMatrix4(turn).multiplyScalar(scale)
    const x = ground.x - middle.x, z = -middle.z
    const contact = soles.map((points) => {
      const step = Math.max(1, Math.floor(points.length / soleSamples))
      let height = -Infinity, along = 0, count = 0
      for (let i = 0; i < points.length; i += step) {
        const p = points[i].clone().applyMatrix4(turn).multiplyScalar(scale)
        height = Math.max(height, ground!.top(x + p.x, z + p.z) - p.y)
        along += p.x
        count++
      }
      return { height, along: along / count }
    })
    const [nose, tail] = contact
    const tilt = Math.atan2(tail.height - nose.height, tail.along - nose.along)
    group.rotation.set(0, yaw, 0)
    group.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), tilt))
    group.position.set(x, nose.height - nose.along * Math.tan(tilt), z)
  }

  loadViolet((gltf) => {
    const body = gltf.scene.getObjectByProperty('type', 'SkinnedMesh') as T.SkinnedMesh
    const clip = gltf.animations[0]
    body.geometry.computeBoundingBox()
    const height = body.geometry.boundingBox!.getSize(new T.Vector3()).y
    group.add(gltf.scene)
    group.scale.setScalar(standingHeight / height)
    mixer = new T.AnimationMixer(gltf.scene)
    mixer.clipAction(clip).play()
    mixer.setTime(0)
    duration = clip.duration
    group.updateMatrixWorld(true)
    soles = measureSoles(body, gltf.scene, height)
    const maps = dressCharacter(gltf.scene, face)
    addCharacterLooks(renderer, gltf.scene, maps, lookFace)
    place()
    lean = createBanditLean(gltf.scene, group, violetLeanPoses)
    play.disabled = false
    scrub.disabled = false
    play.textContent = 'Pause'
  }, () => { play.textContent = 'Motion unavailable' })

  return {
    group,
    height: standingHeight,
    stand(top, x) {
      ground = { top, x }
      place()
    },
    update(time) {
      const dt = last < 0 ? 0 : Math.min(0.1, Math.max(0, time - last))
      last = time
      if (!mixer) return
      lean?.restore()
      if (playing) {
        phase = (phase + dt) % duration
        dirty = true
      }
      if (dirty) {
        mixer.setTime(phase % duration)
        scrub.value = String(Math.round((phase / duration) * 1000))
        dirty = false
      }
      return lean?.apply(dt)
    },
  }
}
