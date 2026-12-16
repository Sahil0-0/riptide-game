import * as T from 'three'

const step = 2
const reach = 15
const threshold = 20
const tiers = [
  { spacing: 45, size: 1.2, strength: 0.45, approach: 0 },
  { spacing: 30, size: 1.35, strength: 0.8, approach: 90 },
  { spacing: 22, size: 1.65, strength: 1, approach: 150 },
  { spacing: 18, size: 2, strength: 1, approach: 240 },
]
const chevron: [number, number][] = [
  [-3.4, -2.6],
  [0, 2.6],
  [3.4, -2.6],
  [3.4, -4.2],
  [0, 1],
  [-3.4, -4.2],
]
const sweepSpeed = 72
const sweepGap = 120
const sweepTail = 48
const lift = 2

const hue = (line: number, glow: number): [number, number] => [line, glow]
export const palettes: Record<string, [number, number][]> = {
  blue: Array(4).fill(hue(0x29e0ff, 0x00b8ff)),
  gold: Array(4).fill(hue(0xffc21f, 0xff8a00)),
  magenta: Array(4).fill(hue(0xff4fb0, 0xff1f8e)),
  lime: Array(4).fill(hue(0xd4ff3b, 0x7be000)),
  graded: [hue(0xffe27a, 0xffb300), hue(0xffc21f, 0xff8a00), hue(0xff8a1f, 0xff5a00), hue(0xff4a3a, 0xff1f4e)],
}

export type Run = { from: number; to: number; peak: number; turn: number; tier: number }
export type Arrow = { s: number; k: number; strength: number; tier: number }

export function findRuns(path: T.Curve<T.Vector3>): Run[] {
  const length = path.getLength()
  const n = Math.floor(length / step)
  const points = Array.from({ length: n }, (_, i) => path.getPointAt((i * step) / length))
  const at = (i: number) => points[((i % n) + n) % n]
  const heading = (i: number) => Math.atan2(at(i + 1).x - at(i).x, at(i + 1).z - at(i).z)
  const turn = (a: number, b: number) =>
    T.MathUtils.radToDeg(Math.abs(T.MathUtils.euclideanModulo(heading(b) - heading(a) + Math.PI, Math.PI * 2) - Math.PI))
  const runs: Run[] = []
  let from = -1
  let peak = 0
  const close = (end: number) => {
    const total = turn(from, end)
    const tier = peak >= 52 || total >= 130 ? 3 : peak >= 34 ? 2 : 1
    runs.push({ from: from * step, to: end * step, peak, turn: total, tier })
    from = -1
    peak = 0
  }
  for (let i = 0; i < n; i++) {
    const rate = turn(i - reach, i + reach)
    if (rate >= threshold) {
      if (from < 0) from = i
      peak = Math.max(peak, rate)
    } else if (from >= 0) close(i)
  }
  if (from >= 0) close(n)
  return runs
}

export function planArrows(length: number, runs: Run[]): Arrow[] {
  const tierAt = (s: number) => {
    let tier = 0
    for (const run of runs) {
      for (const shift of [-length, 0, length]) {
        const pos = s + shift
        if (pos >= run.from - tiers[run.tier].approach && pos <= run.to + 20) tier = Math.max(tier, run.tier)
      }
    }
    return tier
  }
  const arrows: Arrow[] = []
  for (let s = 0; s < length; ) {
    const tier = tiers[tierAt(s)]
    arrows.push({ s, k: tier.size, strength: tier.strength, tier: tiers.indexOf(tier) })
    s += tier.spacing
  }
  return arrows
}

function outline(width: number) {
  const half = width / 2
  const positions: number[] = []
  chevron.forEach(([ax, az], i) => {
    const [bx, bz] = chevron[(i + 1) % chevron.length]
    const length = Math.hypot(bx - ax, bz - az)
    const dx = (bx - ax) / length
    const dz = (bz - az) / length
    const nx = -dz * half
    const nz = dx * half
    const sx = ax - dx * half * 0.35
    const sz = az - dz * half * 0.35
    const ex = bx + dx * half * 0.35
    const ez = bz + dz * half * 0.35
    positions.push(sx + nx, 0, sz + nz, sx - nx, 0, sz - nz, ex + nx, 0, ez + nz)
    positions.push(sx - nx, 0, sz - nz, ex - nx, 0, ez - nz, ex + nx, 0, ez + nz)
  })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  return geometry
}

