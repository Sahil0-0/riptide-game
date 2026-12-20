import type * as Three from 'three'

type Finish = { flat?: boolean; glow?: number }
type Material = (color: string, finish?: Finish) => Three.Material
type V3 = [number, number, number]
type XZ = [number, number]

function build(T: typeof Three, mat: Material) {
  const group = new T.Group()
  const core = mat('#2b2838')
  const dark = mat('#453e5e', { flat: true })
  const hullTop = mat('#4b6fd6', { flat: true })
  const hullBand = mat('#3d5cc2', { flat: true })
  const hullDark = mat('#2b2140', { flat: true })
  const keel = mat('#3b2d58', { flat: true })
  const eyeFace = mat('#7b3fa8', { flat: true })
  const grip = mat('#2e2940', { flat: true })
  const matTop = mat('#3d2b58', { flat: true })
  const tread = mat('#635a8c', { flat: true })
  const glow = mat('#c65cff', { glow: 1 })
  const lens = mat('#f1cbff', { glow: 1 })
  const jetGlow = mat('#f286ff', { glow: 2 })
  const steelTop = mat('#5b86e0', { flat: true })
  const podBlue = mat('#3f64d2', { flat: true })
  const silver = mat('#9aa0c8', { flat: true })
  const lid = mat('#4a3d60', { flat: true })
  const white = mat('#f6eaff', { glow: 1 })

  function part(name: string, geometry: Three.BufferGeometry, material: Three.Material, at: V3 = [0, 0, 0]) {
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name
    mesh.position.set(...at)
    group.add(mesh)
    return mesh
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

  function ring(name: string, material: Three.Material, radius: number, tube: number, at: V3) {
    const mesh = part(name, new T.TorusGeometry(radius, tube, 8, 48), material, at)
    mesh.rotation.x = Math.PI / 2
    return mesh
  }

  const dx = (px: number) => -1.25 + (px - 42) * 0.001267
  const both = (half: XZ[]): XZ[] => [
    ...half.map(([px, dz]): XZ => [dx(px), dz * 0.001267]),
    ...[...half].reverse().map(([px, dz]): XZ => [dx(px), -dz * 0.001267]),
  ]
  const tx = (px: number) => -1.25 + (px - 216) * 0.0019
  const sheet = (half: XZ[], inset = 0): XZ[] => {
    const at = (px: number, dz: number): XZ => [tx(px) * (1 - inset / 1.25), dz * 0.0019 * (1 - inset / 0.28)]
    return [...half.map(([px, dz]) => at(px, dz)), ...[...half].reverse().map(([px, dz]) => at(px, -dz))]
  }
  const hull: XZ[] = [
    [216, 35], [232, 57], [275, 88], [340, 120], [470, 158], [500, 163], [620, 165], [750, 136], [960, 133],
    [1120, 150], [1260, 146], [1395, 117], [1460, 80], [1500, 62], [1532, 40],
  ]
  plate('deck/cap', hullTop, sheet(hull), -0.029, 0.03, 0.014)
  plate('deck/seam', hullDark, sheet(hull, 0.022), -0.042, -0.022, 0)
  plate('deck/band', hullBand, sheet(hull, 0.006), -0.094, -0.036, 0.013)
  plate('deck/belly', hullDark, sheet(hull, 0.012), -0.171, -0.088, 0.018)
  const sliver = (points: XZ[], side: number): XZ[] => points.map(([px, dz]) => [tx(px), side * dz * 0.0019])
  for (const side of [-1, 1]) {
    plate('deck/nose blade', silver, sliver([
      [318, 59], [345, 97], [400, 126], [470, 153], [500, 146], [440, 107], [370, 77],
    ], side), 0.027, 0.038, 0.002)
    plate('deck/tail blade', silver, sliver([
      [1290, 99], [1340, 94], [1420, 82], [1458, 75], [1456, 65], [1400, 69], [1330, 82],
    ], side), 0.027, 0.038, 0.002)
  }
  plate('deck/mat', matTop, both([
    [385, 66], [470, 146], [540, 151], [690, 144], [830, 124], [1210, 124],
    [1390, 154], [1600, 156], [1690, 134], [1750, 94], [1775, 52],
  ]), 0.022, 0.046, 0.005)
  for (const [left, tip] of [[472, 522], [1337, 1385]]) {
    plate('deck/foot pad', grip, both([[left, 69], [left + 64, 133], [left + 258, 133], [left + 321, 69]]), 0.045, 0.064, 0.008)
    for (let i = 0; i < 4; i++) for (const arm of [-1, 1]) {
      const x = tip + i * 68
      plate('deck/chevron', tread, ([
        [x - 11, 5], [x + 11, 5], [x + 50, 97], [x + 28, 97],
      ] as XZ[]).map(([px, dz]): XZ => [dx(px), arm * dz * 0.001267]), 0.063, 0.074, 0.004)
    }
  }
  drum('deck/eye bezel', core, 0.129, [0.028, 0.056], -0.964, 8)
  drum('deck/eye face', eyeFace, 0.106, [0.055, 0.062], -0.964)
  ring('deck/eye ring', glow, 0.085, 0.013, [-0.964, 0.063, 0])
  drum('deck/eye lens', lens, 0.03, [0.06, 0.071], -0.964)

  plate('lift/keel', keel, sheet([
    [268, 37], [282, 65], [340, 99], [465, 101], [560, 77], [1110, 77], [1200, 101], [1290, 100], [1365, 75], [1410, 47],
  ]), -0.236, -0.166, 0.014)
  plate('lift/keel plate', silver, sheet([[535, 40], [585, 59], [1100, 59], [1152, 40]]), -0.258, -0.233, 0.006)
  for (const side of [-1, 1]) box('lift/keel light', glow, [tx(625), tx(1068)], [-0.265, -0.257], [side * 0.053, side * 0.082])
  for (const x of [tx(388), tx(1280)]) {
    drum('lift/duct', core, 0.165, [-0.276, -0.225], x, 8)
    drum('lift/collar', podBlue, 0.133, [-0.288, -0.274], x)
    drum('lift/well', core, 0.122, [-0.293, -0.286], x)
    ring('lift/outlet', glow, 0.093, 0.0135, [x, -0.295, 0])
    drum('lift/hub', eyeFace, 0.063, [-0.299, -0.292], x)
    drum('lift/hub light', lens, 0.042, [-0.304, -0.298], x)
    for (const [turn, drop] of [[1, 0], [-1, 0.0016]]) {
      box('lift/cross', silver, [x - 0.124, x + 0.124], [-0.31 + drop, -0.302 - drop], [-0.0095, 0.0095]).rotation.y = turn * Math.PI / 4
    }
  }

  for (const side of [-1, 1]) {
    const s = side > 0 ? 'L' : 'R'
    const gun = `float gun ${s}`
    const gp = (points: XZ[]): XZ[] => points.map(([px, py]) => [-1.55 + (px - 88) * 0.001356, side * (0.541 + (py - 249) * 0.001356)])
    const gy = (py: number) => -0.128 + (247 - py) * 0.001356
    plate(`${gun}/lower hull`, core, gp([
      [193, 165], [240, 144], [300, 142], [500, 172], [676, 180], [775, 233], [740, 303], [600, 370], [395, 335], [193, 272],
    ]), gy(325), gy(257), 0.011)
    plate(`${gun}/underside light`, glow, gp([
      [272, 170], [445, 176], [635, 178], [725, 210], [713, 234], [632, 210], [445, 205],
    ]), gy(331), gy(325) - 0.001, 0)
    plate(`${gun}/mid armour`, podBlue, gp([
      [362, 160], [500, 168], [682, 178], [782, 228], [745, 300], [600, 368], [407, 328], [362, 280],
    ]), gy(257) + 0.001, gy(208), 0.011)
    plate(`${gun}/upper armour`, steelTop, gp([
      [341, 186], [365, 172], [450, 186], [642, 178], [727, 209], [721, 250], [690, 297], [600, 343], [415, 315], [362, 279],
    ]), gy(208) + 0.001, gy(190), 0.006)
    plate(`${gun}/inboard light`, glow, gp([
      [347, 186], [367, 175], [450, 190], [640, 181], [724, 211], [715, 233], [632, 209], [450, 204],
    ]), gy(190) + 0.001, gy(183), 0.002)
    plate(`${gun}/outboard plate`, silver, gp([
      [363, 279], [470, 287], [682, 303], [598, 337], [420, 309],
    ]), gy(190) + 0.001, gy(183), 0.002)
    for (const x0 of [545, 593]) plate(`${gun}/status square`, white, gp([
      [x0 + 3, 295], [x0 + 29, 299], [x0 + 26, 318], [x0, 314],
    ]), gy(183) + 0.001, gy(178), 0)
    plate(`${gun}/inboard jaw`, podBlue, gp([
      [88, 148], [128, 128], [300, 138], [368, 169], [330, 193], [250, 186], [181, 182], [129, 180], [105, 180],
    ]), gy(308), gy(182), 0.01)
    plate(`${gun}/outboard jaw`, podBlue, gp([
      [92, 249], [130, 238], [181, 241], [215, 245], [365, 280], [409, 318], [345, 334], [180, 306], [105, 277],
    ]), gy(307), gy(183), 0.01)
    plate(`${gun}/inboard jaw blade`, silver, gp([
      [116, 150], [136, 143], [242, 150], [309, 172], [140, 163],
    ]), gy(182) + 0.001, gy(175), 0.002)
    plate(`${gun}/outboard jaw blade`, silver, gp([
      [125, 256], [182, 262], [349, 308], [290, 306], [131, 272],
    ]), gy(183) + 0.001, gy(176), 0.002)
    plate(`${gun}/spine`, steelTop, gp([
      [200, 181], [433, 231], [474, 287], [330, 275], [215, 244],
    ]), gy(203), gy(169), 0.008)
    plate(`${gun}/spine light`, glow, gp([
      [242, 204], [300, 221], [398, 242], [381, 254], [310, 240], [249, 219],
    ]), gy(169) + 0.001, gy(162), 0.002)
    plate(`${gun}/mouth lid`, lid, gp([
      [130, 178], [197, 178], [197, 243], [130, 240],
    ]), gy(213), gy(191), 0.004)
    plate(`${gun}/mouth lip`, lid, gp([
      [130, 178], [197, 178], [197, 243], [130, 240],
    ]), gy(289), gy(265), 0.004)
    plate(`${gun}/mouth back`, core, gp([
      [192, 179], [230, 179], [230, 244], [192, 242],
    ]), gy(264), gy(214), 0)
    plate(`${gun}/mouth frame inboard`, core, gp([
      [150, 179], [191, 179], [191, 188], [150, 188],
    ]), gy(264), gy(214), 0)
    plate(`${gun}/mouth frame outboard`, core, gp([
      [150, 232], [191, 232], [191, 241], [150, 241],
    ]), gy(264), gy(214), 0)
    plate(`${gun}/mouth emitter`, glow, gp([
      [181, 188], [191, 188], [191, 232], [181, 232],
    ]), gy(252), gy(230), 0)

    const brackets: [string, XZ[], number[]][] = [
      ['emitter gun', [[343, 118], [352, 175], [450, 175], [480, 168], [480, 155], [470, 153]], [388, 432]],
      ['emitter', [[1122, 146], [1145, 168], [1225, 168], [1250, 158], [1250, 143]], [1166, 1210]],
    ]
    for (const [name, outline, dashes] of brackets) {
      plate(`${name} ${s}/body`, hullDark, sliver(outline, side), -0.137, -0.052, 0.008)
      const out = outline[1][1] * 0.0019
      for (const px of dashes) box(`${name} ${s}/dash`, glow, [tx(px) - 0.026, tx(px) + 0.026], [-0.103, -0.085], [side * (out - 0.004), side * (out + 0.005)])
    }

    const jet = `jet ${s}`
    const jz = (dz: number) => side * (0.176 + dz * 0.000795)
    const jp = (points: XZ[]): XZ[] => points.map(([px, py]) => [0.997 + (px - 87) * 0.000795, jz(py - 249)])
    const jx = (px: number) => 0.997 + (px - 87) * 0.000795
    const jy = (py: number) => -0.172 + (268 - py) * 0.000795
    plate(`${jet}/base`, core, jp([
      [398, 95], [668, 95], [745, 172], [745, 330], [668, 407], [398, 407], [322, 330], [322, 172],
    ]), jy(392), jy(270), 0.016)
    plate(`${jet}/body`, podBlue, jp([
      [510, 108], [700, 108], [772, 180], [772, 322], [700, 393], [510, 393], [441, 322], [441, 180],
    ]), jy(270) + 0.001, jy(145), 0.015)
    plate(`${jet}/cap`, steelTop, jp([
      [528, 130], [692, 130], [751, 188], [751, 311], [692, 370], [528, 370], [472, 311], [472, 188],
    ]), jy(145) + 0.001, jy(112), 0.008)
    plate(`${jet}/top light`, glow, jp([
      [572, 226], [698, 226], [711, 240], [711, 262], [698, 276], [572, 276], [558, 262], [558, 240],
    ]), jy(112) + 0.001, jy(99), 0.003)
    for (const dz of [-98, 98]) box(`${jet}/exhaust post`, silver, [jx(738), jx(765)], [jy(358), jy(178)], [jz(dz - 9), jz(dz + 9)])
    box(`${jet}/exhaust sill`, silver, [jx(739), jx(764)], [jy(357), jy(335)], [jz(-88), jz(88)])
    box(`${jet}/exhaust panel`, core, [jx(748), jx(778)], [jy(334), jy(201)], [jz(-88), jz(88)])
    for (const dz of [-60, 0, 60]) box(`${jet}/exhaust slot`, jetGlow, [jx(774), jx(783)], [jy(303), jy(232)], [jz(dz - 20), jz(dz + 20)])
    plate(`jet mount ${s}/plate`, silver, jp([
      [147, 91], [345, 91], [390, 96], [319, 168], [319, 328], [147, 328], [87, 268], [87, 150],
    ]), jy(300), jy(268) + 0.003, 0.005)
    plate(`jet mount ${s}/step`, lid, jp([
      [272, 178], [328, 178], [328, 325], [272, 325], [237, 290], [237, 213],
    ]), jy(327), jy(300) - 0.001, 0.004)
    for (const px of [137, 226]) part(`jet mount ${s}/bolt`, new T.CylinderGeometry(0.017, 0.017, 0.009, 6), silver,
      [jx(px), jy(300) - 0.0025, jz(4)])

    const fin = `float stabilizer ${s}`
    const fp = (points: XZ[]) => sliver(points, side)
    const outline: XZ[] = [
      [1033, 245], [1063, 269], [1105, 295], [1250, 327], [1350, 317], [1452, 252],
      [1395, 227], [1385, 220], [1250, 227], [1165, 222], [1075, 210],
    ]
    plate(`${fin}/lower hull`, core, fp(outline), -0.153, -0.083, 0.014)
    plate(`${fin}/armour`, podBlue, fp(outline), -0.082, -0.023, 0.013)
    plate(`${fin}/underside light`, glow, fp([
      [1090, 237], [1165, 249], [1250, 252], [1385, 248], [1390, 235], [1250, 229], [1165, 229],
    ]), -0.161, -0.154, 0)
    plate(`${fin}/inboard light`, glow, fp([
      [1090, 238], [1165, 245], [1240, 250], [1330, 248], [1385, 242], [1360, 234], [1250, 228], [1165, 230],
    ]), -0.022, -0.012, 0.002)
    plate(`${fin}/spine`, steelTop, fp([
      [1068, 251], [1130, 270], [1230, 281], [1300, 276], [1412, 248], [1380, 246], [1240, 252], [1150, 247],
    ]), -0.022, -0.007, 0.004)
    plate(`${fin}/outboard plate`, silver, fp([
      [1075, 259], [1110, 281], [1230, 310], [1290, 306], [1372, 263], [1300, 278], [1230, 284], [1130, 273],
    ]), -0.022, -0.012, 0.002)
    for (const x0 of [1212, 1247]) plate(`${fin}/status square`, white, fp([
      [x0, 298], [x0 + 19, 297], [x0 + 19, 284], [x0, 285],
    ]), -0.011, -0.004, 0)
  }
  return group
}

export default {
  title: 'Scarab',
  slug: 'scarab',
  rider: 1.722,
  lift: [-0.923, 0.772],
  outlet: -0.31,
  clearance: 0.42,
  jet: '#ff9bff',
  light: 0xc65cff,
  recessed: [] as string[],
  build,
}
