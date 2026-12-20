import type * as Three from 'three'

type Finish = { flat?: boolean; glow?: number }
type Material = (color: string, finish?: Finish) => Three.Material
type V3 = [number, number, number]
type XZ = [number, number]

const S = 0.002811
const tx = (px: number) => -1.55 + (px - 323) * S

function curve(points: XZ[]) {
  return (v: number) => {
    if (v <= points[0][0]) return points[0][1]
    const last = points.length - 1
    if (v >= points[last][0]) return points[last][1]
    let i = 0
    while (points[i + 1][0] < v) i++
    const [x0, y0] = points[i], [x1, y1] = points[i + 1]
    const slope = (a: number, b: number) => (points[b][1] - points[a][1]) / (points[b][0] - points[a][0])
    const m0 = i ? slope(i - 1, i + 1) : slope(i, i + 1)
    const m1 = i + 2 <= last ? slope(i, i + 2) : slope(i, i + 1)
    const h = x1 - x0, t = (v - x0) / h
    return (2 * t ** 3 - 3 * t ** 2 + 1) * y0 + (t ** 3 - 2 * t ** 2 + t) * h * m0 +
      (3 * t ** 2 - 2 * t ** 3) * y1 + (t ** 3 - t ** 2) * h * m1
  }
}

function line(points: XZ[]) {
  return (v: number) => {
    const last = points.length - 1
    if (v <= points[0][0]) return points[0][1]
    if (v >= points[last][0]) return points[last][1]
    let i = 0
    while (points[i + 1][0] < v) i++
    const [x0, y0] = points[i], [x1, y1] = points[i + 1]
    return y0 + (y1 - y0) * (v - x0) / (x1 - x0)
  }
}

const leading = line([
  [0, 323], [21, 324], [45, 329], [72, 344], [105, 370], [127, 395], [174, 450], [228, 510],
  [281, 580], [334, 650], [365, 700], [384, 742], [386, 757],
])
const trailing = line([
  [0, 1040], [15, 1040], [26, 1028], [40, 1022], [70, 1020], [85, 1005], [100, 985], [156, 950],
  [230, 900], [295, 850], [355, 800], [381, 775], [386, 757],
])
const seamFront = line([
  [0, 447], [26, 450], [71, 465], [111, 490], [156, 530], [216, 580], [271, 630], [326, 680],
  [359, 715], [381, 745], [386, 757],
])
const seamRear = line([[0, 805], [36, 802], [81, 797], [161, 790], [241, 782], [321, 770], [383, 757], [386, 757]])
const under = curve([[0, -0.079], [0.5, -0.082], [0.65, -0.078], [0.8, -0.06], [0.9, -0.038], [1, 0.001], [1.085, 0.066]])
const over = curve([[0, 0.058], [0.25, 0.045], [0.45, 0.022], [0.6, 0.008], [0.75, 0.01], [0.9, 0.026], [1, 0.048], [1.085, 0.074]])
const span = 386 * S

const tailAt = (x: number) => {
  const f = Math.min(1, Math.max(0, (x - 0.43) / 1.12))
  return { y: -0.04 + 0.105 * f ** 1.5, ry: 0.029 * (1 - f) + 0.003, rz: 0.041 * (1 - f) ** 1.15 + 0.003 }
}
const gap = 0.008
const segments = (() => {
  const count = 13, shrink = 0.94, from = 0.535, to = 1.55
  let length = (to - from) * (1 - shrink) / (1 - shrink ** count), x = from
  return Array.from({ length: count }, () => {
    const span: [number, number] = [x + gap, x + length]
    x += length
    length *= shrink
    return span
  })
})()
const bones: V3[] = segments.map(([a]) => [a - gap / 2, tailAt(a - gap / 2).y, 0])

