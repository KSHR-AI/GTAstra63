import { Vector3, Quaternion, MathUtils } from 'three'
import { ground, height, wall } from './world.js'

import { walkRadius, walkCarGap } from './on-foot.js'
import { blocksTram } from './cable-line.js'
import { track, axle } from './car-model.js'
const {clamp,smoothstep,lerp}=MathUtils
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

function doorway(car,side){
  const atDoor=beside(car,side,1.384,.79)
  const outside=beside(car,side,2.18,.94)
  const front=beside(car,side,2.18,-.32)
  // Only the landing must fit a standing walker. Keep the door sweep unchanged.
  if(wall(outside.x,outside.z,walkRadius)||wall(atDoor.x,atDoor.z,.34)||wall(front.x,front.z,.34))return null
  return {side,atDoor,outside,front}
}

function landing(points,car,cars,clearance,tram){
  if(!points)return null
  const clear=(pt,radius,gap)=>!blocksTram(tram,pt,radius) &&
    !cars.some(c=>c!==car && clearance(pt,c)<gap)
  const {atDoor,front,outside,side}=points
  if(!clear(atDoor,.34,1.24)||!clear(front,.34,1.24))return null
  // Along the tracks the open door can fit while the walker's shoulder
  // clips the coach. Keep the original sweep and take a shorter last step.
  if(blocksTram(tram,outside,walkRadius)){
    if(!clear(outside,.34,walkCarGap))return null
    const closer=beside(car,side,2.12,.94)
    return !wall(closer.x,closer.z,walkRadius)&&clear(closer,walkRadius,walkCarGap)?closer:null
  }
  return clear(outside,walkRadius,walkCarGap)?outside:null
}

export function passage(car,from,cars,clearance,tram){
  const right=(from.x-car.p.x)*Math.cos(car.a)+(from.z-car.p.z)*Math.sin(car.a)
  const preferred=right>0?1:-1
  for(const side of [preferred,-preferred]){
    const points=doorway(car,side)
    const outside=landing(points,car,cars,clearance,tram)
    if(outside)return {side,atDoor:points.atDoor,outside}
  }
  return null
}

// Preview the same two doors as passage. Only the static probes depend
// solely on pose. Traffic and the cable car can move while we stand still.
export function createDoorCheck(cars,clearance,tram,responders=[]){
  const position=new Vector3(),rotation=new Quaternion(),nearby=[]
  let target,left,right
  return car=>{
    if(car!==target||!position.equals(car.p)||!rotation.equals(car.obj.quaternion)){
      target=car
      position.copy(car.p)
      rotation.copy(car.obj.quaternion)
      left=doorway(car,-1)
      right=doorway(car,1)
    }
    // Furthest probe (2.38 m) + car half-spine (1.25) + walking gap (1.28).
    nearby.length=0
    for(const other of cars){
      if(other!==car && Math.abs(other.p.x-position.x)<5 && Math.abs(other.p.z-position.z)<5)nearby.push(other)
    }
    for(const other of responders)nearby.push(other)
    return !!(landing(left,car,nearby,clearance,tram)||landing(right,car,nearby,clearance,tram))
  }
}

const yAxis=new Vector3(0,1,0)
const localSeat=new Vector3()
const rotation=new Quaternion()
const up=new Quaternion()
export function sitInCar(player,car,t){
  const {seat,cabin}=car.obj.userData
  cabin.add(player)
  player.position.copy(seat(-1))
  player.position.y-=.48*player.scale.y
  player.quaternion.identity()
  player.userData.animate(t,0,false,false,0,1)
}

// A reversible approach, latch, swing, sit and close action. Route a player
// behind the bumper if they have to cross from the opposite side of the car.
export function beginTransfer(car,player,route,enter,from=player.position){
  const {side,atDoor,outside}=route
  const start=enter?from.clone():outside.clone()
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
  const approach=player.quaternion.clone()
  // Within a single step, turn directly toward the door. Following the
  // heading of a tiny segment first can spin the player twice in a few ticks.
  const shuffle=enter && segments.length<=1 && dist<1.45
  const facing=rotation.setFromAxisAngle(yAxis,-car.a+side*Math.PI/2)
  const turnTime=shuffle ? .19+.06*approach.angleTo(facing) : 0
  const walk=Math.max(dist/(enter?4.6:2.7),turnTime)
  const cabin=car.obj.userData.cabin
  const panel=cabin.getObjectByName(side<0?'Left door':'Right door')
  const contact={cabin,panel,ground,progress:0}
  return {car,side,enter,atDoor,landing:enter?null:start,walk,approach,segments,shuffle,dist,contact,elapsed:0,duration:walk+1.35}
}

