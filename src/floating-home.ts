import * as T from 'three'
import { pontoonMotion } from './swell.ts'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]
type Patch = [number, number, number, number, number, number, number, number]
const ink = 0x160f24,
  violet = 0x453353,
  dusk = 0x695379,
  sun = 0xffe8c9,
  steel = 0x978788
const rect = (l: number, t: number, r: number, b: number): Patch => [l, t, r, t, r, b, l, b]

function model() {
  const solids: T.BufferGeometry[] = [],
    lines: T.BufferGeometry[] = [],
    contours: T.BufferGeometry[] = []
  const faces: number[] = [],
    uvs: number[] = []
  const up = new T.Vector3(0, 1, 0)
  const cool = new T.Color(0x9e84ae),
    warm = new T.Color(0xffebcb)
  const cube = new T.BoxGeometry()
  function paint(g: T.BufferGeometry, color: number, outline = false, shaded = true) {
    if (outline) lines.push(new T.EdgesGeometry(g, 38))
    const flat = g.index ? g.toNonIndexed() : g
    const normals = flat.attributes.normal
    const colors = new Float32Array(normals.count * 3)
    const base = new T.Color(color)
    const shade = new T.Color()
    for (let i = 0; i < normals.count; i++) {
      const x = normals.getX(i),
        y = normals.getY(i),
        z = normals.getZ(i)
      const dot = y * 0.8 + z * 0.56 - x * 0.22
      shade.copy(base)
      if (shaded) {
        if (dot < -0.45) shade.multiply(new T.Color(0x8a719c))
        else if (dot < 0.05) shade.multiply(cool)
        else if (dot > 0.68) shade.lerp(warm, 0.24)
      }
      shade.toArray(colors, i * 3)
    }
    flat.deleteAttribute('uv')
    flat.deleteAttribute('normal')
    flat.setAttribute('color', new T.BufferAttribute(colors, 3))
    solids.push(flat)
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    outline = false,
    pitch = 0,
  ) {
    paint(cube.clone().scale(w, h, d).rotateX(pitch).translate(x, y, z), color, outline, color !== ink)
  }
  function bar(a: Point, b: Point, width: number, c = ink, square = false) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b)
    const dir = end.clone().sub(start)
    const g = square
      ? cube.clone().scale(width, dir.length(), width)
      : new T.CylinderGeometry(width / 2, width / 2, dir.length(), 8)
    const mid = start.lerp(end, 0.5)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, dir.normalize()))
    paint(g.translate(mid.x, mid.y, mid.z), c, square && width > 0.25, c !== ink)
  }
  function panel(tl: Point, tr: Point, br: Point, bl: Point, art: Patch | number) {
    const corners = [tl, tr, br, bl]
    const xyz: number[] = []
    for (const i of [0, 3, 1, 1, 3, 2]) {
      xyz.push(...corners[i])
      if (typeof art !== 'number') uvs.push(art[2 * i] / 1536, 1 - art[2 * i + 1] / 1024)
    }
    if (typeof art === 'number') {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
      g.computeVertexNormals()
      paint(g, art, false, false)
    } else faces.push(...xyz)
  }
  function sheetMetal(
    left: number,
    right: number,
    back: number,
    near: number,
    height: (z: number) => number,
    patch: Patch,
  ) {
    const sample = (u: number, v: number, k: number) =>
      T.MathUtils.lerp(
        T.MathUtils.lerp(patch[k], patch[k + 2], u),
        T.MathUtils.lerp(patch[k + 6], patch[k + 4], u),
        v,
      )
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 6; j++) {
        for (const [di, dj] of [
          [0, 0],
          [0, 1],
          [1, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ]) {
          const u = (i + di) / 8,
            v = (j + dj) / 6
          const z = T.MathUtils.lerp(back, near, v)
          faces.push(T.MathUtils.lerp(left, right, u), height(z), z)
          uvs.push(sample(u, v, 0) / 1536, 1 - sample(u, v, 1) / 1024)
        }
      }
  }
  const front = (x: number, y: number, z: number, w: number, h: number, art: Patch | number) =>
    panel(
      [x - w / 2, y + h / 2, z],
      [x + w / 2, y + h / 2, z],
      [x + w / 2, y - h / 2, z],
      [x - w / 2, y - h / 2, z],
      art,
    )
  const side = (x: number, y: number, z: number, d: number, h: number, art: Patch | number) =>
    panel(
      [x, y + h / 2, z + d / 2],
      [x, y + h / 2, z - d / 2],
      [x, y - h / 2, z - d / 2],
      [x, y - h / 2, z + d / 2],
      art,
    )

  box(0, 0.35, 0, 30, 6.1, 22.8, 0x473c49, true)
  box(0, 3.43, 0, 30.35, 0.78, 23.1, steel, true)
  box(0, 3.86, 0, 30, 0.14, 22.8, 0xd9985f, true)
  const hull: Patch = [312, 824, 506, 837, 506, 921, 312, 905]
  const hullSide: Patch = [870, 834, 931, 818, 931, 887, 870, 910]
  for (const s of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      front(-11.25 + j * 7.5, 1.38, s * 11.43, 7.5, 3.28, hull)
      side(s * 15.03, 1.38, -8.55 + j * 5.7, 5.7, 3.28, hullSide)
    }
    for (const x of [-13.9, -7.4, 0, 7.4, 13.9]) {
      box(x, 0.85, s * 11.57, 1.03, 5.75, 0.55, 0x695456, true)
      box(x, 3.07, s * 11.72, 1.39, 2.1, 0.91, 0x594a4e, true)
      front(x, 3.06, s * 12.19, 1.36, 2.05, [262, 792, 292, 795, 290, 846, 259, 842])
    }
    for (const z of [-9, -3, 3, 9]) {
      box(s * 15.14, 0.93, z, 0.51, 5.65, 1, 0x52445b, true)
      box(s * 15.36, 3, z, 0.82, 2.2, 1.4, 0x49384d, true)
      side(s * 15.79, 3, z, 1.37, 2.12, rect(712, 822, 741, 885))
    }
  }
  for (let z = -10.5; z < 11; z += 1.5) {
    box(0, 3.941, z, 29.9, 0.022, 0.046, 0x76434a)
    for (let x = -12 + (z % 3) * 2; x < 15; x += 7.6) box(x, 3.943, z + 0.75, 0.035, 0.022, 1.46, 0x94594a)
  }
  panel([-13, 3.967, -10], [13, 3.967, -10], [14.8, 3.967, 8], [-9, 3.967, 7.1], 0x60445c)

  box(-0.7, 9.55, -1.15, 24, 11.3, 14.7, 0xffe8c9, true)
  box(-0.7, 4.13, -1.15, 24.15, 0.37, 14.85, 0x827076, true)
  front(-0.7, 9.68, 6.22, 23.98, 10.65, sun)
  front(-11.13, 9.68, 6.25, 3.09, 10.56, [112, 480, 171, 477, 151, 603, 111, 638])
  front(-1.89, 9.63, 6.24, 3.29, 10.45, [350, 491, 380, 489, 390, 635, 353, 633])
  front(9.87, 9.63, 6.24, 2.82, 10.47, [679, 457, 732, 446, 729, 663, 680, 661])
  panel([-0.65, 14.91, 6.25], [9.62, 14.91, 6.25], [11.29, 11.77, 6.25], [1.9, 11.77, 6.25], 0x856580)
  panel([-8.9, 13.43, 6.26], [-3.18, 13.43, 6.26], [-2.12, 12.08, 6.26], [-7.97, 12.08, 6.26], 0x855e6b)
  panel([-1.85, 14.92, 6.28], [2.74, 14.92, 6.28], [2.74, 11.35, 6.28], [-0.42, 11.35, 6.28], 0xf9b55e)
  for (const x of [-10.66, -2.51, 8.35]) {
    box(x, 9.35, 6.28, 0.042, 9.86, 0.056, 0x9d7163)
    for (const y of [4.78, 13.91]) box(x, y, 6.32, 0.115, 0.15, 0.07, violet)
  }
  side(11.32, 9.58, -1.15, 14.66, 11.22, 0x69537a)
  panel([11.35, 15, 6.2], [11.35, 15, -8.49], [11.35, 13.7, -8.49], [11.35, 12.65, 6.2], 0x483457)
  for (const z of [-7.88, -1.8, 4.88]) {
    for (let i = 0; i < 7; i++)
      bar([11.38, 14.8, z + 0.15 * i], [11.38, 13.14 + 0.48 * Math.sin(i * 2), z + 0.24 * i], 0.035, violet)
  }
  box(-0.7, 15.29, -1.15, 25.25, 0.7, 15.8, steel, true)
  front(-8.98, 15.3, 6.77, 8.6, 0.66, [96, 455, 338, 440, 338, 463, 96, 474])
  box(3.85, 15.52, -1.25, 17.95, 0.95, 17.16, dusk, true)
  box(3.85, 20.36, -1.25, 16.8, 9.5, 16.3, sun, true)
  front(3.85, 21.86, 6.93, 16.8, 6.45, [328, 206, 805, 151, 805, 338, 328, 353])
  front(3.85, 17.32, 6.94, 16.8, 2.67, sun)
  box(3.85, 18.64, 6.97, 17.08, 0.063, 0.08, 0x624152)
  box(-0.13, 19.19, 7, 5.42, 0.17, 0.39, 0x735860, true)
  for (const x of [-3.27, 4.55, 10.02]) {
    box(x, 17.35, 6.97, 0.046, 2.63, 0.08, 0xad8367)
    box(x, 18.23, 7, 0.11, 0.14, 0.08, violet)
  }
  side(12.28, 20.45, -1.25, 16.28, 9.3, 0x69517a)
  side(12.32, 20.64, -4.66, 4.14, 4.35, [916, 242, 965, 260, 965, 345, 916, 332])
  box(12.44, 18.44, -4.66, 0.42, 0.16, 4.3, violet, true)
  for (const z of [-8.53, -1.11, 5.1]) box(12.31, 20.6, z, 0.12, 8.74, 0.042, violet)
  side(12.86, 15.54, -1.25, 17.12, 0.91, [894, 393, 994, 417, 994, 442, 894, 421])
  box(3.85, 15.01, -1.25, 17.96, 0.17, 17.18, ink)

  const roofY = (z: number) => 25.42 - (z - 7) * 0.21
  for (const x of [-4.55, 12.25]) {
    panel(
      [x, roofY(6.9), 6.9],
      [x, roofY(-9.4), -9.4],
      [x, 25.08, -9.4],
      [x, 25.08, 6.9],
      x > 0 ? dusk : 0xd9bcc0,
    )
  }
  box(3.85, 26.94, -9.36, 16.79, 3.73, 0.12, 0x958296, true)
  box(3.85, roofY(-1.25), -1.25, 19.4, 0.63, 19.94, violet, true, Math.atan(0.21))
  sheetMetal(-5.8, 13.5, -10.96, 8.46, (z) => roofY(z) + 0.35, [462, 393, 732, 367, 646, 430, 355, 445])
  front(3.85, roofY(8.5), 8.54, 19.36, 0.54, [279, 189, 817, 123, 816, 140, 278, 205])
  for (const x of [-4.2, 3.8, 11.8]) {
    bar([x, roofY(6.5), 6.5], [x, roofY(6.5) + 1.18, 6.5], 0.25, ink, true)
    bar([x, roofY(-7), -7], [x, roofY(-7) + 4, -7], 0.29, ink, true)
  }
  const solarY = (z: number) => 26.2 + (7.4 - z) * 0.425
  box(3.85, solarY(-0.35), -0.35, 17.3, 0.41, 16.85, 0x524263, true, Math.atan(0.425))
  sheetMetal(-4.68, 12.38, -8, 7.3, (z) => solarY(z) + 0.24, [508, 84, 919, 23, 807, 112, 377, 162])
  for (const x of [-4.8, 12.5]) {
    bar([x, solarY(7.44) + 0.23, 7.44], [x, solarY(-8.1) + 0.23, -8.1], 0.11, 0xffeadb, true)
    bar([x, solarY(-8) + 0.23, -8], [x, solarY(-8) + 0.23, -8.9], 0.061)
  }
  bar([-5.2, 26.5, 7.4], [12.98, 26.5, 7.4], 0.09, ink)
  for (const x of [-4, 11.46]) {
    bar([x, 22.6, 7], [x, 24.97, 8.32], 0.32, 0x564257, true)
    box(x, 22.79, 7, 0.49, 0.63, 0.28, steel, true)
  }
  for (const z of [-8.85, 5.93]) {
    bar([12.27, roofY(z) - 2, z], [13.42, roofY(z) - 0.28, z], 0.35, violet, true)
    bar([11.29, 13.38, z], [12.77, 15.05, z], 0.32, violet, true)
  }

  const porch = 4.9
  box(porch, 9.97, 6.36, 4.6, 8.66, 0.38, ink, true)
  front(porch, 9.97, 6.57, 4.45, 8.5, [508, 471, 623, 469, 622, 699, 507, 697])
  box(3.44, 9.57, 6.67, 0.22, 0.53, 0.24, 0xbd945d, true)
  box(porch, 5.72, 7.1, 6.1, 0.54, 1.84, 0xa57659, true)
  for (let i = 0; i < 3; i++) {
    const y = 5.31 - i * 0.61,
      z = 8.56 + i * 1.07
    box(porch, y, z, 5.66, 0.28, 1.14, 0xb27a53, true)
    front(porch, y, z + 0.59, 5.62, 0.26, [446, 733, 568, 737, 567, 747, 445, 744])
    box(porch, y - 0.16, z + 0.4, 5.65, 0.1, 0.32, ink)
  }
  for (const x of [2.09, 7.71]) {
    bar([x, 3.86, 11.18], [x, 5.91, 7.85], 0.41, steel, true)
    bar([x, 3.99, 10.87], [x, 7.3, 10.87], 0.2, ink)
    bar([x, 5.83, 7.67], [x, 9.25, 7.67], 0.2, ink)
    bar([x, 7.25, 10.87], [x, 9.23, 7.67], 0.22, 0x906e5a)
    bar([x, 9.23, 7.67], [x, 9.23, 6.25], 0.22, 0x806054)
  }
  for (const x of [-1.48, 8.55]) {
    bar([x, 12.44, 6.42], [x, 14.95, 10.12], 0.34, 0x644753, true)
    box(x, 12.44, 6.43, 0.55, 0.7, 0.44, steel, true)
  }
  box(3.42, 15.95, 8.45, 11.95, 0.38, 4.7, violet, true, Math.atan(0.375))
  sheetMetal(
    -2.52,
    9.36,
    6.29,
    10.61,
    (z) => 16.99 - (z - 6.29) * 0.375,
    [462, 393, 732, 367, 646, 430, 355, 445],
  )
  front(3.42, 15.12, 10.74, 11.98, 0.41, [356, 451, 644, 433, 643, 448, 356, 462])
  bar([-2.95, 15.37, 10.72], [9.83, 15.37, 10.72], 0.064)
  box(-6.17, 13.48, 6.92, 5.98, 0.31, 1.6, steel, true, 0.15)
  front(-6.17, 10.89, 6.42, 4.86, 4.47, [213, 517, 336, 516, 335, 617, 212, 613])
  box(-6.17, 8.62, 6.51, 5.18, 0.23, 0.57, 0x745763, true)
  box(1.06, 12.07, 6.77, 1.18, 1.98, 0.88, 0xffb12b, true)
  bar([1.06, 13.26, 6.78], [1.06, 13.65, 6.78], 0.31, ink)
  paint(new T.CylinderGeometry(0.22, 0.96, 0.49, 6).translate(1.06, 13.45, 6.78), 0x77412a, true)
  front(1.06, 12.12, 7.23, 1.39, 2.16, rect(453, 483, 488, 536))
  box(1.06, 13.21, 6.78, 1.51, 0.22, 1.22, ink)
  box(1.06, 10.96, 6.78, 1.45, 0.22, 1.15, ink)

  function guard(a: Point, b: Point, n: number) {
    const [x, y, z] = a
    for (let i = 0; i <= n; i++) {
      const px = x + ((b[0] - x) * i) / n,
        pz = z + ((b[2] - z) * i) / n
      box(px, y + 0.13, pz, 0.61, 0.24, 0.61, 0x514052, true)
      bar([px, y, pz], [px, y + 3.78, pz], 0.32, 0x48364a)
      bar([px - 0.062, y + 0.24, pz + 0.16], [px - 0.062, y + 3.62, pz + 0.16], 0.069, 0xebbf88)
      for (const h of [1.57, 3.54]) bar([px, y + h - 0.15, pz], [px, y + h + 0.17, pz], 0.47, ink)
    }
    for (const h of [1.57, 3.54]) {
      bar([x, y + h, z], [b[0], y + h, b[2]], h > 2 ? 0.29 : 0.22, 0x4a3951)
      bar([x, y + h + 0.12, z], [b[0], y + h + 0.12, b[2]], 0.085, 0xffcd86)
    }
  }
  guard([-14.52, 3.94, 10.92], [-10.9, 3.94, 10.92], 1)
  guard([8.29, 3.94, 10.92], [14.52, 3.94, 10.92], 1)
  for (const x of [-14.52, 14.52]) guard([x, 3.94, 10.92], [x, 3.94, -10.92], 5)
  guard([-14.52, 3.94, -10.92], [14.52, 3.94, -10.92], 6)
  guard([-12.75, 15.64, 6.3], [-4.9, 15.64, 6.3], 3)
  guard([-12.75, 15.64, 6.3], [-12.75, 15.64, -8.45], 3)
  guard([-12.75, 15.64, -8.45], [-4.9, 15.64, -8.45], 2)
  for (const z of [5.94, -7.6]) {
    bar([-12.73, 15.5, z], [-12.73, 22.03, z], 0.24, ink)
    bar([-12.73, 21.54, z], [-12.73, 21.94, z], 0.38, 0xdf9132)
  }
  const sail = (i: number, j: number): Point => {
    const u = i / 10,
      v = j / 6
    return [
      -12.72 + 8.22 * u + 0.65 * Math.sin(v * Math.PI) * (1 - u),
      21.68 + 1.73 * u - 1.77 * Math.sin(u * Math.PI) - 1.18 * Math.sin(v * Math.PI),
      5.94 - 13.54 * v - 1.35 * Math.sin(u * Math.PI) * (1 - 2 * v),
    ]
  }
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 6; j++)
      panel(
        sail(i, j),
        sail(i + 1, j),
        sail(i + 1, j + 1),
        sail(i, j + 1),
        j === 0 ? 0x99618a : i + j < 8 ? 0x6f496e : 0x4c385e,
      )
    for (const j of [0, 6]) bar(sail(i, j), sail(i + 1, j), 0.09)
  }

  box(-6.24, 5.96, 8.06, 7.12, 4.01, 2.7, 0xa68272, true)
  box(-6.24, 8.01, 8.06, 7.4, 0.4, 2.93, 0x735961, true)
  front(-6.24, 5.99, 9.45, 7.03, 4.02, [161, 644, 307, 645, 307, 759, 160, 753])
  for (let i = 0; i < 24; i++) {
    const x = -9.48 + (i % 8) * 0.91,
      z = 7.19 + Math.floor(i / 8) * 0.96
    const y = 8.33 + 0.37 * Math.sin(i * 2.3)
    const leaf = new T.IcosahedronGeometry(1)
      .scale(0.86, 0.88, 0.68)
      .rotateZ(i * 2.4)
      .translate(x, y, z)
    contours.push(
      new T.IcosahedronGeometry(1)
        .scale(0.94, 0.97, 0.76)
        .rotateZ(i * 2.4)
        .translate(x, y, z),
    )
    paint(leaf, [0x94a409, 0xbeb412, 0x617510, 0xc9ba06][i % 4], false, false)
  }
  for (const x of [-8.67, -6.85, -5.91]) {
    for (let i = 0; i < 4; i++) {
      const length = x === -8.67 ? 0.75 : 0.4
      paint(
        new T.OctahedronGeometry(1)
          .scale(0.34, length, 0.33)
          .rotateZ(i % 2 ? 0.44 : -0.46)
          .translate(x + (i % 2) * 0.27, 8.71 - length * i, 9.56),
        i % 2 ? 0xb9ae12 : 0x95a413,
      )
    }
  }
  box(-1.58, 4.9, 7.58, 1.93, 1.91, 2.22, 0x88654e, true)
  front(-1.58, 4.92, 8.71, 1.9, 1.85, [333, 717, 374, 720, 373, 767, 333, 763])

  const vent = rect(690, 183, 754, 244)
  for (const s of [-1, 1]) {
    const lower = s > 0 ? 11.39 : -12.79,
      upper = s > 0 ? 12.36 : -4.67
    side(lower, 10.2, -4.25, 2.38, 2.18, vent)
    box(lower, 8.99, -4.25, 0.34, 0.17, 2.62, violet, true)
    if (s < 0) {
      side(lower, 10.2, 2, 4.41, 4.11, rect(217, 518, 332, 610))
      side(upper, 19.56, 1.8, 3.61, 7.7, rect(512, 471, 621, 697))
      side(upper, 20.6, -5.6, 3.5, 3.12, rect(407, 224, 539, 329))
    }
    for (const z of [-8.04, 5.4]) {
      box(lower, 9.66, z, 0.16, 10.36, 0.054, 0x392640)
      for (const y of [4.87, 13.95]) box(lower, y, z, 0.23, 0.18, 0.18, ink)
    }
  }
  for (const [x, y, z, w, h] of [
    [-6, 9.84, -8.56, 3, 2.4],
    [3.85, 20.6, -9.48, 3.26, 2.58],
    [6.62, 10.1, -8.56, 4.9, 4.25],
  ]) {
    box(x, y, z, w + 0.3, h + 0.29, 0.29, ink, true)
    front(x, y, z - 0.17, w, h, x > 5 ? rect(216, 520, 331, 606) : vent)
    box(x, y + h * 0.5 + 0.29, z - 0.42, w + 0.87, 0.19, 1.13, steel, true, -0.19)
  }
  for (const x of [-11.8, -1.5, 10.65]) {
    box(x, 9.6, -8.53, 0.052, 10.7, 0.12, violet)
    for (const y of [4.64, 14.08]) box(x, y, -8.64, 0.17, 0.16, 0.13, ink)
  }
  for (const y of [6.34, 7.89, 13.12, 22.2]) {
    const x = y > 16 ? 8.4 : -10.75,
      z = y > 16 ? -9.45 : -8.58
    for (let i = 0; i < 4; i++)
      bar([x + i * 0.17, y, z], [x + 0.41 + i * 0.17, y + 0.52 - i * 0.06, z], 0.036, violet)
  }
  box(11.81, 9, 3.95, 1.05, 2.8, 2.37, violet, true)
  side(12.36, 9, 3.95, 2.34, 2.78, rect(769, 578, 821, 644))
  bar([12.02, 3.98, 3.95], [12.02, 7.78, 3.95], 0.32, ink)
  const elbows: Point[] = [
    [12, 18.21, 2.1],
    [13.21, 18.21, 2.1],
    [13.92, 17.92, 2.1],
    [14.21, 17.21, 2.1],
    [14.21, 8.09, 2.1],
    [13.92, 7.38, 2.1],
    [13.21, 7.09, 2.1],
    [11.12, 7.09, 2.1],
  ]
  const pipe = new T.CatmullRomCurve3(elbows.map((p) => new T.Vector3(...p)))
  contours.push(new T.TubeGeometry(pipe, 32, 0.68, 14, false).toNonIndexed())
  const tube = new T.TubeGeometry(pipe, 32, 0.59, 14, false)
  const normal = tube.attributes.normal
  const bands = Array.from({ length: normal.count }, (_, i) => {
    const a = normal.getZ(i) * 0.86 + normal.getY(i) * 0.44 - normal.getX(i) * 0.19
    return a > 0.9 ? 0xffce75 : a > 0.37 ? 0xff9434 : a > -0.39 ? 0xe56423 : a > -0.78 ? 0x9b391d : 0x361932
  })
  const colors = new Float32Array(bands.length * 3)
  bands.forEach((c, i) => new T.Color(c).toArray(colors, i * 3))
  tube.setAttribute('color', new T.BufferAttribute(colors, 3))
  tube.deleteAttribute('normal')
  tube.deleteAttribute('uv')
  solids.push(tube.toNonIndexed())
  for (const y of [8.38, 12.66, 16.73]) {
    bar([14.21, y - 0.19, 2.1], [14.21, y + 0.19, 2.1], 1.54, ink)
    bar([14.21, y - 0.128, 2.1], [14.21, y + 0.128, 2.1], 1.6, y === 12.66 ? steel : 0xb1502b)
  }
  for (const [x, y] of [
    [12.23, 18.21],
    [11.3, 7.09],
  ]) {
    bar([x - 0.05, y, 2.1], [x + 0.32, y, 2.1], 1.84, ink)
    bar([x + 0.31, y, 2.1], [x + 0.5, y, 2.1], 1.55, 0x984428)
  }
  const art = new T.BufferGeometry()
  art.setAttribute('position', new T.Float32BufferAttribute(faces, 3))
  art.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  return {
    body: mergeGeometries(solids),
    art,
    outline: mergeGeometries(lines),
    shell: mergeGeometries(contours),
  }
}

