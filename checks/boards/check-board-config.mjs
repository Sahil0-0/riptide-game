import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const root = pathToFileURL(resolve(process.env.GAME || '.') + '/')
const T = await import(new URL('node_modules/three/build/three.module.js', root))
const board = (await import(pathToFileURL(resolve(process.env.BOARD)))).default
const group = board.build(T, () => new T.MeshBasicMaterial({ side: T.DoubleSide }))
const names = new Set()
group.traverse((o) => o.isMesh && names.add(o.name.split('/')[0]))
export default {
  T,
  group,
  units: [...names].map((n) => [n, new RegExp(`^${n}/`)]),
  recessed: board.recessed ?? [],
}
