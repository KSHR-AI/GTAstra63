import * as T from 'three'
import {installInversion} from './hyde-inversion.js'

const tau=2*Math.PI, {sin,cos}=Math
const ink=0x102236,jade=0x047874,mint=0x35ffed,ice=0xeafffe,gold=0xffbf55
const shell=0x412042,coral=0xff365c,peach=0xff9962

// Four shared batches. The lacquer, inlays, orbiting facets and streamers
// are all geometry, including the helix linking the palm to the bloom.
export function pulseArt(scene,player,camera){
  const arm=player.getObjectByName('arm1'), fore=player.getObjectByName('fore1')
  const group=new T.Group(), mat=new T.MeshBasicMaterial()
  group.name='Pulse • street bloom'
  scene.add(group)
  function batch(geometry,count,material=mat){
    const mesh=new T.InstancedMesh(geometry,material,count)
    mesh.frustumCulled=false
    mesh.count=0
    group.add(mesh)
    return mesh
  }
  const gem=batch(new T.OctahedronGeometry(1),160)
  const ring=batch(new T.TorusGeometry(1,.055,6,40),24)
  const pearl=batch(new T.IcosahedronGeometry(1,1),16)
  const halo=new T.CircleGeometry(1,32)
  const fade=new T.BufferAttribute(new Float32Array(halo.attributes.position.count*4).fill(1),4)
  for(let i=1;i<fade.count;i++)fade.setW(i,0)
  halo.setAttribute('color',fade)
  const glow=batch(halo,12,new T.MeshBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.47
  }))
  installInversion(scene,group)
  const basis=new T.Object3D(), part=new T.Object3D(), color=new T.Color()
  const matrix=new T.Matrix4(), hand=new T.Vector3(), axis=new T.Vector3()
  function place(mesh,tint,x,y,z,sx,sy=sx,sz=sx,angle=0,tilt=0){
    part.position.set(x,y,z)
    part.rotation.set(tilt,0,angle,'ZXY')
    part.scale.set(sx,sy,sz)
    part.updateMatrix()
    mesh.setMatrixAt(mesh.count,matrix.multiplyMatrices(basis.matrix,part.matrix))
    mesh.setColorAt(mesh.count++,color.setHex(tint))
  }
  function face(pos){
    basis.position.copy(pos)
    basis.quaternion.copy(camera.quaternion)
    basis.updateMatrix()
  }
  function pose(s,time,reduced){
    // Follow the animated shoulder, retaining the normal stride and jump.
    const pitch=Math.asin(camera.getWorldDirection(axis).y)
    const lift=reduced?0:.18*sin(s.effect*Math.PI)
    arm.rotation.set((player.userData.firstPerson?1.36:1.09)+pitch*.81+lift,0,player.userData.firstPerson?.13:.4)
    fore.rotation.set(.44+pitch*.18,0,-.1)
  }
  function blossom(s,t){
    face(hand)
    if(player.userData.firstPerson)basis.matrix.scale(axis.setScalar(.56))
    const ready=!s.cool, accent=ready?mint:s.shock?coral:gold
    const size=.155+.024*s.effect
    place(ring,ink,0,0,0,size,size,.48)
    place(ring,accent,0,0,.017,size)
    place(ring,gold,0,0,0,size*.76,size*.76,.11,-t,.76)
    for(let i=0;i<6;i++){
      const a=t+i*tau/6,x=cos(a),y=sin(a)
      place(gem,ink,x*size,y*size,0,.083,.045,.035,a)
      place(gem,jade,x*size,y*size,.018,.075,.036,.025,a)
      place(gem,i%2?accent:gold,x*size,y*size,.04,.053,.016,.012,a)
    }
    place(glow,accent,0,0,.1,.29)
    place(pearl,jade,0,0,.006,.082)
    place(pearl,accent,0,0,.034,.068)
    place(gem,ice,0,0,.089,.023,.051,.021,t)
    for(let i=0;i<s.cells;i++){
      const a=-t*1.6+tau*i/3
      place(gem,ice,.222*cos(a),.222*sin(a),.01,.033,.017,.025,a)
    }
  }
  function rival(s,t){
    face(s.target)
    const left=1-s.age/s.duration, hue=left<.28?gold:coral
    // A floating enamel lantern with folding fins, a slit of light and
    // three trailing tassels. The twelve outer petals count down the pass.
    for(let i=-1;i<=1;i++){
      for(let j=0;j<5;j++){
        const x=.19*i+.057*sin(3*t+j*.71+i)
        place(gem,j===4?gold:shell,x,-.29-j*.09-.06*cos(t*3+i),-.07,.043,.085,.038,x)
      }
    }
    place(pearl,ink,0,0,0,.48,.39,.33)
    place(ring,hue,0,0,.17,.44,.36,.5)
    for(let i=0;i<6;i++){
      const a=t*.42+i*tau/6,x=cos(a),y=sin(a)
      place(gem,shell,.49*x,.49*y,0,.24,.165,.13,a)
      place(gem,hue,.51*x,.51*y,.06,.195,.106,.104,a)
      place(gem,peach,.54*x,.54*y,.14,.096,.046,.032,a)
    }
    place(ring,gold,0,0,.31,.25)
    place(pearl,hue,0,0,.32,.2,.2,.095)
    place(glow,hue,0,0,.43,.83)
    place(gem,ice,0,0,.41,.085,.155,.066)
    for(let i=0;i<12;i++){
      const a=Math.PI/2-i*tau/12
      place(gem,i<left*12?gold:ink,.825*cos(a),.825*sin(a),0,.046,.16,.034,a)
    }
  }
  function burst(s,t,reduced){
    const age=1-s.effect,hue=s.shock?coral:s.hit?mint:gold
    basis.position.copy(hand)
    basis.lookAt(s.end)
    basis.updateMatrix()
    const reach=hand.distanceTo(s.end)
    if(age<.75){
      const width=.036*(1-age)
      place(gem,ice,0,0,reach/2,width,width,reach/2)
      for(let i=0;i<52;i++){
        const u=i/52,a=u*tau*2.5+t*6,r=(.07+.108*sin(Math.PI*u))*(1-age)
        place(gem,i%2?hue:ice,r*cos(a),r*sin(a),reach*u,width,width,reach*.024)
      }
      const z=reach*(s.shock?1-age:age)
      place(ring,hue,0,0,z,.18+age*.27)
      place(glow,hue,0,0,z,.55)
    }
    face(s.end)
    const radius=.24+Math.sqrt(age)*(reduced?.42:s.hit?1.21:.65)
    if(!reduced)place(glow,hue,0,0,.1,radius)
    place(ring,hue,0,0,.02,radius)
    place(ring,ice,0,0,0,radius*.72)
    for(let i=0;i<(reduced?6:20);i++){
      const a=i*2.4+t*.2,r=radius*(.56+i%5*.17)
      place(gem,[gold,hue,ice][i%3],cos(a)*r,sin(a)*r-age*age*.43,.23*cos(i),
        .31*s.effect,.062*s.effect,.052*s.effect,a)
    }
  }
  function paint(s,time,reduced){
    const t=reduced?0:time
    group.visible=true
    for(const mesh of group.children)mesh.count=0
    fore.localToWorld(hand.set(0,-.51,-.025))
    blossom(s,t)
    if(s.live)rival(s,t)
    if(s.effect)burst(s,t,reduced)
    for(const mesh of group.children){
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    }
  }
  return {paint,pose,hide(){group.visible=false}}
}
