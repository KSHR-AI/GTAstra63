// Directed street lanes. Keep only a lane, distance and optional turn per
// vehicle. Decisions happen once per junction, never a city search per tick.
import {southStreets,southCrossings} from './south-ridge.js'
import {roads} from './navigation.js'
import {wall} from './world.js'
import {blocksTramCar} from './cable-line.js'
import {vehicleGap} from './traffic.js'

let lanes
const inset=11
export function streets(){
  if(lanes)return lanes
  lanes=[]
  const nodes=new Map()
  function node(x,z){
    const key=x+','+z
    if(!nodes.has(key))nodes.set(key,{x,z,exits:[]})
    return nodes.get(key)
  }
  function direction(from,to){
    const dx=Math.sign(to.x-from.x),dz=Math.sign(to.z-from.z)
    // Leave the negative-X track on Hyde free along its entire length.
    const offset=from.x===0&&dz===1&&from.z<240 ? .3 : 3.3
    const lane={id:lanes.length,from,to,dx,dz,a:Math.atan2(dx,-dz),
      x:from.x+dx*inset-dz*offset,z:from.z+dz*inset+dx*offset,
      length:Math.hypot(to.x-from.x,to.z-from.z)-2*inset}
    lanes.push(lane)
    from.exits.push(lane)
  }
  function street(points){
    let last
    for(const [x,z] of points){
      const next=node(x,z)
      if(last){
        direction(last,next)
        direction(next,last)
      }
      last=next
    }
  }
  const grid=roads.map((_,i)=>(i-4)*60)
  for(const v of grid){
    street([-282,...grid,282].map(x=>[x,v]))
    street([-285,...grid,...(southStreets.includes(v)?southCrossings.map(c=>c[0]):[282])].map(z=>[v,z]))
  }
  for(const [z] of southCrossings)street(southStreets.map(x=>[x,z]))
  return lanes
}

const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)

// At a turn, match both lane tangents, including the offset at the
// end of the cable line. A short hairpin fits inside dead-end streets.
function sample(out,lane,s,next,t){
  const x=lane.x+s*lane.dx,z=lane.z+s*lane.dz
  if(!next){
    out.x=x;out.z=z;out.a=lane.a
    return 1
  }
  const reach=next.to===lane.from ? 5 : 8
  const u=1-t
  const along=3*u*u*t*reach,back=3*u*t*t*reach,blend=t*t*(3-2*t)
  out.x=x+(next.x-x)*blend+along*lane.dx-back*next.dx
  out.z=z+(next.z-z)*blend+along*lane.dz-back*next.dz
  const a=3*u*(1-3*t)*reach,b=3*t*(3*t-2)*reach
  const dx=6*t*u*(next.x-x)+a*lane.dx+b*next.dx
  const dz=6*t*u*(next.z-z)+a*lane.dz+b*next.dz
  out.a=Math.atan2(dx,-dz)
  return Math.hypot(dx,dz)
}

export function place(unit){
  const {p,lane,s,next,t}=unit
  sample(p,lane,s,next,t)
  unit.a=p.a
}

// Rank by closest point on the outgoing block. Later arrivals anticipate
// different lengths of travel and avoid duplicating another unit's route.
function choose(unit,units,target,ride,speed){
  const {lane}=unit,exits=lane.to.exits
  const lead=ride?speed*unit.id*.85:0
  const x=target.x+(ride?Math.sin(ride.a)*lead:0)
  const z=target.z-(ride?Math.cos(ride.a)*lead:0)
  let best,score=Infinity
  for(const road of exits){
    if(road.to===lane.from&&exits.length>1)continue
    const dx=x-road.x,dz=z-road.z
    const along=Math.max(0,Math.min(road.length,dx*road.dx+dz*road.dz))
    const separation=Math.hypot(dx-along*road.dx,dz-along*road.dz)
    const reserved=units.some(other=>other!==unit&&(other.lane===road||other.next===road))
    const cost=separation+(reserved?28:0)+(lane.a===road.a?0:3)
    if(cost<score){best=road;score=cost}
  }
  return best
}

