import {ground,height,wall} from './world.js'

// The painted stop bars are 12.4 m from each intersection centre. Leave
// room for the nose of the car and keep parked cars behind the crossings.
const stopLine = 14.9
const street = v => Math.round(v/60)*60
export function parkedZ(z) {
  const centre = street(z)
  return Math.abs(z-centre) < 16 ? centre + (z < centre ? -16 : 16) : z
}

// Offset successive blocks, with a longer green wave down Hyde at spawn.
// Signal meshes use this same clock, independent of renderer frame rate.
const phaseTime = (time,x,z) => (time + 3 + x/10 + z/90 + 40) % 40
export function signalPhase(time,x,z) {
  const t = phaseTime(time,x,z)
  const axis = t < 20 ? 'north' : 'east'
  return t%20 < 16 ? axis : t%20 < 18.5 ? axis+'-yellow' : 'red'
}

// Capsule centreline distance. The vehicle extends another .98 m in all
// directions, allowing adjacent lanes to pass a stationary car.
function gap(x,z,c) {
  x -= c.p.x
  z -= c.p.z
  const s = Math.sin(c.a), k = Math.cos(c.a)
  return Math.hypot(x*k+z*s,Math.max(0,Math.abs(x*s-z*k)-1.25))
}

export function clearance(point,c) {
  return gap(point.x,point.z,c)
}

// One bucket per 16 m square, reusing storage and the query buffer. The
// city is under 64 cells wide. Callers finish a query before starting another.
function spatialIndex() {
  const cells = new Map(), result = []
  function add(actor) {
    const key = Math.floor(actor.p.x/16) + Math.floor(actor.p.z/16)*64
    if (!cells.has(key)) cells.set(key,[])
    cells.get(key).push(actor)
  }
  function clear() {
    for (const cell of cells.values()) cell.length = 0
  }
  function near(x,z,rx,rz=rx) {
    result.length = 0
    for (let j=Math.floor((z-rz)/16); j<=Math.floor((z+rz)/16); j++) {
      for (let i=Math.floor((x-rx)/16); i<=Math.floor((x+rx)/16); i++) {
        const cell = cells.get(i+j*64)
        if (cell) for (const actor of cell) result.push(actor)
      }
    }
    return result
  }
  return {add,clear,near}
}

const distance2 = (a,b) => (a.x-b.x)**2 + (a.z-b.z)**2
const axisName = horizontal => horizontal ? 'east' : 'north'

function approachingPerson(point,car,person) {
  const d = gap(person.x+car.p.x-point.x,person.z+car.p.z-point.z,car)
  return d<1.38 && d<clearance(person,car)
}

function stopForLight(time,car,dx,dz,speed) {
  const {x,z} = car.p
  const ix = street(x), iz = street(z)
  const room = (ix-x)*dx + (iz-z)*dz - stopLine
  if (room < -.2 || Math.abs(ix)>240 || Math.abs(iz)>240) return Infinity
  const light = signalPhase(time,ix,iz)
  if (light === axisName(dx)) return Infinity
  // A driver too close to stop on amber clears the junction.
  if (light === axisName(dx)+'-yellow' && room < speed*speed/12 && speed>.5) return Infinity
  return room
}

