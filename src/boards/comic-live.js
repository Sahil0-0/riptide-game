const PALETTES = {
  water: { f1: '#1d5cff', f2: '#7af0ff', f3: '#bfe4ff' },
  foliage: { f1: '#0f9a63', f2: '#b6f03a', f3: '#f0ffb0' },
  earth: { f1: '#c2502a', f2: '#ff9f3d', f3: '#ffe08a' },
  energy: { f1: '#5b2fff', f2: '#20e4ff', f3: '#a8b8ff' },
  fire: { f1: '#e01e37', f2: '#ff8a1f', f3: '#ffe04a' },
}

const toon = `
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
    float rim=pow(1.-max(dot(n,toEye),0.),3.);
    c=mix(c,vec3(1.,.82,.55),smoothstep(.45,.75,rim)*.25*smoothstep(-.2,.2,n.x));
    return mix(c,vec3(.33,.02,.27),halftone(clamp(.78-d*.95,0.,1.),p,mpp));
  }
`

const skin = `
  #include <skinning_pars_vertex>
`

const skinned = `
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
`

const stroke = `
  uniform float px, weight;
  uniform vec2 res;
  float perPixel(vec4 mv){ return weight*projectionMatrix[1][1]*res.y*.5/max(-mv.z,.001); }
  vec4 inked(vec4 mv, vec3 viewNormal){
    vec4 clip=projectionMatrix*mv;
    vec2 dir=(projectionMatrix*vec4(viewNormal,0.)).xy*res;
    float len=length(dir);
    float width=clamp(perPixel(mv),.6*px,3.1*px);
    if(len>1e-6) clip.xy+=dir/len*width*2./res*clip.w;
    return clip;
  }
`

function shellOf(T, geometry) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry
  const at = flat.attributes.position
  const sums = new Map(), keys = []
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()
  for (let i = 0; i < at.count; i += 3) {
    a.fromBufferAttribute(at, i); b.fromBufferAttribute(at, i + 1); c.fromBufferAttribute(at, i + 2)
    const face = c.clone().sub(b).cross(a.clone().sub(b))
    for (const [k, v] of [a, b, c].entries()) {
      const key = v.toArray().map((x) => Math.round(x * 1e4)).join()
      keys[i + k] = key
      if (!sums.has(key)) sums.set(key, new T.Vector3())
      sums.get(key).add(face)
    }
  }
  const normals = new Float32Array(at.count * 3)
  keys.forEach((key, i) => sums.get(key).clone().normalize().toArray(normals, i * 3))
  const shell = new T.BufferGeometry()
    .setAttribute('position', at.clone())
    .setAttribute('normal', new T.BufferAttribute(normals, 3))
  if (flat.attributes.skinIndex) shell.setAttribute('skinIndex', flat.attributes.skinIndex.clone())
  if (flat.attributes.skinWeight) shell.setAttribute('skinWeight', flat.attributes.skinWeight.clone())
  return shell
}

