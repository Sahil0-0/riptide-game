import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ocean } from './ocean'
import { buildOlive07, hoverClearance, liftDucts, outletHeight } from './olive-07-model'
import { surfaceHeight, swellShader, waves } from './swell'
import { createWaterFX, lights } from './water-lab/water-fx'

function brushedDeck() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  const paint = canvas.getContext('2d')!
  paint.fillStyle = '#efefef'
  paint.fillRect(0, 0, canvas.width, canvas.height)
  let seed = 7
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < 340; i++) {
    const x = random() * canvas.width
    const y = random() * canvas.height
    const length = 12 + random() * 90
    paint.fillStyle = i % 3 ? 'rgba(40, 31, 58, .085)' : 'rgba(255, 255, 255, .48)'
    paint.beginPath()
    paint.moveTo(x, y)
    paint.lineTo(x + length, y - 6)
    paint.lineTo(x + length * 0.36, y + 2 + 5 * random())
    paint.fill()
  }
  for (let x = 6; x < canvas.width; x += 10) {
    for (let y = 5; y < canvas.height; y += 10) {
      const edge = Math.abs(y - canvas.height / 2) / (canvas.height / 2)
      const radius = Math.max(0, edge - 0.72) * (9 + 2 * Math.sin(x * 0.022))
      if (radius < 0.45) continue
      paint.fillStyle = 'rgba(65, 38, 76, .25)'
      paint.beginPath()
      paint.arc(x + (y % 20) / 2, y, radius, 0, Math.PI * 2)
      paint.fill()
    }
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

function batchBoard(group: T.Group) {
  const batches = new Map<T.Material, T.Mesh<T.BufferGeometry, T.Material>[]>()
  for (const child of group.children) {
    if (!(child instanceof T.Mesh) || Array.isArray(child.material)) continue
    const batch = batches.get(child.material) ?? []
    batch.push(child)
    batches.set(child.material, batch)
  }
  for (const [material, batch] of batches) {
    if (batch.length === 1) continue
    const parts = batch.map((mesh) => {
      mesh.updateMatrix()
      const geometry = mesh.geometry
      const flat = geometry.index ? geometry.toNonIndexed() : geometry.clone()
      return flat.applyMatrix4(mesh.matrix)
    })
    const geometry = mergeGeometries(parts)
    for (const part of parts) part.dispose()
    if (!geometry) continue
    group.remove(...batch)
    for (const mesh of batch) mesh.geometry.dispose()
    group.add(new T.Mesh(geometry, material))
  }
}

export function inspectOlive07(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera, armed = false) {
  const scene = new T.Scene()
  scene.fog = new T.Fog(0x96a4ee, 470, 2300)
  const water = ocean(scene, { sites: [], poses: [], scale: 1, update() {} }, renderer)
  const sea = scene.children.find((child): child is T.Mesh<T.BufferGeometry, T.ShaderMaterial> =>
    child instanceof T.Mesh && child.material instanceof T.ShaderMaterial && child.material.transparent,
  )
  if (sea) sea.material.depthWrite = false

  const fx = createWaterFX(renderer, scene, {
    height: surfaceHeight,
    heightGLSL: `#define WAVE_COUNT ${waves.length}\n${swellShader}
      float waterBase(vec2 p){return sampleSwell(p,0.).y;}`,
    uniforms: { swell: { value: waves } },
    style: 'comic-funk-verse',
    light: 'moonlit',
    size: 22,
  })

  const ramp = new T.DataTexture(new Uint8Array([80, 161, 255]), 3, 1, T.RedFormat)
  ramp.needsUpdate = true
  const artwork = document.createElement('canvas')
  artwork.width = 512
  artwork.height = 184
  const paint = artwork.getContext('2d')!
  paint.fillStyle = '#29213b'
  paint.beginPath()
  paint.roundRect(2, 2, 508, 180, 18)
  paint.fill()
  paint.fillStyle = '#e5e4ab'
  paint.beginPath()
  paint.roundRect(9, 9, 494, 166, 12)
  paint.fill()
  paint.fillStyle = '#29213b'
  paint.font = 'italic 900 100px sans-serif'
  paint.textAlign = 'center'
  paint.textBaseline = 'middle'
  paint.fillText('OLIVE / 07', 249, 96, 433)
  const decal = new T.CanvasTexture(artwork)
  decal.colorSpace = T.SRGBColorSpace
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  decal.anisotropy = anisotropy
  const brush = brushedDeck()
  brush.anisotropy = anisotropy

  const group = buildOlive07(T, (color, finish) => {
    const material = new T.MeshToonMaterial({
      color,
      map: finish?.brushed ? brush : null,
      emissive: finish?.glow ? color : 0,
      emissiveIntensity: finish?.glow ?? 0,
      gradientMap: ramp,
    })
    if (finish?.glow && !finish.steady) material.name = 'Lift light'
    return material
  }, (body, at) => {
    const label = new T.Mesh(new T.PlaneGeometry(0.53, 0.19), new T.MeshBasicMaterial({
      map: decal, alphaTest: 0.5, toneMapped: false,
    }))
    label.position.set(...at)
    label.rotation.x = -Math.PI / 2
    body.add(label)
  }, armed)

  batchBoard(group)
  const glow = {
    color: 0x40dfff, radius: 0.68, strength: 0.68,
    offsets: liftDucts.map((x) => new T.Vector3(x, outletHeight, 0)),
  }
  fx.add(group, { driven: true, glow })
  const activeLamps = new Set<T.MeshToonMaterial>()
  group.traverse((object) => {
    if (object instanceof T.Mesh && object.material instanceof T.MeshToonMaterial && object.material.name === 'Lift light') {
      activeLamps.add(object.material)
    }
  })
  const moon = new T.DirectionalLight(lights.moonlit.color, 1.75)
  moon.position.fromArray(lights.moonlit.dir)
  const bounce = new T.DirectionalLight(0x98c9ff, 0.82)
  bounce.position.set(0.6, 0.8, 1.1)
  scene.add(moon, bounce, new T.HemisphereLight(0xcddaff, 0x8569ab, 1.45))

  const focus = new T.Vector3()
  let last = 0
  let nextRing = 0
  return (distance: number, yaw: number, pitch: number, time: number) => {
    const dt = last ? Math.min(0.05, time - last) : 0
    last = time
    const waterline = Math.max(...liftDucts.map((x) => fx.height(x, 0, time)))
    group.position.y = waterline + hoverClearance - outletHeight
    const pulse = 0.82 + 0.18 * Math.sin(time * 2.4)
    for (const material of activeLamps) material.emissiveIntensity = pulse
    glow.strength = 0.62 * pulse

    focus.y = group.position.y - 0.21
    camera.position.setFromSphericalCoords(distance, Math.PI / 2 + pitch, yaw).add(focus)
    camera.position.y = Math.max(camera.position.y, surfaceHeight(camera.position.x, camera.position.z, time) + 0.08)
    camera.lookAt(focus)
    water(camera, time)
    fx.update(dt, time, camera, focus)
    if (time >= nextRing) {
      for (const x of liftDucts) fx.ripple(x, 0, 0.015)
      nextRing = time + 1.5
    }
    renderer.render(scene, camera)
  }
}
