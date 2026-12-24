import * as T from 'three'

const skinned = `
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
`

const toSRGB = `
  vec3 toSRGB(vec3 c){ return mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(vec3(.0031308),c)); }
`

const vertex = `
  uniform mat4 toRest;
  varying vec3 vN, vP, vR; varying vec2 vUv;
  #ifdef BOARD
  #ifdef PART
  uniform vec3 base; uniform float partGlow;
  #else
  attribute vec3 tint; attribute float glow;
  #endif
  varying vec3 vC; varying float vGlow;
  #endif
  #include <skinning_pars_vertex>
  void main(){
    ${skinned}
    vUv=uv;
    vR=(toRest*vec4(position,1.)).xyz;
    #ifdef BOARD
    #ifdef PART
    vC=base; vGlow=partGlow;
    #else
    vC=tint; vGlow=glow;
    #endif
    #endif
    vec4 mv=modelViewMatrix*vec4(transformed,1.);
    vP=mv.xyz; vN=normalMatrix*objectNormal;
    gl_Position=projectionMatrix*mv;
  }
`

const painterly = `
  float hash1(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
  vec3 hash3(vec3 p){ return vec3(hash1(p),hash1(p+17.3),hash1(p+41.9)); }
  float grain(vec3 p){
    vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(mix(hash1(i),hash1(i+vec3(1,0,0)),f.x),mix(hash1(i+vec3(0,1,0)),hash1(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash1(i+vec3(0,0,1)),hash1(i+vec3(1,0,1)),f.x),mix(hash1(i+vec3(0,1,1)),hash1(i+1.),f.x),f.y),f.z);
  }
  vec3 plane(vec3 p){
    vec3 i=floor(p),f=fract(p); float best=9.; vec3 id=i;
    for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) for(int z=-1;z<=1;z++){
      vec3 g=vec3(float(x),float(y),float(z));
      vec3 d=abs(g+hash3(i+g)-f);
      float q=max(d.x,max(d.y,d.z))+.45*(d.x+d.y+d.z);
      if(q<best){ best=q; id=i+g; }
    }
    return hash3(id+7.7);
  }
  vec3 look(vec3 base, vec3 n, vec3 toEye, vec3 rest, float calm){
    float loose=1.-calm;
    #ifdef BOARD
    loose*=.45;
    #endif
    vec3 slant=vec3(rest.x+rest.y*.35,rest.y,rest.z-rest.y*.3);
    vec3 big=plane(slant*vec3(17.,9.,17.));
    vec3 small=plane(slant*vec3(38.,22.,38.)+11.);
    vec3 pn=normalize(n+((big-.5)*.46+(small-.5)*.16)*loose);
    float d=dot(pn,normalize(vec3(-.55,.6,.58)));
    d=mix(d,.3,calm*faceSoft);
    float lum=dot(base,vec3(.3,.59,.11));
    vec3 shade=base*vec3(.64,.38,.62)+vec3(.085,.012,.105)*(.35+lum);
    vec3 middle=base*vec3(.93,.87,.89)+vec3(.006,0.,.012);
    vec3 high=base*vec3(1.06,1.03,.97)+vec3(.055,.034,.032);
    vec3 c=mix(shade,middle,smoothstep(.0,.015,d));
    c=mix(c,high,smoothstep(.56,.575,d));
    float turn=(1.-smoothstep(.055,.07,abs(d-.015)))*step(.5,small.y)*loose;
    c=mix(c,base*vec3(1.12,.60,.54)+vec3(.085,.006,.035),turn*.55);
    c*=1.+(big.z-.5)*.085*loose;
    c=mix(c,c*vec3(1.045,.955,1.05),step(.78,big.x)*loose);
    c=mix(c,c*vec3(1.035,1.015,.93),step(big.x,.2)*loose);
    float rim=pow(1.-max(dot(n,toEye),0.),2.2);
    c=mix(c,vec3(1.,.63,.36)*(.5+base*.6),step(.52,rim+(small.z-.5)*.3)*smoothstep(.05,.2,n.x)*.55);
    float streak=grain(slant*vec3(420.,60.,420.))-.5;
    c*=1.+streak*.065*loose;
    float paper=hash1(vec3(floor(gl_FragCoord.xy/2.),1.))-.5;
    return c+paper*.028;
  }
`

const comic = `
  vec3 look(vec3 base, vec3 n, vec3 toEye, vec3 rest, float calm){
    float d=dot(n,normalize(vec3(-.45,.62,.65)));
    float warm=0.;
    #ifndef BOARD
    warm=smoothstep(.5,.62,base.r)*smoothstep(.22,.34,base.r-base.b)*smoothstep(.02,.08,base.g-base.b);
    #endif
    float pale=smoothstep(.72,.95,dot(base,vec3(.3,.59,.11)));
    vec3 tone=base*mix(vec3(mix(1.09,1.,pale)),vec3(1.035,1.21,1.23),warm);
    vec3 shade=tone*mix(vec3(.73,.68,.75),vec3(.90,.76,.72),warm);
    float lit=smoothstep(.0,.03,d+calm*(.3+faceSoft));
    vec3 c=mix(shade,tone,lit);
    c=mix(c,tone*1.09+.012,smoothstep(.84,.86,d)*(1.-calm));
    float rim=smoothstep(.66,.70,1.-max(dot(n,toEye),0.))*smoothstep(.15,.3,n.x);
    return mix(c,tone*1.18+.03,rim*.55);
  }
`

