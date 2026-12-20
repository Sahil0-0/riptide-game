import * as T from 'three'
import { createWaterFX, lights, qualities, styles, type Handle } from './water-fx.ts'

import { ocean } from '../ocean.ts'
import { surfaceHeight as height, waves } from '../swell.ts'

const time = { value: 0 }
const heightGLSL = `
  uniform vec4 swell[${waves.length}];
  float waterBase(vec2 p){
    float h=0.;
    for(int j=0;j<${waves.length};j++){ vec4 w=swell[j]; h+=w.z*sin(dot(w.xy,p)-w.w*time); }
    return h;
  }
`
const uniforms = { time, swell: { value: waves } }

function makeSea(scene: T.Scene) {
  scene.fog = new T.Fog(0x96a4ee, 470, 2300)
  const before = scene.children.length
  const update = ocean(scene, { sites: [], poses: [], scale: 1, update: () => {} } as unknown as Parameters<typeof ocean>[1], renderer)
  for (const child of scene.children.slice(before)) {
    const material = (child as T.Mesh).material as T.ShaderMaterial
    if (material?.transparent) material.depthWrite = false
  }
  return (camera: T.PerspectiveCamera, t: number) => {
    time.value = t
    update(camera, t)
  }
}

const q = <E extends HTMLElement>(s: string) => document.querySelector<E>(s)!
const canvas = q<HTMLCanvasElement>('#world')
const renderer = new T.WebGLRenderer({ canvas, antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65))
const scene = new T.Scene()
const camera = new T.PerspectiveCamera(50, 1, 0.1, 4600)
function resize() {
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
resize()
addEventListener('resize', resize)

const renderSea = makeSea(scene)
const fx = createWaterFX(renderer, scene, { height, heightGLSL, uniforms, style: 'comic-funk-verse', light: 'moonlit' })
const key = new T.DirectionalLight()
const fill = new T.HemisphereLight(0x9fb8ff, 0x1a1040, 0.9)
scene.add(key, fill)
function applyLight(name: keyof typeof lights) {
  fx.setLight(name)
  const l = lights[name]
  key.color.set(l.color)
  key.intensity = l.strength * 2.4
  key.position.fromArray(l.dir).multiplyScalar(30)
}
applyLight('moonlit')

const ramp = new T.DataTexture(new Uint8Array([70, 150, 255]), 3, 1, T.RedFormat)
ramp.needsUpdate = true
const paint = (color: number, emissive = 0) =>
  new T.MeshToonMaterial({ color, gradientMap: ramp, emissive, emissiveIntensity: emissive ? 1 : 0 })
const part = (g: T.Group, geo: T.BufferGeometry, m: T.Material, y = 0, x = 0, z = 0) => {
  const mesh = new T.Mesh(geo, m)
  mesh.position.set(x, y, z)
  g.add(mesh)
}

const buoyShape = new T.Group()
part(buoyShape, new T.CylinderGeometry(1.15, 0.95, 0.9, 32), paint(0xf4581c))
part(buoyShape, new T.CylinderGeometry(0.28, 0.6, 1.9, 16), paint(0xf4581c), 1.35)
part(buoyShape, new T.SphereGeometry(0.34, 24, 16), paint(0xffc040, 0xffa010), 2.55)
buoyShape.position.set(0, 1, 0)
const buoy = fx.add(buoyShape, { submerge: 0.22, balance: 0.38, glow: { color: 0xff9a1c, radius: 2.6, strength: 0.75 } })

const boardShape = new T.Group()
part(boardShape, new T.BoxGeometry(0.72, 0.16, 2.6), paint(0x8b8f4a))
part(boardShape, new T.CylinderGeometry(0.25, 0.25, 0.2, 24), paint(0x39b8ff, 0x1c9bff), -0.04, 0, 0.75)
part(boardShape, new T.CapsuleGeometry(0.22, 1.05, 6, 12), paint(0xb99ae8), 0.85)
const board = fx.add(boardShape, {
  driven: true,
  glow: { color: 0x2aa8ff, radius: 1.5, strength: 0.95 },
  wake: { width: 0.85, reach: 1.6 },
})

const loose: Handle[] = []
function spawn(kind: 'crate' | 'ball', at: T.Vector3, velocity = new T.Vector3()) {
  if (loose.length >= 12) loose.shift()!.remove()
  const g = new T.Group()
  if (kind === 'crate') part(g, new T.BoxGeometry(1.2, 0.9, 1.2), paint(0xd9a441))
  else part(g, new T.SphereGeometry(0.5, 32, 20), paint(0xff3d7f))
  g.position.copy(at)
  const h = fx.add(g, kind === 'crate' ? { submerge: 0.55, balance: 0.1 } : { submerge: 0.15, balance: 0.05 })
  h.velocity.copy(velocity)
  if (kind === 'crate') h.spin.set(Math.random() * 3 - 1.5, Math.random(), Math.random() * 3 - 1.5)
  loose.push(h)
  return h
}
const rand = (a: number) => (Math.random() * 2 - 1) * a
const actions: Record<string, () => void> = {
  crate: () => spawn('crate', new T.Vector3(3.6 + rand(1), 6, 2.5 + rand(1))),
  ball: () => spawn('ball', new T.Vector3(-3.6 + rand(1), 6, 2.5 + rand(1))),
  hit: () => spawn('ball', new T.Vector3(-9, 1.6, 0), new T.Vector3(9, 1.5, 0)),
  up: () => {
    for (const h of loose) h.velocity.y += 8
  },
}
document.querySelectorAll<HTMLButtonElement>('[data-do]').forEach((b) => (b.onclick = () => actions[b.dataset.do!]()))

function choices(id: string, values: string[], value: string, set: (v: string) => void) {
  const el = q<HTMLSelectElement>(id)
  el.append(...values.map((v) => new Option(v, v, v === value, v === value)))
  el.onchange = () => set(el.value)
}
choices('#light', Object.keys(lights), 'moonlit', (v) => applyLight(v as keyof typeof lights))
choices('#style', Object.keys(styles), 'comic-funk-verse', (v) => fx.setStyle(v as keyof typeof styles))
choices('#quality', Object.keys(qualities), 'medium', (v) => fx.setQuality(v as keyof typeof qualities))
const speedInput = q<HTMLInputElement>('#speed')
const windInput = q<HTMLInputElement>('#wind')
windInput.oninput = () => fx.wind.set(+windInput.value, +windInput.value * 0.3)
const cam = q<HTMLSelectElement>('#cam')

let yaw = 0.55, pitch = 0.42, distance = 19
canvas.onpointermove = (e) => {
  if (!e.buttons) return
  yaw -= e.movementX * 0.007
  pitch = T.MathUtils.clamp(pitch + e.movementY * 0.004, 0.04, 1.45)
}
canvas.onwheel = (e) => {
  distance = T.MathUtils.clamp(distance * Math.exp(e.deltaY * 0.0012), 6, 60)
}

let angle = 0, last = performance.now() / 1000, frames = 0, since = last
function place(t: number, dt: number) {
  const speed = +speedInput.value
  board.speed = speed
  angle += (dt * speed * 0.22) / 12
  const x = 12 * Math.cos(angle), z = 12 * Math.sin(angle)
  boardShape.position.set(x, fx.height(x, z, t) + 0.5, z)
  boardShape.rotation.set(0, Math.PI - angle, 0)
  q('#speedv').textContent = String(speed)
}
function frame() {
  const t = performance.now() / 1000
  const dt = Math.min(0.05, t - last)
  last = t
  place(t, dt)
  if (cam.value === 'chase') {
    camera.position.set(12 * Math.cos(angle - 0.5), 2.6, 12 * Math.sin(angle - 0.5))
    camera.lookAt(boardShape.position.x, 0.9, boardShape.position.z)
  } else {
    const p = cam.value === 'waterline' ? 0.07 : pitch
    const d = cam.value === 'waterline' ? Math.min(distance, 12) : distance
    camera.position.set(d * Math.cos(p) * Math.sin(yaw), 0.35 + d * Math.sin(p), d * Math.cos(p) * Math.cos(yaw))
    camera.lookAt(0, 0.6, 0)
  }
  renderSea(camera, t)
  fx.update(dt, t, camera, cam.value === 'chase' ? boardShape.position : new T.Vector3())
  renderer.render(scene, camera)
  frames++
  if (t - since > 0.5) {
    q('output').textContent = `${Math.round(frames / (t - since))} fps\n${renderer.info.render.calls} draw calls`
    frames = 0
    since = t
  }
}
renderer.setAnimationLoop(frame)
Object.assign(window, { lab: { fx, buoy, board, loose, actions, renderer, scene, camera, frame } })
