import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { islands } from './ocean.ts'
import { addHomes } from './floating-home.ts'

import { containerYard } from './workshop.ts'

const showBlockBeacons = false
const showFloatingHouse = false
const shorelineSetbacks: Record<number, Record<number, number>> = {
  [-510]: { 23: 13, 0: 22, 1: 14 },
  [-430]: { 8: 6, 9: 10, 10: 15, 12: 6 },
  290: { 18: 7 },
  624: { 16: 7, 17: 12, 18: 7 },
}

export function buildReef(scene: T.Scene, texture?: T.Texture, includeHarbour = false) {
  let seed = 794
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const solid: T.BufferGeometry[] = [],
    lines: T.BufferGeometry[] = []
  const ink = 0x111438,
    gold = 0xffac21,
    light = 0xffef96,
    ivory = 0xffead0,
    cyan = 0x69ffec
  const cube = new T.BoxGeometry(),
    stone = new T.DodecahedronGeometry(1)
  function shape(
    base: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    color: number,
    angle = 0,
    outline = true,
  ) {
    const g = base.index ? base.toNonIndexed() : base.clone()
    g.deleteAttribute('uv')
    g.scale(w, h, l).rotateZ(angle).translate(x, y, z)
    const rgb = new T.Color(color)
    const colors = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    solid.push(g)
    if (outline) lines.push(new T.EdgesGeometry(g, 36))
  }
  const box = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    c: number,
    r = 0,
    outline = true,
  ) => shape(cube, x, y, z, w, h, l, c, r, outline)
  const rock = (x: number, y: number, z: number, w: number, h: number, l: number, c: number, r = 0) =>
    shape(stone, x, y, z, w, h, l, c, r, false)
  function tree(x: number, y: number, z: number, s: number) {
    box(x, y + 4 * s, z, 0.85 * s, 10 * s, 0.8 * s, ink, -0.13, false)
    for (let i = 0; i < 4; i++) {
      rock(
        x + (i - 1) * 3 * s,
        y + (10 - Math.abs(i - 1) * 1.3) * s,
        z + rnd() * 4,
        6 * s,
        2.1 * s,
        5 * s,
        0x237570,
      )
      rock(
        x + (i - 1) * 3 * s,
        y + (11 - Math.abs(i - 1) * 1.3) * s,
        z + rnd() * 4,
        5 * s,
        1.6 * s,
        5 * s,
        0xccf337,
      )
    }
  }
  box(0, -82, 0, 6000, 6, 6000, 0x09537c, 0, false)
  for (const [x, z, w, l, h] of islands) {
    rock(x, -69, z, 1.65 * w, 69, 1.65 * l, 0x08859c)
    rock(x, -7, z - (x === -510 ? 6 : 0), w * 1.12, h + 14, l * 1.12, 0x52448b)
    rock(x, h * 0.66, z, w * 0.75, h * 0.38, l * 0.72, 0x195476)
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12,
        setback = shorelineSetbacks[x]?.[i] ?? 0,
        rx = x + Math.sin(a) * (w * 0.89 - setback),
        rz = z + Math.cos(a) * (l * 0.89 - setback)
      const height = (0.16 + rnd() * 0.61) * h
      rock(
        rx,
        -6,
        rz,
        w * 0.24,
        height + 7,
        l * 0.21,
        [0x493584, 0x322e69, 0x7050a0, 0x34437c][i % 4],
        rnd() * 0.45,
      )
      if (i % 3 === 0) tree(rx, height - 3, rz, 1 + rnd() * 0.64)
      if (i % 2 === 0) rock(rx, -3, rz, w * 0.29, 5, l * 0.25, 0xe6a742)
    }
    for (let i = 0; i < 15; i++) {
      const a = rnd() * 6.28
      rock(
        x + Math.sin(a) * (w + 29),
        -8 - rnd() * 6,
        z + Math.cos(a) * (l + 25),
        6 + rnd() * 7,
        5,
        7,
        [0xff627c, 0x57ffde, 0xffb444][i % 3],
      )
    }
  }

  for (let i = -7; i <= 7; i++) {
    const x = 155 + i * 9 + ([5, 12, 17, 12][i - 4] ?? 0),
      y = 37 - i * i * 0.65
    rock(x, y, 110, 14, 12 + Math.abs(i) * 1.3, 21 + rnd() * 5, i % 2 ? 0x674499 : 0x493881, -i * 0.12)
    rock(x, y + 10, 110, 13, 5, 18, 0x22837b)
    if (i % 3 === 0) tree(x, y + 12, 110, 1.25)
  }
  function crane(x: number, z: number, s: number) {
    const part = (dx: number, y: number, w: number, h: number, depth: number, c: number, a = 0) =>
      box(x + dx * s, y * s, z, w * s, h * s, depth * s, c, a)
    part(0, 5, 24, 14, 8, ink)
    part(-6, 33, 4, 53, 4, gold, -0.16)
    part(6, 33, 4, 53, 4, gold, 0.16)
    part(0, 60, 7, 26, 4.6, gold)
    part(18, 54, 86, 4, 5, gold)
    for (let i = -4; i < 12; i++) part(i * 5, 55, 1, 6, 5.5, ink, i % 2 ? 0.9 : -0.9)
    part(0, 73, 2, 2, 2, 0xff5541)
    part(-15, 50, 13, 8, 6, ivory)
    part(6, 49, 9, 7, 4.3, gold)
    part(44, 42, 0.6, 24, 0.6, ink)
    part(44, 29, 4, 3, 3, gold)
    part(21, 64, 0.7, 46, 0.7, ink, -1.19)
  }
  function building(x: number, z: number, w: number, h: number, l: number) {
    box(x, h / 2 + 3, z, w, h, l, ivory)
    box(x, h + 4, z, w + 2, 2, l + 2, 0x31438c)
    box(x, h + 6, z, w * 0.46, 3, l * 0.53, 0x829bd2)
    box(x, h * 0.52 + 3, z, w + 0.4, 2, l + 0.4, rnd() < 0.5 ? gold : 0xf45f4c)
    for (let y = 7; y < h + 1; y += 7) {
      box(x, y, z, w + 0.7, 3, l + 0.7, ink)
      for (let i = -0.35; i < 0.45; i += 0.2) {
        box(x + w * i, y, z + l / 2 + 0.5, w * 0.13, 2, 0.4, light, 0, false)
        box(x + w / 2 + 0.5, y, z + l * i, 0.4, 2, l * 0.13, light, 0, false)
      }
    }
    if (rnd() > 0.4) {
      box(x, h + 12, z, 0.6, 12, 0.6, ink)
      box(x, h + 18, z, 1.5, 1.5, 1.5, cyan)
    }
  }
  const sites: T.Vector3[] = []
  let workshop: T.Group | undefined
  if (includeHarbour) {
    for (let i = 0; i < 6; i++) {
      const z = 10 + i * 54,
        x = -175 + Math.sin(i) * 21
      box(x - 31, 1.45, z + 22.4, 139, 2.2, 8, 0x54476d)
      if (i % 2 === 0) {
        sites.push(new T.Vector3(x - 31, 0, z + 10.2), new T.Vector3(x - 5, 0, z + 10.2))
        sites.push(new T.Vector3(x - 18, 0, z - 9.2))
        box(x - 18, 2.22, z + 8.67, 3.8, 0.66, 19.4, 0x54476d)
      } else {
        for (const dx of [-31, -7, 17]) sites.push(new T.Vector3(x + dx, 0, z + 10.2))
      }
      for (let k = -2; k <= 2; k++) {
        box(x + 36, 1, z + k * 10, 2, 12, 2, ink)
        box(x + 36, 7.5, z + k * 10, 2.3, 1, 2.3, light)
      }
      if (i % 2 === 0) crane(x + 21, z, 1.05)
      else {
        box(x + 62, 1, z, 55, 2, 6, 0xe19754)
        for (const dz of [-10, 10]) {
          rock(x + 70, 1, z + dz, 12, 3, 4, ivory)
          box(x + 68, 4, z + dz, 7, 3, 4, 0x5294b2)
        }
      }
    }
    workshop = containerYard()
    workshop.name = 'Western harbour repair workshop'
    workshop.scale.setScalar(0.5)
    workshop.position.set(-177, -0.12, 311.9)
    scene.add(workshop)
  } else if (showFloatingHouse) sites.push(new T.Vector3(-85, 0, 250))

  for (let i = 0; i < 8; i++) {
    const x = 423 + i * 25
    box(x, 0, -267, 25, 9, 80, 0x424675)
    building(x, -253, 22, 24 + rnd() * 52, 38)
    if (i % 3 === 0) crane(x, -290, 1.3)
  }
  for (let i = 0; i < 100; i++) {
    const a = (i * 6.283) / 100,
      x = 2000 * Math.cos(a),
      z = 2000 * Math.sin(a)
    rock(x, -12, z, 145, 90 + rnd() * 330, 148, 0x595598)
    if (i % 5 < 3) box(x, 65, z, 44, 180 + rnd() * 420, 39, 0x465b98)
  }
  for (const [x, z] of showBlockBeacons ? [
    [-76, -124],
    [78, -124],
    [94, -330],
    [654, -240],
    [455, 140],
    [-54, 352],
  ] : []) {
    rock(x, 0, z, 9, 3, 9, ink)
    box(x, 7, z, 4, 14, 4, gold)
    box(x, 13, z, 5, 2, 5, ink)
    const lantern = new T.Mesh(new T.BoxGeometry(4, 4, 4),
      new T.MeshBasicMaterial({ color: 0xffd16a }))
    lantern.position.set(x, 16, z)
    scene.add(lantern)
  }
  const surface = new T.MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
    polygonOffset: true,
    polygonOffsetFactor: 0.6,
    polygonOffsetUnits: 1,
  })
  const terrain = mergeGeometries(solid)
  scene.add(new T.Mesh(terrain, surface))
  scene.add(new T.LineSegments(mergeGeometries(lines), new T.LineBasicMaterial({ color: ink })))
  scene.add(new T.HemisphereLight(0xabbfee, 0x282447, 1.08))
  const sun = new T.DirectionalLight(0xc6d8ff, 1.25)
  sun.position.set(400, 550, 280)
  scene.add(sun)
  if (!sites.length) {
    return { sites, poses: [], scale: 0.65, update: () => {}, workshop, terrain }
  }
  const homes = addHomes(scene, sites, texture, 0.65)
  if (!includeHarbour) return { ...homes, workshop, terrain }
  const bridges = new T.InstancedMesh(
    new T.BoxGeometry(2.25, 0.14, 2.9),
    new T.MeshLambertMaterial({ color: 0xb4987c }),
    sites.length,
  )
  bridges.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(bridges)
  const hinge = new T.Object3D()
  function update(time: number) {
    homes.update(time)
    sites.forEach((site, i) => {
      const pose = homes.poses[i]
      const lift = pose.y + pose.z * 7.05
      hinge.position.set(site.x, 2.64 + lift / 2, site.z + 8.5)
      hinge.rotation.x = Math.atan2(lift, 2.9)
      hinge.updateMatrix()
      bridges.setMatrixAt(i, hinge.matrix)
    })
    bridges.instanceMatrix.needsUpdate = true
  }
  update(0)
  return { ...homes, update, workshop, terrain }
}
