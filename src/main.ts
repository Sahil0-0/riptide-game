import { path } from './course'
import * as T from 'three'
import { ocean } from './ocean'
import { buildReef } from './reef'
import { buildBoundary } from './boundary'
import { buildTrack, lapLength } from './track'
import { surfaceHeight } from './swell'
import { inspectBuoy } from './buoy'
import { inspectGirlBase } from './girl-base'
import { banditFace, loadBandit } from './bandit'
import { dressCharacter } from './character-looks'
import { inspectTpose } from './character-tpose'
import { createSurfer, inspectGirlSurfing } from './girl-surfing'
import { createViolet, violet } from './violet-ray'
import { inspectOlive07 } from './olive-07'
import { inspectArmed } from './olive-07-armed'
import { boards, inspectBoard } from './boards'
import { createSpin } from './spin'
import { createOutline } from './outline'

const get = <E extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<E>(selector)!
const canvas = get<HTMLCanvasElement>('#world')
const view = new URLSearchParams(location.search).get('view')
const banditOlive = view === 'bandit-olive'
const renderer = new T.WebGLRenderer({ canvas, antialias: true, stencil: true })
const scene = new T.Scene()
scene.fog = new T.Fog(0x96a4ee, 470, 2300)
const camera = new T.PerspectiveCamera(62, 1, 0.2, 4600)
camera.rotation.order = 'YXZ'
const homeCamera = new T.PerspectiveCamera(24, 1, 0.5, 4600)
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65))
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.fov = T.MathUtils.radToDeg(2 * Math.atan(Math.min(1.3, Math.max(0.601, 0.666 / camera.aspect))))
  camera.updateProjectionMatrix()
  homeCamera.aspect = camera.aspect
  homeCamera.fov = T.MathUtils.radToDeg(
    2 * Math.atan(0.214 * Math.max(1, 1.12 / camera.aspect, 465 / innerHeight)),
  )
  homeCamera.updateProjectionMatrix()
}
resize()
window.addEventListener('resize', resize)
const reef = buildReef(scene)
const track = buildTrack(reef.terrain)
const { frame: trackFrame, moveRider } = track
const updateWater = ocean(scene, reef, renderer, false, false)
const studios: ((time: number) => void)[] = []
let homeDistance = 105
const boardLoadout = view === 'board'
const boardView = boardLoadout || view === 'board-stock'
const surfView = view === 'girl-surfing'
const baseView = view === 'girl-base' || surfView
const banditView = view === 'bandit'
const violetView = view === 'violet'
const bandit = { face: banditFace, load: loadBandit, dress: (root: T.Object3D) => dressCharacter(root, banditFace) }
const homeKind = boardView ? view : surfView ? 'girl-surfing' : baseView ? 'girl-base' : banditView ? 'bandit' : violetView ? 'violet' : 'buoy'
const kindOf = (i: number) => (i === 6 ? 'olive' : homeKind)
const zoomRange = (kind: string | null) =>
  kind === 'olive' ? [2.6, 16] : kind === 'girl-base' || kind === 'girl-surfing' || kind === 'bandit' || kind === 'violet' ? [2.4, 12] : kind === 'buoy' ? [9, 165] : boardView ? [4.4, 16] : [32, 165]

const length = lapLength
const mapBounds = new T.Box3().setFromPoints(path.getSpacedPoints(320)).expandByScalar(90)
const mapCenter = mapBounds.getCenter(new T.Vector3())
const mapSize = mapBounds.getSize(new T.Vector3())
const guide = new T.Group()
const paint = new T.MeshBasicMaterial({ color: 0x9effdc })
const marks = new T.InstancedMesh(new T.BoxGeometry(1.5, 0.12, 8), paint, Math.floor(length / 15))
const marker = new T.Object3D()
for (let i = 0; i < marks.count; i++) {
  const t = i / marks.count
  marker.position.copy(path.getPointAt(t))
  marker.lookAt(path.getPointAt((t + 0.002) % 1))
  marker.updateMatrix()
  marks.setMatrixAt(i, marker.matrix)
}
const overviewLine = new T.Mesh(new T.TubeGeometry(path, 480, 4.5, 6, true), paint)
guide.add(marks, overviewLine)
scene.add(guide)
const boundary = buildBoundary(track, reef.terrain, renderer, scene)
scene.add(boundary.group)
const route = get('#route')
guide.visible = false
route.setAttribute('aria-pressed', 'false')
route.onclick = () => {
  guide.visible = !guide.visible
  route.setAttribute('aria-pressed', String(guide.visible))
}
const help = get('aside')
get('#help').onclick = () => {
  help.hidden = !help.hidden
}
get('#full').onclick = () =>
  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()

