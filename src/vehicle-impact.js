import {clamp,ground,wall} from './world.js'

// Cars use the same radius and axle line as traffic and street fixtures.
// The nearest pair of points on their two centre lines identifies the
// bumper or door that made contact, even when one driver was reversing.
const half=1.25,width=.98
function nearest(p,a,x,z){
  const s=Math.sin(a),c=Math.cos(a)
  const d=clamp((x-p.x)*s-(z-p.z)*c,-half,half)
  return {x:p.x+s*d,z:p.z-c*d}
}

function contactPoint(hit,p,a) {
  const s=Math.sin(a),c=Math.cos(a)
  const other=hit.other
  if(hit.kind==='tram'){
    const dx=p.x-other.p.x,dz=p.z-other.p.z
    const side=Math.abs(dx)-1.06-half*Math.abs(s)>Math.abs(dz)-3.35-half*Math.abs(c)
    hit.nx=side?Math.sign(dx):0
    hit.nz=side?0:Math.sign(dz)
  }
  let own,target
  if(hit.kind==='prop'){
    target=other
    own=nearest(p,a,target.x,target.z)
  }else if(hit.kind==='car'){
    let distance=Infinity
    function pair(from,to){
      const d=(from.x-to.x)**2+(from.z-to.z)**2
      if(d<distance){own=from;target=to;distance=d}
    }
    for(const end of [-half,half]){
      const x=p.x+s*end, z=p.z-c*end
      pair({x,z},nearest(other.p,other.a,x,z))
      const u=other.p.x+Math.sin(other.a)*end,v=other.p.z-Math.cos(other.a)*end
      pair(nearest(p,a,u,v),{x:u,z:v})
    }
  }
  if(own){
    const length=Math.hypot(own.x-target.x,own.z-target.z)
    if(length>.001){
      hit.nx=(own.x-target.x)/length
      hit.nz=(own.z-target.z)/length
    }else{
      hit.nx=-s
      hit.nz=c
    }
  }else{
    // A flat face can touch the entire flank. Keep a nearly parallel
    // scrape on the door instead of switching between two wheel arches.
    const d=half*clamp((hit.nz*c-hit.nx*s)*12,-1,1)
    own={x:p.x+s*d,z:p.z-c*d}
  }
  hit.x=own.x-hit.nx*width
  hit.z=own.z-hit.nz*width
  hit.y=ground(hit.x,hit.z)+.52
}

// Advance normally until blocked, then sweep the last part of the tick.
// A side scrape carries on down the wall. Only the component driving into
// the obstacle contributes to the rebound and metal deformation.
export function advanceVehicle(car,motion,dt,blocked) {
  const {p,a}=car
  const {speed,heading,course}=motion
  const vx=Math.sin(course)*speed,vz=-Math.cos(course)*speed
  const distance=speed*dt
  const next={x:p.x+Math.sin(course)*distance,z:p.z-Math.cos(course)*distance}
  function solid(point,angle,hit){
    return wall(point.x,point.z,2.2,angle,-Infinity,hit)||blocked(point,car,hit,angle)
  }
  const hit={}
  if(!solid(next,heading,hit)){
    car.a=heading
    p.x=next.x
    p.z=next.z
    return null
  }

  let from=0,to=1
  for(let i=0;i<7;i++){
    const f=(from+to)*.5
    next.x=p.x+vx*dt*f
    next.z=p.z+vz*dt*f
    if(solid(next,a+(heading-a)*f,hit))to=f
    else from=f
  }
  p.x+=vx*dt*from
  p.z+=vz*dt*from
  car.a=a+(heading-a)*from
  contactPoint(hit,p,car.a)
  const {nx,nz,kind,other}=hit
  const target=kind==='car'||kind==='tram'?other:null
  const u=vx-(target?.velocity||0)*Math.sin(target?.a||0)
  const v=vz+(target?.velocity||0)*Math.cos(target?.a||0)
  const closing=Math.max(0,-u*nx-v*nz)
  hit.closing=closing
  hit.scrape=u*nz-v*nx
  hit.force=clamp((closing+.16*Math.abs(hit.scrape)-1.35)/23,0,1)
  const along=vx*nz-vz*nx
  const sign=Math.sign(speed)
  if(Math.abs(along)>.64*Math.abs(speed)){
    // Friction acts during sliding contact only. Re-align towards the
    // tangent gradually and recheck any extra translation and steering.
    const remaining=dt*(1-from)
    const roll=along*Math.exp(-2.1*dt)
    next.x=p.x+remaining*nz*roll
    next.z=p.z-remaining*nx*roll
    const tangent=Math.atan2(nz*roll*sign,nx*roll*sign)
    const error=Math.atan2(Math.sin(tangent-car.a),Math.cos(tangent-car.a))
    const turn=car.a+clamp(error,-2.7*dt,2.7*dt)
    if(!solid(next,turn)){
      p.x=next.x
      p.z=next.z
      car.a=turn
    }else if(!solid(next,car.a)){
      p.x=next.x
      p.z=next.z
    }else{
      motion.speed=0
      return hit
    }
    motion.speed=sign*Math.abs(roll)
  }else{
    // Strong hits dissipate more energy. Prevent chatter while pressing
    // the accelerator from rest against an immovable object.
    motion.speed=closing<1?0:-sign*Math.min(5.2,closing*(.25-.12*hit.force))
  }
  return hit
}
