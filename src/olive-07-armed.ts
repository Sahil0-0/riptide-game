import * as T from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { stroke, toon } from './buoy'
import { ocean } from './ocean'
import { buildOlive07, liftDucts, outletHeight } from './olive-07-model'
import { surfaceHeight, swellShader, waves } from './swell'
import { createWaterFX } from './water-lab/water-fx'
import { createBanditRide } from './bandit-riding'
import { FRINGE_LAYER, joinComicOutlines } from './boards/comic-live.js'
import { addLooks } from './looks'
import { surfaces } from './look-shaders'

const clearance = 0.42

const thinStroke = stroke.replace('3.1*px', '2.*px')
const comicToon = toon.replace('smoothstep(.965,.98,d)', '0.')

type V3 = [number, number, number]

function part(
  list: T.BufferGeometry[], g: T.BufferGeometry, color: string, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0],
  s: V3 = [1, 1, 1], glow = 0, order: T.EulerOrder = 'XYZ',
) {
  g.scale(...s)
  g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...r, order)))
  g.translate(...p)
  const flat = g.index ? g.toNonIndexed() : g
  flat.clearGroups()
  flat.deleteAttribute('uv')
  const n = flat.attributes.position.count
  const c = new T.Color(color).convertLinearToSRGB()
  const tint = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) tint.set([c.r, c.g, c.b], i * 3)
  flat.setAttribute('tint', new T.BufferAttribute(tint, 3))
  flat.setAttribute('glow', new T.BufferAttribute(new Float32Array(n).fill(glow), 1))
  list.push(flat)
}

function boardParts() {
  const out: T.BufferGeometry[] = []
  const group = buildOlive07(T, (color, finish) => {
    const material = new T.MeshBasicMaterial()
    material.userData = { color, glow: finish?.glow ? (finish.steady ? 2 : 1) : 0, flat: finish?.flat || finish?.brushed }
    return material
  }, () => {}, true)
  group.updateMatrixWorld(true)
  group.traverse((object) => {
    if (!(object instanceof T.Mesh)) return
    const { color, glow, flat } = object.material.userData
    const source = object.geometry as T.BufferGeometry
    const g = source.index ? source.toNonIndexed() : source.clone()
    if (flat || object.name.includes('eck')) g.computeVertexNormals()
    part(out, g.applyMatrix4(object.matrixWorld), color, [0, 0, 0], [0, 0, 0], [1, 1, 1], glow)
    source.dispose()
    object.material.dispose()
  })
  return out
}

function finish(parts: T.BufferGeometry[]) {
  const body = mergeGeometries(parts)
  const bare = new T.BufferGeometry().setAttribute('position', body.attributes.position.clone())
  const shell = mergeVertices(bare, 1e-3)
  shell.computeVertexNormals()
  parts.forEach((g) => g.dispose())
  return { body, shell }
}

type Shared = { px: T.IUniform<number>; lamp: T.IUniform<number>; jet: T.IUniform<number>; res: T.IUniform<T.Vector2> }

function scratchTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const g = canvas.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, 1024, 1024)
  g.globalCompositeOperation = 'lighter'
  g.lineCap = 'round'
  let seed = 7
  const random = (low: number, high: number) => low + ((seed = seed * 16807 % 2147483647) / 2147483647) * (high - low)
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

