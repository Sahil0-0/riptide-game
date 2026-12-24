import * as T from 'three'
import { leanPoses } from './bandit-lean-poses'

type Key = keyof typeof leanPoses
type Spring = { x: number; v: number }

const sides: Key[] = ['A', 'D']
const springs = { head: [11, 1], torso: [8.5, 1], legs: [8, 0.82], shoulder: [7.5, 1], upper: [7, 0.92], fore: [6.2, 0.82], hand: [5.6, 0.78] }
type Group = keyof typeof springs
const drift = { omega: 7, zeta: 0.62, yaw: 45 }
const boostTime = 0.9
const groupOf = (name: string): Group =>
  /Neck|Head/.test(name) ? 'head' : /Spine|Hips/.test(name) ? 'torso' : /Shoulder/.test(name) ? 'shoulder'
    : /ForeArm/.test(name) ? 'fore' : /Hand/.test(name) ? 'hand' : 'upper'

const wp = (o: T.Object3D) => o.getWorldPosition(new T.Vector3())
const wq = (o: T.Object3D) => o.getWorldQuaternion(new T.Quaternion())

function setWorld(bone: T.Object3D, world: T.Quaternion) {
  bone.quaternion.copy(wq(bone.parent!).invert().multiply(world))
  bone.updateWorldMatrix(false, true)
}

function aim(bone: T.Object3D, child: T.Object3D, to: T.Vector3) {
  const turn = new T.Quaternion().setFromUnitVectors(wp(child).sub(wp(bone)).normalize(), to.clone().normalize())
  setWorld(bone, turn.multiply(wq(bone)))
}

function log(q: T.Quaternion) {
  const sign = q.w < 0 ? -1 : 1
  const w = Math.min(1, q.w * sign)
  const s = Math.sqrt(1 - w * w)
  const v = new T.Vector3(q.x, q.y, q.z).multiplyScalar(sign)
  return s < 1e-6 ? v.multiplyScalar(2) : v.multiplyScalar((2 * Math.acos(w)) / s)
}

function exp(v: T.Vector3) {
  const angle = v.length()
  return angle < 1e-8 ? new T.Quaternion() : new T.Quaternion().setFromAxisAngle(v.clone().divideScalar(angle), angle)
}

export type Motion = { roll: number; yaw: number; drift: number; surge: number; boost: number }

