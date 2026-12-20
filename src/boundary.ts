import * as T from 'three'
import { buoyReach, createBuoyLine, type Spot } from './buoy.ts'
import { buildShoreline } from './shoreline.ts'
import { markedSections, type Track } from './track.ts'

const floatOffset = 1.83
export const boundaryReach = floatOffset + buoyReach
const closest = 22
const widest = 70
const ropeCut = 1.3
const leadIn = 30
const leadOut = 12
const rockGap = 35
const shortestRock = 24
const shortestLine = 45

type Shore = ReturnType<typeof buildShoreline>

export function openWater(track: Track, shore: Shore, side: number, start: number, end: number) {
  const spans: [number, number][] = []
  for (let s = start; s <= end; s += 3) {
    const frame = track.frame(s)
    const width = side < 0 ? frame.leftWidth : frame.rightWidth
    const offset = side * (width + floatOffset)
    const x = frame.x + frame.rightX * offset, z = frame.z + frame.rightZ * offset
    const outward = Math.atan2(side * frame.rightZ, side * frame.rightX)
    let rocks = false
    for (let turn = -6; turn <= 6 && !rocks; turn++) {
      const angle = outward + turn * Math.PI / 12
      rocks = shore({ x, z, rightX: Math.cos(angle), rightZ: Math.sin(angle) }, rockGap).right < rockGap
    }
    if (rocks) continue
    const last = spans[spans.length - 1]
    if (last && s - last[1] < shortestRock) last[1] = s
    else spans.push([s, s])
  }
  return spans.filter(([a, b]) => b - a >= shortestLine)
}

function placeAlong(points: T.Vector3[], arc: number[]) {
  const last = points.length - 1
  const bend = points.map((_, i) => {
    const a = Math.max(0, i - 6), b = Math.min(last, i + 6)
    const mid = (a + b) >> 1
    if (mid === a) return 0
    const u = points[mid].clone().sub(points[a]), v = points[b].clone().sub(points[mid])
    return u.angleTo(v) / ((arc[b] - arc[a]) / 2)
  })
  const load = [0]
  for (let i = 1; i <= last; i++) {
    let k = 1e-6
    for (let j = 0; j <= last; j++)
      if (arc[j] >= arc[i] - leadOut && arc[j] <= arc[i] + leadIn) k = Math.max(k, bend[j])
    const gap = T.MathUtils.clamp(Math.sqrt((8 * ropeCut) / k), closest, widest)
    load.push(load[i - 1] + (arc[i] - arc[i - 1]) / gap)
  }
  const count = Math.max(2, Math.ceil(load[last]) + 1)
  let edge = 0
  return Array.from({ length: count }, (_, j) => {
    const target = load[last] * j / (count - 1)
    while (edge < last - 1 && load[edge + 1] < target) edge++
    return { edge, t: (target - load[edge]) / (load[edge + 1] - load[edge]) }
  })
}

export function buildBoundary(track: Track, terrain: T.BufferGeometry, renderer: T.WebGLRenderer, scene: T.Scene) {
  const runs: Spot[][] = []
  const shore = buildShoreline(terrain)
  const lines = [-1, 1].flatMap((side) =>
    markedSections.flatMap(([a, b]) => openWater(track, shore, side, a, b).map((span) => [side, span] as const)),
  )
  for (const [side, [start, end]] of lines) {
    function edgeAt(distance: number) {
      const frame = track.frame(distance)
      const width = side < 0 ? frame.leftWidth : frame.rightWidth
      const offset = side * (width + floatOffset)
      return new T.Vector3(frame.x + frame.rightX * offset, 0, frame.z + frame.rightZ * offset)
    }

    {
      const steps = Math.ceil((end - start) / 1.5)
      const points = Array.from({ length: steps + 1 }, (_, j) => edgeAt(T.MathUtils.lerp(start, end, j / steps)))
      const arc = [0]
      for (let j = 1; j < points.length; j++) arc.push(arc[j - 1] + points[j].distanceTo(points[j - 1]))
      runs.push(placeAlong(points, arc).map(({ edge, t }) => {
        const center = points[edge].clone().lerp(points[edge + 1], t)
        const before = points[Math.max(0, edge - 1)]
        const after = points[Math.min(steps, edge + 2)]
        const flip = side > 0
        const yaw = Math.atan2(after.x - before.x, after.z - before.z) + (flip ? Math.PI : 0)
        return { x: center.x, z: center.z, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), flip }
      }))
    }
  }
  return createBuoyLine(renderer, scene, runs)
}