function bodyMaterial(shared: Shared) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { ...shared, scratches: { value: scratchTexture() } },
    vertexShader: `
      attribute vec3 tint; attribute float glow;
      varying vec3 vN, vP, vO, vON, vC; varying float vGlow;
      void main(){
        vO=position; vON=normal; vC=tint; vGlow=glow;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        vP=mv.xyz; vN=normalMatrix*normal;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      ${comicToon}
      uniform float lamp, jet;
      uniform sampler2D scratches;
      varying vec3 vN, vP, vO, vON, vC; varying float vGlow;
      float hash(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
      float noise(vec3 p){
        vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+1.),f.x),f.y),f.z);
      }
      void main(){
        vec3 face=abs(vON)+vec3(.003,.006,0.);
        vec2 flatP=(face.x>face.y&&face.x>face.z?vO.zy:face.y>face.z?vO.xz:vO.xy)*2.2;
        float mpp=length(fwidth(vO))*1.3;
        vec3 n=normalize(vN);
        if(!gl_FrontFacing) n=-n;
        vec3 toEye=normalize(-vP);
        vec3 b=vC*mix(.82,1.16,noise(vO*vec3(4.,17.,17.)));
        vec3 w=pow(abs(vON),vec3(4.)); w/=w.x+w.y+w.z;
        vec2 mark=texture2D(scratches,vO.zy*.9).rg*w.x+texture2D(scratches,vO.xz*.9).rg*w.y+texture2D(scratches,vO.xy*.9).rg*w.z;
        b=mix(b,b*1.5+.1,mark.r*.65);
        b=mix(b,b*.62,mark.g*.45);
        vec3 c=cel(b,n,toEye,flatP,mpp);
        if(vGlow>1.5){
          c=mix(c,vec3(1.,.55,.17),jet);
        }else if(vGlow>.5){
          c=mix(vC,vec3(1.),pow(max(dot(n,toEye),0.),2.)*.45)*mix(.72,1.08,lamp);
        }
        gl_FragColor=vec4(c,1.);
      }`,
  })
}

function inkMaterial(shared: Shared) {
  return new T.ShaderMaterial({
    side: T.BackSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 4,
    uniforms: { ...shared },
    vertexShader: `
      uniform float px;
      ${thinStroke}
      void main(){
        gl_Position=inked(modelViewMatrix*vec4(position,1.),normalMatrix*normal);
      }`,
    fragmentShader: `void main(){ gl_FragColor=vec4(.08,.04,.19,1.); }`,
  })
}

function fringeMaterial(shared: Shared, color: string, x: number, y: number) {
  return new T.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { ...shared, ink: { value: new T.Color(color).convertLinearToSRGB() }, shift: { value: new T.Vector2(x, y) } },
    vertexShader: `
      uniform float px; uniform vec2 shift;
      ${thinStroke}
      void main(){
        gl_Position=inked(modelViewMatrix*vec4(position,1.),normalMatrix*normal);
        gl_Position.xy+=shift*px*2./res*gl_Position.w;
      }`,
    fragmentShader: `uniform vec3 ink; void main(){ gl_FragColor=vec4(ink,1.); }`,
  })
}

export function buildBoard(shared: Shared, withRider = false) {
  const { body, shell } = finish(boardParts())
  const meshes = [new T.Mesh(body, bodyMaterial(shared)), new T.Mesh(shell, inkMaterial(shared))]
  meshes[1].userData.comicOutline = 3
  for (const mesh of meshes) {
    mesh.layers.enable(7)
    mesh.renderOrder = 11
    mesh.material.transparent = true
  }
  const fringes = ([['#20e4ff', 7, 3], ['#5b2fff', 4, 2], ['#a8b8ff', -4, -2]] as const).map(([color, x, y], i) => {
    const mesh = new T.Mesh(shell, fringeMaterial(shared, color, x, y))
    mesh.userData.comicOutline = i
    mesh.layers.set(FRINGE_LAYER)
    if (withRider) mesh.material.depthTest = true
    mesh.renderOrder = 8 + i
    mesh.frustumCulled = false
    return mesh
  })
  const board = new T.Group().add(...fringes, ...meshes)
  if (withRider) {
    joinComicOutlines(T, board, 1, 3)
    const toRest = new T.Matrix4().makeScale(0.45, 0.45, 0.45)
    addLooks(board, () => surfaces({ toRest: { value: toRest }, lamp: shared.lamp, jet: shared.jet, jetColor: { value: new T.Vector3(1, 0.55, 0.17) } }, { BOARD: 1 }))
  }
  return board
}

