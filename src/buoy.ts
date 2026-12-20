import * as T from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { ocean } from './ocean.ts'
import { surfaceHeight, waves } from './swell.ts'
import { createWaterFX, type Handle } from './water-lab/water-fx.ts'

export type Spot = { x: number; z: number; yaw: number; flip: boolean }

const size = 1.3
export const buoyReach = 2.53
const eye = new T.Vector3(0, 0.42, 1.88).multiplyScalar(size)
const rise = 1.2
const lampHeight = 2.5 + rise
const legY = (y: number) => 0.45 + ((y - 0.45) * (1.65 + rise)) / 1.65
const restHeight = 0.25 * size

const PAINT = 0, STEEL = 1, LENS = 2, SOLAR = 3, HULL = 4

function buoyGeometry() {
  const parts: T.BufferGeometry[] = []
  const add = (
    g: T.BufferGeometry, kind: number, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], turn = 0,
  ) => {
    g.scale(s[0], s[1], s[2])
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(r[0], r[1], r[2], 'YXZ')))
    g.translate(p[0], p[1], p[2]).rotateY(turn)
    const flat = g.index ? g.toNonIndexed() : g
    flat.clearGroups()
    flat.setAttribute('kind', new T.Float32BufferAttribute(new Float32Array(flat.attributes.position.count).fill(kind), 1))
    parts.push(flat)
  }
  const bolt = () => new T.CylinderGeometry(0.065, 0.07, 0.13, 6)

  const float = new T.SphereGeometry(1, 72, 28)
  const at = float.attributes.position
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), z = at.getZ(i)
    const lobe = 1.22 + 0.72 * Math.pow((1 + Math.cos(3 * Math.atan2(z, x))) / 2, 0.85)
    const ring = Math.hypot(x, z)
    const out = ring > 1e-6 ? (lobe * Math.pow(ring, 0.72)) / ring : 0
    at.setXYZ(i, x * out, Math.sign(y) * 0.56 * Math.pow(Math.abs(y), 0.8), z * out)
  }
  float.deleteAttribute('normal')
  float.deleteAttribute('uv')
  const hull = mergeVertices(float, 1e-4)
  hull.computeVertexNormals()
  hull.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(hull.attributes.position.count * 2), 2))
  add(hull, HULL)

  add(new T.CylinderGeometry(0.66, 0.7, 0.13, 32), STEEL, [0, 0.57, 0])
  for (let i = 0; i < 6; i++) add(bolt(), STEEL, [0.54, 0.66, 0], [0, 0, 0], [0.8, 0.7, 0.8], (i * Math.PI) / 3)

  const leg = new T.Shape()
  leg.moveTo(1.44, 0.45)
  leg.bezierCurveTo(1.42, legY(1.3), 1.0, legY(1.9), 0.44, 2.1 + rise)
  leg.lineTo(0.2, 2.1 + rise)
  leg.lineTo(0.2, 1.84 + rise)
  leg.bezierCurveTo(0.68, legY(1.62), 1.0, legY(1.16), 1.06, 0.45)
  leg.closePath()
  const slot = new T.Path()
  slot.moveTo(1.17, legY(0.82))
  slot.lineTo(1.31, legY(0.8))
  slot.lineTo(1.23, legY(1.32))
  slot.lineTo(1.08, legY(1.3))
  slot.closePath()
  leg.holes.push(slot)
  for (let i = 0; i < 3; i++) {
    const turn = (i * Math.PI * 2) / 3
    add(
      new T.ExtrudeGeometry(leg, { depth: 0.16, curveSegments: 14, bevelThickness: 0.05, bevelSize: 0.035, bevelSegments: 2 }),
      PAINT, [0, 0, -0.08], [0, 0, 0], [1, 1, 1], turn,
    )
    add(new T.BoxGeometry(0.66, 0.16, 0.5), STEEL, [1.25, 0.49, 0], [0, 0, -0.16], [1, 1, 1], turn)
    for (const z of [-0.18, 0.18]) add(bolt(), STEEL, [1.47, 0.58, z], [0, 0, -0.16], [1, 1, 1], turn)
    const panel = turn + Math.PI / 3
    add(new T.BoxGeometry(0.5, 0.07, 0.72), SOLAR, [0.95, 0.66, 0], [0, 0, -0.5], [1, 1, 1], panel)
    add(new T.BoxGeometry(0.3, 0.2, 0.5), STEEL, [0.88, 0.52, 0], [0, 0, 0], [1, 1, 1], panel)
  }

  add(new T.CylinderGeometry(0.56, 0.48, 0.18, 32), PAINT, [0, 2.11 + rise, 0])
  add(new T.TorusGeometry(0.46, 0.055, 8, 32), STEEL, [0, 2.21 + rise, 0], [Math.PI / 2, 0, 0])
  add(new T.CylinderGeometry(0.4, 0.4, 0.6, 32, 6), LENS, [0, lampHeight, 0])
  for (let i = 0; i < 3; i++)
    add(new T.CylinderGeometry(0.035, 0.035, 0.66, 6), STEEL, [0.49, lampHeight, 0], [0, 0, 0], [1, 1, 1], (i * Math.PI * 2) / 3)
  add(new T.TorusGeometry(0.53, 0.06, 8, 32), STEEL, [0, 2.82 + rise, 0], [Math.PI / 2, 0, 0])
  add(new T.SphereGeometry(0.6, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), PAINT, [0, 2.82 + rise, 0], [0, 0, 0], [1, 0.62, 1])
  for (let i = 0; i < 3; i++) add(bolt(), STEEL, [0.5, 2.93 + rise, 0], [0, 0, -0.95], [0.75, 0.6, 0.75], (i * Math.PI * 2) / 3 + 1)
  add(new T.TorusGeometry(0.15, 0.05, 8, 20), STEEL, [0, 3.32 + rise, 0])

  for (const side of [-1, 1]) {
    add(new T.BoxGeometry(0.62, 0.14, 0.5), STEEL, [0, 0.33, side * 1.43], [side * 0.5, 0, 0])
    add(new T.BoxGeometry(0.2, 0.2, 0.34), STEEL, [0, 0.39, side * 1.68])
    add(new T.TorusGeometry(0.16, 0.055, 8, 20), STEEL, [0, eye.y / size, (side * eye.z) / size], [0, Math.PI / 2, 0])
    for (const x of [-0.22, 0.22]) add(bolt(), STEEL, [x, 0.44, side * 1.33], [side * 0.5, 0, 0])
  }

  add(new T.CylinderGeometry(0.14, 0.14, 1.1, 12), STEEL, [0, -1.02, 0])
  add(new T.CylinderGeometry(0.58, 0.5, 0.38, 24), STEEL, [0, -1.66, 0])
  add(new T.TorusGeometry(0.15, 0.055, 8, 20), STEEL, [0, -1.98, 0])
  for (let i = 0; i < 9; i++)
    add(new T.TorusGeometry(0.14, 0.045, 6, 14), STEEL, [0, -2.24 - i * 0.26, 0], [0, i % 2 ? Math.PI / 2 : 0, 0], [0.8, 1.25, 0.8])

  const body = mergeGeometries(parts).scale(size, size, size)
  const bare = new T.BufferGeometry().setAttribute('position', body.attributes.position.clone())
  const smooth = mergeVertices(bare, 1e-3)
  smooth.computeVertexNormals()
  parts.forEach((part) => part.dispose())
  return { body, shell: smooth }
}