export function createTraffic({cars,crowd,pose,seed=63}) {
  const grid = spatialIndex()
  const next = {x:0,z:0}
  let carCount, walkerCount, lastRide, lastX, lastZ, vx=0, vz=0

  function index() {
    grid.clear()
    for (const c of cars) grid.add(c)
    for (const n of crowd) grid.add(n)
    carCount = cars.length
    walkerCount = crowd.length
  }
  function rebuild() {
    lastRide = null
    vx = vz = 0
    grid.clear()
    for (const c of cars) grid.add(c)
    // Stress spawns can extend beyond the city. Loaded cars may now
    // occupy a walker's starting point, so let them start at the curb.
    for (const n of crowd) {
      if (n.p.z>278) n.p.z -= 556
      if (grid.near(n.p.x,n.p.z,4).some(c=>clearance(n.p,c)<1.32)) {
        const axis = n.alongX ? 'x' : 'z'
        n.p[axis] = street(n.p[axis])-n.dir*8.7
      }
    }
    index()
  }
  rebuild()

  function blocked(point,vehicle) {
    if (carCount !== cars.length) index()
    const dx = Math.sin(vehicle.a)*1.25, dz = -Math.cos(vehicle.a)*1.25
    for (const other of grid.near(point.x,point.z,6)) {
      if (other===vehicle || Math.abs(point.x-other.p.x)>5 || Math.abs(point.z-other.p.z)>5) continue
      if (other.dir!==undefined) {
        if (vehicle.auto && approachingPerson(point,vehicle,other.p)) return true
        continue
      }
      // Permit backing out of a tight spot after steering at low speed.
      for (let side=-1; side<=1; side++) {
        const x = side*dx, z = side*dz
        const d = gap(point.x+x,point.z+z,other)
        if (d<1.96 && d<gap(vehicle.p.x+x,vehicle.p.z+z,other)) return true
      }
    }
    return false
  }

  function drive(c,dt,time,ride,person) {
    // Ambient cars run along cardinal streets. Resolve obstacles into
    // distances ahead of the bumper and across the lane.
    const dx = Math.round(Math.sin(c.a)), dz = -Math.round(Math.cos(c.a))
    const {x,z} = c.p
    let room = stopForLight(time,c,dx,dz,c.velocity ?? c.auto)
    if (person) {
      const px = person.x-x, pz = person.z-z
      const ahead = px*dx+pz*dz
      if (ahead>0 && Math.abs(px*dz-pz*dx)<1.6) room = Math.min(room,ahead-3.8)
    }
    for (const other of grid.near(x+dx*9,z+dz*9,dx ? 13 : 16,dz ? 13 : 16)) {
      if (other===c) continue
      const ox = other.p.x-x, oz = other.p.z-z
      const along = ox*dx+oz*dz, across = ox*dz-oz*dx
      if (along<=0 || along>22) continue
      if (other.dir!==undefined) {
        // Yield to pedestrians stepping into this lane, including people
        // still crossing on the previous green.
        const lateral = other.alongX ? dz : -dx
        const coming = across*lateral*other.dir < 0 && !other.stun
        if (Math.abs(across)<(coming ? 3.7 : 1.6)) room = Math.min(room,along-3.6)
        continue
      }
      const dot = Math.cos(other.a-c.a)
      const crossing = Math.sin(other.a-c.a)
      if (Math.abs(across)<1.96+1.25*Math.abs(crossing)) {
        // Leave a standing gap, half a second of reaction time, and braking room.
        const lead = Math.max(0,dot*(other.auto ? other.velocity ?? other.auto : 0))
        room = Math.min(room,along-5.65+lead*lead/8-.5*lead)
      } else if (other.auto && Math.abs(crossing)>.9 && across*crossing>0) {
        // When two cars are already inside the intersection at a light
        // change, let the one closer to their shared path clear it first.
        const d = Math.abs(across)
        if (d<10 && (d<along || d===along && dx)) room = Math.min(room,along-4.6)
      }
    }
    if (ride) {
      // A fast player may cover several grid cells in one braking interval.
      const across = (ride.p.x-x)*dz-(ride.p.z-z)*dx
      const lateral = vx*dz-vz*dx
      if (Math.abs(lateral)>2 && across*lateral<0) {
        const arrival = -across/lateral
        const conflict = (ride.p.x+vx*arrival-x)*dx + (ride.p.z+vz*arrival-z)*dz
        if (arrival<2.4 && conflict>0 && conflict<(c.velocity ?? c.auto)*arrival+7) room = Math.min(room,conflict-5)
      }
    }

    // v² = 2 a d, with a comfortable braking rate of 4 m/s². Spawn
    // drivers already slowing down if the stop line is just ahead.
    const limit = Math.sqrt(8*Math.max(0,room))
    const speed = c.velocity ?? Math.min(c.auto,limit)
    let velocity = Math.max(speed-8*dt,Math.min(speed+2.6*dt,c.auto,limit))
    next.x = x+dx*dt*velocity
    next.z = z+dz*dt*velocity
    const wrap = Math.abs(next.x)>285 || Math.abs(next.z)>285
    if (wrap) {
      next.x -= dx*570
      next.z -= dz*570
    }
    if (blocked(next,c) || person && approachingPerson(next,c,person)) velocity = 0
    if (velocity>0) {
      c.p.x = next.x
      c.p.z = next.z
      pose(c)
      if (wrap) index()
    }
    c.velocity = velocity
    c.obj.userData.drive(dt,velocity,0,(velocity-speed)/dt)
  }

  function walk(n,i,dt,time,ride,person,eye) {
    const {p,obj} = n
    n.panic = Math.max(0,(n.panic || 0)-dt)
    n.stun = Math.max(0,(n.stun || 0)-dt)
    // A driver leaving a cross street heads for its nearest sidewalk.
    n.alongX ??= Math.abs(p.x-street(p.x))>13.5
    const axis = n.alongX ? 'x' : 'z', side = n.alongX ? 'z' : 'x'
    if (Math.abs(p[axis])>278) n.dir = -Math.sign(p[axis])
    const ix = street(p.x), iz = street(p.z)
    const road = street(p[side])
    const toward = Math.sign(p[side]-road) || 1
    const home = road + toward*10.85 + n.dir*.45
    const variation = (Math.imul(i+1+(seed|0),2654435761)>>>0)/4294967296
    const pace = 1.32 + .36*variation
    let target = home, wait = false
    const crosswalk = (street(p[axis])-p[axis])*n.dir
    if (crosswalk>=8.4 && crosswalk<8.65 && Math.abs(ix)<=240 && Math.abs(iz)<=240) {
      // Start only if there's enough green and clearance time left to
      // reach the far curb. Once committed, finish even if the light changes.
      wait = signalPhase(time,ix,iz)!==axisName(n.alongX) ||
        phaseTime(time,ix,iz)%20 + 17/pace > 19
    }
    if (ride && vx*vx+vz*vz>16) {
      const t = ((p.x-ride.p.x)*vx+(p.z-ride.p.z)*vz)/(vx*vx+vz*vz)
      if (t>0 && t<1.2 && (ride.p.x+vx*t-p.x)**2+(ride.p.z+vz*t-p.z)**2<5) {
        n.panic = Math.max(n.panic,1.5)
        const path = ride.p[side]+(n.alongX ? vz : vx)*t
        n.evade = 1.85*(Math.sign(home-path) || toward)
      }
    }
    if (n.panic && n.evade) target = home+n.evade
    else n.evade = 0
    if (person && distance2(p,person)<6) {
      target = home + (person[side]>home ? -1.15 : 1.15)
      if (distance2(p,person)<.85 && (person[axis]-p[axis])*n.dir>0) wait = true
    }
    for (const other of grid.near(p.x,p.z,7)) {
      if (other===n) continue
      const ahead = (other.p[axis]-p[axis])*n.dir
      const offset = other.p[side]-p[side]
      if (other.dir!==undefined) {
        if (ahead>0 && ahead<.95 && Math.abs(offset)<.78) wait = true
      } else if (ahead>0 && ahead<5 && Math.abs(offset)<3) {
        if (other.auto || other===ride) {
          if (gap(p.x,p.z,other)<1.7) wait = true
        } else {
          target = home + (other.p[side]>home ? -1.6 : 1.6)
        }
      }
    }
    const speed = n.stun ? 0 : n.panic ? 4.9 : pace
    const sideways = Math.max(-speed*.86,Math.min(speed*.86,(target-p[side])*2.4))
    const forward = wait ? 0 : n.dir*Math.sqrt(Math.max(0,speed*speed-sideways*sideways))
    next[axis] = p[axis]+forward*dt
    next[side] = p[side]+sideways*dt
    // Slide along the side of a parked car until clear of its bumper.
    for (const c of grid.near(next.x,next.z,4)) {
      if (c.dir!==undefined) continue
      const d = clearance(next,c)
      if (d<1.32 && d<clearance(p,c)) {
        next[side] = p[side]
        if (clearance(next,c)<clearance(p,c)) next[axis] = p[axis]
      }
    }
    const moving = !wall(next.x,next.z,.36)
    const dx = moving ? next.x-p.x : 0, dz = moving ? next.z-p.z : 0
    p.x += dx
    p.z += dz
    p.y = ground(p.x,p.z)+.02
    obj.visible = distance2(p,eye)<84*84
    if (!obj.visible) return
    const length = Math.hypot(dx,dz)
    obj.rotation.x = Math.min(1.53,n.stun*4)
    let slope = 0
    if (length>1e-6) {
      obj.rotation.y = Math.atan2(-dx,-dz)
      slope = height(p.x+dx/length,p.z+dz/length)-height(p.x,p.z)
    }
    obj.userData.animate(time+variation*4,length/dt,false,false,slope)
  }

  function update({dt,time,ride,transfer,p,camera,replay}) {
    if (carCount!==cars.length || walkerCount!==crowd.length) index()
    const eye = replay ? camera.position : p
    const person = replay ? null : transfer?.atDoor ?? (ride ? null : p)
    vx = ride && ride===lastRide ? (ride.p.x-lastX)/dt : 0
    vz = ride && ride===lastRide ? (ride.p.z-lastZ)/dt : 0
    lastRide = ride
    if (ride) {
      lastX = ride.p.x
      lastZ = ride.p.z
    }
    for (const c of cars) {
      if (c===ride) continue
      if (c.auto) drive(c,dt,time,ride,person)
      else {
        c.velocity = 0
        if (distance2(c.p,eye)<900) c.obj.userData.drive(dt,0,0,0)
      }
    }
    for (let i=0; i<crowd.length; i++) walk(crowd[i],i,dt,time,ride,person,eye)
    index()
  }
  return {update,blocked,rebuild}
}
