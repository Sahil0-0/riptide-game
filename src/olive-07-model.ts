import type * as Three from 'three'

type Point = [number, number, number]
type Finish = { flat?: boolean; glow?: number; ps?: number; brushed?: boolean; steady?: boolean }
type Material = (color: string, finish?: Finish) => Three.Material
type Mark = (group: Three.Group, at: Point) => void

export const liftDucts = [-0.91, 0.94]
export const outletHeight = -0.356
export const hoverClearance = 0.42
const tractionGrooveHeight = 0.006
const tractionGrooveY = 0.088
export const footPadCenters = liftDucts.map((x) => x * 0.79)
export const footPadTop = tractionGrooveY + tractionGrooveHeight / 2

const stations = [
  [-1.55, 0.047, 0.235], [-1.51, 0.158, 0.201], [-1.42, 0.264, 0.137],
  [-1.28, 0.34, 0.065], [-1.12, 0.366, 0.021], [-0.9, 0.365, 0],
  [-0.62, 0.324, 0], [-0.29, 0.297, 0], [0.25, 0.301, 0],
  [0.59, 0.333, 0], [0.9, 0.361, 0], [1.08, 0.368, 0.022],
  [1.24, 0.354, 0.074], [1.4, 0.3, 0.147], [1.51, 0.213, 0.223],
  [1.55, 0.129, 0.25],
]

