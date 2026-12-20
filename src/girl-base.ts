import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { comic } from './boards/comic-live.js'
import baseUrl from '../assets/characters/girl-base/Girl_Base_Tpose_clean.glb?url'

export const palette = { f1: '#ff3d9a', f2: '#19c8ff', f3: '#ffdc40' }
export const focus = new T.Vector3(0, 0.93, 0)
const halftoneScale = 3.2
const dotPixels = '6'

export function girlStage() {
  const scene = new T.Scene()
  scene.background = new T.Color(0x9aa8f0)

  const floor = new T.Group()
  const disc = new T.Mesh(new T.CircleGeometry(1.25, 64), new T.MeshBasicMaterial({ color: 0xfaf8ef, toneMapped: false }))
  disc.rotation.x = -Math.PI / 2
  disc.position.y = -0.004
  const rim = new T.Mesh(new T.RingGeometry(1.25, 1.285, 64), new T.MeshBasicMaterial({ color: 0x14143a, toneMapped: false }))
  rim.rotation.x = -Math.PI / 2
  rim.position.y = -0.003
  floor.add(disc, rim)
  scene.add(floor)
  return scene
}

export function tuneHalftone(root: T.Object3D) {
  root.traverse((object) => {
    const material = (object as T.Mesh).material as T.ShaderMaterial | undefined
    if (!material?.uniforms?.unit) return
    material.uniforms.unit.value *= halftoneScale
    material.fragmentShader = material.fragmentShader.replace('12.*px*mpp', dotPixels + '.*px*mpp')
  })
}

export function inspectGirlBase(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera) {
  const scene = girlStage()

  new GLTFLoader().load(baseUrl, (gltf) => {
    gltf.scene.traverse((object) => {
      const material = (object as T.Mesh).material as T.MeshStandardMaterial | undefined
      if (material?.name === 'Skin') material.color.set('#ffae88')
    })
    comic(T, gltf.scene, { palette })
    tuneHalftone(gltf.scene)
    scene.add(gltf.scene)
  })

  return (distance: number, yaw: number, pitch: number) => {
    camera.position.setFromSphericalCoords(distance, Math.PI / 2 + pitch, yaw).add(focus)
    camera.lookAt(focus)
    camera.updateMatrixWorld()
    renderer.render(scene, camera)
  }
}