function chord(z: number) {
  const px = Math.min(Math.abs(z), span) / S
  return [tx(leading(px)), tx(trailing(px))] as const
}
function along(x: number, z: number) {
  const [a, b] = chord(z)
  return b - a < 1e-6 ? 0.5 : Math.min(1, Math.max(0, (x - a) / (b - a)))
}
function top(x: number, z: number) {
  const s = along(x, z), a = Math.abs(z), t = over(a) - under(a)
  const p = s < 0.4 ? 0.5 + 0.5 * Math.sin(Math.PI / 2 * s / 0.4) : 0.32 + 0.68 * Math.cos(Math.PI / 2 * (s - 0.4) / 0.6)
  return under(a) + t * p
}
export function deckFootContacts(stagger = 0) {
  return [1, -1].map((side) => {
    const x = tx(649) - side * stagger
    const z = side * 141 * S
    const dx = (top(x + .001, z) - top(x - .001, z)) / .002
    const dz = (top(x, z + .001) - top(x, z - .001)) / .002
    return { x, y: top(x, z) + .022, z, dx, dz }
  })
}

function bottom(x: number, z: number) {
  const a = Math.abs(z)
  return under(a) + (over(a) - under(a)) * 0.07 * (1 - Math.sin(Math.PI * along(x, z)))
}