export const toon = `
  uniform float px;
  float dotsAt(vec2 p, float rad){
    return 1.-smoothstep(rad-.1,rad+.1,length(fract(mat2(.939,-.343,.343,.939)*p)-.5));
  }
  float halftone(float shade, vec2 p, float mpp){
    float cell=.19;
    float lvl=max(0.,log2(cell/(12.*px*mpp)));
    float fine=cell/exp2(floor(lvl));
    float rad=sqrt(smoothstep(.22,1.,shade))*.5;
    float dots=mix(dotsAt(p/fine,rad),dotsAt(p/(fine*.5),rad),fract(lvl));
    float visible=smoothstep(1.6,3.,cell/(px*mpp));
    return mix(3.1416*rad*rad,dots,visible)*step(.04,rad)*mix(.5,.82,visible);
  }
  vec3 cel(vec3 b, vec3 n, vec3 toEye, vec2 p, float mpp){
    float d=dot(n,normalize(vec3(-.55,.75,.6)));
    float lit=smoothstep(.02,.14,d)*.55+smoothstep(.5,.6,d)*.45;
    vec3 c=mix(b*vec3(.50,.27,.72)+vec3(.05,0.,.12),b,lit);
    c=mix(c,c*1.12+vec3(.10,.09,0.),smoothstep(.82,.93,d));
    c=mix(c,vec3(1.,.96,.86),smoothstep(.965,.98,d));
    float rim=pow(1.-max(dot(n,toEye),0.),3.);
    c=mix(c,vec3(1.,.82,.55),smoothstep(.45,.75,rim)*.25*smoothstep(-.2,.2,n.x));
    return mix(c,vec3(.33,.02,.27),halftone(clamp(.78-d*.95,0.,1.),p,mpp));
  }
`

