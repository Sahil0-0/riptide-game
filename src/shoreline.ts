import { BufferGeometry, Vector3 } from 'three'

const tileSize = 40
export const clearanceHeights = [-0.38, 0.2, 0.9, 2, 4]
type ShoreFace = [Vector3, Vector3]

export function buildShoreline(terrain: BufferGeometry) {
  const tiles = new Map<string, ShoreFace[]>()
  const vertices = [new Vector3(), new Vector3(), new Vector3()]
  const position = terrain.attributes.position
  for (let i = 0; i < position.count; i += 3) {
    vertices.forEach((vertex, j) => vertex.fromBufferAttribute(position, i + j))
    for (const height of clearanceHeights) {
      const hits: Vector3[] = []
      for (let j = 0; j < 3; j++) {
        const a = vertices[j], b = vertices[(j + 1) % 3]
        if ((a.y < height) !== (b.y < height)) hits.push(a.clone().lerp(b, (height - a.y) / (b.y - a.y)))
      }
      if (hits.length !== 2) continue
      const [a, b] = hits
      for (let x = Math.floor(Math.min(a.x, b.x) / tileSize); x <= Math.floor(Math.max(a.x, b.x) / tileSize); x++) {
        for (let z = Math.floor(Math.min(a.z, b.z) / tileSize); z <= Math.floor(Math.max(a.z, b.z) / tileSize); z++) {
          const key = `${x},${z}`
          let faces = tiles.get(key)
          if (!faces) tiles.set(key, faces = [])
          faces.push([a, b])
        }
      }
    }
  }
  return ({ x, z, rightX, rightZ }: { x: number; z: number; rightX: number; rightZ: number }, reach: number) => {
    let left = reach, right = reach
    const reachX = Math.abs(rightX) * reach, reachZ = Math.abs(rightZ) * reach
    for (let i = Math.floor((x - reachX) / tileSize); i <= Math.floor((x + reachX) / tileSize); i++) {
      for (let j = Math.floor((z - reachZ) / tileSize); j <= Math.floor((z + reachZ) / tileSize); j++) {
        for (const [a, b] of tiles.get(`${i},${j}`) ?? []) {
          const dx = b.x - a.x, dz = b.z - a.z
          const determinant = rightX * dz - rightZ * dx
          if (Math.abs(determinant) < 1e-8) continue
          const qx = a.x - x, qz = a.z - z
          const alongFace = (qx * rightZ - qz * rightX) / determinant
          if (alongFace < 0 || alongFace > 1) continue
          const side = (qx * dz - qz * dx) / determinant
          if (side < 0) left = Math.min(left, -side)
          else right = Math.min(right, side)
        }
      }
    }
    return { left, right }
  }
}
