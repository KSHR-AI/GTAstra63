import {BufferGeometry,Color,Float32BufferAttribute,Mesh,Uint8BufferAttribute} from 'three'
import {height} from './street-surface.js'
import {pumpHouse} from './south-ridge.js'
import {finish as f,waterworksMaterial} from './waterworks-paint.js'

const white=0xffffff,stone=0xc4b397,shadow=0x625648,iron=0x253334,brass=0xc59b5a
const {left,right,front,back}=pumpHouse
const x=(left+right)/2,y=height(x,front)+.15
const depth=back-front,half=(right-left)/2,tower=depth/2+3
const bays=[-4.1,0,4.1],piers=[-6.15,-2.05,2.05,6.15]
const opening=1.52,frontage=6.68
const grade=(u,z)=>height(x-u,front+z)+.15-y

function batch(){
  const positions=[],colors=[],finish=[],index=[],tint=new Color()
  function quad(a,b,c,d,color,kind=f.plain,flip=false){
    const offset=positions.length/3
    positions.push(...a,...b,...c,...d)
    tint.set(color)
    for(let i=0;i<4;i++){
      colors.push(Math.round(255*tint.r),Math.round(255*tint.g),Math.round(255*tint.b))
      const right=i===1||i===2
      finish.push(right!==flip?1:0,i<2?1:0,kind)
    }
    index.push(offset,offset+1,offset+2,offset,offset+2,offset+3)
  }
  function add(scene){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(positions,3))
    g.setAttribute('color',new Uint8BufferAttribute(colors,3,true))
    g.setAttribute('finish',new Uint8BufferAttribute(finish,3))
    g.setIndex(index)
    g.computeVertexNormals()
    const mesh=new Mesh(g,waterworksMaterial())
    mesh.position.set(x,y,front)
    mesh.name='Juniper Waterworks'
    mesh.castShadow=true
    mesh.receiveShadow=true
    scene.add(mesh)
  }
  return {quad,add}
}

// Counterclockwise from the street. Local u runs to the viewer's right,
// z into the building. Keep even the projecting jambs inside the lot.
const point=(u,h,z)=>[-u,h,z]
function facade(quad,p=point){
  function panel(l,r,b,t,z,color,kind,flip){
    quad(p(l,b,z),p(r,b,z),p(r,t,z),p(l,t,z),color,kind,flip)
  }
  function ledge(l,r,b,t,z,rear,color,kind){
    panel(l,r,b,t,z,color,kind)
    quad(p(l,t,z),p(r,t,z),p(r,t,rear),p(l,t,rear),color)
    quad(p(l,b,rear),p(r,b,rear),p(r,b,z),p(l,b,z),shadow)
    for(const u of [l,r]){
      const [a,d]=u===l?[rear,z]:[z,rear]
      quad(p(u,b,a),p(u,b,d),p(u,t,d),p(u,t,a),color)
    }
  }
  return {panel,ledge}
}