type FX = ReturnType<typeof createWaterFX>
type Shared = { px: T.IUniform<number>; lamp: T.IUniform<number>; res: T.IUniform<T.Vector2> }

export const stroke = `
  uniform vec2 res;
  vec4 inked(vec4 mvPosition, vec3 viewNormal){
    vec4 clip=projectionMatrix*mvPosition;
    vec2 dir=(projectionMatrix*vec4(viewNormal,0.)).xy*res;
    float len=length(dir);
    float perMetre=projectionMatrix[1][1]*res.y*.5/max(-mvPosition.z,.1);
    float width=clamp(.09*perMetre,.6*px,3.1*px);
    if(len>1e-6) clip.xy+=dir/len*width*2./res*clip.w;
    return clip;
  }
`

function withFog(uniforms: Record<string, T.IUniform>) {
  return { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...uniforms }
}

function bodyMaterial(fx: FX, shared: Shared, under: boolean) {
  return new T.ShaderMaterial({
    fog: true,
    side: T.DoubleSide,
    transparent: under,
    depthWrite: !under,
    defines: under ? { UNDER: 1 } : {},
    uniforms: withFog({ ...fx.uniforms, ...shared }),
    vertexShader: `
      #include <fog_pars_vertex>
      attribute float kind;
      varying vec3 vN, vP, vO, vON, vW; varying vec2 vUv; varying float vKind;
      void main(){
        vO=position/${size.toFixed(2)}; vON=normal; vUv=uv; vKind=kind;
        mat4 place=modelMatrix*instanceMatrix;
        vW=(place*vec4(position,1.)).xyz;
        vec4 mvPosition=viewMatrix*vec4(vW,1.);
        vP=mvPosition.xyz;
        vN=mat3(viewMatrix)*mat3(place)*normal;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      ${fx.glsl}
      ${toon}
      uniform float lamp;
      varying vec3 vN, vP, vO, vON, vW; varying vec2 vUv; varying float vKind;
      float hash(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
      float noise(vec3 p){
        vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+1.),f.x),f.y),f.z);
      }
      void main(){
        float mpp=length(fwidth(vO))*.6;
        vec3 face=abs(vON)+vec3(.003,.006,0.);
        vec2 flatP=face.x>face.y&&face.x>face.z?vO.zy:face.y>face.z?vO.xz:vO.xy;
        float above=vW.y-waterAt(vW.xz);
        #ifdef UNDER
        if(above>0.) discard;
        #else
        if(above<0.) discard;
        #endif
        vec3 n=normalize(vN);
        if(!gl_FrontFacing) n=-n;
        vec3 b=vec3(.957,.345,.11);
        float scuff=1.;
        if(vKind>3.5){
          float notch=step(.93,noise(vec3(atan(vO.x,vO.z)*9.,0.,3.)));
          if(vO.y<.15) b=mix(vec3(.93,.84,.64),vec3(.25,.12,.36),notch);
          if(vO.y<-.01) b=vec3(.25,.12,.36);
        } else if(vKind>2.5){
          vec2 cell=abs(fract(vUv*vec2(3.,4.))-.5);
          b=mix(vec3(.09,.17,.48),vec3(.55,.72,.95),step(.45,max(cell.x,cell.y)));
          scuff=0.;
        } else if(vKind>1.5){
          b=vec3(.72,.42,.05);
          scuff=0.;
        } else if(vKind>.5){
          b=vec3(.604,.561,.62);
          scuff=.5;
        }
        float wear=noise(vO*3.1)*.72+noise(vO*13.)*.38;
        b=mix(b,vec3(.72,.70,.72),scuff*step(.79,wear));
        b*=mix(.84,1.14,noise(vO*vec3(5.,1.6,5.)));
        vec3 toEye=normalize(-vP);
        vec3 c=cel(b,n,toEye,flatP,mpp);
        if(vKind>1.5&&vKind<2.5){
          float rib=.8+.2*step(.35,abs(fract(vO.y*11.)-.5)*2.);
          vec3 on=mix(vec3(1.,.55,.03),vec3(1.,1.,.55),pow(max(dot(n,toEye),0.),3.))*rib;
          c=mix(c*.7,on,lamp);
        }
        #ifdef UNDER
        float see=exp(min(above,0.)*.75);
        gl_FragColor=vec4(mix(vec3(.08,.07,.29),c*vec3(.55,.8,1.),see),.72*see);
        #else
        float lap=1.-smoothstep(.03,.1,above+.06*(noise(vec3(vW.xz*6.,time*.7))-.5));
        c=mix(c,vec3(.75,.97,1.),lap);
        gl_FragColor=vec4(c,1.);
        #endif
        #include <fog_fragment>
      }`,
  })
}