function controls(onFlip: () => boolean, onJets: () => boolean) {
  const bar = document.createElement('div')
  bar.className = 'olive-controls'
  bar.setAttribute('role', 'group')
  bar.setAttribute('aria-label', 'Olive-07 loadout controls')
  const make = (key: string, label: (on: boolean) => string, on: boolean, run: () => boolean) => {
    const b = document.createElement('button')
    b.setAttribute('aria-keyshortcuts', key.toUpperCase())
    const show = (v: boolean) => {
      b.textContent = `${label(v)}  (${key.toUpperCase()})`
    }
    show(on)
    b.onclick = () => show(run())
    window.addEventListener('keydown', (e) => {
      if (document.body.classList.contains('armed-preview') &&
        e.key.toLowerCase() === key && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) b.click()
    })
    bar.append(b)
  }
  make('j', (spooled) => (spooled ? 'Idle jets' : 'Spool jets'), false, onJets)
  make('u', (flipped) => (flipped ? 'Show top' : 'Show underside'), false, onFlip)
  document.body.append(bar)
}

export function inspectArmed(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera, withBandit = false) {
  const scene = new T.Scene()
  scene.fog = new T.Fog(0x96a4ee, 470, 2300)
  const water = ocean(scene, { sites: [], poses: [], scale: 1, update() {} }, renderer)
  for (const child of scene.children) {
    const material = (child as T.Mesh).material as T.ShaderMaterial
    if (material?.transparent) material.depthWrite = false
  }
  const fx = createWaterFX(renderer, scene, {
    height: surfaceHeight,
    heightGLSL: `#define WAVE_COUNT ${waves.length}\n${swellShader}
      float waterBase(vec2 p){return sampleSwell(p,0.).y;}`,
    uniforms: { swell: { value: waves } },
    style: 'comic-funk-verse',
    light: 'moonlit',
    size: 22,
  })
  const shared: Shared = { px: { value: 1 }, lamp: { value: 1 }, jet: { value: 0 }, res: { value: new T.Vector2(1, 1) } }
  const board = buildBoard(shared, withBandit)
  const ride = new T.Group().add(board)
  scene.add(ride)

  const glow = {
    color: 0x40dfff, radius: 0.68, strength: 0.68,
    offsets: liftDucts.map((x) => new T.Vector3(x, outletHeight, 0)),
  }
  const proxy = new T.Group().add(new T.Mesh(new T.BoxGeometry(3.1, 0.3, 1.3), new T.MeshBasicMaterial({ visible: false })))
  fx.add(proxy, { driven: true, glow })
  let boardScale = 1, riderHeight = 0
  const bandit = withBandit ? createBanditRide(renderer, (scale, height) => {
    boardScale = scale
    riderHeight = height
    board.scale.setScalar(scale)
    proxy.scale.setScalar(scale)
    glow.radius = 0.68 * scale
  }) : undefined
  if (bandit) ride.add(bandit.group)

  let flipped = false, spooled = false, flipT = 0
  controls(() => (flipped = !flipped), () => (spooled = !spooled))

  const focus = new T.Vector3()
  const hull = new T.Box3()
  const hover = 0.08
  let last = 0, nextRing = 0, nextWake = 0, boosting = false
  ride.rotation.order = 'YXZ'
  const splashAt = (at: T.Vector3, back: number, out: number, count: number, size: number) => {
    for (let i = 0; i < count; i++) {
      fx.spray(at.x + (Math.random() - 0.5) * 0.08, at.y + 0.02, at.z + (Math.random() - 0.5) * 0.08,
        back * (0.6 + Math.random()), 0.5 + Math.random() * 1.1, out * (0.3 + Math.random() * 0.9), size * (0.6 + Math.random() * 0.8))
    }
  }
  return (distance: number, yaw: number, pitch: number, time: number) => {
    const dt = last ? Math.min(0.05, time - last) : 0
    last = time
    flipT = T.MathUtils.damp(flipT, flipped ? 1 : 0, 5, dt)
    const [nose, tail] = liftDucts.map((x) => fx.height(x * boardScale, 0, time))
    const balance = bandit?.update(time)
    const upright = 1 - flipT
    const turn = (balance?.yaw ?? 0) * upright
    const pivot = 0.4 * boardScale
    ride.position.y = (nose + tail) / 2 + clearance - outletHeight * boardScale + 0.45 * flipT + (balance?.heave ?? 0) * upright
    ride.position.x = pivot * (Math.cos(turn) - 1) - (balance?.surge ?? 0) * upright
    ride.position.z = -pivot * Math.sin(turn)
    ride.rotation.set(flipT * -2.35 + (balance?.roll ?? 0) * upright, turn,
      (Math.atan2(tail - nose, (liftDucts[1] - liftDucts[0]) * boardScale) + (balance?.pitch ?? 0)) * upright)
    if (bandit) bandit.group.visible = flipT < 0.02
    ride.updateMatrixWorld(true)
    const surface = (x: number, z: number) => surfaceHeight(x, z, time)
    if (upright > 0.98) {
      hull.setFromObject(board)
      const swell = Math.max(...[-1.2, -0.6, 0, 0.6, 1.2].map((x) => surface(ride.position.x + x * boardScale, ride.position.z)))
      const rise = swell + hover - hull.min.y
      if (rise > 0) {
        ride.position.y += rise
        ride.updateMatrixWorld(true)
      }
    }
    const slip = (balance?.drift ?? 0) * upright
    if (Math.abs(slip) > 0.3) {
      const outer = -Math.sign(slip)
      const away = new T.Vector3(0, 0, outer).applyAxisAngle(new T.Vector3(0, 1, 0), turn)
      for (let i = 0; i < Math.round(Math.min(1, Math.abs(slip)) * 22); i++) {
        const from = ride.localToWorld(new T.Vector3((0.3 + Math.random() * 1.2) * boardScale, 0, outer * 0.4 * boardScale))
        from.y = surface(from.x, from.z)
        const speed = 0.7 + Math.random() * 1.1
        fx.spray(from.x, from.y + 0.02, from.z, away.x * speed + 0.6 + Math.random(), 1.6 + Math.random() * 1.9, away.z * speed, 0.022 + Math.random() * 0.032)
        if (i === 0 && time >= nextWake) fx.ripple(from.x, from.z, 0.05)
      }
    }
    if (time >= nextWake) nextWake = time + 0.09
    const boost = (balance?.boost ?? 0) * upright
    if (boost > 0 && !boosting) {
      const tail = ride.localToWorld(new T.Vector3(1.5 * boardScale, -0.2 * boardScale, 0))
      splashAt(tail, 2.6, 0.4, 24, 0.018)
      splashAt(tail, 2.6, -0.4, 24, 0.018)
    }
    boosting = boost > 0
    proxy.position.copy(ride.position)
    proxy.quaternion.copy(ride.quaternion)
    scene.userData.waterSources = [new T.Vector4(ride.position.x, ride.position.z, 1.25 * boardScale, 0.85 * upright)]
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.4)
    shared.lamp.value = pulse
    const jetTarget = spooled ? 0.86 + 0.09 * Math.sin(time * 16) : 0
    shared.jet.value = T.MathUtils.damp(shared.jet.value, Math.max(jetTarget, Math.min(1, boost * 1.6)), boost > 0 ? 14 : 4, dt)
    glow.strength = 0.5 + 0.25 * pulse + boost * 0.8
    shared.px.value = renderer.getPixelRatio()
    renderer.getDrawingBufferSize(shared.res.value)

    focus.y = ride.position.y + riderHeight * 0.36
    camera.position.setFromSphericalCoords(distance, Math.PI / 2 + pitch, yaw).add(focus)
    camera.position.y = Math.max(camera.position.y, surfaceHeight(camera.position.x, camera.position.z, time) + 0.08)
    camera.lookAt(focus)
    camera.updateMatrixWorld()
    water(camera, time)
    fx.update(dt, time, camera, focus)
    if (time >= nextRing) {
      for (const x of liftDucts) fx.ripple(x * boardScale, 0, 0.015)
      nextRing = time + 1.5
    }
    renderer.render(scene, camera)
  }
}