function fill() {
  const contour = chevron.map(([x, z]) => new T.Vector2(x, z))
  const positions: number[] = []
  for (const [a, b, c] of T.ShapeUtils.triangulateShape(contour, [])) {
    for (const i of [a, b, c]) positions.push(contour[i].x, 0, contour[i].y)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  return geometry
}

const vertex = `
  attribute float aS;
  attribute float aStrength;
  attribute vec3 aLine;
  attribute vec3 aGlow;
  uniform float uTime;
  varying vec3 vLine;
  varying vec3 vGlow;
  varying float vPower;
  varying float vFade;
  void main() {
    vec3 p = position;
    vec4 origin = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float dist = distance(origin.xyz, cameraPosition);
    p.y += (p.z + 4.2) * 0.34;
    p.x *= clamp(1.0 + max(dist - 20.0, 0.0) / 220.0, 1.0, 1.8);
    float d = mod(uTime * ${sweepSpeed.toFixed(1)} - aS, ${sweepGap.toFixed(1)});
    float head = d < ${sweepTail.toFixed(1)} ? pow(1.0 - d / ${sweepTail.toFixed(1)}, 1.3) : 0.0;
    vLine = aLine;
    vGlow = aGlow;
    vPower = min(1.0, 0.38 + 0.14 * aStrength + head * (0.4 + 0.6 * aStrength));
    vFade = 1.0 - smoothstep(330.0, 520.0, dist);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0);
  }
`

const fragment = `
  varying vec3 vLine;
  varying vec3 vGlow;
  varying float vPower;
  varying float vFade;
  void main() {
    #if LAYER == 0
      gl_FragColor = vec4(mix(vec3(0.03, 0.025, 0.1), vGlow * 0.9, vPower), (0.86 + 0.12 * vPower) * vFade);
    #elif LAYER == 1
      gl_FragColor = vec4(0.02, 0.016, 0.06, 0.9 * vFade);
    #elif LAYER == 2
      vec3 line = mix(vLine, vec3(1.0, 0.98, 0.92), smoothstep(0.45, 0.9, vPower));
      gl_FragColor = vec4(line, vFade);
    #elif LAYER == 3
      gl_FragColor = vec4(vGlow, (0.015 + 0.10 * vPower) * vFade);
    #else
      gl_FragColor = vec4(vGlow, (0.035 * vPower) * vFade);
    #endif
  }
`

export function buildArrows(path: T.Curve<T.Vector3>, palette = 'gold') {
  const length = path.getLength()
  const arrows = planArrows(length, findRuns(path))
  const time = { value: 0 }
  const phase = new T.InstancedBufferAttribute(new Float32Array(arrows.map((a) => a.s)), 1)
  const strength = new T.InstancedBufferAttribute(new Float32Array(arrows.map((a) => a.strength)), 1)
  const colours = palettes[palette] ?? palettes.gold
  const lineColours = new Float32Array(arrows.length * 3)
  const glowColours = new Float32Array(arrows.length * 3)
  arrows.forEach(({ tier }, i) => {
    new T.Color(colours[tier][0]).toArray(lineColours, i * 3)
    new T.Color(colours[tier][1]).toArray(glowColours, i * 3)
  })
  const line = new T.InstancedBufferAttribute(lineColours, 3)
  const glow = new T.InstancedBufferAttribute(glowColours, 3)
  const matrices = arrows.map(({ s, k }) => {
    const t = path.getTangentAt(s / length)
    const forward = new T.Vector3(t.x, 0, t.z).normalize()
    const side = new T.Vector3(forward.z, 0, -forward.x)
    const point = path.getPointAt(s / length)
    return new T.Matrix4()
      .makeBasis(side.multiplyScalar(k), new T.Vector3(0, k, 0), forward.multiplyScalar(k))
      .setPosition(point.x, lift, point.z)
  })
  const layers: [number, T.BufferGeometry, boolean, number][] = [
    [4, outline(5.6), true, 1000],
    [3, outline(3.2), true, 1001],
    [0, fill(), false, 1002],
    [1, outline(1.35), false, 1003],
    [2, outline(0.72), false, 1004],
  ]
  const group = new T.Group()
  for (const [layer, geometry, additive, order] of layers) {
    geometry.setAttribute('aS', phase)
    geometry.setAttribute('aStrength', strength)
    geometry.setAttribute('aLine', line)
    geometry.setAttribute('aGlow', glow)
    const material = new T.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: { uTime: time },
      defines: { LAYER: layer },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      fog: false,
      side: T.DoubleSide,
      blending: additive ? T.AdditiveBlending : T.NormalBlending,
    })
    const mesh = new T.InstancedMesh(geometry, material, arrows.length)
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.renderOrder = order
    mesh.frustumCulled = false
    group.add(mesh)
  }
  group.name = 'Direction arrows (HUD)'
  return {
    group,
    count: arrows.length,
    update(seconds: number) {
      time.value = seconds
    },
  }
}
