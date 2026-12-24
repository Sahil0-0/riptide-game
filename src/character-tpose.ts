import * as T from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { addCharacterLooks, type Face } from './character-looks'
import { girlStage } from './girl-base'
import { onLook, type Look } from './looks'

const height = 3.1 / 1.8
const focus = new T.Vector3(0, 0.89, 0)

function backdrop(draw: (paint: CanvasRenderingContext2D, width: number, height: number) => void) {
  const canvas = document.createElement('canvas')
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  const fit = (aspect: number) => {
    const width = Math.round(1024 * Math.min(1, aspect)), tall = Math.round(width / aspect)
    if (canvas.width === width && canvas.height === tall) return
    canvas.width = width
    canvas.height = tall
    draw(canvas.getContext('2d')!, width, tall)
    texture.dispose()
    texture.needsUpdate = true
  }
  return { texture, fit }
}

const studioCard = backdrop((paint, width, tall) => {
  paint.fillStyle = '#d4d8d7'
  paint.fillRect(0, 0, width, tall)
  paint.fillStyle = '#dfcfc0'
  paint.beginPath()
  paint.roundRect(width * 0.04, tall * 0.11, width * 0.92, tall * 0.74, Math.min(width, tall) * 0.07)
  paint.fill()
})

const inkStudio = backdrop((paint, width, tall) => {
  const fade = paint.createRadialGradient(width / 2, tall * 0.45, 0, width / 2, tall * 0.45, Math.max(width, tall) * 0.62)
  fade.addColorStop(0, '#55575d')
  fade.addColorStop(1, '#2b2c2f')
  paint.fillStyle = fade
  paint.fillRect(0, 0, width, tall)
})

function castStroke() {
  const shape = new T.Shape([
    [0.16, 0.2], [-0.12, 0.3], [-0.5, 0.2], [-1.05, 0.34], [-1.0, 0.12], [-1.3, -0.02], [-0.62, -0.1], [-0.1, -0.24], [0.18, -0.14],
  ].map(([x, y]) => new T.Vector2(x, y)))
  const stroke = new T.Mesh(new T.ShapeGeometry(shape), new T.MeshBasicMaterial({ color: 0xe3b578, toneMapped: false }))
  stroke.rotation.set(-Math.PI / 2, 0, Math.PI / 2)
  stroke.position.y = -0.004
  return stroke
}

export type Character = {
  face: Face
  load(onLoad: (gltf: GLTF) => void, onError: () => void): void
  dress(root: T.Object3D): Map<T.Mesh, T.Texture>
}

export function inspectTpose(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera, character: Character) {
  const scene = girlStage()
  const disc = scene.children[0]
  const plain = scene.background
  const stroke = castStroke()
  scene.add(stroke)
  let look: Look = 'current'
  onLook((next) => {
    look = next
    disc.visible = next === 'current'
    stroke.visible = next === 'painterly'
    scene.background = next === 'painterly' ? studioCard.texture : next === 'comic' ? inkStudio.texture : plain
  })

  character.load((gltf) => {
    const body = gltf.scene.getObjectByProperty('type', 'SkinnedMesh') as T.SkinnedMesh
    body.geometry.computeBoundingBox()
    gltf.scene.scale.setScalar(height / body.geometry.boundingBox!.getSize(new T.Vector3()).y)
    scene.add(gltf.scene)
    scene.updateMatrixWorld(true)
    const maps = character.dress(gltf.scene)
    addCharacterLooks(renderer, gltf.scene, maps, character.face)
  }, () => console.error('Character could not be loaded'))

  const size = new T.Vector2()
  return (distance: number, yaw: number, pitch: number) => {
    renderer.getSize(size)
    if (look === 'painterly') studioCard.fit(size.x / size.y)
    if (look === 'comic') inkStudio.fit(size.x / size.y)
    camera.position.setFromSphericalCoords(distance, Math.PI / 2 + pitch, yaw).add(focus)
    camera.lookAt(focus)
    camera.updateMatrixWorld()
    renderer.render(scene, camera)
  }
}