const fragment = (paint: string) => `
  uniform sampler2D map, painted;
  uniform vec3 faceCenter, faceRadius;
  uniform float lamp, jet, faceSoft;
  uniform vec3 jetColor;
  varying vec3 vN, vP, vR; varying vec2 vUv;
  #ifdef BOARD
  varying vec3 vC; varying float vGlow;
  #endif
  ${toSRGB}
  ${paint}
  void main(){
    vec3 n=normalize(vN);
    if(!gl_FrontFacing) n=-n;
    vec3 toEye=normalize(-vP);
    #ifdef BOARD
    vec3 base=vC; float calm=0.;
    #else
    vec3 base=toSRGB(texture2D(map,vUv).rgb);
    float calm=1.-smoothstep(.70,1.15,length((vR-faceCenter)/faceRadius));
    #ifdef PAINTED
    base=mix(texture2D(painted,vUv).rgb,base,calm);
    #endif
    #endif
    vec3 c=look(base,n,toEye,vR,calm);
    #ifdef BOARD
    if(vGlow>1.5) c=mix(c,jetColor,jet);
    else if(vGlow>.5) c=mix(vC,vec3(1.),pow(max(dot(n,toEye),0.),2.)*.45)*mix(.72,1.08,lamp);
    #endif
    gl_FragColor=vec4(c,1.);
  }
`

type Uniforms = Record<string, T.IUniform>

export function surfaces(uniforms: Uniforms, defines: Record<string, number> = {}) {
  const make = (paint: string, extra: Record<string, number> = {}) => new T.ShaderMaterial({
    uniforms: { ...uniforms },
    defines: { ...defines, ...extra },
    vertexShader: vertex,
    fragmentShader: fragment(paint),
  })
  return { painterly: make(painterly, uniforms.painted ? { PAINTED: 1 } : {}), comic: make(comic) }
}

export function inkLine(px: T.IUniform, res: T.IUniform) {
  return new T.ShaderMaterial({
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 4,
    uniforms: { px, res },
    vertexShader: `
      uniform float px; uniform vec2 res;
      #include <skinning_pars_vertex>
      void main(){
        ${skinned}
        vec4 clip=projectionMatrix*modelViewMatrix*vec4(transformed,1.);
        vec2 dir=(projectionMatrix*vec4(normalMatrix*objectNormal,0.)).xy*res;
        float len=length(dir);
        if(len>1e-6) clip.xy+=dir/len*1.5*px*2./res*clip.w;
        gl_Position=clip;
      }`,
    fragmentShader: `void main(){ gl_FragColor=vec4(.075,.05,.055,1.); }`,
  })
}

export function repaint(renderer: T.WebGLRenderer, map: T.Texture) {
  const size = 1024
  const target = new T.WebGLRenderTarget(size, size, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  target.texture.anisotropy = 8
  const material = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { map: { value: map } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `
      uniform sampler2D map; varying vec2 vUv;
      ${toSRGB}
      void main(){
        vec3 sum[4]; vec3 squares[4]; float count[4];
        for(int q=0;q<4;q++){ sum[q]=vec3(0.); squares[q]=vec3(0.); count[q]=0.; }
        for(int x=-6;x<=6;x++) for(int y=-6;y<=6;y++){
          vec3 c=toSRGB(textureLod(map,vUv+vec2(float(x),float(y))/${size}.,1.).rgb);
          if(max(c.r,max(c.g,c.b))<.06) continue;
          for(int q=0;q<4;q++){
            bool right=q==1||q==3, up=q>1;
            if((right?x>=0:x<=0)&&(up?y>=0:y<=0)){ sum[q]+=c; squares[q]+=c*c; count[q]+=1.; }
          }
        }
        vec3 best=toSRGB(textureLod(map,vUv,1.).rgb); float least=1e3;
        for(int q=0;q<4;q++){
          if(count[q]<8.) continue;
          vec3 mean=sum[q]/count[q];
          float spread=dot(abs(squares[q]/count[q]-mean*mean),vec3(1.));
          if(spread<least){ least=spread; best=mean; }
        }
        gl_FragColor=vec4(best,1.);
      }`,
  })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  const scene = new T.Scene().add(quad)
  const before = renderer.getRenderTarget()
  renderer.setRenderTarget(target)
  renderer.render(scene, new T.Camera())
  renderer.setRenderTarget(before)
  quad.geometry.dispose()
  material.dispose()
  return target.texture
}