function hullMaterial(shared: Shared, fx: FX) {
  return new T.ShaderMaterial({
    fog: true,
    side: T.BackSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 4,
    uniforms: withFog({
      ...fx.uniforms, ...shared,
    }),
    vertexShader: `
      #include <fog_pars_vertex>
      uniform float px;
      ${stroke}
      varying vec3 vW;
      void main(){
        mat4 place=modelMatrix*instanceMatrix;
        vec4 mvPosition=viewMatrix*place*vec4(position,1.);
        vW=(place*vec4(position,1.)).xyz;
        gl_Position=inked(mvPosition,mat3(viewMatrix)*mat3(place)*normal);
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      ${fx.glsl}
      varying vec3 vW;
      void main(){
        if(vW.y<waterAt(vW.xz)) discard;
        gl_FragColor=vec4(.02,.015,.03,1.);
        #include <fog_fragment>
      }`,
  })
}

const fringes = [['#7af0ff', 7, 3, 1.9], ['#1d5cff', 4, 2, 1.7], ['#bfe4ff', -4, -2, 1.5]] as const

function fringeMaterial(shared: Shared, fx: FX, [color, x, y, back]: (typeof fringes)[number]) {
  return new T.ShaderMaterial({
    fog: true,
    uniforms: withFog({
      ...fx.uniforms, ...shared,
      ink: { value: new T.Color(color).convertLinearToSRGB() },
      shift: { value: new T.Vector3(x, y, back) },
    }),
    vertexShader: `
      #include <fog_pars_vertex>
      uniform float px; uniform vec3 shift;
      ${stroke}
      varying vec3 vW;
      void main(){
        mat4 place=modelMatrix*instanceMatrix;
        vec4 mvPosition=viewMatrix*place*vec4(position,1.);
        vW=(place*vec4(position,1.)).xyz;
        float near=clamp(.09*projectionMatrix[1][1]*res.y*.5/max(-mvPosition.z,.1)/(3.1*px),0.,1.);
        vec4 behind=vec4(mvPosition.xyz*(1.+shift.z/max(-mvPosition.z,.1)),1.);
        gl_Position=inked(behind,mat3(viewMatrix)*mat3(place)*normal);
        gl_Position.xy+=shift.xy*near*near*px*2./res*gl_Position.w;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      ${fx.glsl}
      uniform vec3 ink;
      varying vec3 vW;
      void main(){
        if(vW.y<waterAt(vW.xz)) discard;
        gl_FragColor=vec4(ink,1.);
        #include <fog_fragment>
      }`,
  })
}

