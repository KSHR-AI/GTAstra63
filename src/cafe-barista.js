import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {person} from './person.js'
import {expression} from './character-face.js'
import {jacketMaterial,surfaces} from './character-surface.js'

const {sin,cos,PI}=Math
const {lerp,smoothstep,clamp}=T.MathUtils
const marble=1.05, uniform=4
const cream=0xffe4b1, gold=0xe4a657, denim=0x294046, saddle=0x895134

// Give each moving piece one draw with the existing portrait shader.
function piece(){
  const parts=[]
  function put(g,tint,finish=surfaces.twill){
    const {position:p,uv}=g.attributes
    const color=new Float32Array(p.count*3),surface=new Uint8Array(p.count*4)
    const dye=new T.Color(tint),bytes=finish.map(x=>Math.round(255*x))
    for(let i=0;i<p.count;i++){
      dye.toArray(color,i*3)
      surface.set(bytes,i*4)
      uv.setXY(i,(p.getX(i)+.72*p.getZ(i))*3.55,(p.getY(i)-.35*p.getZ(i))*3.55)
    }
    g.setAttribute('color',new T.BufferAttribute(color,3))
    g.setAttribute('surface',new T.BufferAttribute(surface,4,true))
    parts.push(g)
  }
  function panel(nx,ny,point,...finish){
    const g=new T.PlaneGeometry(1,1,nx,ny)
    const {position:p,uv}=g.attributes
    for(let i=0;i<p.count;i++)p.setXYZ(i,...point(uv.getX(i),uv.getY(i)))
    g.computeVertexNormals()
    put(g,...finish)
  }
  function mesh(name){
    const m=new T.Mesh(mergeGeometries(parts),jacketMaterial())
    m.name=name
    m.castShadow=m.receiveShadow=true
    return m
  }
  return {put,panel,mesh}
}

function apron(chest){
  const {put,panel,mesh}=piece()
  // Height, width and depth radii, and the angle of the cut edge.
  // The skirt hangs forward of the knees when leaning over the bar.
  const pattern=[
    [-.38,.249,.385,1.03],[-.367,.25,.38,1.04],[-.185,.244,.286,1.24],
    [-.015,.233,.202,1.62],[.078,.218,.181,1.75],[.124,.218,.177,1.67],
    [.16,.213,.172,1.49],[.198,.192,.165,1.21],[.253,.21,.168,.9],
    [.304,.236,.177,.71],[.352,.251,.196,.63],[.388,.259,.202,.58],
    [.424,.263,.191,.55],[.438,.263,.187,.55]
  ]
  function drape(u,v,offset=0){
    const row=v*(pattern.length-1),k=Math.min(pattern.length-2,Math.floor(row))
    const [y,w,d,angle]=pattern[k].map((x,i)=>lerp(x,pattern[k+1][i],row-k))
    const a=u*angle
    const ripple=.005*sin(17*u+4*y)+.003*sin(26*u-9*y)
    const fold=ripple*(1-smoothstep(y,.09,.39))
    return [(w+offset)*sin(a),y-.009*(1-u*u)*smoothstep(y,.38,.43),-(d+fold+offset)*cos(a)]
  }
  panel(28,13,(u,v)=>drape(1-2*u,v),denim)
  panel(28,1,(u,v)=>drape(1-2*u,.989+.011*v,.002),0x466369)
  panel(28,2,(u,v)=>drape(1-2*u,.397+.06*v,.004),0x192e33)
  panel(18,2,(u,v)=>{
    const a=1.37+(2*PI-2.74)*(1-u)
    return [.224*sin(a),.132+.029*v,-.174*cos(a)]
  },0x192e33)
  for(const s of [-1,1]){
    panel(1,13,(u,v)=>drape(.978*s+(.5-u)*.015,v,.002),0xb29263)
    // Leather braces curve over the shoulders. Each is riveted through
    // a reinforced tab on the front, with a brass ring at the neckline.
    const strap=[[.386,-.179,.109],[.448,-.162,.113],[.49,-.141,.119],
      [.545,-.094,.123],[.573,-.028,.122],[.573,.036,.122],[.537,.097,.135],[.43,.146,.159]]
    panel(3,7,(u,v)=>{
      const [y,z,x]=strap[Math.round(v*7)]
      return [s*x+(.5-u)*.033,y,z-.002*sin(PI*u)]
    },saddle,surfaces.hide)
    put(new T.TorusGeometry(.014,.0035,5,18).translate(.114*s,.443,-.167),gold,surfaces.hardware)
    put(new T.SphereGeometry(.006,8,5).translate(.108*s,.399,-.18),gold,surfaces.hardware)
  }
  // Cut a sunrise into three bands of embroidery across the bib.
  panel(18,3,(u,v)=>{
    const a=(u-.5)*PI
    return [.047*cos(PI*u),.332+.04*v*cos(a),-.201-.004*v*cos(a)]
  },gold,surfaces.cotton)
  for(let i=0;i<3;i++){
    const w=.121-.024*i
    put(new T.BoxGeometry(w,.005,.004).translate(0,.324-.011*i,-.199+.003*i),cream,surfaces.cotton)
  }
  chest.add(mesh('Sunset apron'))
}