export function createBanditLean(root: T.Object3D, frame: T.Object3D, poses: typeof leanPoses = leanPoses) {
  const bones: Record<string, T.Bone> = {}
  root.traverse((o) => {
    if ((o as T.Bone).isBone) bones[o.name.replace(/^mixamorig:?/, '')] = o as T.Bone
  })
  const names = Object.keys(poses.A.bones) as (keyof typeof poses.A.bones)[]
  const goals = Object.fromEntries(sides.map((key) => [key, Object.fromEntries(names.map((name) => [name, new T.Quaternion().fromArray(poses[key].bones[name])]))])) as Record<Key, Record<string, T.Quaternion>>
  const touched = [...names, 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot']
  const saved = touched.map((name) => ({ bone: bones[name], position: bones[name].position.clone(), quaternion: bones[name].quaternion.clone() }))
  const weights = Object.fromEntries((Object.keys(springs) as Group[]).map((group) => [group, { A: { x: 0, v: 0 }, D: { x: 0, v: 0 } }])) as Record<Group, Record<Key, Spring>>
  let posed = false, shift = false, charge = 0, power = 0, since = boostTime
  const swing: Spring = { x: 0, v: 0 }

  const held = new Set<Key>()
  const keyOf = (e: KeyboardEvent) => (e.code === 'KeyA' ? 'A' : e.code === 'KeyD' ? 'D' : undefined)
  window.addEventListener('keydown', (e) => {
    shift = e.shiftKey
    const key = keyOf(e)
    if (key && !e.ctrlKey && !e.metaKey && !e.altKey && document.body.dataset.mode === '6') held.add(key)
  })
  window.addEventListener('keyup', (e) => {
    shift = e.shiftKey
    const key = keyOf(e)
    if (key) held.delete(key)
  })
  window.addEventListener('blur', () => {
    held.clear()
    shift = false
  })

  function slide(dt: number) {
    const want = shift && held.size === 1 ? (held.has('A') ? 1 : -1) : 0
    const steps = Math.ceil(dt * 120)
    for (let i = 0; i < steps; i++) {
      swing.v += (drift.omega ** 2 * (want - swing.x) - 2 * drift.zeta * drift.omega * swing.v) * (dt / steps)
      swing.x += swing.v * (dt / steps)
    }
    if (want) charge += dt
    else if (charge > 0) {
      if (charge > 0.5) {
        power = Math.min(1, charge / 1.5)
        since = 0
      }
      charge = 0
    }
    since = Math.min(boostTime, since + dt)
    return {
      yaw: T.MathUtils.degToRad(drift.yaw * swing.x),
      drift: swing.x,
      surge: power * 0.45 * Math.sin(Math.PI * since / boostTime),
      boost: power * (1 - since / boostTime),
    }
  }

  function integrate(dt: number) {
    const steps = Math.ceil(dt * 120)
    let moving = 0
    for (let i = 0; i < steps; i++) {
      for (const group of Object.keys(springs) as Group[]) {
        const [omega, zeta] = springs[group]
        for (const key of sides) {
          const spring = weights[group][key]
          const target = held.size === 1 && held.has(key) ? 1 : 0
          spring.v += (omega * omega * (target - spring.x) - 2 * zeta * omega * spring.v) * (dt / steps)
          spring.x += spring.v * (dt / steps)
        }
      }
    }
    for (const group of Object.values(weights)) for (const key of sides) moving = Math.max(moving, Math.abs(group[key].x), Math.abs(group[key].v))
    return held.size > 0 || moving > 0.001
  }

  function legs() {
    return ['Left', 'Right'].map((side) => {
      const hip = bones[side + 'UpLeg'], knee = bones[side + 'Leg'], foot = bones[side + 'Foot']
      const ankle = wp(foot), top = wp(hip), middle = wp(knee)
      const axis = ankle.clone().sub(top).normalize()
      const out = middle.clone().sub(top)
      out.addScaledVector(axis, -out.dot(axis)).normalize()
      return { hip, knee, foot, ankle, out, rotation: wq(foot), upper: middle.distanceTo(top), lower: ankle.distanceTo(middle) }
    })
  }

  function plant(stance: ReturnType<typeof legs>, inward: number) {
    const center = stance[0].ankle.clone().add(stance[1].ankle).multiplyScalar(0.5)
    for (const [i, leg] of stance.entries()) {
      const top = wp(leg.hip)
      const axis = leg.ankle.clone().sub(top)
      const reach = Math.min(axis.length(), (leg.upper + leg.lower) * 0.999)
      axis.normalize()
      const pole = leg.out.clone().addScaledVector(center.clone().sub(leg.ankle).setY(0).normalize(), i === 1 ? inward : -inward * 0.25)
      const out = pole.addScaledVector(axis, -pole.dot(axis)).normalize()
      const along = (leg.upper ** 2 - leg.lower ** 2 + reach * reach) / (2 * reach)
      const knee = top.clone().addScaledVector(axis, along).addScaledVector(out, Math.sqrt(Math.max(0, leg.upper ** 2 - along * along)))
      aim(leg.hip, leg.knee, knee.sub(top))
      aim(leg.knee, leg.foot, leg.ankle.clone().sub(wp(leg.knee)))
      setWorld(leg.foot, leg.rotation)
    }
  }

  function pose() {
    frame.updateWorldMatrix(true, true)
    const stance = legs()
    const { A, D } = weights.legs
    const hips = bones.Hips
    for (const key of sides) hips.position.addScaledVector(new T.Vector3().fromArray(poses[key].hips), weights.legs[key].x)
    hips.updateWorldMatrix(true, true)
    const rise = 0.6 * Math.max(0, A.x) * Math.max(0, D.x)
    if (rise > 0) {
      const up = new T.Vector3(0, 1, 0).applyQuaternion(wq(frame))
      hips.position.copy(hips.parent!.worldToLocal(wp(hips).addScaledVector(up, rise)))
      hips.updateWorldMatrix(false, true)
    }
    for (const name of names) {
      const weight = weights[groupOf(name)]
      const base = bones[name].quaternion
      const inverse = base.clone().invert()
      const turn = log(inverse.clone().multiply(goals.A[name])).multiplyScalar(weight.A.x)
        .add(log(inverse.multiply(goals.D[name])).multiplyScalar(weight.D.x))
      base.multiply(exp(turn))
      bones[name].updateWorldMatrix(true, true)
    }
    plant(stance, A.x * poses.A.knees + D.x * poses.D.knees)
  }

  return {
    restore() {
      if (!posed) return
      for (const { bone, position, quaternion } of saved) {
        bone.position.copy(position)
        bone.quaternion.copy(quaternion)
      }
      posed = false
    },
    apply(dt: number): Motion {
      const turn = slide(dt)
      if (!integrate(dt)) return { roll: 0, ...turn }
      for (const entry of saved) {
        entry.position.copy(entry.bone.position)
        entry.quaternion.copy(entry.bone.quaternion)
      }
      pose()
      posed = true
      return { roll: T.MathUtils.degToRad(-(weights.legs.A.x * poses.A.roll + weights.legs.D.x * poses.D.roll)), ...turn }
    },
  }
}