const crosswindSurfer = view === 'crosswind-surfer'
const violetCrosswind = view === 'violet-crosswind'
const board = boards[crosswindSurfer || violetCrosswind ? 'crosswind' : (view ?? '')]
const modes = ['Free fly', 'Map', 'Rider', 'Dive', 'Lap', boardView ? 'Board' : surfView ? 'Girl surfing' : baseView ? 'Girl base' : banditView ? 'Bandit T-pose' : violetView ? 'Violet Ray T-pose' : 'Buoy', banditOlive ? 'Bandit + Olive-07' : crosswindSurfer ? 'Crosswind + surfer' : violetCrosswind ? 'Violet Ray + Crosswind' : (board?.title ?? 'Olive-07')]
const touch = matchMedia('(pointer: coarse)').matches
let mode = 0,
  progress = 0,
  speed = 66,
  pitch = 0,
  yaw = 0
const pos = camera.position
const rider = { distance: length - 33, offset: 0 }
function fitMap() {
  const halfView = Math.max(mapSize.z, mapSize.x / camera.aspect) / 2
  pos.set(mapCenter.x, halfView / Math.tan(T.MathUtils.degToRad(camera.fov / 2)), mapCenter.z)
  camera.far = Math.max(4600, pos.y + 2000)
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', () => {
  if (mode === 1) fitMap()
})
function placeRider(time: number) {
  const section = trackFrame(rider.distance)
  const x = section.x + section.rightX * rider.offset
  const z = section.z + section.rightZ * rider.offset
  pos.set(x, 3.2 + surfaceHeight(x, z, time), z)
}
function placeLap() {
  pos.copy(path.getPointAt(progress))
  pos.y = 4
  camera.lookAt(path.getPointAt((progress + 28 / length) % 1))
  yaw = camera.rotation.y
  pitch = -0.035
}
const modelMode = view === 'olive' || banditOlive || board ? 6 : boardView || baseView || banditView || violetView || view === 'buoy' ? 5 : -1
const buttons = modes.map((name, i) => {
  const btn = document.createElement('button')
  btn.hidden = i >= 5 && i !== modelMode
  btn.innerHTML = '<i>' + (i + 1) + '</i>' + name
  btn.onclick = () => select(i)
  get('nav').append(btn)
  return btn
})
function select(i: number, reset = true) {
  if (mode >= 5 && i !== mode && !reset) reset = true
  if (mode === 4 && i === 2 && !reset) {
    rider.distance = progress * length
    rider.offset = 0
  }
  mode = i
  document.body.classList.toggle('home', i >= 5)
  document.body.classList.toggle('armed-preview', i === 6)
  document.body.dataset.mode = String(i)
  if (reset) {
    yaw = 0
    if (i === 0) {
      pos.set(7, 86, 419)
      pitch = -0.23
    }
    if (i === 1) {
      fitMap()
      pitch = -Math.PI / 2
    }
    if (i === 2) {
      rider.distance = length - 33
      rider.offset = 0
      const section = trackFrame(rider.distance)
      yaw = Math.atan2(-section.rightZ, section.rightX)
      placeRider(performance.now() / 1000)
      pitch = 0.018
    }
    if (i === 3) {
      pos.set(153, -9, 195)
      pitch = -0.1
    }
    if (i === 4) {
      progress = 0
      placeLap()
    }
    if (i >= 5) {
      const kind = kindOf(i)
      if (!studios[i]) {
        const inspect =
          kind === 'olive' ? (board ? inspectBoard(renderer, homeCamera, board, crosswindSurfer ? { rider: createSurfer(true), x: 0.1465, ratio: 1.1 } : violetCrosswind ? { rider: createViolet(renderer), x: 0.1465, ratio: 1.8, focus: 0.78, looks: true } : undefined) : inspectArmed(renderer, homeCamera, banditOlive))
          : boardView ? inspectOlive07(renderer, homeCamera, boardLoadout)
          : kind === 'girl-surfing' ? inspectGirlSurfing(renderer, homeCamera)
          : kind === 'girl-base' ? inspectGirlBase(renderer, homeCamera)
          : kind === 'bandit' ? inspectTpose(renderer, homeCamera, bandit)
          : kind === 'violet' ? inspectTpose(renderer, homeCamera, violet)
          : inspectBuoy(renderer, homeCamera)
        studios[i] = (time) => inspect(homeDistance, yaw, pitch, time)
      }
      ;[homeDistance, yaw, pitch] = {
        olive: [7.2, -0.3, -0.5],
        board: [7.6, 0.58, -0.32],
        'board-stock': [7, 0.36, -0.32],
        buoy: [56, 0.3, -0.3],
        'girl-base': [6.8, 0.45, -0.06],
        'girl-surfing': [6.8, 0.45, -0.06],
        bandit: [5.5, Math.PI / 2, -0.07],
        violet: [5.5, Math.PI / 2, -0.07],
      }[kind as 'buoy']
      if (crosswindSurfer) homeDistance = 5.6
      if (violetCrosswind) [homeDistance, yaw, pitch] = [6, -0.5, -0.16]
      if (banditOlive) [homeDistance, yaw, pitch] = [5.4, -2.42, -0.24]
    }
  }
  buttons.forEach((btn, k) => btn.setAttribute('aria-pressed', String(k === mode)))
  get('#hint').textContent = (touch ? [
    'Drag to look　·　Stick to fly',
    'Tap the minimap to fly there',
    'Drag to steer　·　Stick to ride',
    'Stick to swim　·　▲ to surface',
    'Drag or use the stick to ride',
    'Drag to rotate　·　Pinch to zoom',
    'Drag to rotate　·　Pinch to zoom',
  ] : [
    'Drag to look　·　WASD to fly　·　Q / E for height',
    'Click the minimap to fly to a location',
    'Drag to steer　·　WASD to ride',
    'WASD to swim　·　E to surface',
    'Preview lap　·　Move or drag to ride',
    'Drag to rotate　·　Scroll to zoom',
    'Drag to rotate　·　Scroll to zoom',
  ])[mode]
}
select(Math.max(modelMode, 0))
const spinSpeed = createSpin(view)
createOutline(view, camera, homeCamera)
const keys = new Set<string>()
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
  const k = e.key.toLowerCase()
  keys.add(k)
  if ('1234567'.includes(k) && k.length === 1 && !buttons[+k - 1].hidden) select(+k - 1)
  if (k === 'r') select(0)
  if (k === 't') route.click()
  if (k === 'f') get('#full').click()
  if (k === 'h') document.body.classList.toggle('clean')
  if (k === '?') help.hidden = !help.hidden
  if (k === 'escape') help.hidden = true
})
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()))
const pointers = new Map<number, [number, number]>()
const stick = { x: 0, y: 0 }
const stickBase = get('#stick')
const knob = get('#stick i')
let stickId: number | undefined
function releaseStick() {
  stickId = undefined
  stick.x = stick.y = 0
  knob.style.transform = ''
}
function steer(e: PointerEvent) {
  if (e.pointerId !== stickId) return
  const rect = stickBase.getBoundingClientRect()
  const reach = rect.width / 2
  let x = (e.clientX - rect.left) / reach - 1,
    y = (e.clientY - rect.top) / reach - 1
  const far = Math.max(1, Math.hypot(x, y))
  x /= far
  y /= far
  knob.style.transform = `translate(${x * reach * 0.6}px, ${y * reach * 0.6}px)`
  const dead = Math.hypot(x, y) < 0.12
  stick.x = dead ? 0 : x
  stick.y = dead ? 0 : y
}
stickBase.onpointerdown = (e) => {
  if (stickId !== undefined) return
  help.hidden = true
  stickId = e.pointerId
  stickBase.setPointerCapture(e.pointerId)
  steer(e)
}
stickBase.onpointermove = steer
stickBase.onlostpointercapture = (e) => {
  if (e.pointerId === stickId) releaseStick()
}
document.querySelectorAll<HTMLButtonElement>('#pad button').forEach((btn) => {
  const key = btn.dataset.key!
  btn.onpointerdown = (e) => {
    btn.setPointerCapture(e.pointerId)
    keys.add(key)
  }
  btn.onlostpointercapture = () => keys.delete(key)
  btn.oncontextmenu = (e) => e.preventDefault()
})
if (!document.fullscreenEnabled) get('#full').hidden = true
window.addEventListener('blur', () => {
  keys.clear()
  pointers.clear()
  releaseStick()
})
canvas.onpointerdown = (e) => {
  help.hidden = true
  canvas.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, [e.clientX, e.clientY])
}
canvas.onlostpointercapture = (e) => {
  pointers.delete(e.pointerId)
}
canvas.onpointermove = (e) => {
  const last = pointers.get(e.pointerId)
  if (!last) return
  if (mode >= 5 && pointers.size === 2) {
    const other = [...pointers.values()].find((point) => point !== last)!
    const before = Math.hypot(last[0] - other[0], last[1] - other[1])
    const after = Math.hypot(e.clientX - other[0], e.clientY - other[1])
    if (after > 0) homeDistance = T.MathUtils.clamp((homeDistance * before) / after, zoomRange(kindOf(mode))[0], Math.min(zoomRange(kindOf(mode))[1], 165))
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    return
  }
  if (mode === 4) select(2, false)
  if (mode === 1) select(0, false)
  yaw -= (e.clientX - last[0]) * (mode >= 5 ? 0.009 : 0.004)
  pitch = T.MathUtils.clamp(
    pitch - (e.clientY - last[1]) * 0.004,
    -Math.PI / 2,
    mode >= 5 ? 0.085 : Math.PI / 2,
  )
  pointers.set(e.pointerId, [e.clientX, e.clientY])
}
canvas.onwheel = (e) => {
  if (mode >= 5) {
    const [near, far] = zoomRange(kindOf(mode))
    homeDistance = T.MathUtils.clamp(homeDistance * Math.exp(e.deltaY * 0.0015), near, far)
    return
  }
  speed = T.MathUtils.clamp(speed * Math.exp(-e.deltaY * 0.0015), 4, 350)
}
const courseMap = get<HTMLCanvasElement>('#course-map')
const mapContext = courseMap.getContext('2d')!
const mapScale = Math.min(courseMap.width / mapSize.x, courseMap.height / mapSize.z)
mapContext.beginPath()
path.getSpacedPoints(480).forEach(({ x, z }, i) => {
  const px = courseMap.width / 2 + (x - mapCenter.x) * mapScale
  const py = courseMap.height / 2 + (z - mapCenter.z) * mapScale
  if (i === 0) mapContext.moveTo(px, py)
  else mapContext.lineTo(px, py)
})
mapContext.closePath()
mapContext.lineJoin = 'round'
mapContext.strokeStyle = '#090e20'
mapContext.lineWidth = 18
mapContext.stroke()
mapContext.strokeStyle = '#f4fbff'
mapContext.lineWidth = 11
mapContext.stroke()
mapContext.strokeStyle = '#7be9dd'
mapContext.lineWidth = 4
mapContext.stroke()

