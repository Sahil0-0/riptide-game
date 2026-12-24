import * as T from 'three'

export type Style = {
  foam: number
  spray: number
  ripple: number
  deep: number
  bands: number
  halftone: number
}

export const styles = {
  'comic-funk-verse': { foam: 0xbff7ff, spray: 0x7af0ff, ripple: 0x2fd2f2, deep: 0x14124a, bands: 3, halftone: 1 },
  'anime-exaggeration': { foam: 0xeafcff, spray: 0xbfefff, ripple: 0x63c7ff, deep: 0x0b1d5c, bands: 5, halftone: 0.45 },
  clean: { foam: 0xf2fbff, spray: 0xdff4ff, ripple: 0x9fdcf0, deep: 0x06283d, bands: 0, halftone: 0 },
} satisfies Record<string, Style>

export type Light = { dir: [number, number, number]; color: number; strength: number }

export const lights = {
  moonlit: { dir: [0.14, 0.21, -1], color: 0xfff0c2, strength: 0.9 },
  sunset: { dir: [-0.8, 0.18, -0.55], color: 0xff9a5c, strength: 1.05 },
  noon: { dir: [0.25, 1, 0.2], color: 0xffffff, strength: 1.15 },
  storm: { dir: [0.3, 0.7, 0.5], color: 0x9fb4c8, strength: 0.55 },
} satisfies Record<string, Light>

export const qualities = {
  low: { reflection: 0, spray: 160, grid: 96, ripples: 8 },
  medium: { reflection: 0.35, spray: 420, grid: 160, ripples: 16 },
  high: { reflection: 0.5, spray: 800, grid: 224, ripples: 24 },
}

export type Glow = { color: number; radius: number; strength: number; offsets?: readonly T.Vector3[] }
export type Wake = { width: number; reach: number; life?: number }
export type ItemOptions = {
  submerge?: number
  driven?: boolean
  balance?: number
  glow?: Glow
  wake?: Wake
}

export type Options = {
  height?: (x: number, z: number, t: number) => number
  heightGLSL?: string
  uniforms?: Record<string, T.IUniform>
  style: keyof typeof styles | Style
  light?: keyof typeof lights | Light
  quality?: keyof typeof qualities
  size?: number
  speed?: { double: number; cap: number }
  gravity?: number
}

const MAX_ITEMS = 16
const MAX_GLOWS = 8
const MAX_RIPPLES = 24
const WAKE_POINTS = 96
const RIPPLE_WAVELENGTH = 1.5
const RIPPLE_LIFE = 4.5
const REFLECT_LAYER = 7

function rippleHeight(r: T.Vector4, s: T.Vector4, x: number, z: number, t: number) {
  const age = t - r.z
  if (age < 0 || age > RIPPLE_LIFE || r.w <= 0) return 0
  const d = Math.hypot(x - r.x, z - r.y)
  const a = Math.atan2(z - r.y, x - r.x)
  const front = d + (0.16 * Math.sin(3 * a + s.w) + 0.09 * Math.sin(5 * a + 2.7 * s.w)) * Math.min(1, d)
  const off = front - s.z * age
  const width = 0.55 + 0.5 * age
  const env = (r.w * (0.75 + 0.25 * Math.sin(2 * a + 4.3 * s.w)) * Math.exp(-(off * off) / (width * width) - 0.8 * age)) / Math.sqrt(1 + d)
  return env * Math.cos(s.x * (front - s.y * age))
}

const noiseGLSL = `
  float fxHash(vec2 n){ return fract(sin(dot(n,vec2(127.1,311.7)))*43758.5453); }
  float fxNoise(vec2 p){
    vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(fxHash(i),fxHash(i+vec2(1,0)),f.x),mix(fxHash(i+vec2(0,1)),fxHash(i+1.),f.x),f.y);
  }
`

const styleGLSL = `
  uniform float fxBands, fxHalftone;
  vec2 fxDotP;
  float fxMpp;
  float fxDots(vec2 p, float r){
    return 1.-smoothstep(r-.12,r+.12,length(fract(mat2(.7071,-.7071,.7071,.7071)*p)-.5));
  }
  float fxInk(float a){
    a=clamp(a,0.,1.);
    if(fxBands<.5) return a;
    float x=a*fxBands, f=fract(x);
    float r=sqrt(f)*.74;
    float cell=.14;
    float lvl=max(0.,log2(cell/(6.*fxMpp)));
    float fine=cell/exp2(floor(lvl));
    float dots=mix(fxDots(fxDotP/fine,r),fxDots(fxDotP/(fine*.5),r),fract(lvl));
    dots=mix(f,dots,smoothstep(2.,4.,cell/fxMpp))*smoothstep(0.,.06,f)*smoothstep(.06,.24,x);
    float w=max(fwidth(x),.02);
    float soft=smoothstep(.5-w,.5+w,f);
    return (floor(x)+mix(soft,dots,fxHalftone))/fxBands;
  }
`

type Item = {
  object: T.Object3D
  under: T.Object3D
  opts: ItemOptions
  seed: number
  stir: number
  center: T.Vector3
  size: T.Vector3
  velocity: T.Vector3
  spin: T.Vector3
  wet: number
  speed: number
  nextRipple: number
  owed: number
  wake?: { mesh: T.Mesh; points: Float32Array; count: number; last: number }
  materials: T.Material[]
}