function latte(){
  const {put,mesh}=piece()
  const glaze=[.26,0,0,.035]
  function turn(tint,profile){
    put(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),32),tint,glaze)
  }
  turn(0xf3dec5,[[.024,0],[.031,0],[.033,.005],[.033,.012],[.04,.017],[.047,.027],
    [.053,.042],[.055,.074],[.055,.084],[.054,.086],[.051,.086],[.05,.084],[.05,.069]])
  turn(0x2a5555,[[.0534,.044],[.0548,.066]])
  turn(gold,[[.0548,.067],[.055,.07]])
  put(new T.TorusGeometry(.03,.006,7,24).translate(-.065,.047,0),0xf3dec5,glaze)
  turn(0x924c23,[[.051,.08],[.046,.078],[.039,.078]])
  turn(0xba743c,[[.043,.078],[.025,.0782],[0,.0782]])
  for(let i=0;i<5;i++)for(const s of [-1,1]){
    const r=.016-.002*i
    const leaf=new T.SphereGeometry(1,10,5).scale(r,.00045,.005)
    put(leaf.rotateY(s*.37).translate(s*r*.76,.0785,.019-i*.009),cream,glaze)
  }
  put(new T.SphereGeometry(1,8,5).scale(.002,.0006,.031).translate(0,.0786,0),cream,glaze)
  return mesh('Sunset latte')
}

function towel(){
  const {panel,mesh}=piece()
  function linen(u,v){
    const x=.214*(u-.5),z=.136*(.5-v)
    const y=.015+.003*sin(31*u+2*v)+.002*sin(21*v+3*u)-.005*(2*u-1)**8
    return [x+.005*sin(5*v),y,z+.006*sin(8*u-2*v)]
  }
  panel(22,11,linen,0xd6c6a8,surfaces.cotton)
  for(const edge of [0,1]){
    panel(22,1,(u,v)=>{
      const [x,y,z]=linen(edge?1-u:u,edge)
      return [x,y*v,z]
    },0xb9ab93,surfaces.cotton)
    panel(11,1,(u,v)=>{
      const [x,y,z]=linen(edge,edge?u:1-u)
      return [x,y*v,z]
    },0xb9ab93,surfaces.cotton)
  }
  for(const offset of [.09,.13])panel(1,11,(u,v)=>{
    const [x,y,z]=linen(offset+.021*u,v)
    return [x,y+.001,z]
  },0x497070,surfaces.cotton)
  return mesh('Striped bar towel')
}

// Soft contact patches for both shoes and the two sliding objects.
// Their opacity falls off in vertex alpha with no texture lookup.
function shadows(group,actor,cup,cloth){
  const xyz=[],rgba=[],index=[],links=[]
  function patch(x,y,z,rx,rz,strength,object){
    const start=xyz.length/3,n=20
    for(let i=0;i<=4;i++)for(let j=0;j<n;j++){
      const a=2*PI*j/n,r=i/4
      xyz.push(x+rx*r*sin(a),y,z+rz*r*cos(a))
      rgba.push(.015,.01,.008,strength*(1-r*r)**3)
      if(i){
        const p=start+i*n+j,q=start+i*n+(j+1)%n
        index.push(p-n,p,q,p-n,q,q-n)
      }
    }
    links.push({start,end:xyz.length/3,object})
  }
  for(const side of [-1,1])patch(side*.093,.002,.055,.137,.25,.57,actor)
  patch(0,marble+.001,0,.095,.086,.54,cup)
  patch(0,marble+.001,0,.177,.097,.36,cloth)
  const g=new T.BufferGeometry(),p=new T.Float32BufferAttribute(xyz,3)
  g.setAttribute('position',p.setUsage(T.DynamicDrawUsage))
  g.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
  g.setIndex(index)
  const m=new T.Mesh(g,new T.MeshBasicMaterial({transparent:true,depthWrite:false,vertexColors:true}))
  m.frustumCulled=false
  m.name='Barista contact shadows'
  group.add(m)
  return ()=>{
    for(const {start,end,object} of links){
      const {x,z}=object.position
      for(let i=start;i<end;i++){
        p.setX(i,xyz[3*i]+x)
        p.setZ(i,xyz[3*i+2]+z)
      }
    }
    p.needsUpdate=true
  }
}

