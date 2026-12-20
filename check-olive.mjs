import assert from 'node:assert/strict'
import * as T from 'three'
import { buildOlive07 } from './src/olive-07-model.ts'

const units = [
  ['deck', /deck (bottom|edge|shell)|Deck bottom|Laminated deck/],
  ['pads', /Foot pad|Traction|Pad fastener|Bolt head/],
  ['trim', /Tail bumper|Tail marker|Nose wear/],
  ['jet L', /(Tail thruster (intake|body|retaining|exhaust|nozzle)|Warm tail nozzle|Thruster clamp).* L$/],
  ['jet R', /(Tail thruster (intake|body|retaining|exhaust|nozzle)|Warm tail nozzle|Thruster clamp).* R$/],
  ['jet mount L', /(Tail thruster mount|Thruster (pylon|flange)).* L$/],
  ['jet mount R', /(Tail thruster mount|Thruster (pylon|flange)).* R$/],
  ['gun L', /(Gun (lower|upper|side|top|muzzle|latch|barrel)|Short gun).* L$/],
  ['gun R', /(Gun (lower|upper|side|top|muzzle|latch|barrel)|Short gun).* R$/],
  ['gun strut L', /(Fold-out gun carrier|Rail hinge|Gun hinge|Gun strut).* L$/],
  ['gun strut R', /(Fold-out gun carrier|Rail hinge|Gun hinge|Gun strut).* R$/],
  ['gun bracket L', /Gun rail mount.* L$/],
  ['gun bracket R', /Gun rail mount.* R$/],
  ['hull', /./],
]
const seat = 0.012
const recessed = new Set(['deck+hull', 'deck+pads'])

const group = buildOlive07(T, () => new T.MeshBasicMaterial({ side: T.DoubleSide }), () => {}, true)
group.updateMatrixWorld(true)
const parts = []
group.traverse((mesh) => {
  if (!mesh.isMesh) return
  const geometry = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(mesh.matrixWorld)
  const p = geometry.attributes.position
  const triangles = []
  for (let i = 0; i < p.count; i += 3) {
    const t = new T.Triangle(...[0, 1, 2].map((k) => new T.Vector3().fromBufferAttribute(p, i + k)))
    if (t.getArea() > 1e-10) triangles.push(t)
  }
  const points = triangles.flatMap((t) => {
    const out = []
    const n = Math.min(10, Math.max(2, Math.ceil(Math.sqrt(t.getArea()) / 0.02)))
    for (let u = 0; u <= n; u++) for (let v = 0; u + v <= n; v++) {
      out.push(t.a.clone().multiplyScalar(1 - (u + v) / n).addScaledVector(t.b, u / n).addScaledVector(t.c, v / n))
    }
    return out
  })
  parts.push({
    name: mesh.name, triangles, points,
    unit: units.find(([, match]) => match.test(mesh.name))[0],
    box: new T.Box3().setFromBufferAttribute(p),
  })
})

const rays = [[0.531, 0.713, 0.459], [-0.623, 0.337, 0.706], [0.281, -0.842, -0.461]]
  .map((d) => new T.Vector3(...d).normalize())
const hit = new T.Vector3()
function inside(point, part) {
  if (!part.box.containsPoint(point)) return false
  let votes = 0
  for (const direction of rays) {
    const ray = new T.Ray(point, direction)
    let crossings = 0
    for (const t of part.triangles) if (ray.intersectTriangle(t.a, t.b, t.c, false, hit)) crossings++
    votes += crossings & 1
  }
  return votes > 1
}
function depth(a, b) {
  let deepest = 0
  for (const point of a.points) {
    if (!inside(point, b)) continue
    let nearest = Infinity
    for (const t of b.triangles) nearest = Math.min(nearest, t.closestPointToPoint(point, hit).distanceTo(point))
    deepest = Math.max(deepest, nearest)
  }
  return deepest
}

const problems = new Map()
function report(key, size, text) {
  if (!(problems.get(key)?.size >= size)) problems.set(key, { size, text })
}
for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
  const a = parts[i], b = parts[j]
  if (!a.box.intersectsBox(b.box) || a.unit === b.unit) continue
  const pair = [a.unit, b.unit].sort()
  if (recessed.has(pair.join('+'))) continue
  const d = Math.max(depth(a, b), depth(b, a))
  if (d > seat) report(pair.join('+'), d, `overlap  ${(d * 1000).toFixed(0).padStart(3)} mm  ${a.name}  ->  ${b.name}`)
}

const faces = parts.flatMap((part) => part.triangles.map((t) => ({
  t, part, n: t.getNormal(new T.Vector3()), box: new T.Box3().setFromPoints([t.a, t.b, t.c]).expandByScalar(0.001),
})))
for (let i = 0; i < faces.length; i++) for (let j = i + 1; j < faces.length; j++) {
  const A = faces[i], B = faces[j]
  if (A.part === B.part || !A.box.intersectsBox(B.box) || A.n.dot(B.n) < 0.9997) continue
  if (Math.abs(A.n.dot(B.t.a.clone().sub(A.t.a))) > 0.0009) continue
  let hits = 0
  for (let u = 0; u < 12; u++) for (let v = 0; v < 12 - u; v++) {
    const a = (u + 0.33) / 12, b = (v + 0.33) / 12
    const q = A.t.a.clone().multiplyScalar(1 - a - b).addScaledVector(A.t.b, a).addScaledVector(A.t.c, b)
    if (B.t.containsPoint(q.addScaledVector(B.n, -B.n.dot(q.clone().sub(B.t.a))))) hits++
  }
  const area = A.t.getArea() * hits / 78
  if (area > 2e-5) report(`${A.part.name}|${B.part.name}`, area, `flicker  ${A.part.name}  shares a face with  ${B.part.name}`)
}

const found = [...problems.values()].map((p) => p.text)
assert.equal(found.length, 0, `Olive-07 has ${found.length} assembly problems:\n${found.join('\n')}`)
console.log(`Olive-07: ${parts.length} parts, no shared faces, no part buried deeper than ${seat * 1000} mm in another`)
