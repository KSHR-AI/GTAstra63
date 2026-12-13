import {exposure} from './acoustics.js'
import {clamp} from './world.js'

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

// Only the player's swept contact enters here. A long tangential scrape
// can trip the sensor with little normal impulse. Bumper chatter cannot.
export function curbIncidents(cars,crowd,tram,onIncident){
  const active=[], cooldown=new Map()
  let last=-Infinity, lastBell=-Infinity, stranded

  function start({other:car,x,z,closing,scrape},time,driver){
    const shock=closing+.3*Math.abs(scrape)
    if(!driver || driver===car || car.auto || !Number.isFinite(shock) || shock<4.5 ||
      time-last<1.4 || time<cooldown.get(car))return
    const intensity=clamp((shock-3)/15,0,1)
    last=time
    cooldown.set(car,time+40)
    const event={car,driver,time,intensity,hold:3+5*intensity,
      sound:.8*(4+Math.round(5*intensity)),life:16+14*intensity}
    active.push(event)
    // Capture actual witnesses once. No late reactions from people
    // walking up to the silent flashers or standing behind a building.
    for(const n of crowd){
      const d=distance(n.p,car.p)
      if(n.seated || d>12+9*intensity || !exposure(n.p,x,z))continue
      n.witness={event,delay:.1+.024*d,near:d<10}
    }
    onIncident?.({kind:'parked-impact',x,z,intensity,tick:Math.round(time*60),vehicleId:cars.indexOf(car)})
  }

  function clear(){
    for(const {car} of active)car.hazard=0
    for(const n of crowd)n.witness=undefined
    active.length=0
    cooldown.clear()
    stranded=undefined
    last=lastBell=-Infinity
    if(tram)tram.warningAt=undefined
  }

  function step(time,ride,moving){
    if(stranded!==ride || moving)stranded=undefined
    for(let i=active.length-1;i>=0;i--){
      const e=active[i],age=time-e.time
      if(age>=e.life || e.car===ride){
        e.cancelled=true
        e.car.hazard=0
        active.splice(i,1)
        continue
      }
      // The hazards continue on the displaced vehicle after the horn
      // cuts out. Use the simulation clock even outside drawing range.
      const phase=age<e.sound ? age%.8 : (age-e.sound)%1.2
      e.car.hazard=clamp(Math.min(phase,.42-phase)*17,0,1)
      if(ride===e.driver && !moving && distance(ride.p,e.car.p)<10){
        e.idleSince??=time
        if(age>=e.hold && time-e.idleSince>1)stranded=ride
      }else e.idleSince=undefined
    }
    return stranded
  }

  // Expand just the struck car's footprint into the adjacent lane.
  // Followers still brake for the vehicle in front, never for a timer.
  function room(x,z,dx,dz,time){
    let free=Infinity
    for(const e of active){
      if(time-e.time>=e.hold)continue
      const u=e.car.p.x-x,v=e.car.p.z-z
      const ahead=u*dx+v*dz
      if(ahead>3 && ahead<24 && Math.abs(u*dz-v*dx)<4.4)
        free=Math.min(free,ahead-9)
    }
    return free
  }

  // The cable line reports the specific vehicle limiting its travel.
  function warn(blocker,time){
    if(!blocker || time-lastBell<5)return
    for(const e of active){
      if(e.warned || time-e.time>e.hold || distance(e.car.p,tram.p)>18)continue
      if(blocker!==e.car && blocker!==e.driver)continue
      e.warned=true
      tram.warningAt=lastBell=time
      break
    }
  }
  return {start,step,clear,room,warn,active}
}

// A nearby walker recoils and then looks back. Keep people moving on
// crossings and defer to avoidance, door clearance and the sidewalk solver.
export function noticeImpact(n,time,variation){
  const {event,delay,near}=n.witness
  const t=time-event.time-delay-.27*variation
  const duration=1.5+variation+1.4*event.intensity
  if(t>duration || event.cancelled){
    n.witness=undefined
    return
  }
  if(t<0 || n.panic || n.stun || n.curbAt!==undefined || time<n.stepUntil)return
  const p=event.car.p
  const yaw=Math.atan2(n.p.x-p.x,n.p.z-p.z)
  const weight=clamp(Math.min(t*6,(duration-t)*3),0,1)
  return {yaw,weight,p,step:weight*(near ? 1.55 : .92),recoil:near ? weight*clamp(1.7-1.6*t,0,1) : 0}
}
