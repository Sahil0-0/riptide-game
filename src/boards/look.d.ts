import type * as T from 'three'
import type { Board } from './board-view'

export function dress(three: typeof T, spec: Board): {
  board: T.Group
  floating: T.Group
  bones: T.Group[]
  uniforms: { lamp: T.IUniform<number>; jet: T.IUniform<number> }
}
