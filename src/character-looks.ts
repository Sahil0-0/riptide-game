import * as T from 'three'
import { comic, joinComicOutlines } from './boards/comic-live.js'
import { addLooks, lookSwitch } from './looks'
import { repaint, surfaces } from './look-shaders'

const board = 1, rider = 2, members = board | rider

export type Face = { center: [number, number, number]; radius: [number, number, number]; soft?: number }

export function dressCharacter(root: T.Object3D, face: Face) {
  const maps = new Map<T.Mesh, T.Texture>()
  root.traverse((object) => {
    if (object instanceof T.Mesh) maps.set(object, (object.material as T.MeshStandardMaterial).map!)
  })
  comic(T, root, { palette: 'energy', character: { faceLighting: face } })
  joinComicOutlines(T, root, rider, members)
  root.traverse((object) => {
    object.frustumCulled = false
    if (object.userData.comicOutline === 3) ((object as T.Mesh).material as T.Material).stencilFuncMask = members
  })
  return maps
}

export function addCharacterLooks(renderer: T.WebGLRenderer, root: T.Object3D, maps: Map<T.Mesh, T.Texture>, face: Face) {
  lookSwitch()
  root.updateWorldMatrix(true, true)
  const toRoot = root.matrixWorld.clone().invert()
  addLooks(root, (mesh) => {
    const map = maps.get(mesh)!
    return surfaces({
      map: { value: map },
      painted: { value: repaint(renderer, map) },
      toRest: { value: toRoot.clone().multiply(mesh.matrixWorld) },
      faceCenter: { value: new T.Vector3(...face.center) },
      faceRadius: { value: new T.Vector3(...face.radius) },
      faceSoft: { value: face.soft ?? 0 },
    })
  })
}
