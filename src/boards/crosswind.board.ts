import type * as Three from 'three'

type Finish = { flat?: boolean; glow?: number }
type Material = (color: string, finish?: Finish) => Three.Material
type V3 = [number, number, number]
type YZ = [number, number]

const rider = 1.722
const length = rider * 1.8
const unit = length / 1862
const tx = (p: number) => -length / 2 + (p - 36) * unit
const px = (x: number) => (x + length / 2) / unit + 36
const wz = (half: number) => half * unit
const hy = (py: number) => (178 - py) * (length / 1838)
const py = (y: number) => 178 - y / (length / 1838)

const lift = [-0.4762, 0.8138]
const outlet = hy(343)

const hull = [
  [36, 1.5, 0.3, 0.6, 1, 0, 270, 269, 276, 279, 288],
  [70, 19, 4, 9, 15, 5, 256, 263, 269, 278, 299],
  [120, 46, 14, 29, 40, 12, 238, 250, 262, 278, 312],
  [200, 89, 38, 68, 82, 22, 218, 232, 250, 274, 318],
  [300, 127, 68, 102, 119, 34, 197, 212, 238, 272, 321],
  [400, 157, 92, 128, 147, 54, 184, 195, 232, 270, 322],
  [480, 190, 108, 153, 173, 62, 178, 188, 232, 271, 323],
  [560, 224, 118, 175, 196, 68, 177, 189, 236, 272, 325],
  [660, 245, 124, 188, 211, 72, 177, 199, 246, 275, 330],
  [720, 249, 125, 190, 213, 72, 177, 207, 250, 276, 330],
  [780, 241, 125, 188, 211, 70, 178, 216, 250, 270, 329],
  [840, 224, 122, 178, 199, 66, 179, 218, 240, 260, 316],
  [900, 204, 116, 165, 182, 60, 180, 212, 230, 250, 300],
  [960, 185, 110, 153, 170, 58, 180, 206, 223, 243, 293],
  [1040, 167, 104, 140, 157, 56, 180, 200, 215, 236, 288],
  [1130, 158, 100, 130, 146, 56, 180, 199, 213, 233, 286],
  [1220, 167, 104, 137, 154, 56, 180, 199, 213, 233, 290],
  [1300, 182, 110, 153, 171, 56, 180, 198, 216, 238, 302],
  [1380, 200, 122, 164, 188, 56, 180, 195, 214, 243, 318],
  [1450, 182, 105, 148, 179, 50, 180, 184, 198, 240, 325],
  [1520, 166, 90, 130, 163, 36, 180, 182, 197, 236, 312],
  [1600, 148, 62, 98, 145, 30, 181, 182, 196, 232, 290],
  [1670, 134, 34, 66, 131, 24, 182, 183, 196, 227, 272],
  [1700, 128, 1, 2, 124, 20, 182, 183, 196, 204, 266],
  [1748, 90, 1, 2, 87, 14, 184, 185, 196, 204, 252],
]

const nacelle = [
  [1430, 185, 218, 206, 173, 234],
  [1450, 178, 236, 192, 168, 232],
  [1500, 165, 261, 200, 155, 222],
  [1540, 157, 276, 208, 128, 216],
  [1590, 148, 281, 214, 98, 212],
  [1625, 144, 279, 218, 85, 211],
  [1700, 134, 270, 226, 80, 208],
  [1780, 128, 265, 224, 81, 204],
  [1845, 128, 256, 222, 88, 200],
]

const gunZ = 174

const gunRows = [
  [147, gunZ, 33, 262, 316],
  [175, gunZ, 36, 258, 318],
  [215, gunZ, 39, 254, 320],
  [300, gunZ, 41, 248, 321],
  [380, gunZ, 36, 247, 318],
  [432, gunZ, 32, 248, 314],
]

function sample(rows: number[][], x: number) {
  if (x <= rows[0][0]) return rows[0]
  if (x >= rows[rows.length - 1][0]) return rows[rows.length - 1]
  let i = 0
  while (rows[i + 1][0] < x) i++
  const a = rows[i], b = rows[i + 1], t = (x - a[0]) / (b[0] - a[0])
  return a.map((v, k) => v + (b[k] - v) * t)
}

