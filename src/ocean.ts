import * as T from 'three'
import { rippleEnvelope, surfaceHeight, swellShader, waves } from './swell.ts'
export type HomeField = { sites: T.Vector3[]; poses: T.Vector3[]; scale: number; update: (time: number) => void }

export const horizonHex = 0x121d49
const comic = { value: true }
if (typeof window !== 'undefined') {
  comic.value = new URLSearchParams(location.search).get('ocean') !== 'classic'
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'c' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) comic.value = !comic.value
  })
}
const horizonGlsl = 'vec3(' + [0x12, 0x1d, 0x49].map((n) => (n / 255).toFixed(3)).join(',') + ')'
const ripples = [
  rippleEnvelope(7.0, -2.93, 0.145, 0.42),
  rippleEnvelope(6.1, 0.68, 0.112, 0.29),
  rippleEnvelope(5.3, 1.27, 0.085, 0.55),
  rippleEnvelope(4.2, -1.39, 0.052, 0.32),
  rippleEnvelope(3.5, 2.33, 0.040, 0.39),
  rippleEnvelope(2.4, -0.46, 0.018, 0.23),
]

const shoreSize = 2048
function shoreField(terrain: T.BufferGeometry) {
  const cell = 2400 / shoreSize
  const far = 200 / cell
  const grid = new Float32Array(shoreSize * shoreSize).fill(far)
  const position = terrain.attributes.position
  const corners = [new T.Vector3(), new T.Vector3(), new T.Vector3()]
  const height = 0.15
  for (let i = 0; i < position.count; i += 3) {
    corners.forEach((corner, j) => corner.fromBufferAttribute(position, i + j))
    const hits: T.Vector3[] = []
    for (let j = 0; j < 3; j++) {
      const a = corners[j], b = corners[(j + 1) % 3]
      if ((a.y < height) !== (b.y < height)) hits.push(a.clone().lerp(b, (height - a.y) / (b.y - a.y)))
    }
    if (hits.length !== 2) continue
    const [a, b] = hits
    const steps = Math.ceil((2 * a.distanceTo(b)) / cell) + 1
    for (let k = 0; k <= steps; k++) {
      const x = Math.floor((a.x + (b.x - a.x) * k / steps) / cell + shoreSize / 2)
      const z = Math.floor((a.z + (b.z - a.z) * k / steps) / cell + shoreSize / 2)
      if (x >= 0 && z >= 0 && x < shoreSize && z < shoreSize) grid[z * shoreSize + x] = 0
    }
  }
  const n = shoreSize
  for (let z = 1; z < n; z++)
    for (let x = 1; x < n - 1; x++) {
      const i = z * n + x
      grid[i] = Math.min(grid[i], grid[i - 1] + 1, grid[i - n] + 1, grid[i - n - 1] + 1.414, grid[i - n + 1] + 1.414)
    }
  for (let z = n - 2; z >= 0; z--)
    for (let x = n - 2; x > 0; x--) {
      const i = z * n + x
      grid[i] = Math.min(grid[i], grid[i + 1] + 1, grid[i + n] + 1, grid[i + n + 1] + 1.414, grid[i + n - 1] + 1.414)
    }
  const data = new Uint16Array(grid.length)
  for (let i = 0; i < grid.length; i++) data[i] = T.DataUtils.toHalfFloat(grid[i] * cell)
  const texture = new T.DataTexture(data, n, n, T.RedFormat, T.HalfFloatType)
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}

export const islands = [
  [-510, 110, 270, 300, 115],
  [-315, -120, 211, 91, 61],
  [-241, -203, 102, 74, 43],
  [295, -164, 190, 103, 91],
  [510, -145, 145, 149, 126],
  [290, 117, 78, 82, 53],
  [95, 105, 43, 60, 31],
  [385, 345, 99, 56, 31],
  [624, 439, 87, 117, 49],
  [-430, 636, 324, 157, 143],
  [-101, 684, 114, 83, 41],
  [-730, -537, 193, 197, 169],
  [778, -623, 265, 173, 120],
  [139, -710, 221, 105, 65],
  [840, 79, 95, 184, 49],
]

