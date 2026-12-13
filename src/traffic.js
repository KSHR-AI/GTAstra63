import {curbIncidents,noticeImpact} from './curb-incident.js'
import {ground,wall,clamp,freePosition} from './world.js'
import {walkCarGap,walkRadius} from './on-foot.js'
import {obstaclesNear} from './obstacles.js'
import {poseWalker} from './walker-pose.js'
import {displayAhead,routeCenter} from './strolls.js'
import {localTurn,turnPoint,crossingRoom} from './traffic-turns.js'
import {blocksTram,blocksTramCar,resetCableLine,stepCableLine} from './cable-line.js'
export {strolls} from './strolls.js'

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
function spineGap(x,z,s,k) {
  return Math.hypot(x*k+z*s,Math.max(0,Math.abs(x*s-z*k)-1.25))
}

function gap(x,z,c) {
  return spineGap(x-c.p.x,z-c.p.z,Math.sin(c.a),Math.cos(c.a))
}

// The nearest point may be a parked bumper beside the moving car's
// door. Test both pairs of ends, including the turn made this tick.
export function vehicleGap(p,a,other) {
  const x = p.x-other.p.x, z = p.z-other.p.z
  const s = Math.sin(a), k = Math.cos(a)
  const u = Math.sin(other.a), v = Math.cos(other.a)
  return Math.min(
    spineGap(x+1.25*s,z-1.25*k,u,v),spineGap(x-1.25*s,z+1.25*k,u,v),
    spineGap(x+1.25*u,z-1.25*v,s,k),spineGap(x-1.25*u,z+1.25*v,s,k))
}

export function clearance(point,c) {
  return gap(point.x,point.z,c)
}