export function stepTransfer(action,player,dt,time){
  const {car,side,enter,segments,walk,atDoor,duration}=action
  const {door,seat,cabin}=car.obj.userData
  action.elapsed=Math.min(duration,action.elapsed+dt)
  const progress=enter?action.elapsed:duration-action.elapsed
  const s=clamp((progress-walk)/1.35,0,1)
  const lift=smoothstep(s,.12,.38)
  // Start pulling the passenger door shut before sliding across the console.
  const close=smoothstep(s,.54,side>0?.872:.984)
  const sit=smoothstep(s,.35,.8)
  door(side,lift-close)
  if(progress<walk){
    const t=progress/walk
    // Ease through the last quarter of the approach.
    const u=t<.75?t/.875:1-(1-t)**2/.4375
    const facing=rotation.setFromAxisAngle(yAxis,-car.a+side*Math.PI/2)
    if(action.shuffle){
      player.position.lerpVectors(segments[0]?.a??atDoor,atDoor,u)
      player.quaternion.slerpQuaternions(action.approach,facing,smoothstep(t,0,1))
    }else{
      const meters=u*action.dist
      const line=segments.find(seg=>meters<=seg.start+seg.len)||segments.at(-1)
      player.position.lerpVectors(line.a,line.b,clamp((meters-line.start)/line.len,0,1))
      const heading=Math.atan2(line.a.x-line.b.x,line.a.z-line.b.z)+(enter?0:Math.PI)
      player.rotation.set(0,heading,0)
      if(enter)player.quaternion.slerp(action.approach,1-smoothstep(progress,0,.14))
      const turn=smoothstep(progress,Math.max(walk-.26,walk*.45),Math.max(walk-.035,walk*.89))
      // Keep the final exit heading as pure yaw. Even a zero-weight slerp
      // folds XYZ Euler angles past 90° and reverses the next step on foot.
      if(turn>0)player.quaternion.slerp(facing,turn)
    }
    player.position.y=ground(player.position.x,player.position.z)+.02
    action.contact.progress=-1
    action.contact.approach=smoothstep(progress,Math.max(.54*walk,walk-.14),walk)
    player.userData.animate(time,action.dist/walk*(1-smoothstep(t,.75,1)),false,false,0,0,0,side,action.contact)
  }else{
    const contact=action.contact
    contact.progress=s
    // The hinge, shoulders and feet share cabin coordinates during the pull.
    // Step behind the trailing edge before pivoting to face the windshield.
    const pull=smoothstep(s,.12,.244)
    const pivot=smoothstep(s,.235,.405)
    const slide=smoothstep(s,.37,.78)
    const cross=smoothstep(s,.764,.969)
    contact.cross=cross
    contact.close=close
    const outward=1.384+.335*pull-.461*pivot
    const rear=.79+.114*pull-.588*pivot+.11*smoothstep(s,.136,.216)*(1-smoothstep(s,.264,.365))
    localSeat.copy(seat(side))
    localSeat.x=lerp(side*outward,lerp(localSeat.x,seat(-1).x,cross),slide)
    localSeat.z=lerp(rear,localSeat.z,smoothstep(s,.36,.58))
    localSeat.y=lerp(.02,localSeat.y-.48*player.scale.y,sit)-.086*Math.sin(Math.PI*sit)
    cabin.localToWorld(localSeat)
    player.position.lerpVectors(atDoor,localSeat,smoothstep(s,0,.09))
    player.rotation.set(0,-car.a+side*Math.PI/2,0)
    const yaw=side*Math.PI/2*(1-pivot*.84-.16*smoothstep(s,.405,.61))
    rotation.setFromAxisAngle(yAxis,yaw)
    player.quaternion.slerp(cabin.getWorldQuaternion(up).multiply(rotation),smoothstep(s,0,.1))
    const reach=smoothstep(s,0,.115)*(1-smoothstep(s,.245,.419))
    player.userData.animate(time,0,false,false,0,sit,reach,side,contact)
  }
  if(action.elapsed===duration){
    door(side,0)
    if(enter)sitInCar(player,car,time)
    return true
  }
  return false
}
