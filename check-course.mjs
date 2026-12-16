import * as T from 'three'
import assert from 'node:assert/strict'
import { buildReef } from './src/reef.ts'
import { path } from './src/course.ts'
import { rippleEnvelope, surfaceHeight, waves } from './src/swell.ts'
import { findRuns, planArrows } from './src/arrows.ts'
import { boundaryReach } from './src/boundary.ts'
import { buildTrack, lapLength, markedSections, riderInset, trackSampleCount, valleySections } from './src/track.ts'
import { buildShoreline } from './src/shoreline.ts'
const scene = new T.Scene()
const homes = buildReef(scene, undefined, true)
scene.updateMatrixWorld(true)
const solids = []
scene.traverse(mesh => { if (mesh.isMesh) solids.push(mesh) })
for (const solid of solids) solid.material.side = T.DoubleSide
const ray = new T.Raycaster()
for (const height of [0.9, 4]) {
  const points = path.getSpacedPoints(900)
  let count = 0
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1],
      to = points[i]
    from.y = to.y = height
    ray.set(from, to.clone().sub(from).normalize())
    ray.far = from.distanceTo(to)
    if (ray.intersectObjects(solids).length) {
      count++
      console.log('Intersection at', from.toArray().map(Math.round))
    }
  }
  console.log(height, count)
  if (count) process.exitCode = 1
}

const hulls = solids.find(mesh => mesh.isInstancedMesh && mesh.layers.isEnabled(1))
const matrix = new T.Matrix4()
const point = new T.Vector3()
const ranges = homes.sites.map(() => new T.Box3())
assert.equal(hulls.count, 18)
for (let frame = 0; frame < 120 * 30; frame++) {
  const time = frame / 30
  homes.update(time)
  homes.sites.forEach((site, i) => {
    hulls.getMatrixAt(i, matrix)
    ranges[i].expandByPoint(point.setFromMatrixPosition(matrix))
    for (const x of [-15, 0, 15]) {
      for (const z of [-11.4, 0, 11.4]) {
        point.set(x, 0, z).applyMatrix4(matrix)
        const level = (surfaceHeight(point.x, point.z, time) - point.y) / homes.scale
        assert(level > -2.7 && level < 3.93, `Home ${i} lost water contact or flooded at ${time}s`)
      }
      point.set(x, 4.15, 12.19).applyMatrix4(matrix)
      assert(point.z < site.z + 8.17, `Home ${i} hit the dock at ${time}s`)
    }
  })
}
for (const range of ranges) assert(range.max.y - range.min.y > 0.1, 'A floating home stayed stationary')

const runs = findRuns(path)
assert.equal(runs.length, 11)
assert.deepEqual([1, 2, 3].map(tier => runs.filter(run => run.tier === tier).length), [5, 5, 1])
const plan = planArrows(path.getLength(), runs)
assert(plan.length > 150 && plan.length < 400, `Unexpected arrow count ${plan.length}`)
assert(plan.every(arrow => arrow.s >= 0 && arrow.s < path.getLength()))
console.log('runs', runs.length, 'arrows', plan.length)

const { terrain } = buildReef(new T.Scene())
const { frame: trackFrame, moveRider } = buildTrack(terrain)
const shore = buildShoreline(terrain)
let minWidth = Infinity, maxWidth = 0, minTurnRadius = Infinity, fullWidthSamples = 0
for (let i = 0; i < trackSampleCount * 2; i++) {
  const distance = lapLength * i / (trackSampleCount * 2)
  const before = path.getTangentAt(T.MathUtils.euclideanModulo(distance - 2, lapLength) / lapLength)
  const after = path.getTangentAt(T.MathUtils.euclideanModulo(distance + 2, lapLength) / lapLength)
  minTurnRadius = Math.min(minTurnRadius, 4 / before.angleTo(after))
  const section = trackFrame(distance)
  const { leftWidth, rightWidth } = section
  const width = leftWidth + rightWidth
  minWidth = Math.min(minWidth, width)
  maxWidth = Math.max(maxWidth, width)
  if (width >= 79.9) fullWidthSamples++
  const visible = markedSections.some(([start, end]) => [distance, distance + lapLength].some(s => s >= start - 3 && s <= end + 3))
  const shoulder = visible ? boundaryReach : 0
  const { left, right } = shore(section, Math.max(leftWidth, rightWidth) + shoulder + 1)
  assert(left > leftWidth + shoulder && right > rightWidth + shoulder,
    `The corridor or floats meet scenery at ${distance.toFixed(1)} m`)
}
assert(minWidth >= 8 * 5)
assert(minTurnRadius >= 50, `The route tightens to a ${minTurnRadius.toFixed(1)} m radius`)
assert.equal(maxWidth, 80)
assert(fullWidthSamples > trackSampleCount, 'Most of the lap should have the full width')
for (const [start, end] of valleySections) {
  assert(!markedSections.some(([a, b]) => (a < end && b > start) || (a < end + lapLength && b > start + lapLength)))
}
assert(waves.reduce((sum, w) => sum + w.z, 0) < .3, 'The calm swell exceeds its heave envelope')
const vein = rippleEnvelope(5, 1, .08, .55)
assert(vein.w / Math.hypot(vein.x, vein.y) < .4, 'The vein pattern drifts too quickly')

for (let distance = 0; distance < lapLength; distance += 17) {
  const { rightX, rightZ, leftWidth, rightWidth } = trackFrame(distance)
  for (const side of [-1, 1]) {
    const rider = { distance, offset: 0 }
    moveRider(rider, side * rightX * 80, side * rightZ * 80)
    assert(Math.abs(rider.offset - side * ((side < 0 ? leftWidth : rightWidth) - riderInset)) < 1e-7)
    moveRider(rider, 22 * (rightZ + rightX * side), 22 * (-rightX + rightZ * side))
    assert(T.MathUtils.euclideanModulo(rider.distance - distance, lapLength) > 1)
    const next = trackFrame(rider.distance)
    assert(rider.offset >= -next.leftWidth + riderInset && rider.offset <= next.rightWidth - riderInset)
  }
}
const seamRider = { distance: lapLength - 1, offset: 0 }
const { rightX, rightZ } = trackFrame(seamRider.distance)
moveRider(seamRider, 4 * rightZ, -4 * rightX)
assert(seamRider.distance > 2.5 && seamRider.distance < 3.5)
console.log('corridor', `${minWidth.toFixed(1)}–${maxWidth} m`, 'with clear shoulders and both rider limits checked')
console.log('minimum centreline turn radius', `${minTurnRadius.toFixed(1)} m`)
