import * as T from 'three'
import { rippleEnvelope, surfaceHeight, swellShader, waves } from './swell.ts'
import type { addHomes } from './floating-home.ts'

export const horizonHex = 0x121d49
const horizonGlsl = 'vec3(' + [0x12, 0x1d, 0x49].map((n) => (n / 255).toFixed(3)).join(',') + ')'
const ripples = [
  rippleEnvelope(7.0, -2.93, 0.145, 0.42),
  rippleEnvelope(6.1, 0.68, 0.112, 0.29),
  rippleEnvelope(5.3, 1.27, 0.085, 0.55),
  rippleEnvelope(4.2, -1.39, 0.052, 0.32),
  rippleEnvelope(3.5, 2.33, 0.040, 0.39),
  rippleEnvelope(2.4, -0.46, 0.018, 0.23),
]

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

export function ocean(scene: T.Scene, homes: ReturnType<typeof addHomes>, renderer: T.WebGLRenderer, inkStudy = false, studio = homes.sites.length === 1) {
  const time = { value: 0 }
  const underwater = { value: false }
  const reflection = new T.WebGLRenderTarget(512, 512)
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
      vec2 focusedLight(vec3 hessian,float reach){
        vec3 jacobian=vec3(1.,1.,0.)+reach*hessian;
        float area=jacobian.x*jacobian.y-jacobian.z*jacobian.z;
        float pixel=max(fwidth(area),.001);
        float visible=1.-smoothstep(.13,.65,pixel);
        float fold=abs(area);
        float core=1.-smoothstep(.031,.092+pixel*.38,fold);
        float shoulder=1.-smoothstep(.065,.30+pixel*.24,fold);
        return vec2(core,shoulder)*visible;
      }
      vec3 waveLight(vec2 p,float shallow,out vec2 grad){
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
        vec2 veins=focusedLight(chop+swells*.36,mix(6.6,8.1,shallow));
        return vec3(veins,wavePlane);
      }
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
        vec3 light=waveLight(p,shallow,grad);
        float wave=.48+light.z*.55+dot(slope,vec2(.40,-.29))+(a-.5)*.18;
        float d=seabed+wave*15.;
        float lit1=threshold(.43,wave), lit2=threshold(.64,wave);
        vec3 col=mix(vec3(.015,.035,.093),vec3(.028,.091,.188),lit1);
        col=mix(col,vec3(.044,.16,.26),lit2*.7);
        col=mix(col,vec3(.03,.177,.23),shallow*(.12+lit1*.22));
        float bank=1.-smoothstep(4.,68.,max(0.,seabed));
        float upstream=texture2D(depths,(p+vec2(-12.,85.))/2400.+.5).r*255.-32.;
        float bankShadow=max(bank*.68,(1.-smoothstep(-5.,22.,upstream))*.8);
        col=mix(col,vec3(.006,.012,.045),bankShadow*.84);
        float lightStrength=(.46+.28*shallow)*(1.-bankShadow*.42)*(1.-smoothstep(75.,260.,length(world-cameraPosition)));
        col=mix(col,vec3(.032,.26,.34),light.y*lightStrength*.84);
        col=mix(col,vec3(.17,.70,.75),light.x*lightStrength);
        col=mix(col,vec3(.76,.96,.91),light.x*lightStrength*threshold(.55,wave)*.58);
        vec3 toMoon=normalize(vec3(.14,.207,-1.));
        vec3 facet=normalize(vec3(-grad.x,1.,-grad.y));
        float miss=1.-dot(facet,normalize(toMoon-v));
        float soften=fwidth(miss);
        float glint=1.-smoothstep(.0016,.0034+soften,miss);
        float bloom=1.-smoothstep(.0034,.0095+soften,miss);
        float moonFade=(1.-bankShadow)*(1.-smoothstep(150.,700.,dist));
        vec3 moonlight=vec3(1.,.93,.7);
        col=mix(col,moonlight,bloom*(.08+.3*light.y+.3*light.x)*moonFade);
        col=mix(col,vec3(1.,.97,.82),glint*(.55+.45*max(light.x,light.y))*moonFade);
        float foam=(1.-threshold(1.8,abs(d-3.)))*threshold(.59,wave);
        col=mix(col,vec3(.14,.72,.78),foam*.65);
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
