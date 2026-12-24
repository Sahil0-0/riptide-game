import * as T from 'three'
import { banditFace, loadBandit } from './bandit'
import { createBanditLean } from './bandit-lean'
import { addCharacterLooks, dressCharacter } from './character-looks'
import { footPadCenters, footPadTop } from './olive-07-model'

const samples = 32
const standingHeight = 3.1 / 1.8
const up = new T.Vector3(0, 1, 0)

type Balance = { pitch: number; roll: number; heave: number; yaw?: number; drift?: number; surge?: number; boost?: number }
type Foot = { center: T.Vector3; lowest: number }

export function createBanditRide(renderer: T.WebGLRenderer, onFit: (boardScale: number, riderHeight: number) => void) {
  const group = new T.Group()
  group.name = 'Bandit'
  const neutral = new T.Vector3()
  const shift = new T.Vector3()
  const balance: Balance = { pitch: 0, roll: 0, heave: 0 }
  let mixer: T.AnimationMixer | undefined
  let massCenter: (() => T.Vector3) | undefined
  let lean: ReturnType<typeof createBanditLean> | undefined
  let clipDuration = 1, phase = 0, last = -1, playing = true, dirty = true
  let riderScale = 1, stanceYaw = 0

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
    phase = (+scrub.value / 1000) * clipDuration
    dirty = true
  }
  window.addEventListener('keydown', (e) => {
    if (e.key !== ' ' || e.repeat || document.body.dataset.mode !== '6' || play.disabled) return
    if ((e.target as HTMLElement)?.closest('button, input, select')) return
    e.preventDefault()
    toggle()
  })

  function footVertices(body: T.SkinnedMesh) {
    const bones = body.skeleton.bones.map((bone) => bone.name)
    const index = body.geometry.attributes.skinIndex
    const weight = body.geometry.attributes.skinWeight
    const feet: [number[], number[]] = [[], []]
    for (let i = 0; i < index.count; i++) {
      const share = [0, 0]
      for (let k = 0; k < 4; k++) {
        const name = bones[index.getComponent(i, k)]
        if (/Left(Foot|Toe)/.test(name)) share[0] += weight.getComponent(i, k)
        if (/Right(Foot|Toe)/.test(name)) share[1] += weight.getComponent(i, k)
      }
      if (share[0] > 0.5) feet[0].push(i)
      else if (share[1] > 0.5) feet[1].push(i)
    }
    if (feet.some((indices) => !indices.length)) throw new Error('Bandit foot geometry is missing')
    return feet
  }

  function measureFoot(body: T.SkinnedMesh, indices: number[], toModel: T.Matrix4, thickness: number): Foot {
    const points = indices.map((i) => body.getVertexPosition(i, new T.Vector3()).applyMatrix4(toModel))
    const lowest = Math.min(...points.map((p) => p.y))
    const sole = points.filter((p) => p.y <= lowest + thickness)
    const center = new T.Box3().setFromPoints(sole).getCenter(new T.Vector3())
    return { center, lowest }
  }

  loadBandit((gltf) => {
    const body = gltf.scene.getObjectByProperty('type', 'SkinnedMesh') as T.SkinnedMesh | undefined
    const clip = gltf.animations[0]
    const hips = body?.skeleton.bones.find((bone) => bone.name.endsWith('Hips'))
    const chest = body?.skeleton.bones.find((bone) => bone.name.endsWith('Spine2'))
    if (!body || !clip || !hips || !chest) {
      play.textContent = 'Rig unavailable'
      return
    }
    group.add(gltf.scene)
    body.geometry.computeBoundingBox()
    const nativeHeight = body.geometry.boundingBox!.getSize(new T.Vector3()).y
    riderScale = standingHeight / nativeHeight
    mixer = new T.AnimationMixer(gltf.scene)
    mixer.clipAction(clip).play()
    clipDuration = clip.duration
    const feet = footVertices(body)
    const sums = [new T.Vector3(), new T.Vector3()]
    let lowest = Infinity
    const point = new T.Vector3(), shoulder = new T.Vector3(), toModel = new T.Matrix4()
    massCenter = () => {
      hips.getWorldPosition(point).lerp(chest.getWorldPosition(shoulder), 0.35)
      return gltf.scene.worldToLocal(point)
    }
    for (let i = 0; i < samples; i++) {
      mixer.setTime((i / samples) * clipDuration)
      group.updateMatrixWorld(true)
      neutral.add(massCenter())
      toModel.copy(gltf.scene.matrixWorld).invert().multiply(body.matrixWorld)
      feet.forEach((indices, side) => {
        const foot = measureFoot(body, indices, toModel, nativeHeight * 0.014)
        sums[side].add(foot.center)
        lowest = Math.min(lowest, foot.lowest)
      })
    }
    neutral.divideScalar(samples)
    const [left, right] = sums.map((point) => point.divideScalar(samples))
    const span = right.clone().sub(left).setY(0)
    stanceYaw = Math.atan2(span.z, span.x)
    const [nose, tail] = footPadCenters
    const boardScale = span.length() * riderScale / (tail - nose)
    const center = left.clone().add(right).multiplyScalar(0.5).applyAxisAngle(up, stanceYaw).multiplyScalar(riderScale)
    group.rotation.y = stanceYaw
    group.scale.setScalar(riderScale)
    group.position.set((nose + tail) * boardScale / 2 - center.x, footPadTop * boardScale - lowest * riderScale, -center.z)
    mixer.setTime(0)
    group.updateMatrixWorld(true)
    const maps = dressCharacter(gltf.scene, banditFace)
    gltf.scene.traverse((object) => {
      if (!(object instanceof T.Mesh)) return
      if (!object.userData.comic || (object.material as T.Material).side === T.BackSide) object.layers.enable(7)
    })
    addCharacterLooks(renderer, gltf.scene, maps, banditFace)
    lean = createBanditLean(gltf.scene, group)
    onFit(boardScale, standingHeight)
    play.disabled = false
    scrub.disabled = false
    play.textContent = 'Pause'
  }, () => { play.textContent = 'Motion unavailable' })

  return {
    group,
    update(time: number): Balance {
      const dt = last < 0 ? 0 : Math.min(0.1, Math.max(0, time - last))
      last = time
      if (!mixer || !massCenter) return balance
      lean?.restore()
      if (playing) {
        phase = (phase + dt) % clipDuration
        dirty = true
      }
      if (dirty) {
        mixer.setTime(phase % clipDuration)
        group.updateWorldMatrix(true, true)
        shift.copy(massCenter()).sub(neutral).applyAxisAngle(up, stanceYaw).multiplyScalar(riderScale)
        balance.pitch = T.MathUtils.clamp(-shift.x * 0.8, -0.042, 0.042)
        balance.roll = T.MathUtils.clamp(shift.z * 0.85, -0.04, 0.04)
        balance.heave = T.MathUtils.clamp(shift.y * 0.3, -0.025, 0.025)
        scrub.value = String(Math.round(phase / clipDuration * 1000))
        dirty = false
      }
      const turn = lean?.apply(dt)
      return turn ? { ...balance, ...turn, roll: balance.roll + turn.roll } : balance
    },
  }
}