function shell(quad){
  const {panel,ledge}=facade(quad)
  // The front wall returns into three full-depth bays. The concrete
  // plinth follows the grading at each jamb, below a level lintel.
  for(const mid of bays){
    const l=mid-opening,r=mid+opening
    for(const u of [l,r]){
      const [a,b]=u===l?[0,.48]:[.48,0]
      quad(point(u,-1,a),point(u,-1,b),point(u,4.22,b),point(u,4.22,a),shadow,f.stone)
    }
    quad(point(l,4.22,0),point(l,4.22,.48),point(r,4.22,.48),point(r,4.22,0),shadow)
    const sill=grade(mid,.48)+.06
    panel(l,r,-1,sill,.48,shadow)
    panel(l,mid,sill,4.22,.48,white,mid?f.gate:f.staff)
    panel(mid,r,sill,4.22,.48,white,mid?f.gate:f.staff,true)
  }
  for(const u of piers){
    panel(u-.53,u+.53,-1,4.22,0,stone,f.pier)
  }
  panel(-frontage,frontage,4.22,5.94,0,stone,f.stone)
  panel(-frontage,frontage,5.94,7,0,white,f.brick)
  for(const side of [-1,1]){
    const l=side<0?-half:frontage,r=side<0?-frontage:half
    panel(l,r,-1,7,.16,white,f.brick)
    const u=side*frontage,[a,b]=side<0?[.16,0]:[0,.16]
    quad(point(u,-1,a),point(u,-1,b),point(u,7,b),point(u,7,a),stone,f.stone)
    for(const mid of [8.58,12.03]){
      const center=side*mid
      panel(center-1.48,center+1.48,.92,5.91,.14,white,f.window,mid>10)
    }
  }
  ledge(-frontage,frontage,5.81,6.06,-.1,.02,stone)
  ledge(-5.38,5.38,4.43,5.61,-.065,.01,white,f.sign)

  function band(w,z,d,b,t,color,kind){
    const corners=[[-w,z-d],[w,z-d],[w,z+d],[-w,z+d]]
    for(let i=0;i<4;i++){
      const [l,a]=corners[i],[r,c]=corners[(i+1)%4]
      quad(point(l,b,a),point(r,b,c),point(r,t,c),point(l,t,a),color,kind)
    }
  }
  function roof(w,z,d,h){
    quad(point(-w,h,z-d),point(w,h,z-d),point(w,h,z+d),point(-w,h,z+d),shadow)
  }
  // Side elevations and the rear face, in wall coordinates.
  for(const side of [-1,1]){
    const wall=facade(quad,(u,h,d)=>point(side*(half-d),h,depth/2+side*u))
    wall.panel(-depth/2+(side>0?.16:0),depth/2-(side<0?.16:0),-1,7,0,white,f.brick)
    for(const u of [-8,-4,0,4,8])wall.panel(u-1.54,u+1.54,1.44,5.95,-.025,white,f.window)
  }
  const rear=facade(quad,(u,h,d)=>point(-u,h,depth-d))
  rear.panel(-half,half,-1,7,0,white,f.brick)
  for(const u of [-10,-6,-2,2,6,10])rear.panel(u-1.54,u+1.54,1.51,5.95,-.025,white,f.window)
  band(half+.1,depth/2,depth/2+.1,6.94,7.59,stone,f.stone)
  const lip=half+.1
  quad(point(-lip,6.94,-.1),point(-lip,6.94,depth+.1),point(lip,6.94,depth+.1),point(lip,6.94,-.1),shadow)
  roof(half+.1,depth/2,depth/2+.1,7.59)
  band(13.5,depth/2,11,7.59,8.33,shadow)
  roof(13.5,depth/2,11,8.33)
  band(4.15,tower,4.15,8.33,20.97,white,f.brick)
  for(const h of [19.12,20.5])band(4.33,tower,4.33,h,h+.47,stone)
  for(const side of [-1,1]){
    facade(quad,(u,h,d)=>point(side*u,h,tower-side*(4.17-d))).panel(-1.48,1.48,14.93,18.57,0,white,f.window)
    facade(quad,(u,h,d)=>point(side*(4.17-d),h,tower+side*u)).panel(-1.48,1.48,14.93,18.57,0,white,f.window)
  }
  // Folded copper sheets over the original octagonal tank.
  function ring(i,h,r){
    const angle=i*Math.PI/4
    return point(r*Math.sin(angle),h,tower-r*Math.cos(angle))
  }
  for(let i=0;i<8;i++){
    const a=ring(i,25.1,4.22),b=ring(i+1,25.1,4.22)
    quad(ring(i,20.8,4.55),ring(i+1,20.8,4.55),b,a,0x397769,f.copper)
    quad(a,b,ring(i+1,27.55,.1),ring(i,27.55,.1),0x669586,f.copper)
  }
  band(.1,tower,.1,27.45,28.5,stone)
  roof(.1,tower,.1,28.5)
}

function fixtures(quad){
  const {panel,ledge}=facade(quad)
  for(const u of piers){
    ledge(u-.13,u+.13,2.36,2.9,-.17,0,iron,f.lens)
  }
  for(const mid of bays){
    const sill=grade(mid,.48)+.06
    // Solid pull bars on the staff entrance. The freight leaves have flush latches.
    if(!mid)for(const side of [-1,1]){
      const u=mid+side*.148
      panel(u-.063,u+.063,sill+.76,sill+1.29,.467,brass,f.plate)
      ledge(u-.022,u+.022,sill+.82,sill+1.23,.34,.383,brass,f.metal)
      for(const h of [.85,1.2]){
        const a=h===.85?.48:.36,b=h===.85?.36:.48
        quad(point(u-.023,sill+h,a),point(u+.023,sill+h,a),
          point(u+.023,sill+h,b),point(u-.023,sill+h,b),brass)
      }
    }
    const l=mid-opening,r=mid+opening
    quad(point(l,grade(l,0)+.01,0),point(r,grade(r,0)+.01,0),
      point(r,sill,.48),point(l,sill,.48),shadow)
    // Flush trench drain across the approach. Sample the actual crossfall.
    const drain=(u,z)=>point(u,grade(u,z)+.014,z)
    quad(drain(l,-.97),drain(r,-.97),drain(r,-.72),drain(l,-.72),0x695e4a,f.grate)
  }
  const apron=(u,z)=>point(u,grade(u,z)+.006,z)
  quad(apron(-frontage,-2.6),apron(frontage,-2.6),apron(frontage,0),apron(-frontage,0),0x887f71,f.apron)
  panel(1.74,2.36,1.54,1.85,-.012,white,f.notice)
  ledge(1.94,2.16,1.08,1.46,-.1,0,iron)
  panel(1.975,2.125,1.21,1.4,-.105,0xada898,f.grate)
  panel(2.02,2.08,1.13,1.19,-.11,brass,f.metal)
  // Two facets of the metal conduit, tucked into the wall below the buzzer.
  quad(point(2.03,.01,0),point(2.05,.01,-.035),point(2.05,1.08,-.035),point(2.03,1.08,0),iron)
  quad(point(2.05,.01,-.035),point(2.07,.01,0),point(2.07,1.08,0),point(2.05,1.08,-.035),0x91836c)
}

export function waterworks(scene){
  const building=batch()
  shell(building.quad)
  fixtures(building.quad)
  building.add(scene)
}