let geometry: ReturnType<typeof model> | undefined

export function addHomes(scene: T.Scene, sites: T.Vector3[], texture?: T.Texture, scale = 1) {
  const { body, art, outline, shell } = (geometry ??= model())
  const edges = new T.LineBasicMaterial({ color: ink })
  const parts = [
    new T.InstancedMesh(
      body,
      new T.MeshBasicMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetUnits: 1,
        polygonOffsetFactor: 0.5,
      }),
      sites.length,
    ),
    new T.InstancedMesh(
      art,
      new T.MeshBasicMaterial({ map: texture ?? null, side: T.DoubleSide }),
      sites.length,
    ),
    new T.InstancedMesh(shell, new T.MeshBasicMaterial({ color: ink, side: T.BackSide }), sites.length),
  ]
  const poses = sites.map(() => new T.Vector3())
  const motion = pontoonMotion(scale)
  const outlines = sites.map(() => {
    const line = new T.LineSegments(outline, edges)
    line.scale.setScalar(scale)
    scene.add(line)
    return line
  })
  for (const part of parts) {
    part.instanceMatrix.setUsage(T.DynamicDrawUsage)
    part.layers.enable(1)
  }
  scene.add(...parts)
  const normal = new T.Vector3(),
    up = new T.Vector3(0, 1, 0)
  function update(time: number) {
    sites.forEach((site, i) => {
      const pose = motion(site, time, poses[i])
      const line = outlines[i]
      line.position.copy(site)
      line.position.y += pose.y
      line.quaternion.setFromUnitVectors(up, normal.set(-pose.x, 1, -pose.z).normalize())
      line.updateMatrix()
      for (const part of parts) part.setMatrixAt(i, line.matrix)
    })
    for (const part of parts) part.instanceMatrix.needsUpdate = true
  }
  update(0)
  return { sites, scale, poses, update }
}
