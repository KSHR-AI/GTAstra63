import {BoxGeometry, CylinderGeometry, MathUtils, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Euler, Vector3} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {person} from './person.js'
import {jacketMaterial} from './character-surface.js'
import {installCrowdRenderer} from './crowd-renderer.js'
import {installInversion} from './hyde-inversion.js'
import {ground} from './world.js'
import {finished,riderPortrait} from './rider-portrait.js'

const {smoothstep,lerp}=MathUtils
const {sin,cos}=Math
const rotation=new Quaternion(),angles=new Euler()
function blend(joint,weight,x,y,z,order='XYZ'){
  joint.quaternion.slerp(rotation.setFromEuler(angles.set(x,y,z,order)),weight)
}

// The recorder rests across the left palm. The level wheels and red tally
// sit on the operator's side, just behind the foam windscreen.
function recorder(fore){
  const ink=0x24242a,alloy=0xafaa96
  const pieces=[]
  function box(color,x,y,z,w,h,d){
    pieces.push(finished(new BoxGeometry(w,h,d).translate(x,y,z),'hardware',color))
  }
  box(ink,.037,-.361,0,.04,.14,.061)
  box(alloy,.037,-.416,0,.042,.012,.064)
  box(0x386e68,.037,-.382,-.031,.031,.034,.003)
  for(let j=0;j<4;j++)box(0xb3e5b7,.037,-.392+j*.006,-.033,.023-j*.003,.002,.001)
  for(const s of [-1,1]){
    pieces.push(finished(new CylinderGeometry(.011,.011,.008,12).rotateZ(Math.PI/2)
      .translate(.037+s*.021,-.403,0),'hardware',alloy))
  }
  pieces.push(finished(new SphereGeometry(.042,14,10).scale(.9,1.19,1)
    .translate(.037,-.463,0),'cotton',0x39343a))
  const device=new Mesh(mergeGeometries(pieces),jacketMaterial())
  device.name='Field recorder'
  const lamp=new Mesh(new SphereGeometry(.004,8,5),new MeshStandardMaterial({emissive:0xff4222,emissiveIntensity:2}))
  lamp.position.set(.025,-.407,-.032)
  device.add(lamp)
  // Roll the long axis across the knuckles with the mic above the thumb.
  device.rotation.x=1.19
  device.position.set(.031,-.349,0).sub(new Vector3(.037,-.345,0).applyQuaternion(device.quaternion))
  fore.add(device)
}

