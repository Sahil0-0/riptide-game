import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import type { Face } from './character-looks'
import banditUrl from '../assets/characters/bandit/bandit_rigged_animated.glb?url'

export const banditFace: Face = { center: [0.016, 0.89, 0], radius: [0.085, 0.066, 0.078] }

export function loadBandit(onLoad: (gltf: GLTF) => void, onError: () => void) {
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(banditUrl, onLoad, undefined, onError)
}
