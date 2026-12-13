import {Vector3} from 'three'
import {height} from './street-surface.js'

export const cableStops = [
  {name:'Wharf',z:-275},
  {name:'North Point',z:-198},
  {name:'Lombard Gardens',z:-102},
  {name:'Hyde Gardens',z:-18},
  {name:'Russian Hill',z:78},
  {name:'Filbert',z:153},
  {name:'Union',z:213}
]

const rail = -3, halfLength = 3.35, halfWidth = 1.06
export const onRails=p=>blocksTram({p:{x:rail,z:p.z}},p)
export const platformSide=p=>p.x<rail?-1:1
const cruise = 4.4, brake = 1.45, acceleration = 1.05
const last = cableStops.length-1
const at = name => cableStops.findIndex(s=>s.name===name)

// The body always faces downhill. Direction follows the street's Z axis,
// while signed velocity follows the model's forward (-Z) axis.
export function createCableLine() {
  return {
    p:new Vector3(rail,height(rail,32),32),a:0,velocity:-cruise,direction:1,
    current:'Hyde Gardens',next:'Russian Hill',riding:false,
    stopped:false,dwell:0,blockedTime:0
  }
}

function place(tram,z) {
  tram.p.set(rail,height(rail,z),z)
}

export function blocksTram(tram,p,radius=.4) {
  if (!tram) return false
  // A walking probe includes 7 cm of clearance beyond the shoulders.
  // Keep the starting point at x=-1.6 clear as the car draws alongside.
  const dx = Math.abs(p.x-tram.p.x)-halfWidth
  const dz = Math.abs(p.z-tram.p.z)-halfLength
  return dx<0 && dz<0 || Math.hypot(Math.max(0,dx),Math.max(0,dz))<radius-.07
}

// Project both ends of the vehicle capsule onto the street axes.
export function blocksTramCar(tram,point,heading) {
  if (!tram || Math.abs(point.z-tram.p.z)>5.6) return false
  return Math.abs(point.x-tram.p.x)<halfWidth+.98+1.25*Math.abs(Math.sin(heading)) &&
    Math.abs(point.z-tram.p.z)<halfLength+.98+1.25*Math.abs(Math.cos(heading))
}

function nearest(z,allowed=()=>true) {
  let index=-1, distance=Infinity
  for (const [i,s] of cableStops.entries()) {
    const d = Math.abs(z-s.z)
    if (d<distance && allowed(s.z)) {
      index = i
      distance = d
    }
  }
  return index
}

export function saveTram(tram) {
  if (tram?.riding) return {stop:cableStops[nearest(tram.p.z)].name,direction:tram.direction}
}

function open(tram,index,z=cableStops[index].z) {
  if (index===0) tram.direction = 1
  if (index===last) tram.direction = -1
  place(tram,z)
  tram.current = cableStops[index].name
  tram.next = cableStops[index+tram.direction].name
  tram.velocity = tram.blockedTime = 0
  tram.stopped = true
  tram.dwell = index===0 || index===last ? 8 : 5.5
}

// A restored service must never displace a parked car or appear on top of
// the player. Reload a passenger at a platform, even after a mid-leg save.
export function resetCableLine(tram,cars,crowd,person,state) {
  const p = tram.p
  tram.grip=null
  Object.assign(tram,createCableLine())
  p.copy(tram.p)
  tram.p = p
  const index = at(state?.stop)
  tram.riding = index>=0
  function clear(z) {
    const probe = {p:{x:rail,z}}
    return !(person && !tram.riding && blocksTram(probe,person)) &&
      !cars.some(c=>blocksTramCar(probe,c.p,c.a)) &&
      !crowd.some(n=>blocksTram(probe,n.p))
  }
  if (index<0 && clear(tram.p.z)) return
  const desired = index>=0 ? cableStops[index].z : tram.p.z
  const free = nearest(desired,clear)
  tram.direction = state?.direction===-1 ? -1 : 1
  if (free>=0) {
    open(tram,free)
    return
  }
  // If every platform is occupied, search both directions for a free
  // stretch between junctions. Preserve a saved passenger's direction.
  for (let d=1; d<cableStops[last].z-cableStops[0].z; d++) {
    for (const z of [desired+d,desired-d]) {
      if (z<=cableStops[0].z || z>=cableStops[last].z ||
          Math.abs(z-60*Math.round(z/60))<17 || !clear(z)) continue
      place(tram,z)
      tram.velocity = 0
      const next = cableStops.findIndex(s=>s.z>z)-(tram.direction===-1 ? 1 : 0)
      tram.next = cableStops[next].name
      tram.current = cableStops[next-tram.direction].name
      return
    }
  }
}