export function makeActor(local,scene){
  const moth=local.id===3
  const body=person(local.id)
  const batch=installCrowdRenderer([],body)
  body.userData.ground=ground
  const joint=name=>body.getObjectByName(name)
  const head=joint('head'),chest=joint('chest')
  const face=head.children.find(m=>m.isMesh)
  const portrait=riderPortrait(head,chest,moth,local.cap)
  const arms=[-1,1].map(s=>{
    const fore=joint('fore'+s)
    return {s,arm:joint('arm'+s),fore,hand:fore.children.find(m=>m.isMesh),
      thigh:joint('thigh'+s),shin:joint('shin'+s),foot:joint('foot'+s)}
  })
  if(moth)recorder(arms[0].fore)
  installInversion(scene,body)
  function range(distance2){
    body.userData.setRange(distance2)
    portrait()
    batch()
  }

  // The shared transfer normally finishes by climbing across the tunnel
  // to the steering wheel. A paying passenger never leaves the right seat.
  const animate=body.userData.animate
  body.userData.animate=(time,speed,jump,aim,slope,sit,reach,side,contact)=>{
    const pose=contact?.cross ? {...contact,cross:0} : contact
    animate(time,speed,jump,aim,slope,sit,reach,side,pose)
    head.position.z=-.041
    for(const {s,hand} of arms){
      const fingers=hand.morphTargetInfluences
      if(fingers)fingers[0]=moth&&s<0?.58:.22
    }
  }

  // The eyes find the driver first. Filter on simulation time, including
  // the reverse transfer, so a new line never snaps the neck sideways.
  let last=-1,listen=0,eyes=0
  function lap(time,t,look,reduced){
    const dt=MathUtils.clamp(time-last,0,.1)
    if(time<last||time-last>.25)listen=eyes=0
    last=time
    const weight=smoothstep(t,.73,.995)
    const beat=reduced?0:sin(time*1.87+local.id)
    // The glance leads the turn of the shoulders. Return to the road
    // between lines, with a brief second look on longer trips.
    const glance=reduced?0:smoothstep(cos(time*.91+local.id),.82,.99)
    const target=Math.max(look,.54*glance)*smoothstep(t,.8,1)
    eyes=MathUtils.damp(eyes,target,22,dt)
    listen=MathUtils.damp(listen,eyes,8,dt)
    const lean=(moth?.015:-.033)+.011*beat
    blend(chest,weight,lean,.095*listen,-.023*listen)
    head.position.y+=.015*weight
    blend(head,weight,-lean-.04-.048*listen+.019*beat,
      .06+(moth?.97:1.04)*listen+.04*beat,(moth?.056:-.085)*listen)
    const expression=face.morphTargetInfluences
    if(expression){
      expression[1]=lerp(expression[1],-.82*(1-expression[0]),eyes*weight)
      expression[2]=lerp(expression[2],.22+.67*listen,weight)
    }
    for(const {s,arm,fore,thigh,shin,foot,hand} of arms){
      const inside=s===-1
      const knee=inside?1.78:1.83
      // Drop both heels into the footwell, with one knee a little higher.
      blend(thigh,weight,knee,-s*.085,0,'YZX')
      blend(shin,weight,.47-knee,0,0)
      blend(foot,weight,-.24,0,0)
      // Release the latch before resting the right hand. The left hand
      // carries the recorder through the opening instead of bracing on glass.
      const rest=inside?smoothstep(t,.34,.79):smoothstep(t,.8,.99)
      const carry=moth&&inside
      const tuck=carry?1-weight:0
      blend(arm,rest,(carry?.31:.24)-.21*tuck,-s*.18,s*.044)
      blend(fore,rest,(carry?1.48:1.38)+.36*tuck,carry?.03:s*1.22,-s*(inside?.43:.39),'XZY')
      if(hand.morphTargetInfluences&&!carry)hand.morphTargetInfluences[0]=.22-.17*rest
    }
  }
  // Ease out of the hail, then turn towards the curb after releasing
  // the door. These rotations never move the landing or change its time.
  const from=new Quaternion()
  let turned,heading
  function turnTo(yaw,time){
    if(turned===undefined||Math.abs(yaw-heading)>.18){
      heading=yaw
      from.copy(body.quaternion)
      turned=time
    }
    const w=smoothstep(time-turned,0,.42)
    body.rotation.set(0,yaw,0)
    body.quaternion.slerp(from,1-w)
  }
  function transfer(time,progress,enter,elapsed,reduced){
    if(enter&&elapsed<.58)waveArm(arms[1],time,reduced,1-smoothstep(elapsed,0,.58))
    if(progress>.34)lap(time,progress,enter?smoothstep(progress,.84,1):0,reduced)
    turned=undefined
  }
  return {body,head,arms,range,lap,turnTo,transfer}
}

function waveArm({arm,fore,hand},time,reduced,weight){
  const beat=reduced?0:sin(time*4)
  blend(arm,weight,.25,0,2.23+.09*beat)
  blend(fore,weight,.29,0,.76+.25*beat)
  if(hand.morphTargetInfluences)hand.morphTargetInfluences[0]*=1-weight
}

export function wave(actor,p,time,reduced){
  const {body,arms,head}=actor
  body.rotation.set(0,Math.atan2(body.position.x-p.x,body.position.z-p.z),0)
  body.userData.animate(time)
  waveArm(arms[1],time,reduced,1)
  head.rotation.x=.035+(reduced?0:.026*sin(time*4))
}