// Solve for the middle of the palm in chest space. The hands have no
// separate wrist bone, so orient each forearm around its own long axis.
function reach(actor,side,fromBar){
  const arm=actor.getObjectByName('arm'+side),fore=actor.getObjectByName('fore'+side)
  const {morphTargetInfluences:grip}=fore.children.find(m=>m.isMesh)
  const direction=new T.Vector3(),pole=new T.Vector3(),elbow=new T.Vector3()
  const x=new T.Vector3(),y=new T.Vector3(),z=new T.Vector3(),basis=new T.Matrix4()
  const inverse=new T.Quaternion()
  const upper=-fore.position.y,lower=.336
  function align(node){
    z.crossVectors(x,y).normalize()
    x.crossVectors(y,z)
    node.quaternion.setFromRotationMatrix(basis.makeBasis(x,y,z))
  }
  return (px,py,pz,flex,roll=0)=>{
    direction.set(px,py,pz).applyMatrix4(fromBar).sub(arm.position)
    const length=clamp(direction.length(),.05,upper+lower-.0005)
    direction.normalize()
    pole.set(side*.55,-1,.45)
    pole.addScaledVector(direction,-pole.dot(direction)).normalize()
    const along=(length*length+upper*upper-lower*lower)/(2*length)
    elbow.copy(direction).multiplyScalar(along).addScaledVector(pole,Math.sqrt(upper*upper-along*along))
    y.copy(elbow).normalize().negate()
    x.crossVectors(pole,direction)
    align(arm)
    y.copy(elbow).addScaledVector(direction,-length).normalize()
    if(side<0)x.set(0,-1,0).transformDirection(fromBar)
    else x.set(-cos(roll),sin(roll),0).transformDirection(fromBar)
    align(fore)
    fore.quaternion.premultiply(inverse.copy(arm.quaternion).invert())
    grip[0]=flex
  }
}

export function cafeBarista(group){
  const actor=person(uniform),cup=latte(),cloth=towel()
  actor.name='Sunset barista'
  actor.userData.setRange(0)
  actor.scale.setScalar(1)
  actor.position.set(.02,0,-6.37)
  actor.rotation.y=PI
  group.add(actor,cup,cloth)
  const hips=actor.getObjectByName('hips'),chest=actor.getObjectByName('chest')
  const head=actor.getObjectByName('head'),face=head.children.find(m=>m.isMesh)
  apron(chest)
  const contact=shadows(group,actor,cup,cloth)
  const fromBar=new T.Matrix4()
  const wipe=reach(actor,-1,fromBar),serve=reach(actor,1,fromBar)
  actor.updateMatrix()
  hips.updateMatrix()
  const base=actor.matrix.clone().multiply(hips.matrix)
  let last,progress=0,pending=false
  function advance(t,near){
    const dt=last===undefined?0:Math.max(0,t-last)
    pending ||= t!==last
    last=t
    // Reverse the same hand path if a customer steps away mid-gesture.
    progress=clamp(progress+(near?dt:-.83*dt),0,2.35)
    group.userData.baristaTime=progress
  }
  // The clock also drives audio. Only pay for IK, facial poses and the
  // dynamic contact patches once a camera can actually see the counter.
  function pose(){
    if(!pending)return false
    pending=false
    const t=last
    const look=smoothstep(progress,0,.41),stop=smoothstep(progress,0,.66)
    const nod=sin(PI*smoothstep(progress,.29,.9))
    const slide=smoothstep(progress,.54,1.38),release=smoothstep(progress,1.52,2.28)
    const stretch=slide*(1-release),work=1-stop
    const beat=2.9*t+.4*sin(t*1.5)
    const breath=.009*sin(t*2.36)
    chest.rotation.set(-.29-.059*work-.151*stretch+breath,
      -.076*work*sin(beat)+.063*stretch,.031*work*sin(beat)-.05*stretch)
    head.rotation.set(-chest.rotation.x-.41*(1-look)-.108*nod+.018*sin(t*1.32),
      -chest.rotation.y+work*(.191+.089*sin(beat))+.035*sin(1.62*t),.038*sin(1.1*t)-.04*look)
    expression(face,uniform,t)
    const weights=face.morphTargetInfluences
    weights[1]*=1-.83*look
    weights[2]=lerp(weights[2]*.37,.85+.12*sin(1.48*t),look)
    chest.updateMatrix()
    fromBar.multiplyMatrices(base,chest.matrix).invert()

    cloth.position.set(.262+.097*work*sin(beat),marble,-5.807+.029*work*cos(beat))
    cloth.rotation.y=.115*work*sin(beat+.58)
    cup.position.set(-.111+.045*slide,marble,-5.842+.174*slide)
    cup.rotation.y=.06*slide
    wipe(cloth.position.x,marble+.068,cloth.position.z-.008,.04)
    const grip=.82-.76*smoothstep(progress,1.38,1.69)
    serve(cup.position.x-.106-.089*release,marble+.051+.054*sin(PI*release)-.003*release,
      cup.position.z-.005-.242*release,grip,1.45*smoothstep(release,.1,.94))
    contact()
    return true
  }
  function update(t,near){
    advance(t,near)
    pose()
  }
  update(0,false)
  last=undefined
  return Object.assign(update,{advance,pose})
}
