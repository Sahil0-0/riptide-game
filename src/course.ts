import * as T from 'three'

type Corner = [x: number, z: number, radius: number]
type Point = [number, number]

const corners: Corner[] = [
  [10, 340, 0],
  [10, 575, 110],
  [-190, 490, 60],
  [-320, 442, 100],
  [-905, 448, 83],
  [-880, 310, 70],
  [-950, 130, 70],
  [-870, -60, 70],
  [-900, -232, 90],
  [-450, -300, 80],
  [-330, -350, 60],
  [-150, -440, 78],
  [40, -430, 77],
  [120, -500, 85],
  [200, -440, 77],
  [436, -440, 85],
  [436, -900, 75],
  [600, -880, 70],
  [820, -935, 70],
  [1100, -900, 70],
  [1140, -650, 80],
  [1100, -420, 70],
  [1040, -100, 60],
  [1040, 300, 100],
  [900, 640, 100],
  [480, 670, 86],
  [497, 480, 90],
  [505, 430, 120],
  [514, 385, 120],
  [520, 250, 72],
  [190, 250, 65],
  [172, -45, 80],
  [10, -45, 80],
]

const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]]
const size = (a: Point) => Math.hypot(a[0], a[1])
const unit = (a: Point): Point => [a[0] / size(a), a[1] / size(a)]

function rounded(list: Corner[]) {
  const count = list.length
  return list.flatMap(([x, z, radius], i) => {
    const here: Point = [x, z]
    const before = list[(i - 1 + count) % count]
    const after = list[(i + 1) % count]
    const inbound = unit(sub(here, [before[0], before[1]]))
    const outbound = unit(sub([after[0], after[1]], here))
    const turn = Math.acos(Math.max(-1, Math.min(1, inbound[0] * outbound[0] + inbound[1] * outbound[1])))
    if (radius === 0 || turn < 0.02) return [here]
    const reach = Math.min(size(sub(here, [before[0], before[1]])), size(sub([after[0], after[1]], here))) * 0.49
    let tangent = radius * Math.tan(turn / 2)
    let fitted = radius
    if (tangent > reach) {
      tangent = reach
      fitted = tangent / Math.tan(turn / 2)
    }
    const start: Point = [x - inbound[0] * tangent, z - inbound[1] * tangent]
    const side = Math.sign(inbound[0] * outbound[1] - inbound[1] * outbound[0])
    const centre: Point = [start[0] - inbound[1] * side * fitted, start[1] + inbound[0] * side * fitted]
    const first = Math.atan2(start[1] - centre[1], start[0] - centre[0])
    const steps = Math.max(3, Math.ceil(turn / (Math.PI / 48)))
    const points: Point[] = []
    for (let k = 0; k <= steps; k++) {
      const angle = first + (side * turn * k) / steps
      points.push([centre[0] + fitted * Math.cos(angle), centre[1] + fitted * Math.sin(angle)])
    }
    return points
  })
}

function evenlySpaced(points: Point[]) {
  const loop = [...points, points[0]]
  const lengths = [0]
  for (let i = 1; i < loop.length; i++) lengths.push(lengths[i - 1] + size(sub(loop[i], loop[i - 1])))
  const length = lengths[lengths.length - 1]
  const count = Math.ceil(length / 18)
  let segment = 0
  return Array.from({ length: count }, (_, i) => {
    const distance = length * i / count
    while (lengths[segment + 1] <= distance) segment++
    const t = (distance - lengths[segment]) / (lengths[segment + 1] - lengths[segment])
    const a = loop[segment], b = loop[segment + 1]
    return new T.Vector3(T.MathUtils.lerp(a[0], b[0], t), .9, T.MathUtils.lerp(a[1], b[1], t))
  })
}

function eased(points: T.Vector3[], sigma: number) {
  const count = points.length, radius = Math.ceil(sigma * 3)
  return points.map((point, i) => {
    const out = new T.Vector3()
    let total = 0
    for (let k = -radius; k <= radius; k++) {
      const weight = Math.exp(-k * k / (2 * sigma * sigma))
      out.addScaledVector(points[(i + k + count) % count], weight)
      total += weight
    }
    return out.divideScalar(total).setY(point.y)
  })
}

const controls = eased(evenlySpaced(rounded(corners)), 4.0)

function splineSpan(t: number) {
  const count = controls.length
  const index = T.MathUtils.euclideanModulo(t * count, count)
  const i = Math.floor(index)
  return {
    u: index - i,
    a: controls[(i + count - 1) % count], b: controls[i],
    c: controls[(i + 1) % count], d: controls[(i + 2) % count],
  }
}

class CourseCurve extends T.Curve<T.Vector3> {
  constructor() {
    super()
    this.arcLengthDivisions = 4096
  }

  getPoint(t: number, target = new T.Vector3()) {
    const { u, a, b, c, d } = splineSpan(t)
    const u2 = u * u, u3 = u2 * u
    return target.copy(a).multiplyScalar((1 - u) ** 3)
      .addScaledVector(b, 4 - 6 * u2 + 3 * u3)
      .addScaledVector(c, 1 + 3 * u + 3 * u2 - 3 * u3)
      .addScaledVector(d, u3).multiplyScalar(1 / 6)
  }

  getTangent(t: number, target = new T.Vector3()) {
    const { u, a, b, c, d } = splineSpan(t)
    const u2 = u * u
    return target.copy(a).multiplyScalar(-3 * (1 - u) ** 2)
      .addScaledVector(b, -12 * u + 9 * u2)
      .addScaledVector(c, 3 + 6 * u - 9 * u2)
      .addScaledVector(d, 3 * u2).normalize()
  }
}

export const path = new CourseCurve()