export function obstructed({cars,crowd,tram,units},p,unit){
  if(wall(p.x,p.z,2.2,p.a)||blocksTramCar(tram,p,p.a))return true
  for(const list of [cars,units]){
    for(const c of list){
      if(c!==unit&&Math.abs(c.p.x-p.x)<5&&Math.abs(c.p.z-p.z)<5&&vehicleGap(p,p.a,c)<2.05)return true
    }
  }
  for(const n of crowd){
    if(Math.abs(n.p.x-p.x)<3&&Math.abs(n.p.z-p.z)<3&&distance(p,n.p)<2.95)return true
  }
  return false
}

export function dispatch(world,target,id,outOfView){
  const {units}=world
  let best,score=Infinity
  const p={}
  for(const lane of streets()){
    if(Math.abs(lane.x-target.x)>155||Math.abs(lane.z-target.z)>155)continue
    for(const s of [0,lane.length*.5,lane.length]){
      sample(p,lane,s)
      const d=distance(p,target)
      if(d<42||d>120)continue
      const forward=(target.x-p.x)*lane.dx+(target.z-p.z)*lane.dz
      // Approach from another street when the first unit already covers this one.
      const covered=units.some(u=>lane.dx?u.lane.dx&&lane.from.z===u.lane.from.z:
        u.lane.dz&&lane.from.x===u.lane.from.x)
      const cost=Math.abs(d-54)+1.6*(d-forward)+(covered?45:0)
      if(cost>=score||!outOfView(p)||units.some(u=>distance(p,u.p)<26||u.lane===lane))continue
      if(obstructed(world,p))continue
      best={id,lane,s,t:0,velocity:11,stuck:0}
      score=cost
    }
  }
  return best
}

function room(c,unit,dx,dz,margin){
  const x=c.p.x-unit.p.x,z=c.p.z-unit.p.z
  const ahead=x*dx+z*dz
  if(ahead<=0||ahead>32||Math.abs(x*dz-z*dx)>margin)return Infinity
  return ahead
}

const probe={}
export function advance(world,unit,{p,ride,speed,busy,crossing},level){
  const {lane,next,velocity}=unit
  const dx=Math.sin(unit.a),dz=-Math.cos(unit.a)
  const remaining=lane.length-unit.s
  let limit=17+level*3
  if(next&&lane.a!==next.a)limit=next.to===lane.from?4:8
  else if(!next)limit=Math.min(limit,Math.sqrt(64+23*remaining))
  let gap=Infinity
  for(const list of [world.cars,world.units]){
    for(const c of list){
      if(c!==unit)gap=Math.min(gap,room(c,unit,dx,dz,2.1+1.25*Math.abs(Math.sin(c.a-unit.a)))-5.3)
    }
  }
  for(const n of world.crowd)gap=Math.min(gap,room(n,unit,dx,dz,2.6)-3.4)
  if(world.tram)gap=Math.min(gap,room(world.tram,unit,dx,dz,4.9)-6.5)
  gap=Math.min(gap,distance(p,unit.p)-(busy?9:7))
  if(!busy&&Math.abs(speed)<2.5&&distance(p,unit.p)<13)limit=0
  limit=Math.min(limit,Math.sqrt(Math.max(0,23*gap)))
  const grade=Math.sin(unit.obj?.rotation.x??0)
  const v=Math.max(velocity-.27,Math.min(limit,velocity+(8-9.81*grade)/60))
  let s=unit.s,t=unit.t
  if(next){
    t=Math.min(1,t+v/60/sample(probe,lane,s,next,t))
  }else s=Math.min(lane.length,s+v/60)
  sample(probe,lane,s,next,t)
  const d=distance(probe,p)
  if((d<(busy?6:3.2)&&d<distance(unit.p,p))||crossing&&distance(probe,crossing)<3||obstructed(world,probe,unit)){
    unit.velocity=0
    unit.stuck=Math.min(3300,unit.stuck+1)
    return
  }
  unit.velocity=v
  unit.stuck=v<.4?Math.min(3300,unit.stuck+1):0
  unit.s=s;unit.t=t
  if(t===1){
    unit.lane=next;unit.next=null
    unit.s=unit.t=0
  }else if(!next&&s===lane.length){
    unit.next=choose(unit,world.units,p,ride,speed)
  }
  place(unit)
}
