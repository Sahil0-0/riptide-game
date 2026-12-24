import * as T from 'three'
import { addLooks } from '../looks'
import { surfaces } from '../look-shaders'

export function addBoardLooks(board: T.Object3D, uniforms: { lamp: T.IUniform<number>; jet: T.IUniform<number> }, jet: string) {
  board.updateWorldMatrix(true, true)
  const toBoard = board.matrixWorld.clone().invert()
  const restScale = new T.Matrix4().makeScale(0.45, 0.45, 0.45)
  const jetColor = { value: new T.Color(jet).convertLinearToSRGB() }
  addLooks(board, (mesh) => {
    const { base, glow } = (mesh.material as T.ShaderMaterial).uniforms
    return surfaces({
      toRest: { value: restScale.clone().multiply(toBoard).multiply(mesh.matrixWorld) },
      lamp: uniforms.lamp,
      jet: uniforms.jet,
      jetColor,
      base,
      partGlow: glow,
    }, { BOARD: 1, PART: 1 })
  })
}
