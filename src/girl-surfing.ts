import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { comic } from './boards/comic-live.js'
import { girlStage, palette, tuneHalftone } from './girl-base'
import surfingUrl from '../assets/characters/girl-base/Girl_Base_Surfing.glb?url'
import type { Motion } from './bandit-lean'

const tint: Record<string, string> = { Body: '#ffae88', Eye_L: '#f7f4ee', Eye_R: '#f7f4ee' }
const lastFrame = 1e-4
const samples = 16

export type Surfer = {
  group: T.Group
  height: number
  update(time: number, load?: number): Motion | void
  stand(top: (x: number, z: number) => number, x: number): void
}

export function createSurfer(coupled = false): Surfer {
  const group = new T.Group()
  const state = { playing: true, loop: true, sync: coupled, t: 0, clip: 0, previous: -1, dirty: true }
  let mixer: T.AnimationMixer | undefined
  let actions: T.AnimationAction[] = []
  let feet: { left: T.Vector3; right: T.Vector3 }[] = []
  let reach: { low: number; high: number }[] = []
  let ground: { top: (x: number, z: number) => number; x: number } | undefined

  const bar = document.createElement('div')
  bar.id = 'motion'
  bar.innerHTML =
    '<button id="motion-play" aria-label="Play or pause" title="Play / pause (Space)"></button>' +
    '<input id="motion-scrub" type="range" min="0" max="1000" value="0" aria-label="Motion time" />' +
    '<button id="motion-loop" aria-pressed="true" aria-label="Loop" title="Loop">Loop</button>' +
    '<button id="motion-sync" aria-pressed="true" aria-label="Ride sync" title="Drive the pose from the board\'s wave motion" hidden>Ride sync</button>' +
    '<select id="motion-clip" aria-label="Motion clip" hidden></select>'
  document.body.append(bar)
  const play = bar.querySelector<HTMLButtonElement>('#motion-play')!
  const scrub = bar.querySelector<HTMLInputElement>('#motion-scrub')!
  const loop = bar.querySelector<HTMLButtonElement>('#motion-loop')!
  const clipSelect = bar.querySelector<HTMLSelectElement>('#motion-clip')!
  const sync = bar.querySelector<HTMLButtonElement>('#motion-sync')!
  const duration = () => actions[state.clip]?.getClip().duration ?? 1

  const refresh = () => {
    play.dataset.state = state.playing ? 'playing' : 'paused'
    play.textContent = state.playing ? 'Pause' : 'Play'
    loop.setAttribute('aria-pressed', String(state.loop))
    sync.setAttribute('aria-pressed', String(state.sync))
    sync.hidden = !coupled
    loop.hidden = state.sync
  }
  const toggle = () => {
    if (!state.playing && !state.loop && state.t >= duration() - lastFrame) state.t = 0
    state.playing = !state.playing
    refresh()
  }

  const pose = (t: number) => {
    actions.forEach((action, i) => action.setEffectiveWeight(i === state.clip ? 1 : 0))
    mixer!.setTime(Math.min(t, duration() - lastFrame))
  }

  const measure = (body: T.SkinnedMesh, root: T.Object3D, clip: number) => {
    const names = body.skeleton.bones.map((bone) => bone.name)
    const index = body.geometry.attributes.skinIndex
    const weight = body.geometry.attributes.skinWeight
    const sides: number[][] = [[], []]
    for (let i = 0; i < index.count; i++) {
      const share = [0, 0]
      for (let k = 0; k < 4; k++) {
        const name = names[index.getComponent(i, k)]
        if (/^mixamorig:?Left(Foot|Toe)/.test(name)) share[0] += weight.getComponent(i, k)
        if (/^mixamorig:?Right(Foot|Toe)/.test(name)) share[1] += weight.getComponent(i, k)
      }
      if (share[0] > 0.5) sides[0].push(i)
      else if (share[1] > 0.5) sides[1].push(i)
    }
    const total = [new T.Vector3(), new T.Vector3()]
    const lowest = [Infinity, Infinity]
    const point = new T.Vector3()
    const inverse = new T.Matrix4()
    const previous = state.clip
    state.clip = clip
    for (let s = 0; s < samples; s++) {
      pose((s / samples) * duration())
      group.updateMatrixWorld(true)
      inverse.copy(root.matrixWorld).invert().multiply(body.matrixWorld)
      sides.forEach((list, side) => {
        let low = Infinity, x = 0, z = 0
        for (const i of list) {
          body.getVertexPosition(i, point).applyMatrix4(inverse)
          low = Math.min(low, point.y)
          x += point.x
          z += point.z
        }
        total[side].x += x / list.length
        total[side].z += z / list.length
        lowest[side] = Math.min(lowest[side], low)
      })
    }
    state.clip = previous
    return {
      left: total[0].divideScalar(samples).setY(lowest[0]),
      right: total[1].divideScalar(samples).setY(lowest[1]),
    }
  }

  const place = () => {
    const f = feet[state.clip]
    if (!ground || !f) return
    const s = group.scale.x
    const mid = f.left.clone().add(f.right).multiplyScalar(0.5)
    group.rotation.y = -Math.PI / 2
    group.position.set(ground.x + mid.z * s, 0, -mid.x * s)
    const drop = (foot: T.Vector3) => ground!.top(group.position.x - foot.z * s, group.position.z + foot.x * s) - foot.y * s
    group.position.y = Math.max(drop(f.left), drop(f.right))
  }

  const span = (clip: T.AnimationClip) => {
    const track = clip.tracks.find((candidate) => /Hips\.position$/.test(candidate.name))
    if (!track) return { low: 0, high: clip.duration / 2 }
    let low = 0, high = 0
    for (let i = 1; i < track.times.length; i++) {
      if (track.values[i * 3 + 1] < track.values[low * 3 + 1]) low = i
      if (track.values[i * 3 + 1] > track.values[high * 3 + 1]) high = i
    }
    return { low: track.times[low], high: track.times[high] }
  }

  play.onclick = toggle
  sync.onclick = () => {
    state.sync = !state.sync
    refresh()
  }
  loop.onclick = () => {
    state.loop = !state.loop
    refresh()
  }
  scrub.oninput = () => {
    state.t = (+scrub.value / 1000) * duration()
    state.playing = false
    state.dirty = true
    refresh()
  }
  clipSelect.onchange = () => {
    state.clip = +clipSelect.value
    state.t = 0
    state.dirty = true
    place()
  }
  window.addEventListener('keydown', (e) => {
    if (e.key !== ' ' || e.repeat || !['5', '6'].includes(document.body.dataset.mode ?? '')) return
    if ((e.target as HTMLElement)?.closest('button, select, input')) return
    e.preventDefault()
    toggle()
  })
  refresh()

  new GLTFLoader().load(surfingUrl, (gltf) => {
    gltf.scene.traverse((object) => {
      const mesh = object as T.Mesh
      if (!mesh.isMesh) return
      mesh.material = (mesh.material as T.MeshStandardMaterial).clone()
      ;(mesh.material as T.MeshStandardMaterial).color.set(tint[mesh.name] ?? '#ffae88')
    })
    group.add(gltf.scene)
    comic(T, gltf.scene, { palette })
    tuneHalftone(gltf.scene)
    mixer = new T.AnimationMixer(gltf.scene)
    actions = gltf.animations.map((clip) => mixer!.clipAction(clip))
    actions.forEach((action) => action.play())
    const body = gltf.scene.getObjectByName('Body') as T.SkinnedMesh
    feet = actions.map((_, i) => measure(body, gltf.scene, i))
    reach = gltf.animations.map(span)
    clipSelect.replaceChildren(
      ...gltf.animations.map((clip, i) => new Option(gltf.animations.length > 1 ? `Clip ${i + 1} · ${clip.name}` : clip.name, String(i))),
    )
    clipSelect.hidden = gltf.animations.length < 2
    state.dirty = true
    place()
  })

  return {
    group,
    height: 1.93,
    stand(top, x) {
      ground = { top, x }
      place()
    },
    update(time, load) {
      const dt = state.previous < 0 ? 0 : Math.min(0.1, time - state.previous)
      state.previous = time
      if (!mixer || !actions.length) return
      const length = duration()
      if (state.sync && load !== undefined) {
        if (state.playing) {
          const { low, high } = reach[state.clip]
          state.t = low + (1 - load) * (high - low)
          state.dirty = true
        }
      } else if (state.playing) {
        state.t += dt
        state.dirty = true
        if (state.t >= length) {
          if (state.loop) state.t %= length
          else {
            state.t = length
            state.playing = false
            refresh()
          }
        }
      }
      if (state.dirty) {
        pose(state.t)
        scrub.value = String(Math.round((state.t / length) * 1000))
        state.dirty = false
      }
    },
  }
}

export function inspectGirlSurfing(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera) {
  const scene = girlStage()
  const surfer = createSurfer()
  scene.add(surfer.group)
  const focus = new T.Vector3(0, 0.62, 0)

  return (distance: number, yaw: number, pitch: number, time: number) => {
    surfer.update(time)
    camera.position.setFromSphericalCoords(distance, Math.PI / 2 + pitch, yaw).add(focus)
    camera.lookAt(focus)
    camera.updateMatrixWorld()
    renderer.render(scene, camera)
  }
}