function glowMaterial(shared: Shared) {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { ...shared },
    vertexShader: `
      varying vec2 vUv;
      void main(){
        vUv=position.xy;
        vec4 mv=viewMatrix*modelMatrix*instanceMatrix*vec4(0.,${(lampHeight * size).toFixed(2)},0.,1.);
        float size=max(${(2.3 * size).toFixed(2)},-mv.z*.012);
        mv.xy+=position.xy*size;
        mv.xyz*=1.-min(.8/max(length(mv.xyz),1.),.3);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform float lamp;
      varying vec2 vUv;
      void main(){
        float r=length(vUv);
        float a=lamp*.55*exp(-r*r*7.)*(1.-smoothstep(.8,1.,r));
        gl_FragColor=vec4(1.,.66,.12,a);
      }`,
  })
}

function ropeMaterial(shared: Shared, fx: FX, outline: boolean) {
  return new T.ShaderMaterial({
    fog: true,
    side: outline ? T.BackSide : T.FrontSide,
    defines: outline ? { OUTLINE: 1 } : {},
    uniforms: withFog({ ...fx.uniforms, ...shared }),
    vertexShader: `
      #include <fog_pars_vertex>
      ${fx.glsl}
      uniform float px;
      ${stroke}
      attribute vec3 ropeA, ropeB;
      varying vec3 vN, vP; varying vec3 vRope;
      void main(){
        float s=position.z;
        vec3 span=ropeB-ropeA;
        float len=length(span);
        float sag=min(.9,len*.028);
        vec3 centre=mix(ropeA,ropeB,s);
        centre.y=max(centre.y-sag*4.*s*(1.-s),waterAt(centre.xz)+.1);
        vec3 along=normalize(span+vec3(0.,-sag*4.*(1.-2.*s),0.));
        vec3 side=normalize(cross(vec3(0.,1.,0.),along));
        vec3 up=cross(along,side);
        vec3 radial=side*position.x+up*position.y;
        vec4 mvPosition=viewMatrix*vec4(centre+radial*.145,1.);
        vP=mvPosition.xyz;
        vN=mat3(viewMatrix)*radial;
        vRope=vec3(position.xy,s*len);
        #ifdef OUTLINE
        gl_Position=inked(mvPosition,vN);
        #else
        gl_Position=projectionMatrix*mvPosition;
        #endif
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      ${toon}
      varying vec3 vN, vP; varying vec3 vRope;
      void main(){
        #ifdef OUTLINE
        vec3 c=vec3(.02,.015,.03);
        #else
        float around=atan(vRope.y,vRope.x);
        vec2 skin=vec2(vRope.z,around*.145);
        float mpp=length(vec2(fwidth(vRope.z),length(fwidth(vRope.xy))*.145))*.7;
        float turn=around/6.2832*3.+vRope.z*1.55;
        float f=fract(turn);
        float blur=smoothstep(.2,.7,fwidth(vRope.z*1.55));
        float round=sin(f*3.14159);
        vec3 b=mix(vec3(1.,.80,.42),vec3(.957,.345,.11),step(2.,mod(floor(turn),3.)));
        b=mix(b,vec3(.93,.64,.33),blur);
        vec3 c=cel(b*mix(.72,1.08,mix(round,.7,blur)),normalize(vN),normalize(-vP),skin,mpp);
        float groove=(1.-smoothstep(.07,.17,min(f,1.-f)))*(1.-blur);
        c=mix(c,vec3(.02,.015,.03),groove*.92);
        #endif
        gl_FragColor=vec4(c,1.);
        #include <fog_fragment>
      }`,
  })
}