// Reserve legal positions before finding alternatives. On return from a
// smaller roster an unseen car may now share a spot with the player or a
// shared car. The driver's seat takes precedence regardless of vehicle ID.
export function restorePositions({cars,player,ride,yaw}) {
  const vehicles = cars.map(p=>({p,a:p.a}))
  const driver = vehicles[ride]
  const placed = [], displaced = []
  function occupied(p,a) {
    if (!driver && clearance(player,{p,a})<walkCarGap) return true
    return placed.some(c=>distance2(p,c.p)<4.46**2 && vehicleGap(p,a,c)<1.96)
  }
  function reserve(car) {
    const {p,a} = car
    if (wall(p.x,p.z,2.2,a) || occupied(p,a)) displaced.push(car)
    else placed.push(car)
  }
  if (driver) reserve(driver)
  for (const c of vehicles) if (c!==driver) reserve(c)
  // Only relocated cars need to clear the next steps. Use the same 2.5 m
  // segment as a vehicle spine, starting at the walker and extending ahead.
  const path = {x:player.x+1.25*Math.sin(yaw),z:player.z-1.25*Math.cos(yaw)}
  for (const c of displaced) {
    c.p = freePosition(c.p,2.2,c.a,(x,z)=>occupied({x,z},c.a) ||
      !driver && vehicleGap(path,yaw,{p:{x,z},a:c.a})<walkCarGap)
    placed.push(c)
  }
  const start = driver?.p ?? freePosition(player,walkRadius,0,
    (x,z)=>placed.some(c=>gap(x,z,c)<walkCarGap))
  return {player:start,cars:vehicles.map(c=>c.p)}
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

// Signed yaw from the walker's forward axis. Limit the head turn so a
// vehicle passing close by doesn't make the pedestrian look backwards.
function lookToward(n,ahead,offset) {
  return clamp(Math.atan2((n.alongX ? -1 : 1)*n.dir*offset,ahead),-.96,.96)
}

function approachingPerson(point,car,person) {
  const d = gap(person.x+car.p.x-point.x,person.z+car.p.z-point.z,car)
  const a = car.trafficAngle ?? car.a
  return d<1.38 && d<spineGap(person.x-car.p.x,person.z-car.p.z,Math.sin(a),Math.cos(a))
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

// Distances across a street are positive toward the driver's right curb.
// Stay within the driver's half of the road. A car parked squarely across
// the lane casts a wider shadow than one parked parallel to it.
function passingLine(c,nearby,ride,person,dx,dz,heading) {
  const side = dx ? 'z' : 'x', right = dx || -dz
  const centre = street(c.p[side]), lane = dx ? 3.2 : 3.4
  const position = (c.p[side]-centre)*right
  let obstacle, distance = 18, offset, margin
  for (const other of nearby) {
    if (other.dir!==undefined || other.auto || other===ride) continue
    const d = (other.p.x-c.p.x)*dx+(other.p.z-c.p.z)*dz
    if (d< -5 || d>distance) continue
    const across = (other.p[side]-centre)*right
    const width = 1.25*Math.abs(Math.sin(other.a-heading))
    if (Math.abs(across-lane)>=2+width) continue
    obstacle = other
    distance = d
    offset = across
    margin = 2.2+width
  }
  let target = lane
  if (obstacle) {
    target = null
    // Prefer the curb unless already passing on the inside. Reconstructing
    // this choice from position and heading lets saved turns resume.
    const first = position<lane-.1 || c.a<heading-.05 ? -1 : 1
    for (const direction of [first,-first]) {
      const line = offset + direction*margin
      if (line<1-1e-6 || line>6.85) continue
      if (distance<7 && Math.abs(position-lane)>.3 && (line-lane)*(position-lane)<0) continue
      if (distance<7 && (line-position)*direction>.6 && Math.abs(position-lane)<.1) continue
      const x = obstacle.p.x-dz*(line-offset), z = obstacle.p.z+dx*(line-offset)
      if (person && Math.abs(person[side]-centre-right*line)<1.7 &&
          Math.abs((person.x-x)*dx+(person.z-z)*dz)<8) continue
      const occupied = nearby.some(other=>{
        if (other===obstacle || other===c) return false
        const along = (other.p.x-x)*dx+(other.p.z-z)*dz
        if (Math.abs(along)>8 || along+distance<0 && other.auto) return false
        const width = other.dir!==undefined ? 1.7 : 2.15+1.25*Math.abs(Math.sin(other.a-heading))
        return Math.abs((other.p[side]-centre)*right-line)<width
      })
      if (!occupied) {
        target = line
        break
      }
    }
  }
  const look = obstacle ? clamp(distance-6,1.8,10) : 4
  const angle = clamp(Math.atan2((target ?? position)-position,look),-.48,.48)
  return {obstacle,distance,angle,canPass:target!==null}
}

function clearStep(n,next,nearby,person,tram) {
  if (wall(next.x,next.z,.36)) return false
  if (tram && blocksTram(tram,next,.4)) return false
  if (person && distance2(next,person)<.65 && distance2(next,person)<distance2(n.p,person)) return false
  for (const other of nearby) {
    if (other===n) continue
    if (other.dir!==undefined) {
      const d = distance2(next,other.p)
      if (d<.48 && d<distance2(n.p,other.p)) return false
    } else if (Math.abs(next.x-other.p.x)<3 && Math.abs(next.z-other.p.z)<3) {
      const d = clearance(next,other)
      if (d<1.32 && d<clearance(n.p,other)) return false
    }
  }
  return true
}

// Pick the nearer clear side of the obstruction a few strides ahead,
// keeping the detour on the sidewalk. Benches have a longer footprint.
function detour(n,axis,side,target,low,high) {
  const {p,dir} = n
  for (const prop of obstaclesNear(p.x,p.z,4)) {
    const along = (prop[axis]-p[axis])*dir
    const width = prop.radius+.57+(n.alongX ? prop.halfZ : 0)
    const end = prop.radius+.57+(n.alongX ? 0 : prop.halfZ)
    if (along< -end || along>end+2.7 || Math.abs(target-prop[side])>=width) continue
    const left = prop[side]-width, right = prop[side]+width
    if (left<low || right<=high && p[side]>prop[side]) target = right
    else target = left
  }
  return clamp(target,low,high)
}

export function createTraffic({cars,crowd,pose,seed=63,tram,onIncident,responders=[]}) {
  const incidents=curbIncidents(cars,crowd,tram,onIncident)
  let stranded
  const grid = spatialIndex()
  const rolling = new Map()
  const next = {x:0,z:0}
  let carCount, walkerCount, lastRide, lastX, lastZ, vx=0, vz=0

  function index() {
    grid.clear()
    for (const c of cars) {
      c.trafficAngle = c.a
      grid.add(c)
    }
    for (const c of responders) grid.add(c)
    for (const n of crowd) grid.add(n)
    carCount = cars.length
    walkerCount = crowd.length
  }
  function rebuild({ride,p,tramState}={}) {
    incidents.clear()
    lastRide = null
    rolling.clear()
    vx = vz = 0
    // Only migrate powered traffic from the old southbound Hyde lane.
    // A player may have taken or parked that car since the original spawn.
    if (tram) for (const c of cars) {
      if (!c.auto || c===ride || Math.cos(c.a)>-.7 || Math.abs(c.p.x+3)>3.95) continue
      for (const x of [56.6,-63.4,116.6,-123.4,176.6,-183.4,236.6,-243.4]) {
        const spot = {x,z:c.p.z}
        if (cars.some(other=>other!==c && distance2(other.p,spot)<36) ||
            crowd.some(n=>distance2(n.p,spot)<9) || p && distance2(p,spot)<9) continue
        c.p.x = x
        c.a = Math.PI
        pose(c)
        break
      }
    }
    grid.clear()
    for (const c of cars) grid.add(c)
    // Stress spawns can extend beyond the city. Loaded cars may now
    // occupy a walker's starting point, so let them start at the curb.
    for (const n of crowd) {
      n.facing = n.curbAt = n.pauseAt = n.resumeAt = n.turnUntil = undefined
      n.walkSpeed = n.clearAfter = n.stepUntil = n.stepAside = undefined
      n.evade = n.look = 0
      n.obj.userData.ground = ground
      if (!n.route && n.p.z>278) n.p.z -= 556
      if (!n.route && grid.near(n.p.x,n.p.z,4).some(c=>clearance(n.p,c)<1.32)) {
        const axis = n.alongX ? 'x' : 'z'
        n.p[axis] = street(n.p[axis])-n.dir*8.7
      }
      const start = freePosition(n.p,.36,0,(x,z)=>grid.near(x,z,4).some(c=>gap(x,z,c)<1.32))
      n.p.x = start.x
      n.p.z = start.z
    }
    index()
    if (tram) resetCableLine(tram,cars,crowd,ride ? null : p,tramState)
  }
  rebuild()

  function blocked(point,vehicle,hit,heading=vehicle.a) {
    if (carCount !== cars.length) index()
    const previousAngle = vehicle.trafficAngle ?? vehicle.a
    if (tram && blocksTramCar(tram,point,heading) &&
        (!blocksTramCar(tram,vehicle.p,previousAngle) || distance2(point,tram.p)<distance2(vehicle.p,tram.p))) {
      if(hit){hit.kind='tram';hit.other=tram}
      return true
    }
    for (const other of grid.near(point.x,point.z,6)) {
      if (other===vehicle || Math.abs(point.x-other.p.x)>5 || Math.abs(point.z-other.p.z)>5) continue
      if (other.dir!==undefined) {
        if (vehicle.auto && approachingPerson(point,vehicle,other.p)) return true
        if (rolling.has(vehicle) && spineGap(other.p.x-point.x,other.p.z-point.z,Math.sin(heading),Math.cos(heading))<1.5) return true
        continue
      }
      if (distance2(point,other.p)>4.46**2) continue
      // A car already touching another must still be able to back out.
      const d = vehicleGap(point,heading,other)
      if (d<1.96 && d<vehicleGap(vehicle.p,previousAngle,other)) {
        if(hit){hit.kind='car';hit.other=other}
        return true
      }
    }
    return false
  }

  // A hard contact can slide a parked car a short distance on locked
  // tires. Resolve the contact off centre so a corner hit can also pivot
  // the car. Occupied traffic keeps its lane and brakes for the impact.
  function deflect(hit,time,driver) {
    const {other:c,x,z,nx,nz,closing}=hit
    if (c.auto) {
      c.velocity = Math.max(0,(c.velocity??c.auto)-closing)
      return
    }
    incidents.start(hit,time,driver)
    if (closing<3)return
    const mass = [1,1.16,1.32][c.variant]??1
    const speed = Math.min(6.5,(closing-3)*.32/mass)
    const torque = (z-c.p.z)*nx-(x-c.p.x)*nz
    rolling.set(c,{speed,dx:-nx,dz:-nz,turn:clamp(torque*.13,-.22,.22)})
  }

  function blocksLanding(landing,angle) {
    return landing && spineGap(landing.x-next.x,landing.z-next.z,Math.sin(angle),Math.cos(angle))<walkCarGap
  }

  function settle(c,dt,person,landing) {
    const motion = rolling.get(c)
    const {dx,dz,speed,turn} = motion
    const after = Math.max(0,speed-8.8*dt)
    const distance = .5*(speed+after)*dt
    const angle = c.a+distance*turn
    next.x = c.p.x+dx*distance
    next.z = c.p.z+dz*distance
    if (wall(next.x,next.z,2.2,angle)||blocked(next,c,undefined,angle)||
        blocksLanding(landing,angle) ||
        (person&&spineGap(person.x-next.x,person.z-next.z,Math.sin(angle),Math.cos(angle))<1.5)) {
      rolling.delete(c)
      return
    }
    c.p.x = next.x
    c.p.z = next.z
    c.a = angle
    pose(c)
    if (after) motion.speed = after
    else rolling.delete(c)
  }

  function pedestrianRoom(point,x,z,dx,dz) {
    const px = point.x-x, pz = point.z-z
    const ahead = px*dx+pz*dz
    return ahead>0 && Math.abs(px*dz-pz*dx)<1.6 ? ahead-3.8 : Infinity
  }

  function straight(c,time,ride,person,landing) {
    // Ambient cars run along cardinal streets. Resolve obstacles into
    // distances ahead of the bumper and across the lane.
    const heading = Math.round(c.a/(Math.PI/2))*(Math.PI/2)
    const dx = Math.round(Math.sin(heading)), dz = -Math.round(Math.cos(heading))
    const {x,z} = c.p
    const nearby = grid.near(x+dx*7,z+dz*7,16)
    // Once the immediate danger passes, edge around a stopped player
    // using the ordinary parked-car path and clearance checks.
    const lane = passingLine(c,nearby,stranded ? null : ride,person,dx,dz,heading)
    let room = stopForLight(time,c,dx,dz,c.velocity ?? c.auto)
    if (incidents.active.length) room = Math.min(room,incidents.room(x,z,dx,dz,time))
    if (!lane.canPass) room = Math.min(room,lane.distance-11)
    if (tram && dx) {
      // Cross traffic clears the track if already committed. Otherwise
      // yield to a streetcar still inside a junction at a light change.
      const crossing = (tram.p.x-x)*dx
      const ahead = (z-tram.p.z)*tram.direction
      if (crossing>3.4 && crossing<20 &&
          (Math.abs(ahead)<4.8 || ahead>0 && ahead<12 && Math.abs(tram.velocity)>.1)) {
        room = Math.min(room,crossing-4.6)
      }
    }
    if (person) room = Math.min(room,pedestrianRoom(person,x,z,dx,dz))
    if (landing) room = Math.min(room,pedestrianRoom(landing,x,z,dx,dz))
    for (const other of nearby) {
      if (other===c || other===lane.obstacle) continue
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
      const dot = Math.cos(other.a-heading)
      const crossing = Math.sin(other.a-heading)
      if (Math.abs(across)<1.96+1.25*Math.abs(crossing)) {
        // Leave a standing gap, half a second of reaction time, and braking room.
        const lead = Math.max(0,dot*(other.auto ? other.velocity ?? other.auto : 0))
        const space = other===ride && Math.hypot(vx,vz)<.5 ? 11 : 5.65
        room = Math.min(room,along-space+lead*lead/8-.5*lead)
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
    const maneuver = lane.obstacle || Math.abs(c.a-heading)>.08
    const limit = Math.min(maneuver ? 5.2 : c.auto,Math.sqrt(8*Math.max(0,room)))
    return {limit,target:heading+lane.angle,passing:!!lane.obstacle}
  }

  function cornerRoom(c,{path,s},person,ride) {
    const nearby = grid.near(path.cx,path.cz,14)
    let room = Infinity
    for (const n of nearby) {
      if (n.dir!==undefined) room = Math.min(room,crossingRoom(path,n)-s)
    }
    // Check through the far crosswalk before committing and while moving.
    // Give walkers already on the crossing more room than a parked bumper.
    for (const probe of path.probes) {
      if (probe.s<=s) continue
      if (probe.s-s-1.7>=room) break
      if (person && clearance(person,probe)<1.85) room = probe.s-s-1.7
      for (const other of nearby) {
        if (other===c || distance2(other.p,probe.p)>25) continue
        if (other.dir!==undefined) {
          if (clearance(other.p,probe)<2) room = probe.s-s-1.7
        } else if (vehicleGap(probe.p,probe.a,other)<2.3) {
          // A parked vehicle won't clear the exit. Continue straight if
          // we're still on the approach and take the next lap instead.
          if (s<=0 && !other.auto && other!==ride) return null
          room = probe.s-s-1.7
        }
      }
    }
    // Wait behind the bar if the exit is occupied. Once over the line,
    // keep the original right of way until we have cleared the turn.
    const bar = path.inset-s-stopLine
    return bar>=-.2 && room<Infinity ? Math.min(room,bar) : room
  }

  function drive(c,id,dt,time,ride,person,landing) {
    const {x,z} = c.p
    let corner = localTurn(id,c)
    const lane = corner?.s>0 ? null : straight(c,time,ride,person,landing)
    if (lane?.passing) corner = null
    let limit = lane?.limit ?? c.auto
    if (corner) {
      const room = cornerRoom(c,corner,person,ride)
      if (room===null) corner = null
      else limit = Math.min(limit,Math.sqrt(4.2**2+8*Math.max(0,-corner.s)),Math.sqrt(8*Math.max(0,room)))
    }
    c.signalling = !!corner
    const speed = c.velocity ?? Math.min(c.auto,limit)
    let velocity = Math.max(speed-8*dt,Math.min(speed+2.6*dt,c.auto,limit))
    const yaw = c.a, maxTurn = .2*velocity*dt
    if (corner && corner.s+dt*velocity>0) {
      c.a = turnPoint(next,corner.path,corner.s+dt*velocity,corner.entry)
    } else {
      c.a += clamp(lane.target-yaw,-maxTurn,maxTurn)
      next.x = x+Math.sin(c.a)*dt*velocity
      next.z = z-Math.cos(c.a)*dt*velocity
    }
    const turn = c.a-yaw
    const wrap = !c.ridge && (Math.abs(next.x)>285 || Math.abs(next.z)>285)
    if (wrap) {
      next.x -= Math.round(Math.sin(c.a))*570
      next.z += Math.round(Math.cos(c.a))*570
    }
    if (c.ridge && wall(next.x,next.z,2.2,c.a) || blocked(next,c) ||
        person && approachingPerson(next,c,person) ||
        blocksLanding(landing,c.a)) velocity = 0
    if (velocity>0) {
      c.p.x = next.x
      c.p.z = next.z
      pose(c)
      if (wrap) index()
    } else c.a = yaw
    c.velocity = velocity
    c.obj.userData.drive(dt,velocity,velocity ? turn/maxTurn : 0,(velocity-speed)/dt)
  }

  function walk(n,i,dt,time,ride,person,eye,transfer) {
    // The exit animation already advanced the driver on the release tick.
    if(n.seated || n.departedAt===time)return
    const {p,route} = n
    const rideSpeed2 = vx*vx+vz*vz
    n.panic = Math.max(0,(n.panic || 0)-dt)
    n.stun = Math.max(0,(n.stun || 0)-dt)
    // Keep moving away from the open door even if the nearest sidewalk
    // is across the car. Resume normal navigation past the centre line.
    n.alongX ??= Math.abs(p.x-street(p.x))>13.5
    const axis = n.alongX ? 'x' : 'z', side = n.alongX ? 'z' : 'x'
    let remaining = n.dir>0 ? (route?.high ?? 278)-p[axis] : p[axis]-(route?.low ?? -278)
    if (remaining<=.02) {
      n.dir = -n.dir
      n.turnUntil = time+1.1
      remaining = Infinity
    }
    const ix = street(p.x), iz = street(p.z)
    const road = street(p[side])
    const nearest = Math.sign(p[side]-road)
    if(n.exitSide && (!n.panic || n.exitSide===nearest))n.exitSide=0
    const toward = n.exitSide || nearest || 1
    const home = route ? routeCenter(route,p[axis]) : road + toward*10.85 + n.dir*.45
    const variation = (Math.imul(i+1+(seed|0),2654435761)>>>0)/4294967296
    const shopping = route?.kind==='shops'
    const pace = (route ? 1.04 : 1.32) + .36*variation - (shopping && n.dir>0 ? .1 : 0)
    let target = home, wait = false, oncoming = false, glance = 0
    let limit = Infinity, focus = Infinity
    const crosswalk = route ? Infinity : (street(p[axis])-p[axis])*n.dir
    // Start looking before reaching the curb, alternating sides while
    // waiting. No extra delays are imposed on a crossing already in use.
    if (crosswalk>=8.4 && crosswalk<11.4 && Math.abs(ix)<=240 && Math.abs(iz)<=240) {
      n.curbAt ??= time
      const scan = (time-n.curbAt)%(4.2+2.6*variation)
      if (scan<1.5) glance = .93*Math.sin(scan*Math.PI*2/1.5)
    } else n.curbAt = n.clearAfter = undefined
    const atCurb = n.curbAt!==undefined && crosswalk<8.65
    if (n.curbAt!==undefined) {
      // Start only if there's enough green and clearance time left to
      // reach the far curb. Once committed, finish even if the light changes.
      const red = signalPhase(time,ix,iz)!==axisName(n.alongX) || phaseTime(time,ix,iz)%20 + 17/pace > 19
      if (red) limit = Math.sqrt(4*Math.max(0,crosswalk-8.61))
      wait = atCurb && (red || time-n.curbAt<1.3)
    }
    if (atCurb) {
      const lateral = n.alongX ? vz : vx
      if (ride && Math.abs(lateral)>.1) {
        const arrival = (p[side]-ride.p[side])/lateral
        const distance = (ride.p[axis]+arrival*(n.alongX ? vx : vz)-p[axis])*n.dir
        if (arrival>0 && arrival<2.4 && distance>0 && distance<16) wait = true
      }
      if (tram && n.alongX) {
        const along = (tram.p.x-p.x)*n.dir
        const approach = (p.z-tram.p.z)*tram.direction
        if (along>0 && along<17 && approach> -4 &&
            approach<4+Math.abs(tram.velocity)*(1.5+along/pace)) wait = true
      }
    }
    if (ride && rideSpeed2>16) {
      const t = ((p.x-ride.p.x)*vx+(p.z-ride.p.z)*vz)/rideSpeed2
      if (t>0 && t<1.2 && (ride.p.x+vx*t-p.x)**2+(ride.p.z+vz*t-p.z)**2<5) {
        n.panic = Math.max(n.panic,1.5)
        const path = ride.p[side]+(n.alongX ? vz : vx)*t
        n.evade = 1.85*(Math.sign(home-path) || toward)
      }
    }
    if (n.panic && n.evade) target = home+n.evade
    else n.evade = 0
    // Occasional window shopping and views of the bay. Never stop for
    // scenery on a crossing, in the street or while reacting to traffic.
    n.pauseAt ??= time+(route ? 5 : 18)+variation*14
    if (time>=n.pauseAt) {
      // Slow for the display ahead. At a doorway or near a corner
      // keep the pause pending until the next window.
      const gap = shopping ? displayAhead(p.z,n.dir) : 0
      const canRest = remaining>4 && !n.panic && !n.stun
      if (shopping && (!canRest || Math.abs(gap)>.03)) {
        if (canRest && gap>0) limit = Math.min(limit,Math.sqrt(4*gap))
      } else {
        const clear = route || (Math.abs(crosswalk)>16 && Math.abs(p[side]-road)>9.5)
        if (clear && canRest) n.resumeAt = time+1.6+1.4*variation
        n.pauseAt = time+(clear ? 24+variation*19 : 6)
      }
    }
    if (n.panic || person && distance2(p,person)<7) n.resumeAt = undefined
    let rest = time<n.resumeAt || time<n.turnUntil
    let bodyTurn = 0
    if (time<n.resumeAt) {
      const look = route?.kind==='promenade' ? -1 : toward
      glance = look*(n.alongX ? -n.dir : n.dir)*Math.sin(Math.PI*(n.resumeAt-time)/(1.6+1.4*variation))
      if (shopping) bodyTurn = .6*glance
    }
    // The person is at the door during a transfer. Watch the opening on
    // this side of the car, and leave room for the door to swing out.
    if (transfer?.car && person && !n.panic && distance2(p,person)<30) {
      const {p:centre,a} = transfer.car
      const right = (p.x-centre.x)*Math.cos(a)+(p.z-centre.z)*Math.sin(a)
      const ahead = (person[axis]-p[axis])*n.dir
      if (ahead>0 && right*transfer.side>0) {
        glance = lookToward(n,ahead,person[side]-p[side])
        focus = distance2(p,person)
        if (Math.abs(person[side]-home)<1.7) {
          n.stepAside = person[side]-home+(person[side]>home ? -1.7 : 1.7)
          n.stepUntil = time+.6
        }
      }
    }
    // Commit to one passing side until shoulders clear, even if the
    // player moves a few centimetres either way across the walker's path.
    if (person && distance2(p,person)<6) {
      const ahead = (person[axis]-p[axis])*n.dir
      if (ahead>0) {
        glance = lookToward(n,ahead,person[side]-p[side])
        focus = distance2(p,person)
        if (focus<.85) wait = true
      }
      const shift = person[side]-home
      if (Math.abs(shift)<1.15 && ahead>-.45) {
        // Reconsider only if the player actually steps into the chosen
        // gap. When already alongside, keep moving away from their shoulder.
        if (!(time<n.stepUntil) || Math.abs(n.stepAside-shift)<.93) {
          const from = ahead>.95 ? home : p[side]
          const pass = person[side]>from ? -1.15 : 1.15
          n.stepAside = pass + (pass*shift>0 ? shift : 0)
        }
        n.stepUntil = time+.4
      }
    }
    let steppingClear = false
    const nearby = grid.near(p.x,p.z,atCurb ? 23 : 12)
    for (const other of nearby) {
      if (other===n) continue
      const ahead = (other.p[axis]-p[axis])*n.dir
      const offset = other.p[side]-p[side]
      if (other.auto || other===ride) {
        const speed = other.velocity ?? other.auto
        const x = other===ride ? vx : Math.sin(other.a)*speed
        const z = other===ride ? vz : -Math.cos(other.a)*speed
        const lateral = n.alongX ? z : x, along = n.dir*(n.alongX ? x : z)
        if (atCurb && other.auto && ahead>0 && ahead<16 && offset*lateral<0 && Math.abs(offset)<2.4*Math.abs(lateral)) wait = true
        const range = ahead*ahead+offset*offset
        // Complete the first left/right check before tracking a real car.
        if (!n.panic && !rest && ahead>0 && range<(atCurb ? 324 : 144) && range<focus &&
            ahead*along+offset*lateral<0 && (n.curbAt===undefined || time-n.curbAt>1.5)) {
          glance = lookToward(n,ahead,offset)
          focus = range
        }
        // At parking speed the car can occupy a crossing for several
        // seconds. Predict when its rear bumper clears the walking line,
        // using measured motion so backing out works the same way.
        if (other===ride && !n.panic && range<100 && rideSpeed2>.25 && rideSpeed2<=16) {
          const nose = 1.25*Math.abs(n.alongX ? Math.sin(other.a) : Math.cos(other.a))
          const flank = 1.25*Math.abs(n.alongX ? Math.cos(other.a) : Math.sin(other.a))
          if (Math.abs(lateral)>Math.abs(along)) {
            const towardPath = -Math.sign(lateral)*offset
            const enter = (towardPath-flank-1.6)/Math.abs(lateral)
            const leave = (towardPath+flank+1.6)/Math.abs(lateral)
            const room = ahead-nose-1.82
            if (ahead>0 && pace>along && enter*(pace-along)<ahead+nose+1.6 &&
                leave>0 && leave*(pace-along)>room) {
              limit = Math.min(limit,Math.sqrt(4*Math.max(0,room)))
              if (room<.5) glance = lookToward(n,ahead,offset)
            }
          } else if (!route && (ahead*along<0 || Math.abs(ahead)<3.4) &&
                     Math.abs(other.p[side]-home)<flank+1.9) {
            // Step across the sidewalk before a slow parallel pass. Do
            // this even when turning around or pausing to look at the bay.
            const away = Math.sign(-offset) || toward
            target = other.p[side]+away*(flank+1.84)
            if (Math.abs(target-road-toward*10.85)>2.5) target -= 2*away*(flank+1.84)
            rest = false
            n.resumeAt = undefined
            steppingClear = Math.abs(offset)<flank+1.6
            if (steppingClear && ahead>0 && along<0) wait = true
            if (ahead<0 && along>0) glance = lookToward(n,.4,offset)
          }
        }
        // Give a close, parallel pass a little extra clearance. Keep
        // walking and ease back onto the usual line behind the car.
        if (!route && !n.panic && !rest && along< -4 && Math.abs(lateral)<1.5 &&
            ahead>0 && ahead< -along && Math.abs(other.p[side]-home)<3.5 && Math.abs(offset)>2.25) {
          n.stepAside = -.62*Math.sign(offset)
          n.stepUntil = time+.4
        }
      }
      if (other.dir!==undefined) {
        if (!!other.alongX===n.alongX) {
          if (ahead>0 && ahead<3 && Math.abs(offset)<.78) {
            if (n.dir===other.dir && !n.panic) {
              // Match the leader's actual stride at a metre of separation.
              // A hard distance threshold makes a faster follower alternate
              // between full speed and idle every few frames.
              const follow = (other.walkSpeed ?? pace)+1.5*(ahead-1.08)
              limit = Math.min(limit,Math.max(0,follow),Math.max(0,(ahead-.8)/dt))
            } else if (ahead<.95) wait = true
          }
          if (n.dir!==other.dir && ahead> -1.2 && ahead<2.8 && Math.abs(offset)<2.8) oncoming = true
          if (n.dir===other.dir && time<other.resumeAt && ahead> -1 && ahead<3 && Math.abs(offset)<1.6) {
            target = home + (home<other.p[side] ? -1.12 : 1.12)
          }
        } else if (ahead>0 && ahead<1.4 && Math.abs(offset)<1.4 && offset*other.dir<0) {
          // At a corner let the walker nearer the shared point go first.
          if (ahead>Math.abs(offset) || ahead===Math.abs(offset) && n.alongX) wait = true
        }
      } else if (ahead> -3 && ahead<6 && Math.abs(offset)<4) {
        if (other.auto || other===ride && rideSpeed2>.25) {
          if (clearance(p,other)<1.7) {
            // A yielding driver can stop with its nose close to the walker's
            // line. Keep going if the entire stationary bumper clears that
            // line, otherwise step around the nose inside the crossing.
            if (other.auto && !other.velocity && Math.abs(crosswalk)<8.5) {
              const reach = 1.25*Math.abs(n.alongX ? Math.cos(other.a) : Math.sin(other.a))
              const width = reach+1.5
              if (Math.abs(offset)<width) target = other.p[side]-Math.sign(offset)*width
            } else if (ahead>0) wait = true
          }
          continue
        }
        const width = 1.55+1.25*Math.abs(n.alongX ? Math.cos(other.a) : Math.sin(other.a))
        if (Math.abs(other.p[side]-home)>width) continue
        const shift = (Math.sign(home-other.p[side]) || n.dir)*width
        target = other.p[side]+shift
        if ((target-road)*toward>13.5 || (target-road)*toward<8.15) target -= 2*shift
      }
    }
    if (atCurb && !n.panic) {
      if (wait) n.clearAfter = time+.12+.24*variation
      else if (time<n.clearAfter) wait = true
    }
    if (!n.panic && time<n.stepUntil && target===home) target += n.stepAside
    // Opposing walkers can wind up on the same side of a parked car.
    // Let the one with space on their side step further out until clear.
    if (oncoming && !n.evade && (target-home)*n.dir>=0) {
      target += n.dir
    }
    let reaction=n.witness && noticeImpact(n,time,variation)
    if(reaction){
      if(Math.abs(crosswalk)<11.5 || Math.abs(p[side]-road)<8.4 || steppingClear || oncoming || focus<6){
        glance=lookToward(n,(reaction.p[axis]-p[axis])*n.dir,reaction.p[side]-p[side])
        reaction=undefined
      }else{
        wait=true
        rest=false
        glance=0
        const away=Math.sign(p[side]-reaction.p[side])
        if(target===home && away===toward)target=home+toward*reaction.step
      }
    }
    const mid = shopping ? route.center : route ? home : road+toward*10.85
    const span = shopping ? 1 : route ? 1.45 : 2.5
    target = detour(n,axis,side,target,mid-span,mid+span)
    const speed = n.stun || rest ? 0 : Math.min(n.panic ? 4.9 : steppingClear ? 2 : pace,Math.sqrt(4*remaining))
    // Resolve path speed along the local tangent. The steepest winding
    // stretches cover almost three lateral metres per metre north.
    const tangent = route ? (routeCenter(route,p[axis]+.1)-routeCenter(route,p[axis]-.1))/.2 : 0
    const drift = speed*n.dir*tangent/Math.hypot(1,tangent)
    const maxSide = speed*(route ? .98 : .86)
    const sideways = clamp(drift+(target-p[side])*2.4,-maxSide,maxSide)
    if (!route && !n.panic) limit = Math.min(limit,(n.walkSpeed ?? pace)+3.6*dt)
    const forward = wait ? 0 : n.dir*Math.min(limit,Math.sqrt(Math.max(0,speed*speed-sideways*sideways)))
    next[axis] = p[axis]+forward*dt
    next[side] = p[side]+sideways*dt
    // At a bumper the diagonal step may be blocked even when there is
    // space to step sideways. At a door the reverse can be true.
    if (!clearStep(n,next,nearby,person,tram)) {
      next[axis] = p[axis]
      if (Math.abs(sideways)<.01 || !clearStep(n,next,nearby,person,tram)) {
        next[side] = p[side]
        next[axis] = p[axis]+forward*dt
        if (!clearStep(n,next,nearby,person,tram)) next[axis] = p[axis]
      }
    }
    const dx = next.x-p.x, dz = next.z-p.z
    n.walkSpeed = Math.abs(next[axis]-p[axis])/dt
    p.x += dx
    p.z += dz
    p.y = ground(p.x,p.z)+.02
    const heading = n.alongX ? Math.atan2(-n.dir,-n.dir*tangent) : Math.atan2(-n.dir*tangent,-n.dir)
    n.look ??= 0
    // Track a passing car promptly, then settle back to centre over a stride.
    n.look += (glance-n.look)*(1-Math.exp(-(glance ? 13 : 5)*dt))
    // Keep the departing driver's gait in phase with the last step out.
    const clock=n.departedAt===undefined?time+variation*4:time
    poseWalker(n,dt,clock,dx,dz,heading+bodyTurn,n.look,distance2(p,eye),reaction)
  }

  function update({dt,time,ride,transfer,p,camera,replay}) {
    if (carCount!==cars.length || walkerCount!==crowd.length) index()
    const eye = replay ? camera.position : p
    const person = replay || tram?.riding ? null : transfer?.atDoor ?? (ride ? null : p)
    // A lane can be clear at the sill but cross the final step during an exit.
    const landing = transfer?.landing
    vx = ride && ride===lastRide ? (ride.p.x-lastX)/dt : 0
    vz = ride && ride===lastRide ? (ride.p.z-lastZ)/dt : 0
    lastRide = ride
    if (ride) {
      lastX = ride.p.x
      lastZ = ride.p.z
    }
    stranded=incidents.step(time,ride,vx*vx+vz*vz>.01)
    if (tram) {
      // A stalled driver can also hold the tracks. Allow the operator
      // to reverse after the existing wait, just as for an empty car.
      const blocker=stepCableLine(tram,dt,time,grid.near(tram.p.x,tram.p.z,7,21),
        person,stranded ? null : ride,signalPhase,landing)
      incidents.warn(blocker,time)
    }
    for (let id=0;id<cars.length;id++) {
      const c = cars[id]
      if (c===ride||transfer?.car===c) rolling.delete(c)
      if (c===ride) continue
      if (c.auto) drive(c,id,dt,time,ride,person,landing)
      else {
        c.velocity = 0
        if (rolling.has(c)) settle(c,dt,person,landing)
        if (distance2(c.p,eye)<900) c.obj.userData.drive(dt,0,0,0)
      }
    }
    for (let i=0; i<crowd.length; i++) walk(crowd[i],i,dt,time,ride,person,eye,transfer)
    index()
  }
  return {update,blocked,rebuild,deflect,incidents:incidents.active,reindex:index}
}
