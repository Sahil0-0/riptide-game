import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ocean } from './ocean.ts'

type Point = [number, number, number]


export function containerYard() {
  const group = new T.Group()
  const solids: T.BufferGeometry[] = [], edges: T.BufferGeometry[] = []
  const ink = 0x17152e, steel = 0x665982, cream = 0xffebc5, red = 0xdf4f3e, blue = 0x365db0, gold = 0xffba2e
  const cube = new T.BoxGeometry()
  function solid(base: T.BufferGeometry, at: Point, size: Point, color: number, rotation = new T.Quaternion()) {
    const g = base.index ? base.toNonIndexed() : base.clone()
    g.scale(...size).applyQuaternion(rotation).translate(...at)
    const c = new T.Color(color), colors: number[] = []
    for (let i = 0; i < g.attributes.position.count; i++) colors.push(c.r,c.g,c.b)
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    if (Math.min(...size) >= 0.28) {
      const outline = new T.EdgesGeometry(g, 50)
      const points = outline.attributes.position
      const direction = new T.Vector3(), end = new T.Vector3()
      for(let i=0;i<points.count;i+=2) {
        direction.fromBufferAttribute(points,i)
        end.fromBufferAttribute(points,i+1)
        direction.sub(end)
        if(direction.lengthSq()<9) continue
        direction.setLength(0.11)
        points.setXYZ(i,points.getX(i)+direction.x,points.getY(i)+direction.y,points.getZ(i)+direction.z)
        end.sub(direction)
        points.setXYZ(i+1,end.x,end.y,end.z)
      }
      edges.push(outline)
    }
    solids.push(g)
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,c:number) {
    solid(cube,[x,y,z],[w,h,d],c)
  }
  function beam(a:Point,b:Point,width:number,color:number) {
    const start = new T.Vector3(...a), end = new T.Vector3(...b)
    const dir = end.clone().sub(start)
    solid(cube,start.lerp(end,0.5).toArray(),[width,dir.length(),width],color,
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()))
  }
  const timber = [0xd19d76, 0xc09579, 0xe2b689, 0xcfa582, 0xe3c29b]
  const cedar = 0x775040, moss = 0x205972, sage = 0xc4c0d1
  const pole = new T.CylinderGeometry(1, 1.1, 1, 9)
  const orb = new T.SphereGeometry(1, 20, 12)
  const leaf = new T.IcosahedronGeometry(1, 0)
  const tire = new T.TorusGeometry(1, 0.27, 8, 18)
  function deck(x:number,y:number,z:number,width:number,depth:number) {
    const bays = Math.ceil(width / 1.6)
    const spacing = width / bays
    for (let i = 0; i <= bays; i++)
      box(x-width/2+i*spacing,y-0.43,z,0.24,0.54,depth,cedar)
    const rows = Math.ceil(depth / 0.58)
    for (let row = 0; row < rows; row++) {
      let start = 0
      while (start < bays) {
        const end = Math.min(bays, start + (start === 0 ? 2+row%3 : 4))
        box(x-width/2+(start+end)*spacing/2,y,z-depth/2+(row+0.5)*depth/rows,
          (end-start)*spacing-0.03,0.34,depth/rows-0.032,timber[(row+start)%5])
        start = end
      }
    }
    for(const side of [-1,1]) box(x,y-0.48,z+side*(depth/2-0.27),width,0.7,0.57,cedar)
  }
  function crate(x:number,y:number,z:number,size:number) {
    box(x,y+size/2,z,size,size,size,0xb98553)
    for(const side of [-1,1]) {
      box(x+side*size*0.4,y+size/2,z,0.15,size+0.12,size+0.12,cream)
      box(x,y+size*0.92,z+side*size/2,size,0.16,0.12,cedar)
    }
    beam([x-size*0.43,y+0.14,z+size/2],[x+size*0.43,y+size-0.14,z+size/2],0.16,cedar)
  }
  function wall(x:number,y:number,z:number,w:number,h:number,d:number,color:number) {
    box(x,y,z,w,h,d,color)
    const horizontal = w > d
    const length = horizontal ? w : d
    for(let a=-length/2+0.25;a<length/2;a+=0.59)
      box(x+(horizontal?a:0),y,z+(horizontal?0:a),horizontal?0.13:w+0.14,h,horizontal?d+0.14:0.13,color)
  }
  function plant(x:number,y:number,z:number) {
    solid(pole,[x,y+0.42,z],[0.68,0.84,0.68],0xc5704d)
    for(let i=0;i<6;i++) solid(leaf,[x+0.46*Math.cos(i),y+1.18+0.2*(i%2),z+0.46*Math.sin(i)],[0.49,0.72,0.44],i%2?0x628956:0x477956)
  }
  function stringLights(a:Point,b:Point) {
    let last = a
    for(let i=1;i<=12;i++) {
      const t=i/12, next:Point=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-4*t*(1-t),a[2]+(b[2]-a[2])*t]
      beam(last,next,0.08,ink)
      if(i%2===1) solid(orb,[next[0],next[1]-0.22,next[2]],[0.21,0.3,0.21],0xffdf86)
      last=next
    }
  }

  for(const z of [-10,0,10]) {
    box(0,4.04,z,36,0.9,0.95,cedar)
    for(const x of [-16,-8,0,8,16]) {
      solid(pole,[x,1.3,z],[0.48,7.3,0.48],cedar)
      solid(pole,[x,-0.3,z],[0.55,3.3,0.55],moss)
      if(z<10) beam([x,0.4,z],[x,4.0,z+10],0.35,cedar)
      if(x<16) beam([x,0.4,z],[x+8,4.55,z],0.38,0x9b7156)
    }
  }
  deck(0,5.18,0,36,22)
  function stairs(x:number, fromZ:number, toZ:number, bottom:number, top:number, width:number) {
    const steps = Math.ceil((top-bottom)/0.23)
    const run = (toZ-fromZ)/steps
    for (let i=1; i<=steps; i++)
      box(x,bottom+(top-bottom)*i/steps-0.09,fromZ+(i-0.5)*run,width,0.18,Math.abs(run)+0.06,timber[i%5])
    for (const side of [-1,1]) {
      const edge=x+side*(width/2-0.1)
      beam([edge,bottom-0.25,fromZ],[edge,top-0.25,toZ],0.33,cedar)
      for(const t of [0,0.5,1]) {
        const y=bottom+t*(top-bottom), z=fromZ+t*(toZ-fromZ)
        beam([edge,y-0.22,z],[edge,y+1.18,z],0.16,cedar)
      }
      beam([edge,bottom+1.18,fromZ],[edge,top+1.18,toZ],0.14,timber[2])
    }
  }
  deck(20,2.5,1.5,3.8,13)
  for(const z of [-4,2,7]) {
    box(20,1.59,z,3.9,0.45,0.45,cedar)
    for(const x of [18.5,21.4]) solid(pole,[x,-2,z],[0.33,7.1,0.33],cedar)
  }
  stairs(19.3,3,8,2.67,5.35,2.35)
  deck(19.2,5.18,9.5,2.6,3)
  for(const x of [18.4,20.2]) solid(pole,[x,0.3,10],[0.34,8.7,0.34],cedar)
  for(const x of [-15,-8,0,8,15]) solid(tire,[x,4.2,11.17],[0.66,0.8,0.64],ink)

  wall(-15,7.6,-1.4,5,4.45,13.6,blue)
  wall(-15,11.55,-1.4,5,3.45,13.6,red)
  for(const z of [-8.4,5.4]) for(const x of [-16.3,-13.7])
    box(x,7.6,z,0.11,4.15,0.21,steel)
  for(const [x,z,s] of [[-10,5,2.2],[-8,7,1.5],[-10,8,1.65],[6.5,7,1.7],[15,-7,2.4]]) crate(x,5.38,z,s)
  for(let i=0;i<6;i++) box(-9+i*2.7,5.37,3.3,1.55,0.04,0.15,gold)
  plant(-12,5.35,6.9)

  for(const z of [-9.4,-0.45]) {
    box(1,10.39,z,17.1,0.55,0.56,cedar)
    box(1,15.06,z,17.1,0.55,0.56,cedar)
    for(const x of [-7,1,9]) {
      solid(pole,[x,-0.5,z],[0.46,10.1,0.46],cedar)
      box(x,10,z,0.55,10.6,0.55,cedar)
      for(const y of [10.4,15.05]) {
        const side = x===9 ? -1 : 1
        beam([x,y-1.3,z],[x+side*1.4,y,z],0.29,cedar)
      }
    }
  }
  wall(1,8.2,-9,16,5.6,0.35,sage)
  box(-1,7.1,-5.6,7,0.35,2.6,timber[2])
  for(const x of [-4,2]) box(x,6.2,-5.6,0.48,1.7,2,cedar)
  solid(orb,[-1,7.65,-5.55],[3.15,0.33,0.83],0x32c6bb)
  solid(orb,[-1,7.92,-5.55],[1.4,0.14,0.44],ink)
  for(const x of [4.5,7.1]) crate(x,5.38,-7.2,2)
  deck(1,11.35,-4.8,17.3,10.2)
  wall(1,13.6,-9.4,16.4,4.3,0.35,sage)
  for(const x of [-7,9]) wall(x,13.6,-5.5,0.34,4.3,7.8,sage)
  box(-2.9,12.1,-5.2,5.5,1.1,3.8,cedar)
  box(-2.9,12.76,-5.2,5.5,0.45,3.8,cream)
  box(-2.1,13,-5.2,3.5,0.23,3.85,0xcb826f)
  solid(orb,[-5,13.13,-5.3],[0.69,0.27,1.45],0xffeac9)
  for(const x of [-6.7,7.7]) for(let i=0;i<4;i++)
    box(x+i*0.25,13.8,-1.58,0.3,3.75+0.2*Math.sin(i),0.23+i%2*0.13, i%2?cream:0xe4bea3)
  deck(1,16,-4.8,17.5,10.3)
  for(const x of [-7,1,9]) for(const z of [-9.5,-0.1]) box(x,17.35,z,0.22,2.7,0.22,cedar)
  for(const z of [-9.5,-0.1]) beam([-7,17.8,z],[z< -9 ? 7.2 : 9,17.8,z],0.14,steel)
  for(const x of [-7,9]) beam([x,17.8,-9.5],[x,17.8,-0.1],0.14,steel)
  stairs(10.8,10.2,0.7,5.35,11.52,2.4)
  deck(10.55,11.35,-0.6,3.3,2.6)
  stairs(10.8,-1.9,-9.2,11.52,16.17,2.4)
  deck(9.95,16,-10.25,4.2,2.1)
  for(const [x,z,top] of [[11.7,-1.4,11.1],[11.7,-10.35,15.8]]) {
    solid(pole,[x,-0.8,z],[0.39,11,0.39],cedar)
    box(x,(5+top)/2,z,0.44,top-5,0.44,cedar)
  }
  wall(-2,13.5,-1.7,9.6,4.1,0.22,0x809b98)
  box(-2,13.6,-1.51,5.8,2.35,0.23,cedar)
  box(-2,13.6,-1.36,5.45,2,0.12,0xe9c991)
  for(const x of [-3.35,-2,-0.65]) box(x,13.6,-1.25,0.12,2.05,0.12,cedar)
  for(const x of [-7,-3,1,5,8.7]) box(x,12,-0.05,0.17,1.45,0.17,cedar)
  for(const y of [12.15,12.7]) beam([-7,y,-0.05],[8.7,y,-0.05],0.13,cedar)
  plant(6,11.55,-0.25)
  plant(-6,16.2,-0.65)
  for(let stripe=0;stripe<5;stripe++) {
    const cloth = new T.PlaneGeometry(1,1,24,1)
    const vertices = cloth.attributes.position
    for(let j=0;j<vertices.count;j++) {
      const t=vertices.getX(j)+0.5
      const across=(stripe+vertices.getY(j)+0.5)/5-0.5
      const sag=Math.sin(Math.PI*t)
      vertices.setXYZ(j,-6.95+7.6*t,9.6-2.6*sag+1.4*across*across*sag,
        -0.45+across*(0.1+2.5*sag))
    }
    cloth.computeVertexNormals()
    solid(cloth,[0,0,0],[1,1,1],stripe%2?0xca5949:0xefac68)
  }
  beam([0.65,9.6,-0.45],[1.7,11.2,-0.45],0.1,cedar)
  for (const [y,z,height] of [[7.6,5.45,4.35],[11.55,5.45,3.3]]) {
    for(const x of [-16.17,-13.83]) {
      box(x,y,z,2.22,height,0.12,y<9?0x386986:0xad5344)
      for(const dy of [-0.29,0,0.29]) box(x,y+dy*height,z+0.09,1.8,0.13,0.12,steel)
      box(x+0.27,y,z+0.18,0.11,height-0.23,0.12,cream)
    }
  }
  box(4,13.7,-9.13,4,2.5,0.2,cedar)
  box(4,13.7,-8.99,3.6,2.1,0.1,0xffcf86)
  box(4,13.7,-8.9,0.18,2.15,0.12,cedar)
  for(const x of [-0.2,2.7]) plant(x,16.2,-0.7)
  for(const x of [-7,9]) box(x,18.5,-0.1,0.19,5,0.19,cedar)
  stringLights([-7,21,-0.1],[9,21,-0.1])
  stringLights([-7,11,-0.5],[9,11,-0.5])
  crate(5,16.2,-6.9,1.7)
  box(1,16.7,-7.2,3.1,1,2.6,cedar)
  beam([1,17,-7.2],[0.1,20.5,-7.1],0.55,cedar)
  for(let i=0;i<8;i++) {
    const x=-3.3+(i%4)*1.55, z=-8.5+Math.floor(i/4)*2.4
    const y=21.1+0.7*Math.cos(i)
    beam([0.1,19.7,-7.1],[x,y,z],0.23,cedar)
    solid(leaf,[x,y+0.5,z],[2,1.35,1.7],i%3?0x78a43c:0xc1d943)
  }

  const subX=27.1, hullBlue=0x477ccc
  solid(orb,[subX,2.1,1.6],[3.65,3.65,7.5],hullBlue)
  solid(orb,[subX,1.25,2.15],[3.45,2.7,7.15],0xc8dbce)
  const fin = new T.ConeGeometry(1,1,3)
  for(const side of [-1,1]) {
    const angle = new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),side*1.16)
    solid(fin,[subX+side*3.8,1.6,1.8],[1.25,3.5,1.8],0x345a81,angle)
    solid(orb,[subX+side*1.6,2,-6],[2.45,0.36,1.7],0x345a81)
    for(const z of [0,2,4]) {
      const offset=Math.sqrt(1-((z-1.6)/7.5)**2)*3.47
      solid(orb,[subX+side*offset,3.18,z],[0.25,0.62,0.62],gold)
      solid(orb,[subX+side*(offset+0.14),3.18,z],[0.18,0.46,0.46],0x203e5b)
    }
  }
  solid(orb,[subX,3.15,8.4],[1.85,0.68,0.65],0x203e5b)
  for(const x of [-1,0,1]) box(subX+x,3.16,8.98,0.11,0.88,0.13,steel)
  box(subX,5.35,0.5,2.4,1.15,2.8,0x487387)
  solid(orb,[subX,6,0.5],[1.5,0.43,1.75],0xc68950)
  beam([subX+0.65,5.9,0],[subX+0.65,7.45,0],0.29,steel)
  beam([subX+0.65,7.45,0],[subX+0.65,7.45,0.7],0.3,steel)
  for(const [z,end] of [[7,5.8],[-3,-2.6]]) {
    box(21.5,2.92,z,0.8,0.45,0.33,steel)
    beam([21.5,3,z],[subX-2.6,3.4,end],0.11,cedar)
  }

  const paint = new T.ShaderMaterial({
    vertexColors:true, side:T.DoubleSide, polygonOffset:true, polygonOffsetFactor:1, polygonOffsetUnits:1,
    vertexShader:`
      varying vec3 pigment, surface, face;
      void main(){
        surface = position;
        face = normal;
        pigment = color;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 pigment, surface, face;
      float blockShadow(vec2 centre, vec2 halfSize, float height) {
        float rise = height-surface.y;
        vec2 hit = surface.xz + vec2(-.48,.3)*rise;
        vec2 d = abs(hit-centre)-halfSize;
        return step(.35,rise)*(1.-smoothstep(-.08,.08,max(d.x,d.y)));
      }
      void main(){
        vec3 n=normalize(face);
        float light=dot(n,normalize(vec3(-.48,1.,.3)));
        float occlusion=max(blockShadow(vec2(1.,-4.8),vec2(8.65,5.1),11.35),
                       blockShadow(vec2(1.,-4.8),vec2(8.75,5.15),16.));
        occlusion=max(occlusion,blockShadow(vec2(-15.,-1.4),vec2(2.5,6.8),13.27));
        float tone=mix(light,min(light,-.18),occlusion);
        float lit=smoothstep(.17,.22,tone);
        vec3 shadow=pigment*vec3(.26,.18,.51)+vec3(.014,.006,.036);
        vec3 paint=mix(shadow,pigment*.79,lit);
        paint=mix(paint,pigment*1.08+vec3(.047,.024,.003),smoothstep(.63,.68,tone));
        vec2 sheet=vec2(dot(surface,vec3(.91,.18,.47)),dot(surface,vec3(.15,1.,.83)));
        float stripe=sheet.y*3.5-sheet.x*.82;
        float aa=max(fwidth(stripe),.01);
        float hatch=(1.-smoothstep(.055,.055+aa,abs(fract(stripe)-.5)))
                     *(1.-smoothstep(.25,.9,aa));
        float broken=smoothstep(-.27,.28,sin(sheet.x*2.1+floor(stripe)*7.3));
        paint*=1.-.50*hatch*broken*(1.-lit*.84);
        float grain=surface.z*12.+.38*sin(surface.x*1.4+surface.z);
        float grainWidth=fwidth(grain);
        float cut=(1.-smoothstep(.03,.04+grainWidth,abs(fract(grain)-.5)))
                  *(1.-smoothstep(.25,.9,grainWidth))*smoothstep(.52,.92,sin(surface.x*.93+floor(grain)*2.9));
        if(n.y>.85 && pigment.r>pigment.g*1.35) paint*=1.-.4*cut;
        gl_FragColor=vec4(paint,1.);
        #include <colorspace_fragment>
      }`
  })
  const body = new T.Mesh(mergeGeometries(solids),paint)
  body.layers.enable(1)
  group.add(body,new T.LineSegments(mergeGeometries(edges),new T.LineBasicMaterial({
    color:0x21172e, transparent:true, opacity:0.83
  })))
  return group
}
export function inspectWorkshop(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera) {
  const scene = new T.Scene()
  scene.fog = new T.Fog(0x96a4ee,470,2300)
  scene.add(containerYard())
  const water = ocean(scene,{sites:[new T.Vector3(-16,0,10), new T.Vector3(16,0,10)],poses:[new T.Vector3(),new T.Vector3()],scale:0.032,update:()=>{}},renderer,true)
  return (distance:number,yaw:number,pitch:number,time:number) => {
    camera.position.setFromSphericalCoords(distance,Math.PI/2+pitch,yaw)
    camera.position.x += 4
    camera.position.y += 11
    camera.lookAt(4,11,0)
    water(camera,time)
    renderer.render(scene,camera)
  }
}
