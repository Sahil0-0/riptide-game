import type * as T from 'three'

export function comic(
  three: typeof T,
  root: T.Object3D,
  options?: { palette?: string | { f1: string; f2: string; f3: string } },
): T.Object3D