function build(T: typeof Three, mat: Material) {
  const group = new T.Group()
  const cream = mat('#f0dfae')
  const pearl = mat('#f4f1e8')
  const lilac = mat('#ded4ee')
  const belly = mat('#cbbde8')
  const rim = mat('#2c2a48', { flat: true })
  const seam = mat('#8b939d', { flat: true })
  const spine = mat('#f1ecf6', { flat: true })
  const inset = mat('#ead6aa', { flat: true })
  const socket = mat('#23283a', { flat: true })
  const padRim = mat('#aab6bd', { flat: true })
  const pad = mat('#2b3440', { flat: true })
  const tread = mat('#66747f', { flat: true })
  const fin = mat('#d9c4de', { flat: true })
  const teal = mat('#1f7f93', { flat: true })
  const tail = mat('#2b2c44', { flat: true })
  const steel = mat('#8f8aa8', { flat: true })
  const cable = mat('#d5cfe4', { flat: true })
  const ridge = mat('#b7a6dc', { flat: true })
  const barb = mat('#ece7f3', { flat: true })
  const keel = mat('#2e3145', { flat: true })
  const groove = mat('#8d86a6', { flat: true })
  const duct = mat('#8a84a0', { flat: true })
  const hub = mat('#1f6a8c', { flat: true })
  const gunBody = mat('#343a50', { flat: true })
  const gunShell = mat('#f1e3c6', { flat: true })
  const gunCap = mat('#f5f2ea', { flat: true })
  const flange = mat('#a7a0c4', { flat: true })
  const collar = mat('#cfd6cf', { flat: true })
  const jetBody = mat('#efebe6', { flat: true })
  const jetBase = mat('#2b2a44', { flat: true })
  const frame = mat('#9a92b8', { flat: true })
  const panel = mat('#26223c', { flat: true })
  const step = mat('#3a3f55', { flat: true })
  const glow = mat('#5ff0e8', { glow: 1 })
  const lens = mat('#e4fffd', { glow: 1 })
  const jetGlow = mat('#7ff5ee', { glow: 2 })

  function part(name: string, geometry: Three.BufferGeometry, material: Three.Material, at: V3 = [0, 0, 0]) {
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name
    mesh.position.set(...at)
    group.add(mesh)
    return mesh
  }

  function closed(name: string, material: Three.Material, points: V3[], faces: number[][]) {
    let volume = 0
    for (const [i, j, k] of faces) {
      const a = new T.Vector3(...points[i]), b = new T.Vector3(...points[j]), c = new T.Vector3(...points[k])
      volume += a.dot(b.cross(c))
    }
    const index = faces.flatMap(([i, j, k]) => volume < 0 ? [i, k, j] : [i, j, k])
    const smooth = new T.BufferGeometry()
    smooth.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3))
    smooth.setIndex(index)
    smooth.computeVertexNormals()
    const g = smooth.toNonIndexed()
    g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(index.length * 2), 2))
    return part(name, g, material)
  }

  function grid(name: string, material: Three.Material, rows: number, cols: number,
    at: (i: number, j: number) => XZ, low: (x: number, z: number) => number, high: (x: number, z: number) => number) {
    const points: V3[] = [], faces: number[][] = []
    const id = (i: number, j: number) => i * (cols + 1) + j
    for (const height of [high, low]) for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
      const [x, z] = at(i / rows, j / cols)
      points.push([x, height(x, z), z])
    }
    const off = (rows + 1) * (cols + 1)
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const a = id(i, j), b = id(i + 1, j), c = id(i + 1, j + 1), d = id(i, j + 1)
      faces.push([a, b, c], [a, c, d], [a + off, c + off, b + off], [a + off, d + off, c + off])
    }
    const ring: number[] = []
    for (let i = 0; i < rows; i++) ring.push(id(i, 0))
    for (let j = 0; j < cols; j++) ring.push(id(rows, j))
    for (let i = rows; i > 0; i--) ring.push(id(i, cols))
    for (let j = cols; j > 0; j--) ring.push(id(0, j))
    const wall = points.length
    for (const v of ring) points.push(points[v], points[v + off])
    for (let k = 0; k < ring.length; k++) {
      const a = wall + k * 2, b = wall + ((k + 1) % ring.length) * 2
      faces.push([a, a + 1, b + 1], [a, b + 1, b])
    }
    return closed(name, material, points, faces)
  }

  function drape(name: string, material: Three.Material, outline: XZ[], side: number, low: number, high: number) {
    const contour = outline.map(([x, z]) => new T.Vector2(x, z))
    if (T.ShapeUtils.isClockWise(contour)) contour.reverse()
    const flat: XZ[] = contour.map((v) => [v.x, v.y])
    let tris = T.ShapeUtils.triangulateShape(contour, [])
    for (let pass = 0; pass < 3; pass++) {
      const mid = new Map<string, number>()
      const half = (a: number, b: number) => {
        const key = a < b ? `${a}:${b}` : `${b}:${a}`
        if (!mid.has(key)) {
          mid.set(key, flat.length)
          flat.push([(flat[a][0] + flat[b][0]) / 2, (flat[a][1] + flat[b][1]) / 2])
        }
        return mid.get(key)!
      }
      tris = tris.flatMap(([a, b, c]) => {
        const ab = half(a, b), bc = half(b, c), ca = half(c, a)
        return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]
      })
    }
    const n = flat.length
    const points: V3[] = [
      ...flat.map(([x, z]): V3 => [x, top(x, z) + high, z * side]),
      ...flat.map(([x, z]): V3 => [x, top(x, z) + low, z * side]),
    ]
    const faces: number[][] = []
    const edges = new Map<string, [number, number] | null>()
    for (const [a, b, c] of tris) {
      faces.push([a, b, c], [a + n, c + n, b + n])
      for (const [p, q] of [[a, b], [b, c], [c, a]] as [number, number][]) {
        const key = p < q ? `${p}:${q}` : `${q}:${p}`
        edges.set(key, edges.has(key) ? null : [p, q])
      }
    }
    for (const edge of edges.values()) {
      if (!edge) continue
      const [p, q] = edge, base = points.length
      points.push(points[p], points[q], points[p + n], points[q + n])
      faces.push([base, base + 2, base + 3], [base, base + 3, base + 1])
    }
    return closed(name, material, points, faces)
  }

  function plate(name: string, material: Three.Material, outline: XZ[], low: number, high: number, bevel: number) {
    const shape = new T.Shape(outline.map(([x, z]) => new T.Vector2(x, -z)))
    const g = new T.ExtrudeGeometry(shape, {
      depth: high - low - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1,
    })
    g.rotateX(-Math.PI / 2).translate(0, low + bevel, 0)
    return part(name, g, material)
  }

  function box(name: string, material: Three.Material, x: XZ, y: XZ, z: XZ) {
    return part(
      name, new T.BoxGeometry(x[1] - x[0], y[1] - y[0], Math.abs(z[1] - z[0])), material,
      [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2],
    )
  }

  function drum(name: string, material: Three.Material, r: number, y: XZ, x: number, sides = 32) {
    return part(name, new T.CylinderGeometry(r, r, y[1] - y[0], sides), material, [x, (y[0] + y[1]) / 2, 0])
  }

  function axial(name: string, material: Three.Material, r: number, x: XZ, y: number, z: number, sides = 16) {
    const mesh = part(name, new T.CylinderGeometry(r, r, x[1] - x[0], sides), material, [(x[0] + x[1]) / 2, y, z])
    mesh.rotation.z = -Math.PI / 2
    return mesh
  }

  function ring(name: string, material: Three.Material, radius: number, tube: number, at: V3) {
    const mesh = part(name, new T.TorusGeometry(radius, tube, 8, 48), material, at)
    mesh.rotation.x = Math.PI / 2
    return mesh
  }

  const spread = (i: number) => span * Math.sin((i * 2 - 1) * Math.PI / 2)
  const band = (from: (px: number) => number, to: (px: number) => number) => (i: number, j: number): XZ => {
    const z = spread(i), px = Math.min(Math.abs(z), span) / S
    const a = tx(from(px)), b = tx(to(px))
    return [a + (b - a) * j, z]
  }
  grid('deck/hull', belly, 80, 28, band(leading, trailing), bottom, top)
  const skin = (x: number, z: number) => top(x, z) - 0.002
  const skinTop = (x: number, z: number) => top(x, z) + 0.004
  grid('deck/skin front', cream, 80, 10, band((px) => Math.min(leading(px) + 3, seamFront(px)), seamFront), skin, skinTop)
  grid('deck/skin middle', pearl, 80, 14, band(seamFront, seamRear), skin, skinTop)
  grid('deck/skin rear', lilac, 80, 10, band(seamRear, (px) => Math.max(trailing(px) - 3, seamRear(px))), skin, skinTop)
  grid('deck/rim', rim, 80, 1, (i, j) => {
    const z = spread(i) * 0.998
    return [chord(z)[0] - 0.006 + j * 0.026, z]
  }, (x, z) => bottom(x, z) - 0.003, (x, z) => top(x, z) - 0.009)
  for (const side of [-1, 1]) {
    for (const [name, path] of [['front', seamFront], ['rear', seamRear]] as const) {
      grid(`deck/seam ${name}`, seam, 60, 1, (i, j) => {
        const px = 6 + i * 372
        return [tx(path(px)) + (j - 0.5) * 0.011, side * px * S]
      }, (x, z) => top(x, z) + 0.003, (x, z) => top(x, z) + 0.0068)
    }
  }

  const both = (half: XZ[]): XZ[] => [
    ...half.map(([px, dz]): XZ => [tx(px), dz * S]),
    ...[...half].reverse().map(([px, dz]): XZ => [tx(px), -dz * S]),
  ]
  const on = (points: XZ[], side: number): XZ[] => points.map(([px, dz]) => [tx(px), side * dz * S])

  plate('deck/spine', spine, both([
    [445, 8], [450, 25], [470, 32], [540, 42], [700, 38], [860, 34], [910, 28], [943, 12],
  ]), 0.01, 0.1, 0.013)
  plate('deck/spine inset', inset, both([
    [522, 10], [530, 20], [560, 24], [700, 21], [820, 19], [860, 13], [876, 7],
  ]), 0.096, 0.111, 0.004)
  plate('deck/tail cap', inset, both([
    [948, 10], [955, 26], [985, 30], [1030, 24], [1058, 17],
  ]), -0.047, 0.036, 0.012)
  plate('deck/tail light', teal, both([[1014, 2], [1018, 5], [1042, 5], [1046, 2]]), 0.0345, 0.043, 0.002)

  const nose = top(tx(419), 0)
  plate('deck/nose socket', socket, both([[400, 18], [408, 28], [430, 28], [438, 18]]), nose - 0.03, nose + 0.02, 0.008)
  plate('deck/nose light', glow, both([[407, 13], [409, 17], [417, 17], [419, 13]]), nose + 0.0185, nose + 0.031, 0.003)
  for (const side of [-1, 1]) {
    drape('deck/gun fin', fin, on([[438, 111], [445, 135], [470, 141], [500, 138], [470, 125], [455, 108]], 1), side, 0.0005, 0.014)
    drape('deck/gun cap', spine, on([
      [458, 103], [458, 120], [470, 131], [500, 134], [526, 131], [505, 119], [490, 103], [472, 97],
    ], 1), side, 0.0018, 0.028)
    drape('deck/gun light', glow, on([[480, 108], [480, 116], [486, 119], [504, 119], [509, 116], [509, 108], [504, 105], [486, 105]], 1), side, 0.026, 0.038)
    drape('deck/spine dash', teal, on([[461, 52], [464, 61], [481, 61], [484, 52], [481, 49], [464, 49]], 1), side, 0.0012, 0.016)
    drape('deck/pad rim', padRim, on([
      [531, 91], [548, 120], [586, 157], [626, 191], [700, 193], [761, 191], [772, 173], [759, 145], [746, 110], [725, 85], [690, 83], [596, 83], [541, 84],
    ], 1), side, 0.001, 0.010)
    drape('deck/foot pad', pad, on([
      [540, 96], [555, 116], [590, 149], [630, 181], [700, 183], [755, 181], [762, 171], [750, 149], [738, 116], [720, 96], [690, 93], [600, 93], [548, 93],
    ], 1), side, 0.008, 0.017)
    for (const [x0, d0, x1, d1] of [[580, 108, 625, 166], [618, 105, 663, 168], [655, 104, 707, 168], [695, 104, 742, 168]]) {
      drape('deck/tread', tread, on([[x0 - 6, d0], [x0 + 6, d0], [x1 + 6, d1], [x1 - 6, d1]], 1), side, 0.0155, 0.022)
    }
  }

  function shell(name: string, material: Three.Material, from: number, to: number, front: number, back: number) {
    const points: V3[] = [], faces: number[][] = []
    const sides = 8
    for (const [x, k] of [[from, front], [to, back]]) {
      const { y, ry, rz } = tailAt(x)
      for (let i = 0; i < sides; i++) {
        const a = (i + 0.5) / sides * Math.PI * 2
        points.push([x, y + Math.sin(a) * ry * k, Math.cos(a) * rz * k])
      }
    }
    for (let k = 0; k < sides; k++) {
      const b = (k + 1) % sides
      faces.push([k, b, b + sides], [k, b + sides, k + sides])
    }
    for (let k = 1; k < sides - 1; k++) faces.push([0, k + 1, k], [sides, sides + k, sides + k + 1])
    return closed(name, material, points, faces)
  }

  shell('deck/tail root', tail, 0.43, 0.535, 1, 1)
  const last = segments.length - 1
  segments.forEach(([from, to], i) => {
    const name = `tail ${String(i).padStart(2, '0')}`
    shell(`${name}/shell`, tail, from, to, 1.08, i === last ? 1 : 0.86)
    const neck = tailAt(from)
    shell(`${name}/joint`, steel, from - gap - 0.004, from + 0.004, 0.55, 0.55)
    if (i < 10) for (const side of [-1, 1]) {
      box(`${name}/tendon`, cable, [from - gap - 0.004, from + 0.005], [neck.y - 0.0022, neck.y + 0.0022],
        [side * neck.rz * 0.74 - 0.0022, side * neck.rz * 0.74 + 0.0022])
    }
    if (i < 9 && i !== segments.findIndex(([, end]) => end > 0.8)) {
      const x0 = from + (to - from) * 0.2, x1 = from + (to - from) * 0.78, mid = tailAt((x0 + x1) / 2)
      const half = mid.rz * 0.2, roof = mid.y + mid.ry * 0.9
      plate(`${name}/ridge`, ridge, [[x0, -half], [x1, -half], [x1, half], [x0, half]], roof - 0.004, roof + 0.0065, 0.0018)
    }
  })

  const host = segments.findIndex(([, to]) => to > 0.8), hostName = `tail ${String(host).padStart(2, '0')}`
  const hx = (segments[host][0] + segments[host][1]) / 2, seat = tailAt(hx), hy = seat.y + seat.ry
  plate(`${hostName}/barb mount`, steel, [[hx - 0.022, -0.009], [hx + 0.022, -0.009], [hx + 0.022, 0.009], [hx - 0.022, 0.009]], hy - 0.006, hy + 0.012, 0.003)
  const edge: XZ[] = [[-0.012, 0.008]]
  for (let i = 0; i < 9; i++) {
    const u = 0.028 + i * 0.019, w = 0.0145 * (1 - u / 0.225) + 0.002
    edge.push([u, w + 0.0055], [u + 0.017, w - 0.001])
  }
  edge.push([0.226, 0.0006])
  const blade = plate(`${hostName}/barb`, barb, [...edge, ...[...edge].reverse().map(([x, z]): XZ => [x, -z])], -0.003, 0.003, 0.0014)
  blade.position.set(hx, hy + 0.0135, 0)
  blade.rotation.z = 0.19

  for (const side of [-1, 1]) {
    const x = tx(655), z = side * 140 * S
    const coil = part('deck/lift coil', new T.TorusGeometry(0.085, 0.008, 8, 48), glow, [x, (top(x, z) + bottom(x, z)) / 2, z])
    coil.rotation.x = Math.PI / 2
  }

  plate('lift/keel', keel, both([
    [455, 26], [472, 42], [500, 56], [560, 55], [830, 53], [860, 36], [960, 32], [1005, 25],
  ]), -0.169, -0.0695, 0.014)
  for (const side of [-1, 1]) box('lift/keel groove', groove, [tx(615), tx(818)], [-0.1735, -0.167], [side * 32 * S, side * 41 * S])
  for (const x of [tx(521), tx(911)]) {
    drum('lift/duct', duct, 0.129, [-0.183, -0.163], x, 8)
    drum('lift/well', keel, 0.112, [-0.19, -0.182], x)
    ring('lift/outlet', glow, 0.088, 0.0105, [x, -0.193, 0])
    drum('lift/hub', hub, 0.048, [-0.197, -0.189], x)
    drum('lift/hub light', lens, 0.028, [-0.203, -0.196], x)
  }

  for (const side of [-1, 1]) {
    const s = side > 0 ? 'L' : 'R'

    const gx = (px: number) => -1.348 + (px - 172) * 0.000357
    const gy = (py: number) => -0.143 + (714 - py) * 0.000357
    const gp = (points: XZ[]): XZ[] => points.map(([px, py]) => [gx(px), side * (0.315 + (py - 542) * 0.000357)])
    const gun = `gun ${s}`
    plate(`${gun}/body`, gunBody, gp([
      [295, 440], [330, 400], [420, 310], [1360, 310], [1490, 435], [1490, 655], [1370, 775], [420, 775], [330, 680], [295, 648],
    ]), gy(714), gy(470), 0.009)
    plate(`${gun}/shell`, gunShell, gp([
      [488, 440], [615, 305], [1325, 305], [1450, 435], [1445, 660], [1320, 782], [610, 782], [488, 655],
    ]), gy(510), gy(325), 0.009)
    plate(`${gun}/cap`, gunCap, gp([
      [662, 465], [750, 378], [1305, 378], [1395, 465], [1395, 622], [1305, 712], [750, 712], [662, 622],
    ]), gy(332), gy(280), 0.005)
    plate(`${gun}/top light`, glow, gp([
      [843, 520], [868, 495], [1028, 495], [1056, 522], [1056, 570], [1030, 595], [868, 595], [843, 570],
    ]), gy(286), gy(258), 0.002)
    plate(`${gun}/flange`, flange, gp([
      [840, 330], [930, 215], [1435, 215], [1565, 345], [1565, 560], [1435, 692], [1330, 692], [1330, 330],
    ]), gy(615), gy(539), 0.004)
    const bore = side * 0.315, high = gy(591)
    axial(`${gun}/barrel`, gunBody, 0.045, [-1.341, -1.2], high, bore, 12)
    axial(`${gun}/collar`, collar, 0.05, [-1.349, -1.326], high, bore, 12)
    axial(`${gun}/face`, hub, 0.032, [-1.3525, -1.3465], high, bore, 12)
    box(`${gun}/emitter`, glow, [-1.3575, -1.3515], [high - 0.0075, high + 0.0075], [bore - 0.019, bore + 0.019])

    const jx = (px: number) => -0.158 + (px - 168) * 0.000376
    const jy = (py: number) => -0.219 + (760 - py) * 0.000376
    const jz = (d: number) => side * (0.175 + d * 0.000376)
    const jp = (points: XZ[]): XZ[] => points.map(([px, py]) => [jx(px), jz(py - 551)])
    const jet = `jet ${s}`
    plate(`${jet}/base`, jetBase, jp([
      [431, 420], [580, 287], [1370, 287], [1500, 415], [1500, 665], [1375, 792], [560, 792], [431, 655],
    ]), jy(760), jy(578), 0.012)
    plate(`${jet}/body`, jetBody, jp([
      [497, 430], [640, 287], [1385, 287], [1518, 420], [1518, 672], [1380, 815], [640, 815], [497, 668],
    ]), jy(582), jy(342), 0.012)
    plate(`${jet}/cap`, inset, jp([
      [636, 465], [735, 375], [1175, 375], [1272, 470], [1272, 635], [1175, 728], [735, 728], [636, 632],
    ]), jy(348), jy(245), 0.006)
    plate(`${jet}/top light`, hub, jp([
      [1000, 525], [1025, 500], [1180, 500], [1207, 527], [1207, 578], [1182, 603], [1025, 603], [1000, 577],
    ]), jy(250), jy(228), 0.002)
    for (const d of [-155, 155]) box(`${jet}/exhaust post`, frame, [0.335, 0.3535], [jy(678), jy(405)], [jz(d - 15), jz(d + 15)])
    box(`${jet}/exhaust sill`, frame, [0.3356, 0.3541], [jy(678), jy(643)], [jz(-140), jz(140)])
    box(`${jet}/exhaust head`, frame, [0.3356, 0.3541], [jy(440), jy(405)], [jz(-140), jz(140)])
    box(`${jet}/exhaust panel`, panel, [0.331, 0.357], [jy(643), jy(440)], [jz(-140), jz(140)])
    box(`${jet}/exhaust screen`, hub, [0.355, 0.362], [jy(602), jy(481)], [jz(-120), jz(120)])
    for (const d of [-77, 0, 77]) box(`${jet}/exhaust slot`, jetGlow, [0.36, 0.367], [jy(570), jy(515)], [jz(d - 27), jz(d + 27)])
    plate(`${jet}/flange`, flange, jp([
      [168, 300], [290, 183], [700, 183], [812, 290], [812, 600], [497, 630], [290, 630], [168, 510],
    ]), jy(576), jy(502), 0.004)
    plate(`${jet}/step`, step, jp([
      [262, 330], [500, 330], [500, 600], [262, 600],
    ]), jy(648), jy(571), 0.004)
  }
  return group
}

export default {
  title: 'Stingray',
  slug: 'stingray',
  rider: 1.722,
  lift: [-0.993, 0.103],
  outlet: -0.203,
  clearance: 0.42,
  jet: '#c5fffb',
  light: 0x5ff0e8,
  bones,
  recessed: ['deck+gun L', 'deck+gun R', 'deck+jet L', 'deck+jet R', 'jet L+lift', 'jet R+lift'],
  build,
}
