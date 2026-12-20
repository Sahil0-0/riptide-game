import { comic } from './comic-live.js'

function scratchTexture(T) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const g = canvas.getContext('2d')
  g.fillStyle = '#000'
  g.fillRect(0, 0, 1024, 1024)
  g.globalCompositeOperation = 'lighter'
  g.lineCap = 'round'
  let seed = 7
  const random = (low, high) => low + ((seed = seed * 16807 % 2147483647) / 2147483647) * (high - low)
  for (let i = 0; i < 360; i++) {
    const x = random(0, 1024), y = random(0, 1024), length = random(28, 125), angle = random(0.6, 2.2)
    const alpha = random(0.45, 1)
    g.strokeStyle = random(0, 1) < 0.8 ? `rgba(255,0,0,${alpha})` : `rgba(0,255,0,${alpha})`
    g.lineWidth = random(1.6, 3.6)
    for (const dx of [-1024, 0, 1024]) for (const dy of [-1024, 0, 1024]) {
      g.beginPath()
      g.moveTo(x + dx, y + dy)
      g.lineTo(x + dx + Math.cos(angle) * length, y + dy + Math.sin(angle) * length)
      g.stroke()
    }
  }
  const texture = new T.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

function patch(source, anchor, replacement) {
  if (!source.includes(anchor)) throw new Error(`live.js changed, look.js cannot find: ${anchor}`)
  return source.replace(anchor, replacement)
}

const paint = `
  vec3 w=pow(abs(vON),vec3(4.)); w/=w.x+w.y+w.z;
  vec2 mark=(texture2D(scratches,vO.zy*.9).rg*w.x+texture2D(scratches,vO.xz*.9).rg*w.y+texture2D(scratches,vO.xy*.9).rg*w.z)*scratch;
  b=mix(b,b*1.5+.1,mark.r*.6);
  b=mix(b,b*.62,mark.g*.35);
  vec3 c=cel(b,n,toEye,flatP,mpp);
  float sheen=smoothstep(.72,.93,dot(reflect(-toEye,n),normalize(vec3(-.35,.8,.5))));
  c=mix(c,c*1.2+vec3(.10,.12,.17),sheen*.55*gloss);`

export function dress(T, spec) {
  const source = spec.build(T, (color, finish = {}) => {
    const material = new T.MeshBasicMaterial()
    material.userData = { color, glow: finish.glow || 0, flat: !!finish.flat }
    return material
  })
  source.updateMatrixWorld(true)
  const buckets = new Map()
  source.traverse((object) => {
    if (!object.isMesh) return
    const { color, glow, flat } = object.material.userData
    const float = object.name.startsWith('float')
    const joint = /^tail (\d+)\//.exec(object.name)
    const bone = joint && spec.bones ? +joint[1] : -1
    const key = [float, bone, color, glow, flat].join()
    if (!buckets.has(key)) buckets.set(key, { float, bone, color, glow, flat, position: [], normal: [] })
    const g = (object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone()).applyMatrix4(object.matrixWorld)
    if (bone >= 0) g.translate(...spec.bones[bone].map((v) => -v))
    buckets.get(key).position.push(...g.attributes.position.array)
    buckets.get(key).normal.push(...g.attributes.normal.array)
    g.dispose()
    object.geometry.dispose()
    object.material.dispose()
  })

  const board = new T.Group()
  const floating = new T.Group()
  board.add(floating)
  const bones = (spec.bones || []).map((at, i, all) => {
    const bone = new T.Group()
    bone.position.fromArray(at)
    if (i) bone.position.sub(new T.Vector3(...all[i - 1]))
    return bone
  })
  bones.forEach((bone, i) => (i ? bones[i - 1] : board).add(bone))
  for (const b of buckets.values()) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(b.position, 3))
    geometry.setAttribute('normal', new T.Float32BufferAttribute(b.normal, 3))
    geometry.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(b.position.length / 3 * 2), 2))
    const material = new T.MeshBasicMaterial({ color: b.color })
    material.flatShading = b.flat
    material.userData.glow = b.glow
    ;(b.bone >= 0 ? bones[b.bone] : b.float ? floating : board).add(new T.Mesh(geometry, material))
  }
  comic(T, board, { palette: spec.palette || 'energy' })

  const finish = { scratch: 1, sheen: 1, dots: 1, soft: 0, ...spec.finish }
  const uniforms = {
    lamp: { value: 1 },
    jet: { value: 0 },
    jetColor: { value: new T.Color(spec.jet).convertLinearToSRGB() },
    scratches: { value: scratchTexture(T) },
    scratch: { value: finish.scratch },
    gloss: { value: finish.sheen },
    dots: { value: finish.dots },
    soft: { value: finish.soft },
  }
  board.traverse((mesh) => {
    if (!mesh.isMesh || mesh.userData.comic) return
    let f = mesh.material.fragmentShader
    f = patch(f, 'uniform vec3 base;', `uniform float lamp, jet, scratch; uniform vec3 jetColor; uniform sampler2D scratches;\nuniform vec3 base;`)
    f = patch(f, 'vec3 c=cel(b,n,toEye,flatP,mpp);', paint)
    f = patch(f, 'float dotsAt(vec2 p, float rad){', 'uniform float dots, soft, gloss;\n  float dotsAt(vec2 p, float rad){')
    f = patch(f, 'smoothstep(.82,.93,d));', 'smoothstep(.82,.93,d)*gloss);')
    f = patch(f, 'mix(b*vec3(.50,.27,.72)+vec3(.05,0.,.12),b,lit)', 'mix(mix(b*vec3(.50,.27,.72)+vec3(.05,0.,.12),b,soft),b,lit)')
    f = patch(f, 'halftone(clamp(.78-d*.95,0.,1.),p,mpp)', 'halftone(clamp(.78-d*.95,0.,1.),p,mpp)*dots')
    f = patch(f, 'if(glow>0.) c=mix(b,vec3(1.),glow*pow(max(dot(n,toEye),0.),2.)*.55);',
      'if(glow>1.5) c=mix(mix(base,vec3(1.),.12),jetColor,jet); else if(glow>.5) c=mix(base,vec3(1.),pow(max(dot(n,toEye),0.),2.)*.45)*mix(.72,1.08,lamp);')
    mesh.material.fragmentShader = f
    Object.assign(mesh.material.uniforms, uniforms)
    mesh.layers.enable(7)
    mesh.children[0]?.layers.enable(7)
  })
  return { board, floating, bones, uniforms }
}