courseMap.onclick = (e) => {
  const rect = courseMap.getBoundingClientRect()
  const px = (e.clientX - rect.left - courseMap.clientLeft) / courseMap.clientWidth - 0.5
  const py = (e.clientY - rect.top - courseMap.clientTop) / courseMap.clientHeight - 0.5
  select(0, false)
  pos.set(
    mapCenter.x + px * courseMap.width / mapScale,
    175,
    mapCenter.z + py * courseMap.height / mapScale,
  )
  pitch = -0.84
}

let last = performance.now(),
  hud = 0
const axis = (a: string, b: string) => Number(keys.has(a)) - Number(keys.has(b))
function frame(now: number) {
  const time = now / 1000
  const dt = Math.min(0.075, (now - last) / 1000)
  last = now
  if (mode >= 5) {
    if (!pointers.size) yaw += dt * spinSpeed()
    studios[mode](time)
    return
  }
  const forward = axis('w', 's') + Number(pointers.size > 1) - stick.y,
    right = axis('d', 'a') + stick.x,
    up = axis('e', 'q')
  if ((forward || right) && mode === 4) select(2, false)
  if ((forward || right || up) && mode === 1) select(0, false)
  if (mode === 4) {
    progress = (progress + (dt * speed) / length) % 1
    placeLap()
  }
  camera.rotation.set(pitch, yaw, 0)
  const step = speed * dt * (keys.has('shift') ? 3 : 1)
  if (mode === 2) {
    if (forward || right) {
      const stride = step / Math.max(1, Math.hypot(forward, right))
      const dx = stride * (Math.cos(yaw) * right - Math.sin(yaw) * forward)
      const dz = stride * (-Math.sin(yaw) * right - Math.cos(yaw) * forward)
      moveRider(rider, dx, dz)
    }
    placeRider(time)
  } else if (mode !== 4) {
    camera.translateZ(-step * forward)
    camera.translateX(step * right)
    pos.y += step * up
  }
  if (mode !== 1) pos.y = Math.max(-74, pos.y)
  overviewLine.visible = mode === 1
  marks.visible = mode !== 1
  updateWater(camera, time)
  boundary.update(time, dt, camera)
  if (mode === 1) {
    const fog = scene.fog as T.Fog
    fog.near = pos.y + 300
    fog.far = pos.y + 3000
  }
  renderer.render(scene, camera)
  if (now - hud > 75) {
    hud = now
    const { leftWidth, rightWidth } = trackFrame(rider.distance)
    get('output').textContent =
      'ALT  ' +
      Math.round(pos.y) +
      ' m\n' +
      Math.round(speed * (keys.has('shift') ? 3 : 1)) +
      ' m/s  ·  ' +
      (length / 1000).toFixed(2) +
      ' km lap' + (mode === 2 ? `\n${Math.round(leftWidth + rightWidth)} m wide` : '')
  }
}
renderer.setAnimationLoop(frame)
