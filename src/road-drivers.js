import {BufferGeometry, Color, Float32BufferAttribute, MathUtils, Mesh, SphereGeometry, Vector3} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {person} from './person.js'
import {pedestrianCount} from './pedestrian.js'
import {installCrowdRenderer} from './crowd-renderer.js'

// Saved vehicles have stable roster indices. Shift the rotation each block
// so that the district's alternating parked and moving slots use every outfit.
export function roadDriverId(index){
  return 1+(index+Math.floor(index/pedestrianCount))%pedestrianCount
}

// A shoulder belt turns over the jacket and crosses the lap. Keep it in
// chest coordinates so it follows the lean into a turn without stretching.
function shoulderBelt(){
  const path=[
    [-.208,.482,.077],[-.195,.525,.023],[-.176,.53,-.067],
    [-.136,.485,-.136],[-.086,.415,-.18],[-.02,.344,-.187],
    [.047,.249,-.152],[.118,.151,-.141],[.176,.066,-.097],[.2,.018,-.044]
  ]
  const positions=[],colors=[],indices=[]
  const strap=new Color(0x26252a),edge=new Color(0x474449)
  // Outside and inside faces meet along two narrow woven edges.
  const section=[[-1,0],[-.87,-.004],[.87,-.004],[1,0],[.87,.005],[-.87,.005]]
  const n=section.length
  for(let i=0;i<path.length;i++){
    const [x,y,z]=path[i]
    const tilt=MathUtils.smoothstep(i,1,4)*.65
    for(let j=0;j<n;j++){
      const [u,d]=section[j]
      positions.push(x+.025*u*Math.cos(tilt),y+.025*u*Math.sin(tilt),z+d)
      const tone=j%3===0?edge:strap
      colors.push(tone.r,tone.g,tone.b)
      if(i){
        const a=i*n+j,b=i*n+(j+1)%n
        indices.push(a-n,b-n,b,a-n,b,a)
      }
    }
  }
  const belt=new BufferGeometry()
  belt.setAttribute('position',new Float32BufferAttribute(positions,3))
  belt.setAttribute('color',new Float32BufferAttribute(colors,3))
  belt.setIndex(indices)
  belt.computeVertexNormals()
  return belt
}

// The compact street heads are read from farther away. Put back the ears,
// lips and brows that stand out in profile through a driver's window.
function profile(head,id){
  const shade=new Color().fromBufferAttribute(head.geometry.attributes.color,0)
  const dark=new Color(0x302429)
  const pieces=[]
  function oval(color,x,y,z,w,h,d,angle=0){
    const piece=new SphereGeometry(.5,6,3)
    piece.scale(w,h,d).rotateY(angle).translate(x,y,z)
    piece.deleteAttribute('uv')
    const colors=new Float32Array(piece.attributes.position.count*3)
    for(let i=0;i<colors.length;i+=3)color.toArray(colors,i)
    piece.setAttribute('color',new Float32BufferAttribute(colors,3))
    pieces.push(piece)
  }
  oval(shade.clone().multiplyScalar(.54),0,.052,-.118,.063,.012,.011)
  for(const s of [-1,1]){
    oval(shade,s*.103,.111,.006,.043,.077,.048)
    oval(dark,s*.043,.152,-.106,.06,.011,.011,-s*.37)
    if(id===6)oval(dark,s*.044,.13,-.112,.098,.069,.023,-s*.23)
  }
  return mergeGeometries(pieces)
}

function newDriver(id,belt,faces){
  const obj=person(id)
  obj.name='Road driver'
  // Initialize the pedestrian's compact rig, including the seated steering
  // solver. The dashboard and doors hide the lower legs from every window.
  obj.userData.setRange(Infinity)
  for(const s of [-1,1])obj.getObjectByName('shin'+s).removeFromParent()
  const head=obj.getObjectByName('head')
  const face=head.children.find(o=>o.isMesh)
  faces[id]??=profile(face,id)
  head.add(new Mesh(faces[id],face.material))
  obj.getObjectByName('chest').add(new Mesh(belt,face.material))
  // No separate shadow pass inside the opaque roof.
  obj.traverseVisible(o=>{if(o.isMesh)o.castShadow=false})
  return {obj,head}
}

export function installRoadDrivers(scene,cars){
  const drivers=[],faces=[],belt=shoulderBelt()
  const batch=installCrowdRenderer(drivers)
  const pool=Array.from({length:pedestrianCount+1},()=>[])
  const used=new Uint32Array(pool.length)
  const eye=new Vector3(),position=new Vector3()

  function inView(car,camera){
    const {cabin}=car.userData
    if(!cabin?.visible)return false
    let node=car
    while(node && node!==scene){
      if(!node.visible)return false
      node=node.parent
    }
    if(node!==scene)return false
    // Three updates LOD visibility at render time, after this function.
    // Read the same hysteresis and zoom without changing the selected LOD.
    // Cabin parenting also keeps the correct frustum for the rear mirror.
    if(!car.autoUpdate)return cabin.parent.visible
    const distance=car.getWorldPosition(position).distanceTo(eye)/camera.zoom
    return car.getObjectForDistance(distance)===cabin.parent
  }

  function updateDrivers(camera,time){
    camera.getWorldPosition(eye)
    used.fill(0)
    const previousCount=drivers.length
    for(let i=0;i<cars.length;i++){
      const {obj:car,auto,velocity}=cars[i]
      if(!auto || !inView(car,camera))continue
      const id=roadDriverId(i),slot=used[id]++
      let driver=pool[id][slot]
      if(!driver){
        driver=newDriver(id,belt,faces)
        pool[id].push(driver)
        drivers.push(driver)
      }
      const {obj,head}=driver
      const {cabin,seat}=car.userData
      if(obj.parent!==cabin){
        cabin.add(obj)
        obj.position.copy(seat(-1))
        obj.position.y-=.48*obj.scale.y
      }
      obj.visible=true
      // Time and phase belong to the car, even when reusing another rig.
      const t=time+i*2.39996
      obj.userData.animate(t,0,false,false,0,1)
      const moving=MathUtils.smoothstep(velocity??auto,0,4)
      const glance=Math.sin(.71*t)*MathUtils.smoothstep(Math.cos(1.37*t),.45,1)
      head.rotation.y+=glance*(.51-.38*moving)
      head.rotation.x+=.023*Math.sin(1.61*t)+.059*glance*glance
    }
    // Recycle by outfit. No per-frame geometry uploads or driver nodes
    // attached to retired, parked or distant cars.
    for(let id=1;id<pool.length;id++){
      for(let j=used[id];j<pool[id].length;j++){
        const {obj}=pool[id][j]
        obj.visible=false
        obj.removeFromParent()
      }
    }
    batch()
    // Only the batched surface receives the roof shadow. This keeps the
    // original mesh flags compatible with compact crowd batching.
    for(let i=previousCount;i<drivers.length;i++){
      const skin=drivers[i].obj.getObjectByProperty('isSkinnedMesh',true)
      skin.name='Seated driver'
      skin.receiveShadow=true
    }
  }

  updateDrivers.dispose=()=>{
    for(const {obj} of drivers)obj.removeFromParent()
    batch.dispose()
    belt.dispose()
    for(const face of faces)face?.dispose()
    for(const slots of pool)slots.length=0
    drivers.length=faces.length=0
  }
  return updateDrivers
}
