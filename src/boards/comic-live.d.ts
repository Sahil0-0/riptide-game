import type * as T from 'three'

export const FRINGE_LAYER: number

export function comic(
  three: typeof T,
  root: T.Object3D,
  options?: {
    palette?: string | { f1: string; f2: string; f3: string }
    character?: { faceLighting?: { center: [number, number, number]; radius: [number, number, number] } }
  },
): T.Object3D

export function joinComicOutlines(three: typeof T, root: T.Object3D, member: number, members: number): T.Object3D