function reverse(tram) {
  const direction = -tram.direction
  let next = -1, distance = Infinity
  for (const [i,s] of cableStops.entries()) {
    const d = (s.z-tram.p.z)*direction
    if (d>.02 && d<distance) {
      distance = d
      next = i
    }
  }
  if (next>=0) {
    tram.direction = direction
    tram.next = cableStops[next].name
  }
  tram.blockedTime = 0
}

// The stop bar is 12.4 m short of an intersection. A car already too
// close to stop on amber commits to clearing the crossing.
function signalRoom(time,z,direction,speed,signal) {
  const street = Math.round(z/60)*60
  const gap = direction*(street-z)-16.2
  if (Math.abs(street)>240 || gap< -1e-6) return Infinity
  const phase = signal(time,0,street)
  if (phase==='north' || phase==='north-yellow' && gap<speed*speed/4 && speed>.25) return Infinity
  return Math.max(0,gap)
}

export function stepCableLine(tram,dt,time,nearby,person,ride,signal,landing) {
  if (tram.stopped) {
    tram.dwell = Math.max(0,tram.dwell-dt)
    tram.stopped = tram.dwell>0
    return
  }
  const {direction,p} = tram
  const index = at(tram.next)
  const station = (cableStops[index].z-p.z)*direction
  const speed = Math.abs(tram.velocity)
  const light = signalRoom(time,p.z,direction,speed,signal)
  let room = Math.min(station,light)
  let parked = false, blocker
  function yieldTo(point) {
    if (Math.abs(point.x-rail)>=halfWidth+.33) return
    const ahead = (point.z-p.z)*direction
    if (ahead>0) room = Math.min(room,ahead-halfLength-.85)
  }
  if (person && !tram.riding) yieldTo(person)
  if (landing) yieldTo(landing)
  for (const other of nearby) {
    const ahead = (other.p.z-p.z)*direction
    if (ahead<=0 || ahead>19) continue
    const across = other.p.x-rail
    if (other.dir!==undefined) {
      const crossing = other.alongX && other.dir*across<0 && !other.stun
      if (Math.abs(across)<(crossing ? 3.8 : 1.5) && ahead-halfLength-.95<=room) {
        room = ahead-halfLength-.95
        blocker = undefined
        parked = false
      }
    } else if (Math.abs(across)<halfWidth+1+1.25*Math.abs(Math.sin(other.a))) {
      const clearance = halfLength+1.75+1.25*Math.abs(Math.cos(other.a))
      if (ahead-clearance<room) {
        room = ahead-clearance
        blocker = other
        parked = !other.auto && other!==ride
      }
    }
  }
  room = Math.max(0,room)
  if (parked && room<.01 && speed===0) {
    tram.blockedTime += dt
    if (tram.blockedTime>=8) reverse(tram)
    return blocker
  }
  tram.blockedTime = 0
  // With a fixed step the car travels at the new velocity for one tick.
  // Include that half-tick correction to avoid a last-frame brake spike.
  const halfStep = .5*brake*dt
  const target = Math.min(cruise,Math.sqrt(2*brake*room+halfStep*halfStep)-halfStep)
  let velocity = room<1e-7 ? 0 : Math.min(room/dt,speed+acceleration*dt,Math.max(speed-3.1*dt,target))
  if(tram.grip)velocity=tram.grip.drive(dt,station,light,room,speed,velocity)
  place(tram,p.z+direction*velocity*dt)
  tram.velocity = velocity ? -direction*velocity : 0
  const gap=Math.abs(cableStops[index].z-p.z)
  if ((!velocity||gap<1e-6) && tram.grip?.land(gap,room===station)) open(tram,index,p.z)
  else if (gap<1e-6) open(tram,index)
  else if (velocity<speed || room<.1) return blocker
}