export function createBuoyLine(
  renderer: T.WebGLRenderer, scene: T.Scene, runs: Spot[][], options: { bodies?: number } = {},
) {
  const time = { value: 0 }
  const swell = { value: waves }
  const fx = createWaterFX(renderer, scene, {
    height: surfaceHeight,
    heightGLSL: `
      uniform vec4 swell[${waves.length}];
      float waterBase(vec2 p){
        float h=0.;
        for(int j=0;j<${waves.length};j++){ vec4 w=swell[j]; h+=w.z*sin(dot(w.xy,p)-w.w*time); }
        return h;
      }`,
    uniforms: { time, swell },
    style: 'comic-funk-verse',
    light: 'moonlit',
  })
  const shared: Shared = { px: { value: renderer.getPixelRatio() }, lamp: { value: 1 }, res: { value: new T.Vector2(1, 1) } }
  const { body, shell } = buoyGeometry()
  const bodyMat = bodyMaterial(fx, shared, false)
  const underMat = bodyMaterial(fx, shared, true)
  const inkMat = hullMaterial(shared, fx)
  const fringeMats = fringes.map((fringe) => fringeMaterial(shared, fx, fringe))
  const glowMat = glowMaterial(shared)
  const ropeMat = ropeMaterial(shared, fx, false)
  const ropeInk = ropeMaterial(shared, fx, true)
  const glowQuad = new T.PlaneGeometry(2, 2)
  const ropeTube = new T.CylinderGeometry(1, 1, 1, 10, 28, true).rotateX(Math.PI / 2).translate(0, 0, 0.5)

  const group = new T.Group()
  group.name = 'Rope-linked race buoys'
  type Buoy = Spot & { matrix: T.Matrix4; rest: T.Quaternion; seed: number; body?: Body }
  type Body = { handle: Handle; glow: { color: number; radius: number; strength: number }; buoy?: Buoy }
  type Chunk = {
    buoys: Buoy[]
    links: [Buoy, Buoy][]
    meshes: T.InstancedMesh[]
    ropeA?: T.InstancedBufferAttribute
    ropeB?: T.InstancedBufferAttribute
    center: T.Vector3
    radius: number
  }
  const chunks: Chunk[] = []
  const all: Buoy[] = []
  const up = new T.Vector3(0, 1, 0)

  for (const run of runs) {
    const line: Buoy[] = run.map((spot) => ({
      ...spot, matrix: new T.Matrix4(), rest: new T.Quaternion().setFromAxisAngle(up, spot.yaw), seed: Math.random(),
    }))
    all.push(...line)
    for (let first = 0; first < line.length; first += 16) {
      const buoys = line.slice(first, first + 16)
      const links: [Buoy, Buoy][] = []
      for (let j = first; j < Math.min(first + 16, line.length - 1); j++) links.push([line[j], line[j + 1]])
      const box = new T.Box3()
      for (const b of [...buoys, ...links.map((l) => l[1])]) box.expandByPoint(new T.Vector3(b.x, 0, b.z))
      const bounds = box.getBoundingSphere(new T.Sphere())
      bounds.radius += 9
      const layers: [T.BufferGeometry, T.Material][] = [
        [body, bodyMat], [shell, inkMat], [glowQuad, glowMat], [body, underMat],
        ...fringeMats.map((material): [T.BufferGeometry, T.Material] => [shell, material]),
      ]
      const meshes = layers.map(([geometry, material]) => {
        const mesh = new T.InstancedMesh(geometry, material, buoys.length)
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        mesh.boundingSphere = bounds.clone()
        if (material === underMat) mesh.renderOrder = 1
        if (material === bodyMat) mesh.layers.enable(7)
        group.add(mesh)
        return mesh
      })
      const chunk: Chunk = { buoys, links, meshes, center: bounds.center, radius: bounds.radius }
      if (links.length) {
        chunk.ropeA = new T.InstancedBufferAttribute(new Float32Array(links.length * 3), 3).setUsage(T.DynamicDrawUsage)
        chunk.ropeB = new T.InstancedBufferAttribute(new Float32Array(links.length * 3), 3).setUsage(T.DynamicDrawUsage)
        const geometry = ropeTube.clone()
        geometry.setAttribute('ropeA', chunk.ropeA)
        geometry.setAttribute('ropeB', chunk.ropeB)
        for (const material of [ropeMat, ropeInk]) {
          const mesh = new T.InstancedMesh(geometry, material, links.length)
          mesh.boundingSphere = bounds.clone()
          if (material === ropeMat) mesh.layers.enable(7)
          group.add(mesh)
        }
      }
      chunks.push(chunk)
    }
  }

  const proxyShape = new T.Mesh(new T.BoxGeometry(3.4 * size, 1.12 * size, 3.4 * size), new T.MeshBasicMaterial({ visible: false }))
  const bodies: Body[] = Array.from({ length: Math.min(options.bodies ?? 16, all.length) }, (_, i) => {
    const object = new T.Group().add(proxyShape.clone())
    object.position.set(0, -1000, 0)
    const glow = { color: 0xff9a1c, radius: 2.8 * size, strength: 0 }
    const handle = fx.add(object, { submerge: 0.28, balance: 0.38, glow: i < 8 ? glow : undefined })
    object.visible = false
    return { handle, glow }
  })

  const slope = new T.Vector3(), position = new T.Vector3(), tilt = new T.Quaternion(), one = new T.Vector3(1, 1, 1)
  function ride(b: Buoy, t: number) {
    const e = 1.2
    slope.set(
      -(surfaceHeight(b.x + e, b.z, t) - surfaceHeight(b.x - e, b.z, t)) / (2 * e), 1,
      -(surfaceHeight(b.x, b.z + e, t) - surfaceHeight(b.x, b.z - e, t)) / (2 * e),
    ).normalize()
    tilt.setFromUnitVectors(up, slope).multiply(b.rest)
    position.set(b.x, surfaceHeight(b.x, b.z, t) + restHeight, b.z)
  }
  function pose(b: Buoy, t: number) {
    if (b.body) b.matrix.compose(b.body.handle.object.position, b.body.handle.object.quaternion, one)
    else {
      ride(b, t)
      b.matrix.compose(position, tilt, one)
    }
  }

  let nextAssign = 0
  function assign(focus: T.Vector3, t: number) {
    const near = all
      .map((b) => [b, (b.x - focus.x) ** 2 + (b.z - focus.z) ** 2] as const)
      .sort((a, b) => a[1] - b[1])
      .slice(0, bodies.length)
      .map(([b]) => b)
    const keep = new Set(near)
    for (const slot of bodies)
      if (slot.buoy && !keep.has(slot.buoy)) {
        slot.buoy.body = undefined
        slot.buoy = undefined
      }
    for (const b of near) {
      if (b.body) continue
      const slot = bodies.find((s) => !s.buoy)!
      slot.buoy = b
      b.body = slot
      ride(b, t)
      const object = slot.handle.object
      object.visible = true
      slot.handle.seed = b.seed
      object.position.copy(position)
      object.quaternion.copy(tilt)
      slot.handle.velocity.set(0, 0, 0)
      slot.handle.spin.set(0, 0, 0)
    }
  }

  const centre = new T.Vector3()
  const end = new T.Vector3()
  const heading = new T.Vector3()
  function update(t: number, dt: number, camera: T.PerspectiveCamera, focus: T.Vector3 = camera.position) {
    dt = Math.min(dt, 0.05)
    if (t >= nextAssign) {
      assign(focus, t)
      nextAssign = t + 0.3
    }
    for (const { handle, buoy } of bodies) {
      if (!buoy) continue
      const p = handle.object.position, v = handle.velocity
      v.x += (-4 * (p.x - buoy.x) - 1.6 * v.x) * dt
      v.z += (-4 * (p.z - buoy.z) - 1.6 * v.z) * dt
      heading.set(0, 0, 1).applyQuaternion(handle.object.quaternion)
      const off = T.MathUtils.euclideanModulo(Math.atan2(heading.x, heading.z) - buoy.yaw + Math.PI, Math.PI * 2) - Math.PI
      handle.spin.y += (-5 * off - 1.8 * handle.spin.y) * dt
    }
    shared.px.value = renderer.getPixelRatio()
    renderer.getDrawingBufferSize(shared.res.value)
    for (const slot of bodies) slot.glow.strength = slot.buoy ? 0.75 * shared.lamp.value : 0
    scene.userData.waterSources = bodies.filter((slot) => slot.buoy)
      .map(({ handle }) => new T.Vector4(handle.object.position.x, handle.object.position.z, 1.7 * size, 1))
    fx.update(dt, t, camera, centre.set(focus.x, 0, focus.z))
    for (const chunk of chunks) {
      if (chunk.center.distanceTo(centre) > chunk.radius + 520 && chunk.meshes[0].userData.placed) continue
      chunk.meshes[0].userData.placed = true
      chunk.buoys.forEach((b, i) => {
        pose(b, t)
        for (const mesh of chunk.meshes) mesh.setMatrixAt(i, b.matrix)
      })
      for (const mesh of chunk.meshes) mesh.instanceMatrix.needsUpdate = true
      if (!chunk.ropeA || !chunk.ropeB) continue
      chunk.links.forEach(([a, b], i) => {
        for (const [buoy, sign, attribute] of [[a, a.flip ? -1 : 1, chunk.ropeA!], [b, b.flip ? 1 : -1, chunk.ropeB!]] as const) {
          if (!chunk.buoys.includes(buoy)) pose(buoy, t)
          end.copy(eye)
          end.z *= sign
          end.applyMatrix4(buoy.matrix)
          attribute.setXYZ(i, end.x, end.y, end.z)
        }
      })
      chunk.ropeA.needsUpdate = chunk.ropeB.needsUpdate = true
    }
  }

  return { group, fx, update, buoys: all }
}