function waveGrid() {
  const grid = new T.PlaneGeometry(360, 360, 360, 360)
  const positions = grid.attributes.position
  function spread(value: number) {
    const n = Math.abs(value)
    return Math.sign(value) * (n <= 135 ? 0.9 * n : 121.5 + 6 * (Math.pow(1.16, n - 135) - 1))
  }
  for (let i = 0; i < positions.count; i++)
    positions.setXYZ(i, spread(positions.getX(i)), 0, -spread(positions.getY(i)))
  return grid
}

export function ocean(scene: T.Scene, homes: HomeField, renderer: T.WebGLRenderer, inkStudy = false, studio = homes.sites.length === 1) {
  const time = { value: 0 }
  const underwater = { value: false }
  const px = { value: 1 }
  const open = new T.DataTexture(new Uint16Array([T.DataUtils.toHalfFloat(200)]), 1, 1, T.RedFormat, T.HalfFloatType)
  open.needsUpdate = true
  const shore = { value: open }
  const sources = { value: Array.from({ length: 12 }, () => new T.Vector4()) }
  const terrain = (homes as { terrain?: T.BufferGeometry }).terrain
  const reflection = new T.WebGLRenderTarget(512, 512, { stencilBuffer: !!renderer.getContextAttributes()?.stencil })
  const mirror = new T.PerspectiveCamera()
  mirror.layers.set(1)
  const target = new T.Vector3()
  const waterClip = [new T.Plane(new T.Vector3(0, 1, 0), 0)]
  const reflectionStrength = { value: 0 }
  const bounds = new T.Box3().setFromPoints(homes.sites)
  const center = bounds.getCenter(new T.Vector3())
  const extent = bounds.getSize(new T.Vector3()).multiplyScalar(0.5)
  const sky = new T.Mesh(
    new T.SphereGeometry(3500, 48, 28),
    new T.ShaderMaterial({
      defines: { INK_STUDY: Number(inkStudy) },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
      fragmentShader: `
      varying vec3 dir;
      float hash(vec2 n){return fract(sin(dot(n,vec2(12.9898,78.233)))*43758.5453);}
      void main(){
        vec3 v=normalize(dir);
        vec3 sky=mix(${horizonGlsl},vec3(.035,.075,.25),smoothstep(-.04,.14,v.y));
        sky=mix(sky,vec3(.009,.016,.074),smoothstep(.08,.52,v.y));
        vec2 p=v.xz/max(.001,v.y);
        float band=floor(p.y*13.+p.x*2.);
        float stroke=sin(p.x*1.3+band*.04+hash(vec2(band,1.)))+sin(band*.14);
        sky+=vec3(.012,.025,.07)*step(1.23,stroke)*smoothstep(0.,.13,v.y);
        #if INK_STUDY
        sky=mix(vec3(.07,.11,.27),vec3(.012,.029,.14),smoothstep(-.035,.068,v.y));
        float sweep=v.y*106.+v.x*15.;
        float dab=sin(floor(sweep)*4.12+v.x*9.)+sin(v.x*21.+v.z*13.);
        sky+=vec3(.016,.023,.06)*step(.55,dab)*smoothstep(-.02,.04,v.y);
        #endif
        vec2 stars=v.xy*170.;
        sky+=step(.993,hash(floor(stars)))*step(length(fract(stars)-.5),.14)*smoothstep(.06,.35,v.y);
        float d=length(v-normalize(vec3(.14,.207,-1.)));
        sky+=vec3(.045,.055,.09)*exp(-15.*d);
        gl_FragColor=vec4(mix(vec3(1.,.94,.75),sky,smoothstep(.052,.053,d)),1.);
      }`,
    }),
  )
  scene.add(sky)
  const size = 512
  const data = new Uint8Array(size * size)
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i / size - 0.5) * 2400,
        z = (j / size - 0.5) * 2400
      let d = 300
      for (const [cx, cz, w, l] of islands)
        d = Math.min(d, (Math.hypot((x - cx) / w, (z - cz) / l) - 1) * Math.min(w, l))
      data[j * size + i] = T.MathUtils.clamp(
        d + 25 + 5 * Math.sin(x * 0.11 + z * 0.08) + 3 * Math.cos(z * 0.31),
        0,
        255,
      )
    }
  const depths = new T.DataTexture(data, size, size, T.RedFormat)
  depths.minFilter = depths.magFilter = T.LinearFilter
  depths.needsUpdate = true
  const water = new T.Mesh(
    waveGrid(),
    new T.ShaderMaterial({
      defines: { WAVE_COUNT: waves.length, RIPPLE_COUNT: ripples.length, HOME_COUNT: homes.sites.length },
      uniforms: {
        time,
        underwater,
        px,
        shore,
        sources,
        reflectionStrength,
        depths: { value: depths },
        reflected: { value: reflection.texture },
        swell: { value: waves },
        ripples: { value: ripples },
        sites: { value: homes.sites },
        poses: { value: homes.poses },
        pontoon: { value: new T.Vector2(15, 11.4).multiplyScalar(homes.scale) },
        harbour: { value: new T.Vector4(center.x, center.z, extent.x + 55, extent.z + 55) },
      },
      transparent: true,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
      varying vec3 world;
      varying vec3 contact;
      varying vec2 slope;
      varying vec4 projected;
      #if HOME_COUNT > 0
      uniform vec3 sites[HOME_COUNT], poses[HOME_COUNT];
      #endif
      uniform vec4 harbour;
      uniform vec2 pontoon;
      uniform float time;
      ${swellShader}
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        vec2 p=world.xz;
        projected=projectionMatrix*viewMatrix*vec4(world,1.);
        float radius=length(position.xz);
        vec3 surface=sampleSwell(p,radius);
        float height=surface.y;
        slope=surface.xz;
        float gap=38.;
        float hull=0.;
        #if HOME_COUNT > 0
        if(all(lessThan(abs(p-harbour.xy),harbour.zw))){
          for(int i=0;i<HOME_COUNT;i++){
            vec2 delta=p-sites[i].xz;
            vec2 q=abs(delta)-pontoon;
            float distanceToHull=length(max(q,0.))+min(max(q.x,q.y),0.);
            if(distanceToHull<gap){
              gap=distanceToHull;
              hull=poses[i].y+dot(delta,poses[i].xz);
            }
          }
        }
        #endif
        gap=mix(gap,38.,smoothstep(145.,230.,radius));
        float edge=max(0.,gap);
        float rise=height-hull;
        float bounce=exp(-edge*.49)*(.008+.037*abs(rise))*sin(2.0*edge-2.1*time+dot(p,vec2(.32,.24)));
        world.y=height+bounce;
        contact=vec3(gap,rise,bounce);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
      fragmentShader: `
      varying vec3 world;
      varying vec3 contact;
      varying vec2 slope;
      varying vec4 projected;
      uniform sampler2D depths;
      uniform sampler2D reflected;
      uniform float reflectionStrength;
      uniform bool underwater;
      #ifdef COMIC
      uniform float px;
      uniform sampler2D shore;
      uniform vec4 sources[12];
      #endif
      uniform float time;
      uniform vec4 swell[WAVE_COUNT], ripples[RIPPLE_COUNT];
      const vec3 horizon=${horizonGlsl};
      const vec3 vein=vec3(.84,.97,1.);
      float hash(vec2 n){return fract(sin(dot(n,vec2(127.1,311.7)))*43758.54);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      float fade(vec2 p,float n){
        vec2 span=fwidth(p);
        return mix(n,.5,smoothstep(.35,1.5,max(span.x,span.y)));
      }
      float bandNoise(vec2 p){return fade(p,noise(p));}
      float threshold(float edge,float value){
        float w=max(.0001,.5*fwidth(value));
        return smoothstep(edge-w,edge+w,value);
      }
      float halftone(float amount){
        vec2 g=mat2(.7071,-.7071,.7071,.7071)*gl_FragCoord.xy/8.;
        float radius=sqrt(clamp(amount,0.,1.))*.74;
        return (1.-smoothstep(radius-.13,radius+.13,length(fract(g)-.5)))*smoothstep(0.,.06,amount);
      }
      float waveVisibility(vec2 k,vec2 dx,vec2 dy){
        float footprint=abs(dot(k,dx))+abs(dot(k,dy));
        return 1.-smoothstep(.65,2.0,footprint);
      }
      vec3 curvature(vec2 k,float height){
        return -height*vec3(k.x*k.x,k.y*k.y,k.x*k.y);
      }
      vec2 focusedLight(vec3 hessian,float reach,out float area){
        vec3 jacobian=vec3(1.,1.,0.)+reach*hessian;
        area=jacobian.x*jacobian.y-jacobian.z*jacobian.z;
        float pixel=max(fwidth(area),.001);
        float visible=1.-smoothstep(.13,.65,pixel);
        float fold=abs(area);
        float core=1.-smoothstep(.031,.092+pixel*.38,fold);
        float shoulder=1.-smoothstep(.065,.30+pixel*.24,fold);
        return vec2(core,shoulder)*visible;
      }
      vec3 waveLight(vec2 p,float shallow,out vec2 grad,out float area){
        vec2 dx=dFdx(p), dy=dFdy(p);
        vec2 drift=vec2(0.);
        vec3 swells=vec3(0.), chop=vec3(0.);
        float wavePlane=0.;
        grad=vec2(0.);
        for(int j=0;j<WAVE_COUNT;j++){
          vec4 w=swell[j];
          float phase=dot(w.xy,p)-w.w*time;
          float amplitude=w.z*waveVisibility(w.xy,dx,dy);
          float height=amplitude*sin(phase);
          swells+=curvature(w.xy,height);
          drift-=normalize(w.xy)*amplitude*cos(phase)*.85;
          wavePlane+=height;
          grad+=amplitude*w.xy*cos(phase);
        }
        for(int j=0;j<RIPPLE_COUNT;j++){
          vec4 w=ripples[j];
          float phase=dot(w.xy,p+drift*.43)-w.w*time;
          float height=w.z*sin(phase)*waveVisibility(w.xy,dx,dy);
          chop+=curvature(w.xy,height);
          grad+=w.z*waveVisibility(w.xy,dx,dy)*w.xy*cos(phase);
        }
        vec2 veins=focusedLight(chop+swells*.36,mix(6.6,8.1,shallow),area);
        return vec3(veins,wavePlane);
      }
      #ifdef COMIC
      float veinArea(vec2 p,float shallow,vec3 extra){
        vec2 dx=dFdx(p), dy=dFdy(p);
        vec2 drift=vec2(0.);
        vec3 swells=vec3(0.), chop=extra;
        for(int j=0;j<WAVE_COUNT;j++){
          vec4 w=swell[j];
          float phase=dot(w.xy,p)-w.w*time;
          float amplitude=w.z*waveVisibility(w.xy,dx,dy);
          swells+=curvature(w.xy,amplitude*sin(phase));
          drift-=normalize(w.xy)*amplitude*cos(phase)*.85;
        }
        for(int j=0;j<RIPPLE_COUNT;j++){
          vec4 w=ripples[j];
          float phase=dot(w.xy,p+drift*.43)-w.w*time;
          chop+=curvature(w.xy,w.z*sin(phase)*waveVisibility(w.xy,dx,dy));
        }
        float area;
        focusedLight(chop+swells*.36,mix(6.6,8.1,shallow),area);
        return area;
      }
      float shoreAt(vec2 p){return texture2D(shore,p/2400.+.5).r;}
      vec4 obstacles(vec2 p){
        float gap=shoreAt(p);
        float close=exp(-gap/15.);
        vec2 away=vec2(shoreAt(p+vec2(1.5,0.))-shoreAt(p-vec2(1.5,0.)),shoreAt(p+vec2(0.,1.5))-shoreAt(p-vec2(0.,1.5)));
        for(int i=0;i<12;i++){
          vec4 o=sources[i];
          vec2 r=p-o.xy;
          float g=max(0.,length(r)-o.z);
          float q=exp(-g/(1.+1.25*o.z))*o.w;
          if(q>close){close=q;gap=g*2.2;away=r;}
        }
        float home=exp(-max(0.,contact.x)/6.);
        if(home>close){close=home;gap=contact.x;}
        return vec4(close,gap,away/max(length(away),1e-4));
      }
      const vec3 inkLine=vec3(.02,.015,.03);
      float dotGrid(vec2 p,float radius,float soft){
        return 1.-smoothstep(radius-soft,radius+soft,length(fract(mat2(.939,-.343,.343,.939)*p)-.5));
      }
      float printDots(vec2 p,float amount){
        float a=length(dFdx(p)), b=length(dFdy(p));
        float m=max(sqrt(a*b),1e-6);
        float lvl=log2(12.*px*m);
        float cell=exp2(floor(lvl));
        float radius=sqrt(clamp(amount,0.,1.))*.56;
        float soft=clamp(.6/(12.*px),.04,.2);
        float dots=mix(dotGrid(p/cell,radius,soft),dotGrid(p/(cell*2.),radius,soft),fract(lvl));
        float flattened=smoothstep(5.,14.,max(a,b)/max(min(a,b),1e-6));
        return mix(dots,min(1.,3.1416*radius*radius),flattened)*step(.04,radius);
      }
      float inside(float value,float edge){
        return clamp(.5-(value-edge)/max(fwidth(value),1e-6),0.,1.);
      }
      float outlineOf(float value,float edge,float width){
        float d=(value-edge)/max(fwidth(value),1e-6);
        return clamp(d+.5,0.,1.)*clamp(width+.5-d,0.,1.);
      }
      #endif
      void main(){
        vec2 p=world.xz;
        vec3 v=normalize(world-cameraPosition);
        float dist=distance(world.xz,cameraPosition.xz);
        float t=time*.028;
        vec2 q=vec2(p.x+p.y*.45,p.y);
        float a=bandNoise(q*vec2(.035,.19)+vec2(t*.23,t));
        float b=bandNoise(q*vec2(.108,.7)+vec2(a,t*1.3));
        float c=bandNoise(p*vec2(.4,2.1)+vec2(b,-t));
        float seabed=texture2D(depths,p/2400.+.5).r*255.-32.;
        float shallow=1.-smoothstep(3.,106.,seabed);
        vec2 grad;
        float area;
        vec3 light=waveLight(p,shallow,grad,area);
        float wave=.48+light.z*.55+dot(slope,vec2(.40,-.29))+(a-.5)*.18;
        float d=seabed+wave*15.;
        vec3 col;
        float bank=1.-smoothstep(4.,68.,max(0.,seabed));
        float upstream=texture2D(depths,(p+vec2(-12.,85.))/2400.+.5).r*255.-32.;
        float bankShadow=max(bank*.68,(1.-smoothstep(-5.,22.,upstream))*.8);
        float lightStrength=(.46+.28*shallow)*(1.-bankShadow*.42)*(1.-smoothstep(75.,260.,length(world-cameraPosition)));
        vec3 toMoon=normalize(vec3(.14,.207,-1.));
        vec3 facet=normalize(vec3(-grad.x,1.,-grad.y));
        float miss=1.-dot(facet,normalize(toMoon-v));
        float soften=fwidth(miss);
        float glint=1.-smoothstep(.0016,.0034+soften,miss);
        float bloom=1.-smoothstep(.0034,.0095+soften,miss);
        float moonFade=(1.-bankShadow)*(1.-smoothstep(150.,700.,dist));
        float foam=(1.-threshold(1.8,abs(d-3.)))*threshold(.59,wave);
        #ifndef COMIC
          float lit1=threshold(.43,wave), lit2=threshold(.64,wave);
          col=mix(vec3(.015,.035,.093),vec3(.028,.091,.188),lit1);
          col=mix(col,vec3(.044,.16,.26),lit2*.7);
          col=mix(col,vec3(.03,.177,.23),shallow*(.12+lit1*.22));
          col=mix(col,vec3(.006,.012,.045),bankShadow*.84);
          col=mix(col,vec3(.032,.26,.34),light.y*lightStrength*.84);
          col=mix(col,vec3(.17,.70,.75),light.x*lightStrength);
          col=mix(col,vec3(.76,.96,.91),light.x*lightStrength*threshold(.55,wave)*.58);
          vec3 moonlight=vec3(1.,.93,.7);
          col=mix(col,moonlight,bloom*(.08+.3*light.y+.3*light.x)*moonFade);
          col=mix(col,vec3(1.,.97,.82),glint*(.55+.45*max(light.x,light.y))*moonFade);
          col=mix(col,vec3(.14,.72,.78),foam*.65);
        #else
          float near=1.-smoothstep(18.,210.,length(world-cameraPosition));
          float weight=mix(.6,2.6,near)*px;
          vec3 waterInk=vec3(.008,.035,.115);
          float lit1=inside(-wave,-.43), lit2=inside(-wave,-.60);
          col=mix(vec3(.014,.038,.125),vec3(.022,.115,.285),lit1);
          col=mix(col,vec3(.032,.215,.420),lit2);
          col=mix(col,vec3(.030,.270,.420),shallow*(.16+lit1*.30));
          float shade=(1.-smoothstep(.16,.50,wave))*.55+bankShadow*.55;
          col=mix(col,vec3(.008,.014,.060),bankShadow*.72);
          col=mix(col,vec3(.17,.025,.27),printDots(p,shade)*mix(.28,.50,near));
          col=mix(col,waterInk,outlineOf(-wave,-.60,weight*.7)*near*.5);
          vec4 touch=obstacles(p);
          float close=touch.x*(.78+.44*a);
          vec2 n=touch.zw;
          float phase=2.5*touch.y-2.2*time+light.z*5.;
          float surge=sin(phase);
          vec3 rebound=-.11*touch.x*surge*vec3(n.x*n.x,n.y*n.y,n.x*n.y);
          float reachFade=(1.-bankShadow*.3);
          float openFold=abs(veinArea(p*.36,shallow,vec3(0.)));
          float openClear=1.-smoothstep(.13,.65,max(fwidth(openFold),.001));
          float openInk=openClear*(1.-smoothstep(.08,.38,close))*smoothstep(.40,.68,a)*(1.-smoothstep(110.,380.,length(world-cameraPosition)));
          col=mix(col,vec3(.045,.285,.450),inside(openFold,.050)*openInk*.55);
          float midFold=abs(area);
          float midInk=(1.-smoothstep(.13,.65,max(fwidth(area),.001)))*min(1.,lightStrength*2.1)*smoothstep(.10,.30,close)*(1.-smoothstep(.42,.70,close));
          float midWidth=.052*(.62+.76*c);
          col=mix(col,waterInk,outlineOf(midFold,midWidth,weight*.55)*midInk*near*.45);
          col=mix(col,vec3(.075,.50,.66),inside(midFold,midWidth)*midInk*.72);
          float nearArea=veinArea(p*2.3,shallow,rebound);
          float fold=abs(nearArea);
          float ax=dFdx(nearArea), ay=dFdy(nearArea);
          vec2 slip=vec2(2.5,1.3)*px*near;
          float blueFold=abs(nearArea-ax*slip.x-ay*slip.y);
          float width=.125*(.72+.56*c)*(1.+.34*surge);
          float clear=1.-smoothstep(.34,1.25,max(fwidth(nearArea),.001));
          float jam=smoothstep(.24,.54,close)*reachFade*(1.-smoothstep(150.,460.,length(world-cameraPosition)));
          float ink=clear*jam;
          col=mix(col,vec3(.035,.40,.58),printDots(p,jam*(.16+.12*surge))*.32);
          col=mix(col,vec3(.07,.27,.78),inside(blueFold,width)*ink*.70);
          col=mix(col,waterInk,outlineOf(fold,width,weight*.5)*ink*near*.55);
          col=mix(col,vec3(.19,.82,.91),inside(fold,width)*ink);
          col=mix(col,vec3(.58,.95,.97),inside(fold,width*.42)*ink*(.6+.4*surge)*.9);
          float halo=1.-smoothstep(.0028,.0125+soften,miss);
          col=mix(col,vec3(.92,.82,.56),printDots(p,halo*.8)*moonFade*.55);
          col=mix(col,vec3(.96,.91,.70),inside(miss,.0024*(.55+.9*c))*(.62+.25*max(light.x,light.y))*moonFade);
          col=mix(col,waterInk,outlineOf(-foam,-.5,weight*.7)*near*.6);
          col=mix(col,vec3(.48,.88,.93),inside(-foam,-.5)*.75);
        #endif
        float opacity=mix(.99,.86,shallow);
        if(!underwater){
          float gap=max(0.,contact.x);
          float umbra=1.-smoothstep(0.,5.,gap);
          col=mix(col,vec3(.018,.05,.21),umbra*.66);
          if(reflectionStrength>0. && gap<38.){
            vec2 uv=projected.xy/projected.w*vec2(.5,-.5)+.5;
            uv+=vec2((b-.5)*.046+slope.x*.075,(wave-.5)*.17+contact.z*.13);
            vec4 image=texture2D(reflected,uv);
            float broken=.18+.58*threshold(.46,b)-.14*threshold(.65,c);
            float amount=reflectionStrength*broken*(1.-smoothstep(5.,38.,gap))*image.a;
            vec3 tint=sqrt(max(image.rgb,vec3(0.)))*vec3(.73,.83,1.);
            col=mix(col,tint,amount);
          }
          float surge=clamp(.25+contact.y*.55+contact.z*1.3,.08,.65);
          float wash=gap+.42*(b-.5)+.23*(c-.5);
          float lip=1.-smoothstep(.11,.38+.5*surge,wash);
          float ripple=abs(wash-.52-surge*.96);
          float lace=(1.-smoothstep(.045,.23,ripple))*threshold(.46,c)*(.28+surge);
          float froth=lip*(.48+.52*threshold(.54-.32*surge,b))+lace;
          col=mix(col,vec3(.08,.82,.96),min(1.,froth*1.7));
          col=mix(col,vein,smoothstep(.65,.98,froth)*.65);
          opacity=max(opacity,(1.-smoothstep(11.,30.,gap))*(.99-.18*abs(v.y)));
        }
        float far4=smoothstep(550.,2350.,dist)*4.;
        float haze=mix(fract(far4),halftone(fract(far4)),smoothstep(-.9,-.3,v.y));
        float level=min(1.,(floor(far4)+haze)/4.);
        col=mix(col,horizon,level);
        gl_FragColor=vec4(col,underwater?.38:opacity);
      }`,
    }),
  )
  scene.add(water)
  return (camera: T.PerspectiveCamera, elapsed: number) => {
    homes.update(elapsed)
    const eye = camera.position
    const origin = studio ? center : eye
    water.position.set(Math.round(origin.x / 0.9) * 0.9, 0, Math.round(origin.z / 0.9) * 0.9)
    sky.position.copy(camera.position)
    time.value = elapsed
    px.value = renderer.getPixelRatio()
    const defines = water.material.defines
    if ('COMIC' in defines !== comic.value) {
      if (comic.value) defines.COMIC = ''
      else delete defines.COMIC
      water.material.needsUpdate = true
    }
    if (comic.value && terrain && shore.value === open) shore.value = shoreField(terrain)
    const touching = [...((scene.userData.waterSources ?? []) as T.Vector4[])]
      .sort((m, k) => (m.x - eye.x) ** 2 + (m.y - eye.z) ** 2 - (k.x - eye.x) ** 2 - (k.y - eye.z) ** 2)
    sources.value.forEach((slot, i) => (touching[i] ? slot.copy(touching[i]) : slot.set(0, 0, 0, 0)))
    underwater.value = eye.y < surfaceHeight(eye.x, eye.z, elapsed)
    const fog = scene.fog as T.Fog
    fog.color.set(underwater.value ? 0x036688 : horizonHex)
    fog.far = underwater.value ? 260 : 2300
    fog.near = underwater.value ? 10 : 470
    reflectionStrength.value = underwater.value || homes.sites.length === 0
      ? 0
      : 1 - T.MathUtils.smoothstep(bounds.distanceToPoint(eye), 170, 240)
    if (reflectionStrength.value > 0) {
      mirror.position.set(eye.x, -eye.y, eye.z)
      camera.getWorldDirection(target)
      target.y *= -1
      mirror.lookAt(target.add(mirror.position))
      mirror.projectionMatrix.copy(camera.projectionMatrix)
      const previousTarget = renderer.getRenderTarget()
      const previousClip = renderer.clippingPlanes
      const previousAlpha = renderer.getClearAlpha()
      renderer.setClearAlpha(0)
      renderer.clippingPlanes = waterClip
      renderer.setRenderTarget(reflection)
      renderer.render(scene, mirror)
      renderer.setRenderTarget(previousTarget)
      renderer.clippingPlanes = previousClip
      renderer.setClearAlpha(previousAlpha)
    }
  }
}