export function comic(T, root, { palette = 'water' } = {}) {
  const P = typeof palette === 'string' ? PALETTES[palette] : palette
  if (!P) throw new Error('unknown palette ' + palette)
  root.updateWorldMatrix(true, true)
  const extent = new T.Box3().setFromObject(root).getSize(new T.Vector3())
  const size = Math.max(extent.x, extent.y, extent.z) || 1
  const shared = { px: { value: 1 }, res: { value: new T.Vector2(1, 1) }, weight: { value: 0.016 * size } }
  const hex = (color) => ({ value: new T.Color(color).convertLinearToSRGB() })
  const fringes = [[P.f2, 7, 3, 0.35], [P.f1, 4, 2, 0.31], [P.f3, -4, -2, 0.27]].map(([color, x, y, back]) =>
    new T.ShaderMaterial({
      uniforms: { ...shared, ink: hex(color), shift: { value: new T.Vector3(x, y, back * size) } },
      vertexShader: `
        uniform vec3 shift;
        ${stroke}
        ${skin}
        void main(){
          ${skinned}
          vec4 mv=modelViewMatrix*vec4(transformed,1.);
          float near=clamp(perPixel(mv)/(3.1*px),0.,1.);
          vec4 behind=vec4(mv.xyz*(1.+shift.z/max(-mv.z,.001)),1.);
          gl_Position=inked(behind,normalMatrix*objectNormal);
          gl_Position.xy+=shift.xy*near*near*px*2./res*gl_Position.w;
        }`,
      fragmentShader: `uniform vec3 ink; void main(){ gl_FragColor=vec4(ink,1.); }`,
    }),
  )
  const ink = new T.ShaderMaterial({
    side: T.BackSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 4,
    uniforms: { ...shared },
    vertexShader: `
      ${stroke}
      ${skin}
      void main(){
        ${skinned}
        gl_Position=inked(modelViewMatrix*vec4(transformed,1.),normalMatrix*objectNormal);
      }`,
    fragmentShader: `void main(){ gl_FragColor=vec4(.02,.015,.03,1.); }`,
  })
  const toRoot = root.matrixWorld.clone().invert()
  const meshes = []
  root.traverse((o) => { if (o.isMesh && !o.userData.comic) meshes.push(o) })
  for (const mesh of meshes) {
    const local = toRoot.clone().multiply(mesh.matrixWorld)
    const restyle = (m) => new T.ShaderMaterial({
      side: T.DoubleSide,
      vertexColors: m.vertexColors,
      defines: { ...(m.map && { MAPPED: 1 }), ...(m.flatShading && { FLAT: 1 }) },
      uniforms: {
        ...shared,
        base: hex(m.color ?? '#ffffff'),
        map: { value: m.map ?? null },
        glow: { value: m.userData.glow || 0 },
        toRoot: { value: local },
        toRootN: { value: new T.Matrix3().getNormalMatrix(local) },
        unit: { value: 3 / size },
      },
      vertexShader: `
        uniform mat4 toRoot; uniform mat3 toRootN; uniform float unit;
        varying vec3 vN, vP, vO, vON, vC; varying vec2 vUv;
        ${skin}
        void main(){
          ${skinned}
          vUv=uv; vC=vec3(1.);
          #ifdef USE_COLOR
          vC=pow(max(color.rgb,0.),vec3(1./2.2));
          #endif
          vO=(toRoot*vec4(position,1.)).xyz*unit; vON=normalize(toRootN*normal);
          vec4 mv=modelViewMatrix*vec4(transformed,1.);
          vP=mv.xyz; vN=normalMatrix*objectNormal;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        ${toon}
        uniform vec3 base; uniform sampler2D map; uniform float glow;
        varying vec3 vN, vP, vO, vON, vC; varying vec2 vUv;
        void main(){
          vec3 face=abs(vON)+vec3(.003,.006,0.);
          vec2 flatP=face.x>face.y&&face.x>face.z?vO.zy:face.y>face.z?vO.xz:vO.xy;
          float mpp=length(fwidth(vO))*.6;
          #ifdef FLAT
          vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));
          #else
          vec3 n=normalize(vN);
          if(!gl_FrontFacing) n=-n;
          #endif
          vec3 b=base*vC;
          #ifdef MAPPED
          vec4 t=texture2D(map,vUv);
          if(t.a<.5) discard;
          b*=t.rgb;
          #endif
          vec3 toEye=normalize(-vP);
          vec3 c=cel(b,n,toEye,flatP,mpp);
          if(glow>0.) c=mix(b,vec3(1.),glow*pow(max(dot(n,toEye),0.),2.)*.55);
          gl_FragColor=vec4(c,1.);
        }`,
    })
    const mapped = [mesh.material].flat().some((m) => m.map)
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(restyle) : restyle(mesh.material)
    mesh.onBeforeRender = (renderer) => {
      renderer.getDrawingBufferSize(shared.res.value)
      shared.px.value = renderer.getPixelRatio()
    }
    if (mapped) continue
    const shell = shellOf(T, mesh.geometry)
    if (mesh.isSkinnedMesh) mesh.frustumCulled = false
    for (const material of [ink, ...fringes]) {
      const layer = mesh.isSkinnedMesh ? new T.SkinnedMesh(shell, material) : new T.Mesh(shell, material)
      if (mesh.isSkinnedMesh) {
        layer.bind(mesh.skeleton, mesh.bindMatrix)
        layer.frustumCulled = false
      }
      layer.userData.comic = true
      layer.raycast = () => {}
      layer.onBeforeRender = mesh.onBeforeRender
      mesh.add(layer)
    }
  }
  return root
}