function section(p: number): YZ[] {
  const [, w, f, s0, s1, margin, yt, ys, ye, yv, yk] = sample(hull, p)
  const e = Math.max(w - 10, w * 0.85)
  const under = Math.min(Math.max(w - margin, w * 0.6) + 8, e * 0.96)
  const belly = under - Math.min(8, under * 0.1)
  const seam = Math.min(yv + 11, yk - 4)
  const points: YZ[] = [
    [0, yt], [f, yt], [s0, ys - 5], [s1, ys + 4], [w, ye], [e, ye + 3], [under, yv], [belly, seam],
    [belly * 0.9, yk - (yk - seam) * 0.28], [belly * 0.54, yk], [0, yk],
  ]
  for (let i = 1; i < points.length; i++) points[i][1] = Math.max(points[i][1], points[i - 1][1] + (i === 1 ? 0.2 : i === 10 ? 5 : 2))
  return points
}

function surface(points: YZ[], z: number) {
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]]
    if (z >= a[0] && z <= b[0] && b[0] > a[0]) return a[1] + (b[1] - a[1]) * (z - a[0]) / (b[0] - a[0])
  }
  return points[points.length - 1][1]
}

const top = (x: number, z: number) => hy(surface(section(px(x)).slice(0, 5), Math.abs(z) / unit))
const bottom = (x: number, z: number) => hy(surface(section(px(x)).slice(4).reverse(), Math.abs(z) / unit))

function hullHalf(p: number, y: number) {
  const points = section(p), at = py(y)
  let widest = 0
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]]
    if ((at - a[1]) * (at - b[1]) > 0 || a[1] === b[1]) continue
    widest = Math.max(widest, a[0] + (b[0] - a[0]) * (at - a[1]) / (b[1] - a[1]))
  }
  return wz(widest)
}