export function inspectBuoy(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera) {
  const scene = new T.Scene()
  scene.fog = new T.Fog(0x96a4ee, 470, 2300)
  const water = ocean(scene, { sites: [], poses: [], scale: 1, update: () => {} } as unknown as Parameters<typeof ocean>[1], renderer)
  for (const child of scene.children) {
    const material = (child as T.Mesh).material as T.ShaderMaterial
    if (material?.transparent) material.depthWrite = false
  }
  const run = [-13, 0, 13].map((x) => ({ x, z: 0, yaw: -Math.PI / 2, flip: true }))
  const line = createBuoyLine(renderer, scene, [run], { bodies: 3 })
  scene.add(line.group)
  const focus = new T.Vector3()

  renderer.domElement.addEventListener('dblclick', () => {
    const body = line.buoys[1].body
    if (!body) return
    body.handle.object.position.y += 3
    body.handle.spin.set(Math.random() * 2 - 1, Math.random() - 0.5, Math.random() * 2 - 1)
  })

  let last = -1
  return (distance: number, yaw: number, pitch: number, now: number) => {
    document.querySelector('#hint')!.textContent = 'Drag to rotate　·　Scroll to zoom　·　Double-click to drop the middle buoy'
    const dt = last < 0 ? 0 : now - last
    last = now
    camera.position.setFromSphericalCoords(distance, Math.PI / 2 + pitch, yaw)
    camera.position.y = Math.max(0.6, camera.position.y + 1.4)
    camera.lookAt(0, 1.4, 0)
    camera.updateMatrixWorld()
    water(camera, now)
    line.update(now, dt, camera, focus)
    renderer.render(scene, camera)
  }
}
