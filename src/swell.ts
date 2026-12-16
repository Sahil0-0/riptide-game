import * as T from 'three'

const lagoonDepth = 5.5
const waveFrequency = (k: number) => Math.sqrt(9.81 * k * Math.tanh(k * lagoonDepth))

export function waveMode(length: number, angle: number, amplitude: number) {
  const k = (2 * Math.PI) / length
  return new T.Vector4(k * Math.cos(angle), k * Math.sin(angle), amplitude, waveFrequency(k))
}

export const waves = [
  waveMode(73, -2.51, 0.13),
  waveMode(43, 2.26, 0.078),
  waveMode(23, -2.08, 0.044),
  waveMode(13, 2.96, 0.023),
  waveMode(7, -1.22, 0.012),
]

export function rippleEnvelope(length: number, angle: number, amplitude: number, alignment: number) {
  const k = (2 * Math.PI) / length
  const carrier = (2 * Math.PI) / 0.85
  const along = carrier * alignment
  const across = Math.sqrt(carrier * carrier - along * along)
  const higher = waveFrequency(Math.hypot(along + k / 2, across))
  const lower = waveFrequency(Math.hypot(along - k / 2, across))
  return new T.Vector4(k * Math.cos(angle), k * Math.sin(angle), amplitude, higher - lower)
}

export const swellShader = `
  uniform vec4 swell[WAVE_COUNT];
  vec3 sampleSwell(vec2 p,float radius){
    vec3 surface=vec3(0.);
    for(int j=0;j<WAVE_COUNT;j++){
      vec4 w=swell[j];
      float phase=dot(w.xy,p)-w.w*time;
      float amplitude=w.z*(1.-smoothstep(120.,200.+8./length(w.xy),radius));
      surface.y+=amplitude*sin(phase);
      surface.xz+=amplitude*w.xy*cos(phase);
    }
    return surface;
  }
`

export function surfaceHeight(x: number, z: number, time: number) {
  let height = 0
  for (const w of waves) height += w.z * Math.sin(w.x * x + w.y * z - w.w * time)
  return height
}

function sinc(a: number) {
  return Math.abs(a) < 1e-5 ? 1 : Math.sin(a) / a
}

function response(omega: number, natural: number, damping: number) {
  const ratio = omega / natural
  const real = 1 - ratio * ratio,
    imaginary = 2 * damping * ratio
  return { gain: 1 / Math.hypot(real, imaginary), lag: Math.atan2(imaginary, real) }
}

export function pontoonMotion(scale: number) {
  const halfWidth = 15 * scale
  const halfDepth = 11.4 * scale
  const modes = waves.map(({ x: kx, y: kz, z: amplitude, w: omega }) => {
    const heave = response(omega, 2.65 / Math.sqrt(scale), 0.73)
    const tilt = response(omega, 1.58 / Math.sqrt(scale), 0.86)
    const footprint = sinc(kx * halfWidth) * sinc(kz * halfDepth)
    return {
      kx,
      kz,
      omega,
      lift: amplitude * footprint * heave.gain,
      slope: amplitude * footprint * tilt.gain,
      liftLag: heave.lag,
      slopeLag: tilt.lag,
    }
  })
  return (site: T.Vector3, time: number, pose: T.Vector3) => {
    pose.set(0, 0, 0)
    for (const m of modes) {
      const phase = site.x * m.kx + site.z * m.kz - m.omega * time
      const slope = m.slope * Math.cos(phase + m.slopeLag)
      pose.y += m.lift * Math.sin(phase + m.liftLag)
      pose.x += m.kx * slope
      pose.z += m.kz * slope
    }
    return pose
  }
}
