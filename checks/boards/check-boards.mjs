import { execFileSync } from 'node:child_process'
import { readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const game = resolve(process.env.GAME || '.')
const target = resolve(process.argv[2] || join(game, 'src/boards'))
const files = statSync(target).isDirectory()
  ? readdirSync(target).filter((f) => f.endsWith('.board.ts')).map((f) => join(target, f))
  : [target]
const local = join(here, 'check-assembly.mjs')
let assembly = local
try { statSync(local) } catch { assembly = join(homedir(), '.claude/skills/comic-funk-verse/scripts/check-assembly.mjs') }
const T = await import(pathToFileURL(join(game, 'node_modules/three/build/three.module.js')))

let failed = false
for (const file of files) {
  const board = (await import(pathToFileURL(file))).default
  const group = board.build(T, () => new T.MeshBasicMaterial())
  group.updateMatrixWorld(true)
  const problems = []
  const meshes = []
  group.traverse((o) => o.isMesh && meshes.push(o))
  const names = meshes.map((m) => m.name)
  for (const n of names) if (!/^[^/]+\/.+/.test(n)) problems.push(`mesh "${n}" is not named "assembly/part"`)
  if (!names.some((n) => /^(float )?gun /.test(n))) problems.push('no gun: every board has at least one "gun ..." assembly')
  if (!names.some((n) => /^jet /.test(n))) problems.push('no propulsion: every board has at least one "jet ..." assembly')
  for (const n of names) if (/wheel|tyre|tire|truck|axle/i.test(n)) problems.push(`"${n}": boards have no wheels`)
  for (const n of names) if (/decal|sticker|logo|name|label/i.test(n)) problems.push(`"${n}": the board's name is never put on it`)
  if (board.lift?.length < 2) problems.push('lift needs at least two points, or there is nothing to take tilt from')

  const box = new T.Box3().setFromObject(group, true)
  const length = box.max.x - box.min.x, want = board.rider * 1.8
  if (Math.abs(length - want) > want * 0.02) problems.push(`length is ${length.toFixed(3)} m, should be 1.8 x rider = ${want.toFixed(3)} m`)

  const cells = new Map(), points = []
  const key = (x, y, z) => `${Math.round(x * 200)},${Math.round(y * 200)},${Math.round(z * 200)}`
  for (const m of meshes) {
    const p = m.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      const v = new T.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)
      points.push([v, m.name])
      cells.set(key(v.x, v.y, v.z), true)
    }
  }
  const near = (x, y, z) => {
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++)
      if (cells.has(key(x + a / 200, y + b / 200, z + c / 200))) return true
    return false
  }
  const lopsided = new Set()
  for (const [v, name] of points) if (!near(v.x, v.y, -v.z)) lopsided.add(name)
  if (lopsided.size) problems.push(`not mirror symmetric: ${[...lopsided].slice(0, 6).join(', ')}`)

  try {
    process.stdout.write(`${board.slug}: ` + execFileSync(process.execPath, [assembly, join(here, 'check-board-config.mjs')], {
      env: { ...process.env, GAME: game, BOARD: file }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    }))
  } catch (e) {
    problems.push(String(e.stderr || e.message).trim())
  }
  if (problems.length) {
    failed = true
    console.error(`${board.slug}:\n  ${problems.join('\n  ')}`)
  }
}
process.exit(failed ? 1 : 0)