function build(T: typeof Three, mat: Material) {
  const group = new T.Group()
  const ivory = mat('#eedde9')
  const pale = mat('#e8d4f1')
  const mauve = mat('#d3b9ea')
  const lavender = mat('#d0b6ec')
  const violet = mat('#9d26e0')
  const deep = mat('#7519c4')
  const podPurple = mat('#74489f')
  const dark = mat('#463356')
  const belly = mat('#43315a')
  const keel = mat('#342547')
  const ridge = mat('#6b5784')
  const pad = mat('#473655')
  const tread = mat('#625073')
  const steel = mat('#9d8fb2')
  const coral = mat('#f35d86')
  const cyan = mat('#40e6fb', { glow: 1 })
  const jetGlow = mat('#40e6fb', { glow: 2 })

  function part(name: string, geometry: Three.BufferGeometry, material: Three.Material, at: V3 = [0, 0, 0]) {
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name
    mesh.position.set(...at)
    group.add(mesh)
    return mesh
  }

  function closed(name: string, material: Three.Material, points: V3[], faces: number[][]) {
    const v = points.map((p) => new T.Vector3(...p))
    let volume = 0
    for (const [i, j, k] of faces) volume += v[i].dot(v[j].clone().cross(v[k]))
    const list = faces.map(([i, j, k]) => (volume < 0 ? [i, k, j] : [i, j, k]))
      .filter(([i, j, k]) => new T.Triangle(v[i], v[j], v[k]).getArea() > 1e-9)
    const normals = list.map(([i, j, k]) => new T.Triangle(v[i], v[j], v[k]).getNormal(new T.Vector3()))
    const key = (i: number) => points[i].map((n) => Math.round(n * 1e5)).join()
    const shared = new Map<string, Three.Vector3[]>()
    list.forEach((face, n) => face.forEach((i) => {
      const k = key(i)
      if (!shared.has(k)) shared.set(k, [])
      shared.get(k)!.push(normals[n])
    }))
    const position: number[] = [], normal: number[] = []
    list.forEach((face, n) => face.forEach((i) => {
      const sum = new T.Vector3()
      for (const other of shared.get(key(i))!) if (other.dot(normals[n]) > 0.86) sum.add(other)
      position.push(...points[i])
      normal.push(...sum.normalize().toArray())
    }))
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
    return part(name, geometry, material)
  }

  function solid(name: string, material: Three.Material, rings: V3[][]) {
    const n = rings[0].length, last = (rings.length - 1) * n, faces: number[][] = []
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
      const a = i * n + j, b = i * n + (j + 1) % n
      faces.push([a, b, b + n], [a, b + n, a + n])
    }
    for (let k = 1; k < n - 1; k++) faces.push([0, k + 1, k], [last, last + k, last + k + 1])
    return closed(name, material, rings.flat(), faces)
  }

  const bar = (name: string, material: Three.Material, side: number, stations: number[], ring: (p: number) => YZ[]) =>
    solid(name, material, stations.map((p) => ring(p).map(([z, y]): V3 => [tx(p), y, side * z])))

  function ribbon(name: string, material: Three.Material, side: number, rows: number[][],
    on: (x: number, z: number) => number, low: number, high: number) {
    const fine: number[][] = []
    for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < 5; k++) {
      fine.push(rows[i].map((v, n) => v + (rows[i + 1][n] - v) * k / 5))
    }
    fine.push(rows[rows.length - 1])
    solid(name, material, fine.map(([p, z0, z1]) => {
      const x = tx(p), a = wz(z0), b = wz(z1)
      return [[x, on(x, a) + low, side * a], [x, on(x, b) + low, side * b],
        [x, on(x, b) + high, side * b], [x, on(x, a) + high, side * a]]
    }))
  }

  function plate(name: string, material: Three.Material, outline: [number, number][], low: number, high: number, bevel: number,
    on: (x: number, z: number) => number, side = 1) {
    const shape = new T.Shape(outline.map(([p, z]) => new T.Vector2(tx(p), -wz(z) * side)))
    const g = new T.ExtrudeGeometry(shape, {
      depth: high - low - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1,
    })
    g.rotateX(-Math.PI / 2).translate(0, low + bevel, 0)
    const position = g.attributes.position
    for (let i = 0; i < position.count; i++) {
      position.setY(i, position.getY(i) + on(position.getX(i), position.getZ(i)))
    }
    g.computeVertexNormals()
    return part(name, g, material)
  }

  function box(name: string, material: Three.Material, x: YZ, y: YZ, z: YZ) {
    return part(name, new T.BoxGeometry(Math.abs(x[1] - x[0]), Math.abs(y[1] - y[0]), Math.abs(z[1] - z[0])), material,
      [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2])
  }

  function drum(name: string, material: Three.Material, r: number, y: YZ, x: number, z = 0) {
    return part(name, new T.CylinderGeometry(r, r, Math.abs(y[1] - y[0]), 40), material, [x, (y[0] + y[1]) / 2, z])
  }

  function ring(name: string, material: Three.Material, radius: number, tube: number, at: V3) {
    const mesh = part(name, new T.TorusGeometry(radius, tube, 10, 48), material, at)
    mesh.rotation.x = Math.PI / 2
    return mesh
  }

  function frame(name: string, material: Three.Material, side: number, x0: number, x1: number, outer: YZ[], inner: YZ[],
    lean: (y: number) => number = () => 0) {
    const n = outer.length
    const points = [[x0, outer], [x0, inner], [x1, outer], [x1, inner]].flatMap(([p, loop]) =>
      (loop as YZ[]).map(([z, y]): V3 => [tx(p as number) + (p === x0 ? lean(y) : 0), y, side * z]))
    const faces: number[][] = []
    const quad = (a: number, b: number, c: number, d: number) => faces.push([a, b, c], [a, c, d])
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      quad(i, j, 2 * n + j, 2 * n + i)
      quad(n + j, n + i, 3 * n + i, 3 * n + j)
      quad(j, i, n + i, n + j)
      quad(2 * n + i, 2 * n + j, 3 * n + j, 3 * n + i)
    }
    closed(name, material, points, faces)
  }

  const octagon = (z0: number, z1: number, y0: number, y1: number, c: number): YZ[] => [
    [z0 + c, y0], [z1 - c, y0], [z1, y0 + c], [z1, y1 - c], [z1 - c, y1], [z0 + c, y1], [z0, y1 - c], [z0, y0 + c]]

  const bands = [ivory, lavender, violet, ivory, violet, pale, deep, belly, belly]
  const bandNames = ['ivory deck', 'lavender facet', 'violet stripe', 'ivory edge', 'violet edge',
    'under lavender', 'violet seam', 'belly side', 'keel']
  const stations = hull.flatMap(([p], i) => (i ? [(p + hull[i - 1][0]) / 2, p] : [p]))
  for (const side of [1, -1]) bands.forEach((material, j) => {
    solid(`deck/${bandNames[j]}`, material, stations.map((p) => {
      const s = section(p), edge = s.slice(j, j === bands.length - 1 ? s.length : j + 2)
      const spine = (k: number) => (k === 1 ? s[0][1] + Math.min(12, (s[2][1] - s[0][1]) * 0.7) : s[k][1])
      const last = j === bands.length - 1 ? s.length - 1 : j + 1
      return [[0, spine(j)], ...edge, [0, spine(last)]].map(([z, y]): V3 => [tx(p), hy(y), side * wz(z)])
    }))
  })

  for (const side of [1, -1]) {
    ribbon('deck/inner stripe', violet, side, [[345, 62, 69], [430, 100, 112], [520, 136, 149], [600, 162, 176], [700, 178, 192], [772, 182, 191]], top, 0.0015, 0.005)
  }

  function padOutline(p: number, half: number, rx: number, rz: number) {
    const points: [number, number][] = []
    for (let i = 0; i <= 10; i++) {
      const a = -Math.PI / 2 + Math.PI * i / 10
      points.push([p + half - rx + Math.cos(a) * rx, Math.sin(a) * rz])
    }
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI / 2 + Math.PI * i / 10
      points.push([p - half + rx + Math.cos(a) * rx, Math.sin(a) * rz])
    }
    return points
  }

  for (const [p, half, tips] of [[785, 217, [655, 740, 826]], [1325, 203, [1204, 1289, 1372]]] as [number, number, number[]][]) {
    plate('deck/pad bevel', keel, padOutline(p, half, 100, 106), 0.003, 0.022, 0.006, top)
    plate('deck/foot pad', pad, padOutline(p, half - 8, 92, 98), 0.022, 0.033, 0.003, top)
    for (const tip of tips) {
      plate('deck/raised chevron', tread, [[tip, 0], [tip + 46, 68], [tip + 74, 68], [tip + 30, 0], [tip + 74, -68], [tip + 46, -68]],
        0.033, 0.047, 0.004, top)
    }
  }

  for (const [p, r] of [[476, 60], [1605, 52]]) {
    const x = tx(p), y = top(x, 0), radius = wz(r)
    drum('deck/intake collar', keel, radius, [y + 0.001, y + 0.014], x)
    drum('deck/intake well', belly, radius * 0.8, [y + 0.014, y + 0.018], x)
    ring('deck/intake bezel', pad, radius * 0.87, 0.006, [x, y + 0.017, 0])
    for (const a of [-0.54, -0.27, 0, 0.27, 0.54]) {
      const half = radius * Math.sqrt(0.56 - a * a)
      box('deck/intake grille', tread, [x - half, x + half], [y + 0.018, y + 0.0235], [a * radius - 0.0045, a * radius + 0.0045])
    }
  }

  for (const side of [1, -1]) {
    ribbon('deck/keel ridge', ridge, side, [[220, 34, 38], [420, 82, 87], [540, 121, 127], [676, 142, 148], [813, 132, 138], [949, 94, 100], [1040, 82, 88], [1222, 86, 92], [1330, 106, 112], [1460, 108, 113], [1610, 88, 92]], bottom, -0.0035, 0.0005)
    ribbon('deck/keel groove', keel, side, [[330, 34, 40], [540, 84, 91], [722, 92, 100], [926, 60, 67], [1131, 60, 68], [1300, 80, 87], [1500, 62, 68], [1650, 36, 40]], bottom, -0.0025, 0.0005)
    for (const rows of [[[90, 0.8, 3], [320, 0.8, 3], [560, 0.8, 3]], [[830, 0.8, 3], [890, 0.8, 3], [945, 0.8, 3]],
      [[1225, 0.8, 3], [1280, 0.8, 3], [1340, 0.8, 3]], [[1575, 0.8, 3], [1650, 0.8, 3], [1720, 0.8, 3]]]) {
      ribbon('deck/keel seam', keel, side, rows, bottom, -0.0045, 0.0005)
    }
  }

  for (const x of lift) {
    const under = bottom(x, 0)
    drum('lift/duct', keel, wz(100), [outlet + 0.013, under + 0.008], x)
    ring('lift/duct lip', ridge, wz(88), 0.005, [x, outlet + 0.012, 0])
    drum('lift/outer collar', dark, wz(84), [outlet + 0.008, outlet + 0.013], x)
    drum('lift/inner well', keel, wz(66), [outlet + 0.005, outlet + 0.008], x)
    ring('lift/energy ring', cyan, wz(48), 0.017, [x, outlet + 0.0135, 0]).scale.z = 0.6
    drum('lift/inner disc', keel, wz(33), [outlet + 0.0005, outlet + 0.005], x)
  }

  plate('deck/power slot rim', keel, padOutline(1085, 126, 36, 44), -0.012, 0.005, 0.005, bottom)
  plate('deck/power slot well', belly, padOutline(1085, 108, 24, 27), -0.016, -0.012, 0.001, bottom)
  plate('deck/power slot light', cyan, padOutline(1085, 88, 12, 12), -0.022, -0.016, 0.002, bottom)

  const inner = (p: number) => { const r = sample(gunRows, p); return wz(r[1] - r[2]) }

  for (const side of [1, -1]) {
    const tag = side > 0 ? 'L' : 'R'
    const gun = `gun ${tag}`
    const at = (p: number) => {
      const [, c, w, yt, yb] = sample(gunRows, p)
      const z = wz(c), hw = wz(w), y1 = hy(yt), y0 = hy(yb)
      const share = 0.34 + 0.3 * Math.min(1, (p - 200) / 180)
      return { z, hw, y1, y0, seam: y0 + (y1 - y0) * share, c: Math.min(0.02, hw * 0.4) }
    }
    const body = [213, 260, 300, 340, 380, 432]
    bar(`${gun}/upper armour`, mauve, side, body, (p) => {
      const { z, hw, y1, seam, c } = at(p)
      return [[z - hw, seam], [z + hw, seam], [z + hw, y1 - c], [z + hw - c * 1.4, y1], [z - hw + c * 1.4, y1], [z - hw, y1 - c]]
    })
    for (const edge of [-1, 1]) {
      bar(`${gun}/violet seam`, violet, side, [216, 260, 300, 340, 380, 429], (p) => {
        const { z, hw, seam } = at(p)
        const a = z + edge * (hw - 0.008), b = z + edge * (hw + 0.0025)
        return [[Math.min(a, b), seam - 0.012], [Math.max(a, b), seam - 0.012], [Math.max(a, b), seam + 0.001], [Math.min(a, b), seam + 0.002]]
      })
    }
    bar(`${gun}/lower hull`, podPurple, side, body, (p) => {
      const { z, hw, y0, seam, c } = at(p)
      return [[z - hw, seam], [z - hw, y0 + c], [z - hw + c, y0], [z - hw * 0.05, y0], [z - hw * 0.05, seam]]
    })
    bar(`${gun}/under panel`, lavender, side, body, (p) => {
      const { z, hw, y0, seam } = at(p)
      return [[z - hw * 0.05, seam], [z - hw * 0.05, y0], [z + hw * 0.3, seam]]
    })
    bar(`${gun}/belly recess`, dark, side, [240, 300, 400], (p) => {
      const { z, hw, y0 } = at(p)
      const half = p === 300 ? hw * 0.3 : hw * 0.18
      return [[z - half - hw * 0.45, y0 - 0.0035], [z + half - hw * 0.45, y0 - 0.0035], [z + half - hw * 0.45, y0 + 0.001], [z - half - hw * 0.45, y0 + 0.001]]
    })
    const lip = at(155)
    const lean = (y: number) => (tx(178) - tx(147)) * Math.min(1, Math.max(0, (y - lip.y0) / (lip.y1 - lip.y0)))
    const face = (p: number, grow: number) => {
      const { z, hw, y0, y1, c } = at(p)
      return octagon(z - hw - grow, z + hw + grow, y0 - grow, y1 + grow, c)
    }
    bar(`${gun}/muzzle block`, dark, side, [181, 197, 213], (p) => face(p, 0.002))
    frame(`${gun}/muzzle frame`, dark, side, 147, 181, face(155, 0.002),
      octagon(lip.z - lip.hw + 0.012, lip.z + lip.hw - 0.012, lip.y0 + 0.012, lip.y1 - 0.012, 0.008), lean)
    const mouth = (lip.y1 - lip.y0 - 0.024)
    for (const s of [-0.21, 0.21]) {
      const y = (lip.y0 + lip.y1) / 2 + s * mouth
      const near = lip.z - lip.hw * 0.62, far = lip.z + lip.hw * 0.62
      solid(`${gun}/cyan slot`, cyan, [y - mouth * 0.17, y + mouth * 0.17].map((h) => [
        [tx(151) + lean(h), h, side * near], [tx(151) + lean(h), h, side * far],
        [tx(159) + lean(h), h, side * far], [tx(159) + lean(h), h, side * near]]))
    }
    for (const s of [-0.21, 0.21]) {
      const y = (lip.y0 + lip.y1) / 2 + s * mouth, z = lip.z + lip.hw + 0.002
      const h0 = y - mouth * 0.15, h1 = y + mouth * 0.15
      solid(`${gun}/cyan side slot`, cyan, ([[tx(155) + lean(y), z], [tx(178), z], [tx(181), face(181, 0.002)[2][0]], [tx(208), face(208, 0.002)[2][0]]]).map(([x, out]): V3[] => [
        [x, h0, side * (out - 0.0015)], [x, h0, side * (out + 0.002)], [x, h1, side * (out + 0.002)], [x, h1, side * (out - 0.0015)]]))
      box(`${gun}/cyan under slot`, cyan, [tx(153), tx(178)], [lip.y0 - 0.004, lip.y0 - 0.0005], [side * (lip.z + s * lip.hw * 2 - 0.006), side * (lip.z + s * lip.hw * 2 + 0.006)])
    }
    bar(`${gun}/aft collar`, dark, side, [430, 464], () => octagon(wz(gunZ - 33), wz(gunZ + 33), hy(318), hy(244), 0.02))
    bar(`${gun}/coral tab`, coral, side, [183, 200, 240, 272, 286], (p) => {
      const { z, y1 } = at(p)
      const half = p === 183 || p === 286 ? 0.012 : 0.022
      return [[z - half, y1 - 0.001], [z + half, y1 - 0.001], [z + half * 0.7, y1 + 0.013], [z - half * 0.7, y1 + 0.013]]
    })

    bar(`gun mount ${tag}/bracket`, dark, side, [232, 300, 360, 418, 462], (p) => [
      [hullHalf(p, hy(278)) - 0.005, hy(278)], [inner(p) + 0.006, hy(278)],
      [inner(p) + 0.006, hy(298)], [hullHalf(p, hy(298)) - 0.005, hy(298)]])
    bar(`gun mount ${tag}/aft fairing`, dark, side, [463, 505, 548], (p) => {
      const t = (p - 463) / 85
      const high = hy(266 + 12 * t), low = hy(312 - 10 * t)
      const out = wz(gunZ + 25) + (hullHalf(p, hy(284)) + 0.012 - wz(gunZ + 25)) * t
      return [[hullHalf(p, low) - 0.005, low], [out, low + 0.012], [out, high - 0.012], [hullHalf(p, high) - 0.005, high]]
    })
    bar('deck/coral edge tab', coral, side, [466, 480, 540, 558], (p) => {
      const thin = p === 466 || p === 558
      const high = hy(thin ? 242 : 236), low = hy(thin ? 256 : 262)
      return [[hullHalf(p, low) - 0.006, low], [hullHalf(p, low) + 0.015, low], [hullHalf(p, high) + 0.015, high], [hullHalf(p, high) - 0.006, high]]
    })

    const jet = `jet ${tag}`
    const pod = (p: number) => {
      const [, ji, jo, jd, yt, yb] = sample(nacelle, p)
      const a: YZ = [wz(ji), hy(yb)]
      const b: YZ = [wz(Math.max(ji + 1, jo - 14)), hy(yb)]
      const c: YZ = [wz(jo), hy(yb - 16)]
      const d: YZ = [wz(Math.max(ji + 1, jd)), hy(yt + 4)]
      const e: YZ = [wz(Math.min(Math.max(ji + 0.5, jd - 1), ji + 14)), hy(yt)]
      const f: YZ = [wz(ji), hy(Math.min(yt + 16, yb - 6))]
      return { a, b, c, d, e, f, ji, jo }
    }
    const skins = [ivory, violet, ivory, ivory, lavender, violet]
    const skinNames = ['under skin', 'violet lip', 'vent face', 'top skin', 'shoulder', 'inner face']
    skins.forEach((material, j) => {
      solid(`${jet}/${skinNames[j]}`, material, nacelle.map(([p]) => {
        const s = pod(p), loop = [s.a, s.b, s.c, s.d, s.e, s.f]
        const middle: YZ = [(s.a[0] + s.c[0]) / 2, (s.a[1] + s.e[1]) / 2]
        return [middle, loop[j], loop[(j + 1) % 6]].map(([z, y]): V3 => [tx(p), y, side * z])
      }))
    })

    const outerFace = (p: number, t: number): YZ => {
      const { c, d } = pod(p)
      return [c[0] + (d[0] - c[0]) * t, c[1] + (d[1] - c[1]) * t]
    }
    const underFace = (p: number, t: number): YZ => {
      const { b, ji } = pod(p)
      const from = wz(ji + 58)
      return [from + (b[0] - from) * t, b[1]]
    }
    function patch(name: string, material: Three.Material, on: (p: number, t: number) => YZ, rows: number[][], proud: number, out: YZ, sunk = 0.004) {
      const fine: number[][] = []
      for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < 4; k++) {
        fine.push(rows[i].map((v, n) => v + (rows[i + 1][n] - v) * k / 4))
      }
      fine.push(rows[rows.length - 1])
      solid(name, material, fine.map(([t, p0, p1]) => [[p0, -sunk], [p1, -sunk], [p1, proud], [p0, proud]].map(([p, d]): V3 => {
        const [z, y] = on(p, t)
        return [tx(p), y + out[1] * d, side * (z + out[0] * d)]
      })))
    }
    for (let i = 0; i < 3; i++) {
      const p = 1546 + 54 * i
      patch(`${jet}/vent rim`, lavender, outerFace, [[0.14, p - 7, p + 36], [0.9, p + 37, p + 80]], 0.003, [0.66, 0.75])
      patch(`${jet}/vent slot`, keel, outerFace, [[0.2, p, p + 30], [0.82, p + 40, p + 70]], 0.006, [0.66, 0.75], 0.0015)
      patch(`${jet}/under vent rim`, lavender, underFace, [[0.14, p - 29, p + 14], [0.9, p + 17, p + 60]], 0.003, [0, -1])
      patch(`${jet}/under vent slot`, keel, underFace, [[0.2, p - 22, p + 8], [0.82, p + 22, p + 52]], 0.006, [0, -1], 0.0015)
    }
    patch(`${jet}/tail notch`, violet, outerFace, [[0.06, 1790, 1844], [0.2, 1786, 1812], [0.45, 1810, 1832], [0.66, 1830, 1844]], 0.0035, [0.8, 0.6])

    bar(`${jet}/top coral tab`, coral, side, [1752, 1764, 1836, 1849], (p) => {
      const h = p === 1752 || p === 1849 ? 0.006 : 0.017
      const y = pod(p).e[1]
      return [[wz(181), y - 0.004], [wz(218), y - 0.004], [wz(216), y + h], [wz(183), y + h]]
    })
    bar(`${jet}/under coral tab`, coral, side, [1750, 1762, 1834, 1842], (p) => {
      const h = p === 1750 || p === 1842 ? 0.005 : 0.012
      const y = pod(p).b[1]
      return [[wz(192), y - h], [wz(234), y - h], [wz(237), y + 0.001], [wz(189), y + 0.001]]
    })

    const duct = [[1446, 248], [1500, 254], [1600, 248], [1700, 237], [1790, 222], [1843, 205]]
    bar(`${jet}/lower duct`, dark, side, duct.map(([p]) => p), (p) => {
      const low = hy(sample(duct, p)[1]), { a, ji } = pod(p), high = a[1]
      const from = (y: number) => Math.max(wz(ji - 24), hullHalf(p, y) - 0.005)
      return [[from(high), high], [wz(ji + 56), high], [wz(ji + 40), low], [from(low), low]]
    })
    bar(`${jet}/scoop lip`, deep, side, [1474, 1500, 1600, 1676, 1704], (p) => {
      const end = p === 1474 || p === 1704
      const low = hy(sample(duct, p)[1]), high = pod(p).a[1]
      const out = (y: number) => wz(pod(p).ji + 56 - 16 * (high - y) / (high - low))
      const a = high - (high - low) * (end ? 0.34 : 0.08), b = high - (high - low) * (end ? 0.68 : 0.92)
      return [[out(a) - 0.004, a], [out(a) + 0.0025, a], [out(b) + 0.0025, b], [out(b) - 0.004, b]]
    })
    bar(`${jet}/duct recess`, keel, side, [1488, 1510, 1600, 1668, 1690], (p) => {
      const end = p === 1488 || p === 1690
      const low = hy(sample(duct, p)[1]), high = pod(p).a[1]
      const out = (y: number) => wz(pod(p).ji + 56 - 16 * (high - y) / (high - low))
      const a = high - (high - low) * (end ? 0.42 : 0.2), b = high - (high - low) * (end ? 0.6 : 0.8)
      return [[out(a) - 0.002, a], [out(a) + 0.0048, a], [out(b) + 0.0048, b], [out(b) - 0.002, b]]
    })

    const cap = (grow: number) => octagon(wz(102) - grow, wz(240) + grow, hy(207) - grow, hy(95) + grow, 0.03)
    const hole = octagon(wz(102) + 0.028, wz(240) - 0.028, hy(207) + 0.03, hy(95) - 0.03, 0.016)
    bar(`${jet}/rear block`, dark, side, [1838, 1874], () => cap(-0.001))
    frame(`${jet}/rear frame`, dark, side, 1874, 1898, cap(0), hole)
    const mouthLow = hy(207) + 0.03, mouthHigh = hy(95) - 0.03
    for (const s of [-0.17, 0.17]) {
      const y = (mouthLow + mouthHigh) / 2 + s * (mouthHigh - mouthLow)
      box(`${jet}/cyan slot`, jetGlow, [tx(1873), tx(1881)], [y - 0.01, y + 0.01], [side * wz(132), side * wz(210)])
    }

    bar(`jet mount ${tag}/rail`, dark, side, [1470, 1540, 1620, 1700, 1738], (p) => {
      const z = wz(sample(nacelle, p)[1])
      const at = (row: number): YZ => [Math.min(z - 0.004, hullHalf(p, hy(row)) - 0.001), hy(row)]
      return [at(200), at(191.5), [z + 0.006, hy(191.5)], [z + 0.006, hy(212)], at(212)]
    })
  }
  return group
}

export default {
  title: 'Crosswind',
  slug: 'crosswind',
  rider,
  lift,
  outlet,
  clearance: 0.42,
  jet: '#4ef4ff',
  light: 0x42e9fc,
  palette: 'energy',
  finish: { scratch: 0.3, dots: 0.25, sheen: 0.35, soft: 0.7 },
  recessed: [] as string[],
  build,
}