export type Handle = {
  readonly object: T.Object3D
  readonly velocity: T.Vector3
  readonly spin: T.Vector3
  readonly wet: number
  speed: number
  seed: number
  remove(): void
}

export function createWaterFX(renderer: T.WebGLRenderer, scene: T.Scene, options: Options) {
  const g = options.gravity ?? 9.81
  const response = options.speed ?? { double: 20, cap: 140 }
  const base = options.height ?? (() => 0)
  const baseGLSL = options.heightGLSL ?? 'float waterBase(vec2 p){ return 0.; }'
  const wind = new T.Vector2()
  let q = qualities[options.quality ?? 'medium']
  let now = 0

  const ripples = Array.from({ length: MAX_RIPPLES }, () => new T.Vector4(0, 0, -1e3, 0))
  const rippleWave = Array.from({ length: MAX_RIPPLES }, () => new T.Vector4())
  let rippleAt = 0
  const u = {
    ...options.uniforms,
    time: options.uniforms?.time ?? { value: 0 },
    fxRipples: { value: ripples },
    fxRippleWave: { value: rippleWave },
    fxFoam: { value: new T.Color() },
    fxSpray: { value: new T.Color() },
    fxRipple: { value: new T.Color() },
    fxDeep: { value: new T.Color() },
    fxBands: { value: 0 },
    fxHalftone: { value: 0 },
    fxLightDir: { value: new T.Vector3() },
    fxLight: { value: new T.Color() },
  }

  const heightGLSL = `
    uniform float time;
    uniform vec4 fxRipples[${MAX_RIPPLES}], fxRippleWave[${MAX_RIPPLES}];
    ${baseGLSL}
    float fxRippleAt(vec2 p, out float crest){
      float h=0.; crest=0.;
      for(int i=0;i<${MAX_RIPPLES};i++){
        vec4 r=fxRipples[i];
        float age=time-r.z;
        if(r.w<=0.||age<0.||age>${RIPPLE_LIFE.toFixed(1)}) continue;
        vec4 s=fxRippleWave[i];
        float d=distance(p,r.xy);
        if(abs(d-s.z*age)>.3+2.2*(.55+.5*age)) continue;
        float a=d>1e-4?atan(p.y-r.y,p.x-r.x):0.;
        float front=d+(.16*sin(3.*a+s.w)+.09*sin(5.*a+2.7*s.w))*min(1.,d);
        float off=front-s.z*age;
        float width=.55+.5*age;
        float env=r.w*(.75+.25*sin(2.*a+4.3*s.w))*exp(-off*off/(width*width)-.8*age)/sqrt(1.+d);
        float c=cos(s.x*(front-s.y*age));
        h+=env*c;
        crest+=env*smoothstep(.55,.95,c);
      }
      return h;
    }
    float waterAt(vec2 p){ float c; return waterBase(p)+fxRippleAt(p,c); }
  `

  const height = (x: number, z: number, t = now) => {
    let h = base(x, z, t)
    ripples.forEach((r, i) => (h += rippleHeight(r, rippleWave[i], x, z, t)))
    return h
  }

  function ripple(x: number, z: number, strength: number) {
    ripples[rippleAt].set(x, z, now, Math.min(0.35, strength))
    const k = (2 * Math.PI) / (RIPPLE_WAVELENGTH * (0.65 + 0.9 * Math.random()))
    const phase = Math.sqrt(g / k)
    rippleWave[rippleAt].set(k, phase, phase / 2, Math.random() * Math.PI * 2)
    rippleAt = (rippleAt + 1) % q.ripples
  }

  function setStyle(s: keyof typeof styles | Style) {
    const v = typeof s === 'string' ? styles[s] : s
    u.fxFoam.value.set(v.foam)
    u.fxSpray.value.set(v.spray)
    u.fxRipple.value.set(v.ripple)
    u.fxDeep.value.set(v.deep)
    u.fxBands.value = v.bands
    u.fxHalftone.value = v.halftone
  }

  function setLight(l: keyof typeof lights | Light) {
    const v = typeof l === 'string' ? lights[l] : l
    u.fxLightDir.value.fromArray(v.dir).normalize()
    u.fxLight.value.set(v.color).multiplyScalar(v.strength)
  }
  setStyle(options.style)
  setLight(options.light ?? 'noon')

  const reflection = new T.WebGLRenderTarget(1, 1, { stencilBuffer: !!renderer.getContextAttributes()?.stencil })
  const mirror = new T.PerspectiveCamera()
  mirror.layers.set(REFLECT_LAYER)

  const foamItems = Array.from({ length: MAX_ITEMS }, () => new T.Vector4())
  const foamYaw = new Float32Array(MAX_ITEMS)
  const foamSeed = Array.from({ length: MAX_ITEMS }, () => new T.Vector2())
  const glowAt = Array.from({ length: MAX_GLOWS }, () => new T.Vector4())
  const glowColor = Array.from({ length: MAX_GLOWS }, () => new T.Vector4())

  const overlayUniforms = {
    ...u,
    fxItems: { value: foamItems },
    fxYaw: { value: foamYaw },
    fxSeed: { value: foamSeed },
    fxGlowAt: { value: glowAt },
    fxGlowColor: { value: glowColor },
    fxReflection: { value: reflection.texture },
    fxReflect: { value: 0 },
    fxRes: { value: new T.Vector2(1, 1) },
    fxSize: { value: options.size ?? 90 },
  }

  function grid(segments: number) {
    return new T.PlaneGeometry(options.size ?? 90, options.size ?? 90, segments, segments).rotateX(-Math.PI / 2)
  }

  const overlay = new T.Mesh(
    grid(q.grid),
    new T.ShaderMaterial({
      uniforms: overlayUniforms,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
        ${heightGLSL}
        varying vec3 vW; varying vec2 vLocal;
        void main(){
          vec3 w=(modelMatrix*vec4(position,1.)).xyz;
          vLocal=position.xz;
          w.y=waterAt(w.xz)+.02;
          vW=w;
          gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
        }`,
      fragmentShader: `
        ${heightGLSL}
        ${noiseGLSL}
        ${styleGLSL}
        uniform vec3 fxFoam, fxRipple, fxLightDir, fxLight;
        uniform vec4 fxItems[${MAX_ITEMS}], fxGlowAt[${MAX_GLOWS}], fxGlowColor[${MAX_GLOWS}];
        uniform float fxYaw[${MAX_ITEMS}], fxReflect, fxSize;
        uniform vec2 fxRes, fxSeed[${MAX_ITEMS}];
        uniform sampler2D fxReflection;
        varying vec3 vW; varying vec2 vLocal;
        void main(){
          vec2 p=vW.xz;
          fxDotP=p;
          fxMpp=length(fwidth(p))*.5;
          float crest;
          float h=waterBase(p)+fxRippleAt(p,crest);
          float e=.12, c2;
          vec2 grad=vec2(waterBase(p+vec2(e,0))+fxRippleAt(p+vec2(e,0),c2)-h, waterBase(p+vec2(0,e))+fxRippleAt(p+vec2(0,e),c2)-h)/e;
          vec3 v=normalize(vW-cameraPosition);
          vec3 n=normalize(vec3(-grad.x,1.,-grad.y));
          vec4 acc=vec4(0.);
          float grain=fxNoise(p*2.6+vec2(time*.35,-time*.2));
          if(fxReflect>0.){
            vec2 uv=gl_FragCoord.xy/fxRes;
            uv.y=1.-uv.y;
            uv+=grad*.07+(grain-.5)*.012;
            vec4 img=texture2D(fxReflection,uv);
            float fres=.28+.6*pow(1.-abs(v.y),3.);
            float a=img.a*fres*fxReflect*(.6+.4*step(.38,fxNoise(p*vec2(.9,4.)+time*.3)));
            acc=vec4(img.rgb*a,a);
          }
          for(int i=0;i<${MAX_GLOWS};i++){
            vec4 G=fxGlowAt[i];
            if(G.w<=0.) continue;
            vec2 d=p-G.xz;
            vec2 toCam=normalize(cameraPosition.xz-G.xz+vec2(1e-4));
            float along=dot(d,toCam), across=dot(d,vec2(-toCam.y,toCam.x));
            float spread=G.w+max(G.y,0.)*.6;
            float q=length(vec2(along/(spread*(along>0.?2.2:1.)),across/spread));
            float fall=exp(-2.2*q*q)*exp(-max(G.y,0.)*.45);
            float sparkle=.7+.6*smoothstep(.45,.8,grain);
            float a=fxInk(fall*fxGlowColor[i].a*sparkle);
            vec3 c=fxGlowColor[i].rgb*a;
            acc.rgb+=c; acc.a+=a*.55;
          }
          float foam=0.;
          for(int i=0;i<${MAX_ITEMS};i++){
            vec4 I=fxItems[i];
            if(I.z<=0.) continue;
            vec2 d=p-I.xy;
            float cs=cos(fxYaw[i]), sn=sin(fxYaw[i]);
            vec2 l=vec2(cs*d.x-sn*d.y, sn*d.x+cs*d.y);
            float k=length(l/I.zw);
            float dist=(k-1.)*min(I.z,I.w);
            if(dist<-.6||dist>2.2) continue;
            float sd=fxSeed[i].x;
            vec2 ring=l/max(length(l),1e-4);
            float wob=(grain-.5)*.3+(fxNoise(ring*1.7+sd*31.+time*.12)-.5)*.42;
            float lip=1.-smoothstep(.06,.22+.24*fxNoise(ring*2.3+sd*7.),abs(dist-.08+wob));
            float train=0.;
            for(int j=0;j<2;j++){
              float fj=float(j);
              float lambda=mix(.6,1.05,fract(sd*(7.13+fj*5.7)))*(1.+fj*.618);
              float k=6.2832/lambda;
              float ph=k*(dist+wob*.6)-sqrt(9.81*k)*time+6.2832*fract(sd*(3.7+fj*11.3));
              float arc=smoothstep(.32,.62,fxNoise(ring*(1.6+fj)+vec2(sd*19.+fj*5.,time*.09)));
              train+=smoothstep(.72,.96,cos(ph))*arc;
            }
            float lace=min(train,1.)*exp(-max(dist,0.)*1.15)*smoothstep(.12,.4,dist)*(.45+.55*fxSeed[i].y)*(1.-smoothstep(1.6,2.2,dist));
            foam=max(foam,(lip+lace)*smoothstep(-.35,-.05,dist));
          }
          float ring=clamp(crest*7.,0.,1.);
          float fa=fxInk(foam*.95);
          float ra=fxInk(ring*.8);
          vec3 lit=clamp(.35+.75*fxLight,0.,1.25);
          acc=mix(acc,vec4(fxRipple*lit,1.),ra);
          acc=mix(acc,vec4(fxFoam*lit,1.),fa);
          vec3 hv=normalize(fxLightDir-v);
          float glint=smoothstep(.9965,.999,dot(n,hv))*clamp(ring+foam,0.,1.);
          acc.rgb+=fxLight*glint; acc.a+=glint;
          float edge=1.-smoothstep(.38*fxSize,.49*fxSize,max(abs(vLocal.x),abs(vLocal.y)));
          acc*=edge;
          if(acc.a<.004) discard;
          acc.a=min(acc.a,1.);
          gl_FragColor=vec4(acc.rgb/max(acc.a,.001),acc.a);
        }`,
    }),
  )
  overlay.frustumCulled = false
  overlay.renderOrder = 2
  scene.add(overlay)

  const sprayMax = qualities.high.spray
  const drops = new Float32Array(sprayMax * 8)
  let dropAt = 0
  const quad = new T.InstancedBufferGeometry()
  quad.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  quad.setIndex([0, 1, 2, 0, 2, 3])
  const dropBuffer = new T.InstancedInterleavedBuffer(drops, 8).setUsage(T.DynamicDrawUsage)
  quad.setAttribute('dropA', new T.InterleavedBufferAttribute(dropBuffer, 4, 0))
  quad.setAttribute('dropB', new T.InterleavedBufferAttribute(dropBuffer, 4, 4))
  quad.instanceCount = q.spray
  const spray = new T.Mesh(
    quad,
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute vec4 dropA, dropB;
        varying vec2 vUv; varying float vLife;
        void main(){
          vUv=position.xy; vLife=dropA.w;
          vec4 mv=viewMatrix*vec4(dropA.xyz,1.);
          vec3 vel=mat3(viewMatrix)*dropB.xyz;
          float s=length(vel.xy);
          vec2 dir=s>1e-4?vel.xy/s:vec2(0.,1.);
          vec2 c=position.xy*dropB.w*step(.001,dropA.w);
          c=dir*c.y*(1.+min(s*.09,2.2))+vec2(dir.y,-dir.x)*c.x;
          mv.xy+=c;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        uniform vec3 fxSpray, fxFoam, fxLight;
        varying vec2 vUv; varying float vLife;
        void main(){
          float r=length(vUv);
          if(r>1.) discard;
          vec3 c=mix(fxSpray,fxFoam,step(r,.5))*clamp(.35+.75*fxLight,0.,1.25);
          gl_FragColor=vec4(c,smoothstep(0.,.3,vLife)*(1.-smoothstep(.82,1.,r)));
        }`,
    }),
  )
  spray.frustumCulled = false
  spray.renderOrder = 4
  scene.add(spray)

  function drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number) {
    const o = dropAt * 8
    drops.set([x, y, z, 1, vx, vy, vz, size], o)
    dropAt = (dropAt + 1) % q.spray
  }

  function splash(x: number, z: number, strength: number, radius = 0.6) {
    const y = height(x, z)
    const n = Math.min(q.spray * 0.5, Math.round(14 + strength * 16))
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const out = (0.5 + Math.random()) * (0.8 + 0.5 * strength)
      const up = (0.6 + Math.random()) * (1.2 + 0.75 * strength)
      drop(
        x + Math.cos(a) * radius, y + 0.05, z + Math.sin(a) * radius,
        Math.cos(a) * out, up, Math.sin(a) * out,
        (0.035 + Math.random() * 0.06) * (0.7 + radius),
      )
    }
    ripple(x, z, 0.05 + 0.035 * strength)
  }

  function patch(material: T.Material, under: boolean) {
    const m = material.clone()
    if ((m as T.ShaderMaterial).isShaderMaterial) {
      console.warn('water-fx: ShaderMaterial cannot be patched automatically, see SKILL.md')
      return m
    }
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, u)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${heightGLSL}\nvarying vec3 fxW;`)
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          fxW=(modelMatrix*vec4(transformed,1.)).xyz;
          ${under
            ? `float fxH=waterAt(fxW.xz);
          vec3 fxB=fxW;
          if(fxB.y<fxH){
            float dd=fxH-fxB.y;
            fxB.y=fxH-dd*.75;
            fxB.xz+=min(dd,1.)*.07*vec2(sin(time*2.1+fxB.y*5.+fxB.z),cos(time*1.7+fxB.y*4.+fxB.x));
          }
          mvPosition=viewMatrix*vec4(fxB,1.);
          gl_Position=projectionMatrix*mvPosition;`
            : ''}`,
        )
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\n${heightGLSL}\n${noiseGLSL}\nuniform vec3 fxFoam, fxDeep, fxLight;\nvarying vec3 fxW;`,
        )
        .replace(
          '#include <dithering_fragment>',
          under
            ? `#include <dithering_fragment>
          float fxD=waterAt(fxW.xz)-fxW.y;
          if(fxD<0.) discard;
          float fxSee=exp(-fxD*1.9);
          gl_FragColor.rgb=mix(fxDeep,gl_FragColor.rgb*vec3(.55,.8,1.),fxSee);
          gl_FragColor.a=.62*fxSee;`
            : `#include <dithering_fragment>
          float fxA=fxW.y-waterAt(fxW.xz);
          if(fxA<0.) discard;
          gl_FragColor.rgb*=mix(.68,1.,smoothstep(.05,.28,fxA));
          float fxLine=1.-smoothstep(.025,.085,fxA+.05*(fxNoise(fxW.xz*6.+time*.7)-.5));
          gl_FragColor.rgb=mix(gl_FragColor.rgb,fxFoam*clamp(.35+.75*fxLight,0.,1.2),fxLine);`,
        )
    }
    m.customProgramCacheKey = () => 'water-fx:' + under
    if (under) {
      m.transparent = true
      m.depthWrite = false
    }
    return m
  }

  function makeWake() {
    const geo = new T.BufferGeometry()
    const attr = new T.BufferAttribute(new Float32Array(WAKE_POINTS * 2 * 4), 4).setUsage(T.DynamicDrawUsage)
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(WAKE_POINTS * 2 * 3), 3).setUsage(T.DynamicDrawUsage))
    geo.setAttribute('wake', attr)
    const index: number[] = []
    for (let i = 0; i < WAKE_POINTS - 1; i++) {
      const a = i * 2
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    geo.setIndex(index)
    geo.setDrawRange(0, 0)
    const mesh = new T.Mesh(
      geo,
      new T.ShaderMaterial({
        uniforms: u,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
        vertexShader: `
          ${heightGLSL}
          attribute vec4 wake;
          varying vec4 vK; varying vec2 vP;
          void main(){
            vK=wake; vP=position.xz;
            vec3 w=vec3(position.x,waterAt(position.xz)+.035,position.z);
            gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
          }`,
        fragmentShader: `
          uniform float time;
          uniform vec3 fxFoam, fxRipple, fxLight;
          ${noiseGLSL}
          ${styleGLSL}
          varying vec4 vK; varying vec2 vP;
          void main(){
            fxDotP=vP;
            fxMpp=length(fwidth(vP))*.5;
            float side=abs(vK.x), age=vK.y;
            float n=fxNoise(vP*1.7), m=fxNoise(vP*5.3+7.);
            float wall=smoothstep(.55,.76,side)*(1.-smoothstep(.78+.22*n,.98,side));
            float fleck=step(.82-.1*(1.-age),m)*(1.-smoothstep(.2,.5,side))*.6;
            float head=(1.-smoothstep(.0,.025,age))*(1.-smoothstep(.25,.6,side))*.6;
            float a=(wall*(.55+.6*n)+fleck+head)*pow(1.-age,1.5)*vK.z;
            a=fxInk(a);
            if(a<.01) discard;
            vec3 c=mix(fxRipple,fxFoam,smoothstep(.35,.8,a))*clamp(.35+.75*fxLight,0.,1.25);
            gl_FragColor=vec4(c,a);
          }`,
      }),
    )
    mesh.frustumCulled = false
    mesh.renderOrder = 3
    scene.add(mesh)
    return { mesh, points: new Float32Array(WAKE_POINTS * 6), count: 0, last: -1 }
  }

  const items: Item[] = []
  const box = new T.Box3()
  const inv = new T.Matrix4()
  const tmp = new T.Matrix4()
  const r = new T.Vector3(), f = new T.Vector3(), force = new T.Vector3(), torque = new T.Vector3()
  const com = new T.Vector3()
  const dq = new T.Quaternion(), qi = new T.Quaternion()

  function add(object: T.Object3D, opts: ItemOptions = {}): Handle {
    object.updateMatrixWorld(true)
    inv.copy(object.matrixWorld).invert()
    box.makeEmpty()
    object.traverse((o) => {
      const mesh = o as T.Mesh
      if (!mesh.isMesh) return
      mesh.geometry.computeBoundingBox()
      box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(tmp.multiplyMatrices(inv, mesh.matrixWorld)))
    })
    if (box.isEmpty()) throw new Error('water-fx: add() needs an object that contains at least one Mesh')
    const size = box.getSize(new T.Vector3()).multiply(object.scale)
    const center = box.getCenter(new T.Vector3()).multiply(object.scale)

    const materials: T.Material[] = []
    const under = object.clone(true)
    const swap = (root: T.Object3D, below: boolean) =>
      root.traverse((o) => {
        const mesh = o as T.Mesh
        if (!mesh.isMesh) return
        const make = (m: T.Material) => {
          const p = patch(m, below)
          materials.push(p)
          return p
        }
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(make) : make(mesh.material)
        if (below) mesh.renderOrder = 1
        else mesh.layers.enable(REFLECT_LAYER)
      })
    swap(object, false)
    swap(under, true)
    scene.add(object, under)

    const item: Item = {
      object, under, opts, center, size, materials,
      seed: Math.random(), stir: 0,
      velocity: new T.Vector3(), spin: new T.Vector3(),
      wet: 0, speed: 0, nextRipple: 0, owed: 0,
      wake: opts.wake ? makeWake() : undefined,
    }
    items.push(item)
    return {
      object,
      velocity: item.velocity,
      spin: item.spin,
      get wet() {
        return item.wet
      },
      get speed() {
        return item.speed
      },
      set speed(v: number) {
        item.speed = v
      },
      get seed() {
        return item.seed
      },
      set seed(v: number) {
        item.seed = v
      },
      remove() {
        const i = items.indexOf(item)
        if (i < 0) return
        items.splice(i, 1)
        scene.remove(object, under)
        materials.forEach((m) => m.dispose())
        if (item.wake) {
          scene.remove(item.wake.mesh)
          item.wake.mesh.geometry.dispose()
          ;(item.wake.mesh.material as T.Material).dispose()
        }
      },
    }
  }

  function float(item: Item, dt: number, t: number) {
    const { object, size } = item
    const submerge = T.MathUtils.clamp(item.opts.submerge ?? 0.45, 0.05, 0.95)
    const rot = object.quaternion
    com.copy(item.center)
    com.y -= size.y * (item.opts.balance ?? 0.22)
    r.copy(com).applyQuaternion(rot)
    const cx = object.position.x + r.x, cy = object.position.y + r.y, cz = object.position.z + r.z
    force.set(0, -g, 0)
    torque.set(0, 0, 0)
    let wet = 0
    const N = 27
    const column = Math.max(0.05, size.y / 3)
    for (let ix = -1; ix <= 1; ix++)
      for (let iy = -1; iy <= 1; iy++)
        for (let iz = -1; iz <= 1; iz++) {
          r.set(ix * size.x / 3, iy * size.y / 3, iz * size.z / 3).add(item.center).sub(com).applyQuaternion(rot)
          const x = cx + r.x, y = cy + r.y, z = cz + r.z
          const under = T.MathUtils.clamp((height(x, z, t) - y) / column + 0.5, 0, 1)
          if (under <= 0) continue
          wet += under / N
          f.copy(item.spin).cross(r).add(item.velocity)
          const damp = 0.9 * Math.sqrt(g / (submerge * size.y))
          f.multiplyScalar((-damp * under) / N)
          f.x *= 0.45
          f.z *= 0.45
          f.y += (g * under) / (N * submerge)
          force.add(f)
          torque.add(r.cross(f))
        }
    const air = 1 - wet
    force.x += (wind.x - item.velocity.x) * (0.05 + 0.25 * air) * (wind.lengthSq() > 0 ? 1 : 0)
    force.z += (wind.y - item.velocity.z) * (0.05 + 0.25 * air) * (wind.lengthSq() > 0 ? 1 : 0)
    item.velocity.addScaledVector(force, dt)
    r.copy(com).applyQuaternion(rot)
    object.position.add(r)
    object.position.addScaledVector(item.velocity, dt)
    qi.copy(rot).invert()
    torque.applyQuaternion(qi)
    torque.x /= (size.y * size.y + size.z * size.z) / 12
    torque.y /= (size.x * size.x + size.z * size.z) / 12
    torque.z /= (size.x * size.x + size.y * size.y) / 12
    torque.applyQuaternion(rot)
    item.spin.addScaledVector(torque, dt).multiplyScalar(Math.exp(-(0.15 + 2.2 * wet) * dt))
    const rate = item.spin.length()
    if (rate > 1e-8) rot.premultiply(dq.setFromAxisAngle(f.copy(item.spin).divideScalar(rate), rate * dt)).normalize()
    r.copy(com).applyQuaternion(rot)
    object.position.sub(r)

    const was = item.wet
    item.wet = wet
    const vy = item.velocity.y
    const radius = 0.4 * Math.max(size.x, size.z)
    if (was < 0.01 && wet >= 0.01 && vy < -1.2) splash(cx, cz, Math.min(9, -vy), radius)
    else if (was >= 0.01 && wet < 0.01 && vy > 1.2) splash(cx, cz, Math.min(5, vy * 0.6), radius * 0.7)
    else if (wet > 0.02 && Math.abs(vy) > 0.55 && t > item.nextRipple) {
      ripple(cx, cz, 0.025 * Math.min(3, Math.abs(vy)) * (0.7 + 0.6 * Math.random()))
      item.nextRipple = t + 0.4 + 0.5 * Math.random()
    }
  }

  function collide(t: number) {
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i], b = items[j]
        if (a.opts.driven && b.opts.driven) continue
        f.copy(b.center).applyQuaternion(b.object.quaternion).add(b.object.position)
        r.copy(a.center).applyQuaternion(a.object.quaternion).add(a.object.position)
        f.sub(r)
        const min = 0.42 * (Math.cbrt(a.size.x * a.size.y * a.size.z) + Math.cbrt(b.size.x * b.size.y * b.size.z)) * 1.24
        const d = f.length()
        if (d >= min || d < 1e-6) continue
        f.divideScalar(d)
        const wa = a.opts.driven ? 0 : b.opts.driven ? 1 : 0.5
        a.object.position.addScaledVector(f, -(min - d) * wa)
        b.object.position.addScaledVector(f, (min - d) * (1 - wa))
        const closing = torque.copy(a.velocity).sub(b.velocity).dot(f)
        if (closing <= 0) continue
        a.velocity.addScaledVector(f, -1.4 * closing * wa)
        b.velocity.addScaledVector(f, 1.4 * closing * (1 - wa))
        if (closing > 1.5 && Math.max(a.wet, b.wet) > 0 && t > Math.max(a.nextRipple, b.nextRipple)) {
          splash(r.x + f.x * d * 0.5, r.z + f.z * d * 0.5, Math.min(6, closing), 0.3)
          a.nextRipple = b.nextRipple = t + 0.4
        }
      }
  }

  function trail(item: Item, dt: number, t: number) {
    const w = item.wake!, o = item.opts.wake!
    const p = item.object.position
    const life = o.life ?? 3.2
    const above = p.y - height(p.x, p.z, t)
    const near = 1 - T.MathUtils.smoothstep(above, o.reach * 0.5, o.reach)
    const v = Math.min(Math.abs(item.speed), response.cap)
    const gate = T.MathUtils.smoothstep(v, 2, 15) * near
    const aggro = Math.pow(2, v / response.double)
    const pts = w.points
    f.set(0, 0, -1).applyQuaternion(item.object.quaternion).setY(0).normalize()
    if (t - w.last > life / (WAKE_POINTS - 4)) {
      pts.copyWithin(6, 0, (WAKE_POINTS - 1) * 6)
      w.count = Math.min(WAKE_POINTS, w.count + 1)
      w.last = t
    }
    w.count = Math.max(w.count, 1)
    pts.set([p.x, p.z, t, gate, o.width * Math.pow(aggro, 0.2), 0], 0)
    const pos = w.mesh.geometry.attributes.position as T.BufferAttribute
    const att = w.mesh.geometry.attributes.wake as T.BufferAttribute
    let n = 0
    for (let i = 0; i < w.count; i++) {
      const age = (t - pts[i * 6 + 2]) / life
      if (age > 1) break
      const a = Math.max(0, i - 1) * 6, b = Math.min(w.count - 1, i + 1) * 6
      let dx = pts[a] - pts[b], dz = pts[a + 1] - pts[b + 1]
      const len = Math.hypot(dx, dz)
      if (len < 1e-5) {
        dx = f.x
        dz = f.z
      } else {
        dx /= len
        dz /= len
      }
      const half = pts[i * 6 + 4] * (0.5 + 2.4 * age)
      const x = pts[i * 6] + wind.x * age * life * 0.12, z = pts[i * 6 + 1] + wind.y * age * life * 0.12
      pos.setXYZ(n * 2, x - dz * half, 0, z + dx * half)
      pos.setXYZ(n * 2 + 1, x + dz * half, 0, z - dx * half)
      att.setXYZW(n * 2, -1, age, pts[i * 6 + 3], 0)
      att.setXYZW(n * 2 + 1, 1, age, pts[i * 6 + 3], 0)
      n++
    }
    w.mesh.geometry.setDrawRange(0, Math.max(0, n - 1) * 6)
    pos.needsUpdate = att.needsUpdate = true

    if (gate > 0.02) {
      item.owed += dt * 22 * gate * Math.pow(aggro, 0.35)
      const throwBack = 2.2 * Math.pow(aggro, 0.15)
      while (item.owed >= 1) {
        item.owed--
        const s = (Math.random() - 0.5) * o.width
        drop(
          p.x - f.x * 0.4 - f.z * s, height(p.x, p.z, t) + 0.05, p.z - f.z * 0.4 + f.x * s,
          -f.x * throwBack * (0.6 + Math.random()), 0.9 + Math.random() * 1.3 * Math.pow(aggro, 0.1), -f.z * throwBack * (0.6 + Math.random()),
          0.025 + Math.random() * 0.045,
        )
      }
    } else if (near > 0.5 && t > item.nextRipple) {
      ripple(p.x, p.z, 0.035)
      item.nextRipple = t + 0.9
    }
  }

  function update(dt: number, t: number, camera: T.PerspectiveCamera, focus: T.Vector3 = camera.position) {
    dt = Math.min(dt, 0.05)
    const steps = Math.max(1, Math.ceil(dt * 240))
    for (let s = 1; s <= steps; s++) {
      const st = t - dt + (dt * s) / steps
      now = st
      for (const item of items) if (!item.opts.driven) float(item, dt / steps, st)
    }
    now = t
    u.time.value = t
    collide(t)
    let fi = 0, gi = 0
    for (const item of items) {
      const { object, under } = item
      under.position.copy(object.position)
      under.quaternion.copy(object.quaternion)
      under.scale.copy(object.scale)
      under.visible = object.visible
      if (!object.visible) continue
      if (item.wake) trail(item, dt, t)
      r.copy(item.center).applyQuaternion(object.quaternion).add(object.position)
      const h = height(r.x, r.z, t)
      if (!item.opts.driven && fi < MAX_ITEMS) {
        const gap = Math.abs(r.y - h) / (item.size.y * 0.6)
        if (gap < 1) {
          const k = Math.sqrt(1 - gap * gap) * 0.5
          f.set(1, 0, 0).applyQuaternion(object.quaternion)
          foamItems[fi].set(r.x, r.z, item.size.x * k, item.size.z * k)
          item.stir += (Math.min(1, Math.abs(item.velocity.y) * 1.6) - item.stir) * Math.min(1, dt * 2)
          foamSeed[fi].set(item.seed, item.stir)
          foamYaw[fi++] = Math.atan2(-f.z, f.x)
        }
      }
      const glow = item.opts.glow
      if (glow && gi < MAX_GLOWS) {
        const c = u.fxDeep.value.clone().set(glow.color)
        for (const offset of glow.offsets ?? [item.center]) {
          if (gi === MAX_GLOWS) break
          r.copy(offset)
          if (glow.offsets) r.multiply(object.scale)
          r.applyQuaternion(object.quaternion).add(object.position)
          glowAt[gi].set(r.x, r.y - height(r.x, r.z, t), r.z, glow.radius)
          glowColor[gi++].set(c.r, c.g, c.b, glow.strength)
        }
      }
    }
    for (; fi < MAX_ITEMS; fi++) foamItems[fi].set(0, 0, 0, 0)
    for (; gi < MAX_GLOWS; gi++) glowAt[gi].set(0, 0, 0, 0)

    for (let i = 0; i < q.spray; i++) {
      const o = i * 8
      if (drops[o + 3] <= 0) continue
      drops[o + 5] -= g * dt
      drops[o + 4] += (wind.x - drops[o + 4]) * 0.6 * dt
      drops[o + 6] += (wind.y - drops[o + 6]) * 0.6 * dt
      drops[o] += drops[o + 4] * dt
      drops[o + 1] += drops[o + 5] * dt
      drops[o + 2] += drops[o + 6] * dt
      drops[o + 3] -= dt * 0.75
      if (drops[o + 5] < 0 && drops[o + 1] < base(drops[o], drops[o + 2], t)) drops[o + 3] = 0
    }
    dropBuffer.needsUpdate = true

    const step = (options.size ?? 90) / q.grid
    overlay.position.set(Math.round(focus.x / step) * step, 0, Math.round(focus.z / step) * step)

    overlayUniforms.fxReflect.value = q.reflection && camera.position.y > base(camera.position.x, camera.position.z, t) ? 1 : 0
    renderer.getDrawingBufferSize(overlayUniforms.fxRes.value)
    if (overlayUniforms.fxReflect.value) {
      const w = Math.max(1, Math.round(overlayUniforms.fxRes.value.x * q.reflection))
      const hh = Math.max(1, Math.round(overlayUniforms.fxRes.value.y * q.reflection))
      if (reflection.width !== w || reflection.height !== hh) reflection.setSize(w, hh)
      scene.traverse((o) => {
        if ((o as T.Light).isLight) o.layers.enable(REFLECT_LAYER)
      })
      camera.updateMatrixWorld()
      mirror.position.set(camera.position.x, 2 * base(focus.x, focus.z, t) - camera.position.y, camera.position.z)
      camera.getWorldDirection(f)
      f.y *= -1
      mirror.lookAt(f.add(mirror.position))
      mirror.projectionMatrix.copy(camera.projectionMatrix)
      mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
      const target = renderer.getRenderTarget()
      const alpha = renderer.getClearAlpha()
      const background = scene.background
      scene.background = null
      renderer.setClearAlpha(0)
      renderer.setRenderTarget(reflection)
      renderer.clear()
      renderer.render(scene, mirror)
      renderer.setRenderTarget(target)
      renderer.setClearAlpha(alpha)
      scene.background = background
    }
  }

  function setQuality(name: keyof typeof qualities) {
    q = qualities[name]
    rippleAt = 0
    dropAt = 0
    ripples.forEach((v) => v.set(0, 0, -1e3, 0))
    drops.fill(0)
    quad.instanceCount = q.spray
    overlay.geometry.dispose()
    overlay.geometry = grid(q.grid)
  }

  function dispose() {
    while (items.length) {
      const item = items.pop()!
      scene.remove(item.object, item.under)
      item.materials.forEach((m) => m.dispose())
      if (item.wake) {
        scene.remove(item.wake.mesh)
        item.wake.mesh.geometry.dispose()
        ;(item.wake.mesh.material as T.Material).dispose()
      }
    }
    scene.remove(overlay, spray)
    overlay.geometry.dispose()
    overlay.material.dispose()
    quad.dispose()
    spray.material.dispose()
    reflection.dispose()
  }

  return { add, update, height, splash, spray: drop, ripple, setStyle, setLight, setQuality, wind, dispose, glsl: heightGLSL, uniforms: u }
}
