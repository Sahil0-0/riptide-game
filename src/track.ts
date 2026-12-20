import { MathUtils, type BufferGeometry } from 'three'
import { path } from './course.ts'
import { buildShoreline } from './shoreline.ts'

export const lapLength = path.getLength()
export const riderInset = 0.9
export const trackSampleCount = Math.ceil(lapLength / 1.5)
const spacing = lapLength / trackSampleCount
const spine = path.getSpacedPoints(trackSampleCount).slice(0, -1)
const valleyMouths = [
  [[-334, 442], [-650, 445]],
  [[504, 434], [520, 300]],
  [[367, 247], [267, 248]],
  [[186, 186], [177, 38]],
] as const

function stationNear([x, z]: readonly [number, number]) {
  let closest = Infinity, station = 0
  spine.forEach((point, i) => {
    const gap = (point.x - x) ** 2 + (point.z - z) ** 2
    if (gap < closest) {
      closest = gap
      station = i * spacing
    }
  })
  return station
}

export const valleySections = valleyMouths.map(([start, end]) => [stationNear(start), stationNear(end)] as const)
export const markedSections = valleySections.map(([, end], i) => [
  end + 3,
  i === valleySections.length - 1 ? valleySections[0][0] + lapLength - 3 : valleySections[i + 1][0] - 3,
] as const)
const openHalfWidth = 40
const floatingShoulder = 5.3
const valleyShoulder = 2.4

type RiderPosition = { distance: number; offset: number }
type Limits = { leftWidth: number; rightWidth: number }

function smoothWidths(limits: Limits[], radius: number) {
  const offsets = Array.from({ length: 2 * radius + 1 }, (_, i) => i - radius)
  const inset = limits.map((_, i) => {
    const neighbors = offsets.map(offset => limits[MathUtils.euclideanModulo(i + offset, trackSampleCount)])
    return {
      leftWidth: Math.min(...neighbors.map(limit => limit.leftWidth)),
      rightWidth: Math.min(...neighbors.map(limit => limit.rightWidth)),
    }
  })
  const totalWeight = (radius + 1) ** 2
  return limits.map((_, i) => {
    let leftWidth = 0, rightWidth = 0
    for (const offset of offsets) {
      const neighbor = inset[MathUtils.euclideanModulo(i + offset, trackSampleCount)]
      const weight = radius + 1 - Math.abs(offset)
      leftWidth += neighbor.leftWidth * weight
      rightWidth += neighbor.rightWidth * weight
    }
    return { leftWidth: leftWidth / totalWeight, rightWidth: rightWidth / totalWeight }
  })
}

export function buildTrack(terrain: BufferGeometry) {
  const clearance = buildShoreline(terrain)
  const frames = spine.map((point, i) => {
    const tangent = path.getTangentAt(i / trackSampleCount)
    return { x: point.x, z: point.z, rightX: -tangent.z, rightZ: tangent.x }
  })
  const shoreBlend = frames.map((_, i) => {
    const distance = i * spacing
    const channel = valleySections.find(([start, end]) => distance >= start && distance <= end)
    return channel ? MathUtils.smoothstep(Math.min(distance - channel[0], channel[1] - distance), 4, 32) : 0
  })
  const limits = frames.map((frame, i) => {
    const shoulder = MathUtils.lerp(floatingShoulder, valleyShoulder, shoreBlend[i])
    const { left, right } = clearance(frame, openHalfWidth + floatingShoulder + 1)
    const before = frames[(i + trackSampleCount - 1) % trackSampleCount]
    const after = frames[(i + 1) % trackSampleCount]
    const turn = ((after.rightX - before.rightX) * frame.rightZ - (after.rightZ - before.rightZ) * frame.rightX) / (2 * spacing)
    return {
      leftWidth: Math.min(openHalfWidth, left - shoulder, .84 / Math.max(1e-5, turn)),
      rightWidth: Math.min(openHalfWidth, right - shoulder, .84 / Math.max(1e-5, -turn)),
    }
  })

  for (const direction of [-1, 1]) {
    for (let i = 0; i < 2 * trackSampleCount; i++) {
      const index = MathUtils.euclideanModulo(i * direction, trackSampleCount)
      const limit = limits[index]
      const previous = limits[MathUtils.euclideanModulo(index - direction, trackSampleCount)]
      const edgeSlope = spacing * MathUtils.lerp(.17, .26, shoreBlend[index])
      limit.leftWidth = Math.min(limit.leftWidth, previous.leftWidth + edgeSlope)
      limit.rightWidth = Math.min(limit.rightWidth, previous.rightWidth + edgeSlope)
    }
  }

  const openWidths = smoothWidths(limits, 12)
  const channelWidths = smoothWidths(limits, 5)
  const smoothLimits = openWidths.map((width, i) => ({
    leftWidth: MathUtils.lerp(width.leftWidth, channelWidths[i].leftWidth, shoreBlend[i]),
    rightWidth: MathUtils.lerp(width.rightWidth, channelWidths[i].rightWidth, shoreBlend[i]),
  }))

  function frame(distance: number) {
    const index = MathUtils.euclideanModulo(distance, lapLength) / spacing
    const i = Math.floor(index)
    const current = i % trackSampleCount, next = (i + 1) % trackSampleCount
    const a = frames[current], b = frames[next]
    const t = index - i
    const rightX = MathUtils.lerp(a.rightX, b.rightX, t)
    const rightZ = MathUtils.lerp(a.rightZ, b.rightZ, t)
    const normalLength = Math.hypot(rightX, rightZ)
    return {
      x: MathUtils.lerp(a.x, b.x, t),
      z: MathUtils.lerp(a.z, b.z, t),
      rightX: rightX / normalLength,
      rightZ: rightZ / normalLength,
      leftWidth: MathUtils.lerp(smoothLimits[current].leftWidth, smoothLimits[next].leftWidth, t),
      rightWidth: MathUtils.lerp(smoothLimits[current].rightWidth, smoothLimits[next].rightWidth, t),
    }
  }

  function moveRider(rider: RiderPosition, dx: number, dz: number) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / spacing))
    for (let i = 0; i < steps; i++) {
      const here = frame(rider.distance)
      const before = frame(rider.distance - spacing)
      const after = frame(rider.distance + spacing)
      const offset = rider.offset
      const across = dx * here.rightX + dz * here.rightZ
      const along = dx * here.rightZ - dz * here.rightX
      const tangentX = after.x - before.x + offset * (after.rightX - before.rightX)
      const tangentZ = after.z - before.z + offset * (after.rightZ - before.rightZ)
      const metresPerStep = Math.max(0.15, (tangentX * here.rightZ - tangentZ * here.rightX) / (2 * spacing))
      rider.distance = MathUtils.euclideanModulo(rider.distance + along / (steps * metresPerStep), lapLength)
      const next = frame(rider.distance)
      rider.offset = MathUtils.clamp(offset + across / steps, -next.leftWidth + riderInset, next.rightWidth - riderInset)
    }
  }

  return { frame, moveRider }
}

export type Track = ReturnType<typeof buildTrack>
