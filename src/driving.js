import { Vector3, Quaternion, MathUtils } from 'three'
import { ground, height, wall } from './world.js'

import { track, axle } from './car-model.js'
const {clamp,smoothstep}=MathUtils
const contactPoints=[
  new Vector3(-track,0,-axle), new Vector3(track,0,-axle),
  new Vector3(-track,0,axle), new Vector3(track,0,axle)
]
const probe=new Vector3()
const heights=new Float64Array(4)

// Fit pitch and roll to the four actual contact patches. Project again after
// tilting the chassis, then assign the remaining cross-axle twist to the springs.
export function pose({obj,p,a}) {
  const cos=Math.cos(a),sin=Math.sin(a)
  for(let i=0;i<4;i++){
    const {x,z}=contactPoints[i]
    heights[i]=ground(p.x+x*cos-z*sin,p.z+x*sin+z*cos)
  }
  for(let pass=0;pass<2;pass++){
    const [fl,fr,rl,rr]=heights
    const pitch=Math.atan((fl+fr-rl-rr)/(4*axle))
    const roll=Math.atan((fr+rr-fl-rl)*Math.cos(pitch)/(4*track))
    obj.rotation.set(pitch,-a,roll,'YXZ')
    if(pass===0){
      for(let i=0;i<4;i++){
        probe.copy(contactPoints[i]).applyQuaternion(obj.quaternion)
        heights[i]=ground(p.x+probe.x,p.z+probe.z)
      }
    }
  }
  p.y=(heights[0]+heights[1]+heights[2]+heights[3])/4
  const up=probe.set(0,1,0).applyQuaternion(obj.quaternion).y
  for(let i=0;i<4;i++){
    const dy=probe.copy(contactPoints[i]).applyQuaternion(obj.quaternion).y
    heights[i]=(heights[i]-p.y-dy)*up
  }
  obj.userData.contact(...heights)
}

export function followGrade(p,yaw,driving){
  const span=driving?6:1.8
  const x=Math.sin(yaw)*span,z=-Math.cos(yaw)*span
  return Math.atan((height(p.x-x,p.z-z)-height(p.x+x,p.z+z))/(2*span))
}

function beside(car,side,distance,z){
  const point=new Vector3(side*distance,0,z).applyQuaternion(car.obj.quaternion).add(car.p)
  point.y=ground(point.x,point.z)+.02
  return point
}

export function passage(car,from,cars,clearance){
  const right=(from.x-car.p.x)*Math.cos(car.a)+(from.z-car.p.z)*Math.sin(car.a)
  const preferred=right>0?1:-1
  for(const side of [preferred,-preferred]){
    const atDoor=beside(car,side,1.384,.79)
    const outside=beside(car,side,2.18,.94)
    const swing=beside(car,side,2.18,-.32)
    const blocked=[atDoor,outside,swing].some(pt=>wall(pt.x,pt.z,.34) ||
      cars.some(c=>c!==car && clearance(pt,c)<1.24))
    if(!blocked)return {side,atDoor,outside}
  }
  return null
}

const yAxis=new Vector3(0,1,0)
const localSeat=new Vector3()
export function sitInCar(player,car,t){
  const {seat,cabin}=car.obj.userData
  cabin.add(player)
  player.position.copy(seat(-1))
  player.position.y-=.48
  player.quaternion.identity()
  player.userData.animate(t,0,false,false,0,1)
}

// A reversible approach, latch, swing, sit and close action. Route a player
// behind the bumper if they have to cross from the opposite side of the car.
export function beginTransfer(car,player,route,enter){
  const {side,atDoor,outside}=route
  const start=enter?player.position.clone():outside.clone()
  const points=[start]
  if(enter){
    const local=car.obj.worldToLocal(start.clone())
    if(side*local.x<1.22){
      const z=Math.sign(local.z||1)*3.04
      if(Math.abs(local.z)<2.85)points.push(beside(car,-side,1.65,z))
      points.push(beside(car,side,1.65,z))
    }
  }
  points.push(atDoor)
  const segments=[]
  let dist=0
  for(let i=1;i<points.length;i++){
    const len=points[i].distanceTo(points[i-1])
    if(len>1e-4)segments.push({a:points[i-1],b:points[i],start:dist,len})
    dist+=len
  }
  const walk=dist/(enter?4.6:2.7)
  const approach=player.quaternion.clone()
  return {car,side,enter,atDoor,walk,approach,segments,elapsed:0,duration:walk+1.35}
}

export function stepTransfer(action,player,dt,time){
  const {car,side,enter,segments,walk,atDoor,duration}=action
  const {door,seat,cabin}=car.obj.userData
  action.elapsed=Math.min(duration,action.elapsed+dt)
  const progress=enter?action.elapsed:duration-action.elapsed
  const s=clamp((progress-walk)/1.35,0,1)
  const lift=smoothstep(s,.12,.38)
  const close=smoothstep(s,.77,1)
  const sit=smoothstep(s,.35,.8)
  door(side,lift-close)
  if(progress<walk && segments.length){
    const meters=progress/walk*(segments.at(-1).start+segments.at(-1).len)
    const line=segments.find(seg=>meters<=seg.start+seg.len)||segments.at(-1)
    player.position.lerpVectors(line.a,line.b,clamp((meters-line.start)/line.len,0,1))
    player.position.y=ground(player.position.x,player.position.z)+.02
    const heading=Math.atan2(line.a.x-line.b.x,line.a.z-line.b.z)
    player.rotation.set(0,heading,0)
    if(enter)player.quaternion.slerp(action.approach,1-smoothstep(progress,0,.14))
    player.quaternion.slerp(new Quaternion().setFromAxisAngle(yAxis,-car.a+side*Math.PI/2),smoothstep(progress/walk,.55,1))
    player.userData.animate(time,enter?4.6:2.7,false,false)
  }else{
    localSeat.copy(seat(side))
    localSeat.x+=(seat(-1).x-localSeat.x)*smoothstep(s,.68,.93)
    localSeat.y-=.48
    cabin.localToWorld(localSeat)
    player.position.lerpVectors(atDoor,localSeat,sit)
    // Step back with the door and then duck beneath the roof edge.
    const away=Math.sin(Math.PI*lift)*.34 + lift*(1-sit)*.19
    player.position.x+=side*Math.cos(car.a)*away
    player.position.z+=side*Math.sin(car.a)*away
    player.position.y-=.115*Math.sin(Math.PI*sit)
    player.rotation.set(0,-car.a+side*Math.PI/2,0)
    player.quaternion.slerp(cabin.getWorldQuaternion(new Quaternion()),smoothstep(s,.38,.76))
    const reach=smoothstep(s,0,.12)*(1-smoothstep(s,.34,.6))
    player.userData.animate(time,0,false,false,0,sit,reach,side)
  }
  if(action.elapsed===duration){
    door(side,0)
    if(enter)sitInCar(player,car,time)
    return true
  }
  return false
}