export function buildOlive07(T: typeof Three, makeMaterial: Material, mark: Mark, armed = false) {
  const group = new T.Group()
  group.name = 'Olive-07'
  const ink = makeMaterial('#201832')
  const olive = makeMaterial('#93994e', { ps: 0.92, brushed: true })
  const rim = makeMaterial('#d1d07a')
  const grip = makeMaterial('#363348', { ps: 1.1 })
  const gripTread = makeMaterial('#5a5470')
  const alloy = makeMaterial('#8795a6', { flat: true })
  const darkAlloy = makeMaterial('#4e536d', { flat: true })
  const lightAlloy = makeMaterial('#d0d5d4', { flat: true })
  const accent = makeMaterial('#ffb653')
  const blue = makeMaterial('#3fe4ff', { glow: 0.74 })
  const whiteBlue = makeMaterial('#b5faff', { glow: 0.94 })

  let suffix = ''
  function part(name: string, geometry: Three.BufferGeometry, material: Three.Material, at: Point = [0, 0, 0]) {
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name + suffix
    mesh.position.set(...at)
    group.add(mesh)
    return mesh
  }

  function deckBand(name: string, material: Three.Material, low: number, high: number, width: number) {
    const positions: number[] = []
    const uv: number[] = []
    const indices: number[] = []
    for (const [x, w, rise] of stations) {
      const bevel = Math.min((high - low) * 0.36, 0.014)
      const edge = w * width
      const round = edge * 0.91
      for (const [y, z] of [
        [high, -round], [high, round], [high - bevel, edge], [low + bevel, edge],
        [low, round], [low, -round], [low + bevel, -edge], [high - bevel, -edge],
      ]) {
        positions.push(x, y + rise, z)
        uv.push((x + 1.55) / 3.1, (z + 0.37) / 0.74)
      }
    }
    const end = (stations.length - 1) * 8
    for (let ring = 0; ring < end; ring += 8) {
      for (let edge = 0; edge < 8; edge++) {
        const a = ring + edge
        const b = ring + (edge + 1) % 8
        indices.push(a, b, b + 8, a, b + 8, a + 8)
      }
    }
    for (let edge = 1; edge < 7; edge++) {
      indices.push(0, edge + 1, edge, end, end + edge, end + edge + 1)
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    part(name, geometry, material)
  }

  function plate(
    name: string, material: Three.Material, length: number, width: number,
    thickness: number, corner: number, at: Point,
  ) {
    const x = length / 2
    const z = width / 2
    const points = [
      [-x + corner, -z], [x - corner, -z], [x, -z + corner], [x, z - corner],
      [x - corner, z], [-x + corner, z], [-x, z - corner], [-x, -z + corner],
    ].map(([u, v]) => new T.Vector2(u, -v))
    const bevel = Math.min(thickness * 0.24, corner * 0.2)
    const geometry = new T.ExtrudeGeometry(new T.Shape(points), {
      depth: thickness - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, steps: 1,
    })
    geometry.rotateX(-Math.PI / 2).translate(0, -thickness / 2 + bevel, 0)
    return part(name, geometry, material, at)
  }

  function profile(
    name: string, material: Three.Material, length: number, side: number, points: [number, number][], at: Point,
  ) {
    const bevel = 0.005
    const shape = new T.Shape(points.map(([z, y]) => new T.Vector2(z * side, y)))
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: length - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, steps: 1,
    })
    geometry.translate(0, 0, bevel - length / 2).rotateY(-Math.PI / 2)
    return part(name, geometry, material, at)
  }

  function bar(name: string, material: Three.Material, size: Point, at: Point) {
    return part(name, new T.BoxGeometry(...size), material, at)
  }

  function cylinder(name: string, material: Three.Material, radius: number, height: number, at: Point, sides = 24) {
    return part(name, new T.CylinderGeometry(radius, radius, height, sides), material, at)
  }

  function addLoadout() {
    const graphite = makeMaterial('#4b435a', { flat: true })
    const alloyShade = makeMaterial('#727990', { flat: true })
    const bronze = makeMaterial('#cb7943', { flat: true })
    const exhaust = makeMaterial('#ffd080', { glow: 0.62, steady: true })

    function axial(name: string, material: Three.Material, back: number, front: number, length: number, at: Point) {
      const mesh = part(name, new T.CylinderGeometry(front, back, length, 12), material, at)
      mesh.rotation.z = -Math.PI / 2
      return mesh
    }

    for (const side of [-1, 1]) {
      suffix = side < 0 ? ' L' : ' R'
      const gunZ = side * 0.482
      const wall = (x: number) => 0.3175 - 0.103 * (x + 0.54)
      profile('Gun rail mount', darkAlloy, 0.4, side, [
        [0.003, -0.07], [0.03, -0.07], [0.045, -0.058], [0.092, -0.058],
        [0.092, -0.032], [0.022, -0.032], [0.022, 0], [0.003, 0],
      ], [-0.54, 0, side * wall(-0.54)]).rotation.y = side * 0.103
      for (const x of [-0.67, -0.405]) {
        const f = wall(x)
        profile('Gun strut', alloy, 0.055, side, [
          [f + 0.032, -0.026], [f + 0.088, -0.026], [f + 0.088, -0.016], [f + 0.078, -0.004],
          [0.462, 0.047], [0.482, 0.054], [0.482, 0.064], [0.408, 0.064],
          [0.408, 0.054], [0.42, 0.044], [f + 0.042, -0.004], [f + 0.032, -0.016],
        ], [x, 0, 0])
      }
      plate('Gun lower housing', ink, 0.46, 0.185, 0.15, 0.022, [-0.55, 0.142, gunZ])
      plate('Gun upper shroud', graphite, 0.39, 0.165, 0.04, 0.04, [-0.574, 0.233, gunZ])
      plate('Gun side panel', alloyShade, 0.28, 0.02, 0.09, 0.008, [-0.555, 0.146, gunZ + side * 0.108])
      plate('Gun top inlay', olive, 0.21, 0.108, 0.02, 0.028, [-0.557, 0.259, gunZ])
      axial('Gun barrel flange', graphite, 0.066, 0.066, 0.026, [-0.794, 0.142, gunZ])
      axial('Short gun barrel shroud', alloy, 0.054, 0.056, 0.22, [-0.849, 0.142, gunZ])
      axial('Gun muzzle collar', graphite, 0.06, 0.063, 0.081, [-0.967, 0.142, gunZ])
      axial('Gun muzzle dark face', ink, 0.043, 0.042, 0.008, [-1.012, 0.142, gunZ])
      bar('Gun latch', accent, [0.063, 0.031, 0.012], [-0.466, 0.16, gunZ + side * 0.124])

      const jetZ = side * 0.505
      const jetY = 0.045
      bar('Thruster flange', alloy, [0.19, 0.062, 0.014], [1.17, 0.045, side * 0.364])
        .rotation.set(0, side * 0.087, 0.3)
      for (const d of [-0.072, 0.072]) {
        cylinder('Thruster flange bolt', lightAlloy, 0.012, 0.012, [1.17 + d, 0.045 + d * 0.31, side * (0.375 - d * 0.087)], 6)
          .rotation.x = Math.PI / 2
      }
      plate('Thruster pylon', darkAlloy, 0.13, 0.038, 0.05, 0.015, [1.17, jetY, side * 0.384])
      axial('Thruster clamp', darkAlloy, 0.108, 0.108, 0.075, [1.17, jetY, jetZ])
      axial('Tail thruster intake', ink, 0.089, 0.102, 0.095, [1.074, jetY, jetZ])
      axial('Tail thruster body', alloy, 0.089, 0.1, 0.325, [1.254, jetY, jetZ])
      axial('Tail thruster retaining band', olive, 0.103, 0.106, 0.087, [1.289, jetY, jetZ])
      axial('Tail thruster exhaust collar', bronze, 0.103, 0.076, 0.155, [1.467, jetY, jetZ])
      axial('Tail thruster nozzle rim', ink, 0.077, 0.077, 0.026, [1.552, jetY, jetZ])
      axial('Tail thruster exhaust recess', graphite, 0.057, 0.057, 0.008, [1.565, jetY, jetZ])
      part('Warm tail nozzle ring', new T.TorusGeometry(0.048, 0.009, 6, 20),
        exhaust, [1.573, jetY, jetZ]).rotation.y = Math.PI / 2
    }
    suffix = ''
  }

  deckBand('Deck bottom bumper', ink, -0.092, -0.034, 0.97)
  deckBand('Laminated deck edge', rim, -0.034, -0.008, 1)
  deckBand('Olive deck shell', olive, -0.008, 0.053, 0.974)

  for (const x of footPadCenters) {
    plate('Foot pad seat', ink, 0.56, 0.49, 0.021, 0.082, [x, 0.067, 0])
    plate('Traction rubber', grip, 0.51, 0.444, 0.017, 0.065, [x, 0.079, 0])
    for (const side of [-1, 1]) {
      for (const d of [-0.123, -0.038, 0.047, 0.132]) {
        bar('Traction groove', gripTread, [0.017, tractionGrooveHeight, 0.145], [x + d, tractionGrooveY, side * 0.095])
          .rotation.y = side * -0.36
      }
      for (const d of [-0.17, 0.15]) {
        cylinder('Pad fastener', darkAlloy, 0.023, 0.016, [x + d, 0.059, side * 0.265], 8)
        cylinder('Bolt head', lightAlloy, 0.013, 0.01, [x + d, 0.07, side * 0.265], 6)
      }
    }
  }

  plate('Battery skid frame', ink, 1.45, 0.47, 0.177, 0.135, [0, -0.135, 0])
  plate('Sealed battery and controller', darkAlloy, 1.34, 0.425, 0.171, 0.12, [0, -0.171, 0])
  plate('Battery hatch', alloy, 0.82, 0.35, 0.045, 0.09, [0, -0.255, 0])
  plate('Power-up socket bezel', ink, 0.42, 0.25, 0.066, 0.055, [0, -0.277, 0])
  plate('Recessed power-up socket', darkAlloy, 0.32, 0.176, 0.015, 0.043, [0, -0.314, 0])
  for (const side of [-1, 1]) {
    bar('Power-up contact', accent, [0.095, 0.008, 0.018], [0, -0.324, side * 0.056])
    for (const x of [-0.46, -0.31, 0.31, 0.46]) {
      bar('Cooling fin', darkAlloy, [0.018, 0.058, 0.014], [x, -0.135, side * 0.265])
        .rotation.z = -0.28
    }
  }

  for (const x of liftDucts) {
    const tail = Math.sign(x)
    plate('Upper duct mount', darkAlloy, 0.61, 0.55, 0.14, 0.11, [x, -0.119, 0])
    plate('Duct carrier', alloy, 0.72, 0.635, 0.108, 0.128, [x, -0.188, 0])
    plate('Duct shroud', ink, 0.69, 0.632, 0.13, 0.13, [x, -0.249, 0])
    plate('Outlet shield', darkAlloy, 0.625, 0.6, 0.045, 0.126, [x, -0.315, 0])
    part('Outlet ink ring', new T.TorusGeometry(0.244, 0.022, 6, 36), ink, [x, -0.326, 0])
      .rotation.x = Math.PI / 2
    part('Blue lift outlet', new T.TorusGeometry(0.209, 0.014, 8, 40), blue, [x, -0.326, 0])
      .rotation.x = Math.PI / 2
    cylinder('Duct throat', ink, 0.186, 0.015, [x, -0.334, 0])
    cylinder('Outlet hub', darkAlloy, 0.078, 0.017, [x, -0.341, 0], 8)
    cylinder('Status light', whiteBlue, 0.043, 0.008, [x, -0.352, 0], 12)
    for (const d of [-0.105, 0.105]) {
      bar('Exit vane', alloy, [0.026, 0.01, 0.266], [x + d, -0.345, 0])
    }
    for (const side of [-1, 1]) {
      const z = side * 0.322
      plate('Side intake surround', darkAlloy, 0.382, 0.052, 0.103, 0.022, [x, -0.207, z])
      bar('Side intake recess', ink, [0.276, 0.061, 0.029], [x, -0.206, z + side * 0.026])
      bar('Side intake light', blue, [0.205, 0.023, 0.009], [x, -0.207, z + side * 0.043])
      for (const d of [-0.081, 0, 0.081]) {
        bar('Intake rib', lightAlloy, [0.017, 0.049, 0.013], [x + d, -0.205, z + side * 0.047])
          .rotation.z = tail * 0.26
      }
      const fastener = cylinder('Carrier bolt', accent, 0.024, 0.026, [x + tail * 0.242, -0.195, z + side * 0.016], 6)
      fastener.rotation.x = Math.PI / 2
    }
  }

  for (const side of [-1, 1]) {
    const cheek = plate('Tail bumper', darkAlloy, 0.17, 0.076, 0.04, 0.026, [1.316, 0.178, side * 0.224])
    cheek.rotation.set(0, side * 0.32, 0.428)
    const marker = bar('Tail marker', accent, [0.105, 0.012, 0.027], [1.306, 0.2, side * 0.224])
    marker.rotation.copy(cheek.rotation)
    const toe = plate('Nose wear plate', alloy, 0.14, 0.064, 0.036, 0.022, [-1.35, 0.171, side * 0.218])
    toe.rotation.set(0, side * -0.45, -0.48)
  }
  if (armed) addLoadout()
  mark(group, [0.005, 0.056, 0])
  return group
}
