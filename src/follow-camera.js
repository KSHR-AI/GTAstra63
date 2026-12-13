import { MathUtils, Vector3 } from 'three'
import { blocksTram } from './cable-line.js'
import { followGrade } from './driving.js'
import { ground, wall } from './world.js'
import { obstaclesNear } from './obstacles.js'
import { cafeX, cafeZ } from './cafe-layout.js'
import { palomaApproach, palomaThreshold } from './paloma-layout.js'

const { clamp, damp, lerp, smoothstep } = MathUtils
const turn = (a, b) => Math.atan2(Math.sin(b-a), Math.cos(b-a))

// Compose the street from just behind the walker. As the player starts moving,
// widen the field of view and follow the chosen heading. Keep the orbit outside
// gameplay state so the opening composition can't steer a recorded walk.
export function followCamera(camera) {
  const focus = new Vector3(), back = new Vector3(), test = new Vector3()
  let initialized = false, opening, offset, grade, distance, boom, fov, elevation
  let shoulder, tuck, eye, view, prevYaw, atEye=false
  let post, orbit = 0, walkOut = 0
  function reset(atCrest = false) {
    initialized = false
    atEye = false
    prevYaw = undefined
    post = undefined
    orbit = 0
    walkOut = 0
    opening = atCrest
  }
  // Ease around a post before the reversing car pushes the lens into it.
  // Stay on the chosen side through a stop or rebound until the boom clears.
  function reverseOrbit(heading, angle, speed, reduced) {
    const s = Math.sin(heading), c = Math.cos(heading)
    const reach = distance*Math.cos(angle)
    const preview = reach+4 // One third of a second at full reverse.
    let target = 0, nearest = preview, next
    for (const prop of obstaclesNear(focus.x,focus.z,preview)) {
      if ((speed >= 0 && prop !== post) || prop.halfZ || prop.radius > .4 || prop.z <= -285) continue
      const dx = prop.x-focus.x, dz = prop.z-focus.z
      const along = dz*c-dx*s, across = dx*c+dz*s
      if (along <= 0 || along >= nearest || prop.top < focus.y+along*Math.tan(angle)-.08) continue
      const gap = Math.abs(across)-prop.radius
      if (gap >= .65) continue
      const side = prop === post && orbit ? Math.sign(orbit) : across < 0 ? -1 : 1
      const weight = (1-smoothstep(gap,.22,.65))*(1-smoothstep(along,reach,preview))
      target = side*weight*lerp(reduced ? .3 : .61,.18,smoothstep(along,2.5,8))
      nearest = along
      next = prop
    }
    post = next
    return target
  }
  // The walker can clear a post while the offset shoulder passes through it.
  // Slide both ends of the boom inboard, keeping the same heading and pitch.
  function shoulderInset(x,z,heading,angle) {
    const s = Math.sin(heading), c = Math.cos(heading)
    const start = .24*Math.cos(angle), reach = distance*Math.cos(angle)
    // Leave a little more than the .22 m probe radius for the trunk silhouette.
    const clearance = .42
    let inset = 0
    for (const prop of obstaclesNear(x,z,reach+2)) {
      if (prop.halfZ || prop.radius > .4 || prop.z <= -285) continue
      const dx = prop.x-x, dz = prop.z-z
      const along = dz*c-dx*s, gap = dx*c+dz*s-prop.radius
      if (gap <= .22 || gap >= shoulder+clearance) continue
      if (prop.top < focus.y+clamp(along,0,reach)*Math.tan(angle)-.08) continue
      // Ease in before either end reaches the post, even in reverse.
      const end = Math.max(start-along,along-reach)-prop.radius
      const weight = (1-smoothstep(end,.22,1.1))*smoothstep(gap,.22,.4)
      inset = Math.max(inset,weight*Math.min(shoulder,shoulder+clearance-gap))
    }
    return inset
  }
  function boomLimit(x,tram) {
    for (let d = .24; d <= distance + .18; d += .18) {
      test.copy(focus).addScaledVector(back, Math.min(distance,d))
      // Once the walker is outside, the closing leaf occupies the aperture
      // behind them. Keep the boom on the sidewalk through the entire swing.
      const doorway=x<cafeX && test.x>cafeX-.27 && Math.abs(test.z-cafeZ)<1.22 || palomaThreshold(test.x,test.z)
      if (test.z > -285 && (doorway||wall(test.x,test.z,.22,0,test.y-.08)||blocksTram(tram,test,.18))) {
        return Math.max(.22,d-.2)
      }
    }
    return distance
  }
  function follow({dt, player, ride, transfer, tram, yaw, pitch, speed, aiming, reduced, turning}) {
    const car = transfer?.car || ride
    const progress = transfer ? transfer.elapsed / transfer.duration : 0
    // Widen early enough to keep the driver and both doors in frame while
    // the player walks up. A parked car still gets the tighter follow shot.
    const exchange = transfer?.driver ? .59*smoothstep(transfer.elapsed,0,.44) : 0
    const seated = transfer ? Math.max(exchange,smoothstep(transfer.enter ? progress : 1-progress, .04, .94)) : ride ? 1 : 0
    if (transfer) focus.copy(player.position).lerp(car.p, seated)
    else focus.copy(ride ? ride.p : player.position)
    if (!car) focus.y+=player.userData?.curbLift??0
    // Let the player's leap rise through the composition without
    // carrying the camera through the entire ballistic arc.
    if(!car&&player.userData?.flight)
      focus.y-=player.userData.flight.height*(reduced ? .97 : .61)
    // Pull out gradually through a door transition, while the focus point
    // travels with the actor from the curb to the middle of the cabin.
    const footSpeed = ride || transfer ? 0 : speed
    const moving = smoothstep(footSpeed, 0, 5)
    const driving = smoothstep(Math.abs(speed), 2, 35) * seated
    const motion = reduced ? 0 : 1
    const aspect = clamp(camera.aspect / (16 / 9), .48, 1)
    const follow = (value, target, rate = 6) => initialized ? damp(value,target,rate,dt) : target
    const look = turning || aiming || Math.abs(turn(prevYaw ?? yaw, yaw)) > .002
    // Keep the coupe in frame for the first few strides. Release the
    // composition by the distance walked, independent of walking speed.
    if (opening) walkOut += Math.abs(footSpeed)*dt
    if (look || walkOut >= 4 || transfer || ride || reduced) opening = false
    const crest = opening ? 1-smoothstep(walkOut, .2, 4) : 0
    // Swing to the opening door while the latch turns, then settle on
    // the rear axle. Leave manual look and reduced motion in control.
    const latch = transfer?.side && !transfer.driver && !turning && !reduced
      ? -transfer.side * .46 * smoothstep(progress,0,.34) * (1-smoothstep(progress,.55,.95))
      : 0
    const desired = (.232*crest + latch)*aspect
    const pace = look && !transfer ? 15 : transfer ? 8 : 5
    offset = follow(offset,desired,pace)
    // During entry the game heading changes to the car heading immediately.
    // Take the shorter arc around the actor without making manual look lag.
    if (!initialized) view = yaw
    else if (transfer) view += turn(view, yaw) * (1 - Math.exp(-dt * 4))
    else view += turn(prevYaw, yaw) + turn(view, prevYaw) * (1 - Math.exp(-dt * 10))
    prevYaw = yaw
    const heading = view + offset
    const targetGrade = followGrade(focus,heading,seated > .5)
    grade = follow(grade, targetGrade * (reduced ? .35 : 1))
    // Start at standing eye level on the crest. Raise the camera as soon
    // as the player moves so the steep road ahead comes into view.
    elevation = follow(elevation, pitch - .062*crest, look ? 48 : 6)
    const angle = clamp(elevation + grade * (.4 + seated * .4), -.65, .88)
    eye = follow(eye, lerp(aiming ? 1.35 : 1.17+.126*crest, 1.22, seated))
    shoulder = follow(shoulder, (aiming ? .78 : .69+.085*crest) * (1-seated) * aspect, 8)
    focus.x += Math.cos(heading) * shoulder
    focus.y += eye
    focus.z += Math.sin(heading) * shoulder
    const pull = aiming ? 3.12 : 4 + .14*crest + moving * .48 * motion
    distance = follow(distance, lerp(pull, 7.25 + driving * 1.22 * motion, seated) + (1-aspect) * 1.3, 7)
    const avoid = ride && !transfer && !turning && (speed < 0 || post)
      ? reverseOrbit(heading,angle,speed,reduced) : 0
    if (!avoid) post = undefined
    const swing = (reduced ? 1 : 1.8)*dt
    orbit = clamp(follow(orbit,avoid,12),orbit-swing,orbit+swing)
    if (!avoid && Math.abs(orbit) < .0001) orbit = 0
    back.set(-Math.sin(heading+orbit)*Math.cos(angle), Math.sin(angle), Math.cos(heading+orbit)*Math.cos(angle))
    const walkFov = aiming ? 50 : 50 - 5*crest + motion * (moving * 2 + smoothstep(footSpeed,5,9) * 3)
    fov = follow(fov, lerp(walkFov, 53 + driving * 6 * motion, seated) + (1-aspect) * 14)
    // Go to eye height while approaching the glass door. A normal
    // four-metre boom would reach through the shopfront or into a booth.
    const {x,z}=player.position
    const indoor=!car && x<cafeX+8.7 && Math.abs(z-cafeZ)<4.82
      ? smoothstep(x,cafeX-2.6,cafeX-.35)*
        Math.max(smoothstep(x,cafeX,cafeX+.38),smoothstep(2.45-Math.abs(z-cafeZ),0,1.56))
      : car?0:palomaApproach(x,z)
    const lens=lerp(fov,64+(1-aspect)*10,indoor)
    if (Math.abs(camera.fov-lens) > .001) {
      camera.fov = lens
      camera.updateProjectionMatrix()
    }
    // Limit sideways motion during a quick turn. The full boom still has
    // to pass the same wall, doorway and tram checks as the normal view.
    const inset = !car && !indoor && !aiming ? shoulderInset(x,z,heading,angle) : 0
    tuck = initialized && !car && !indoor ? clamp(inset,tuck-8*dt,tuck+8*dt) : inset
    let limit
    if (tuck) {
      const sx = focus.x, sz = focus.z
      focus.x -= Math.cos(heading)*tuck
      focus.z -= Math.sin(heading)*tuck
      limit = boomLimit(x,tram)
      if (limit < distance) {
        focus.x = sx
        focus.z = sz
        limit = boomLimit(x,tram)
      }
    } else limit = boomLimit(x,tram)
    // Retract immediately and ease back out when a wall clears.
    boom = Math.min(limit,follow(boom,limit,6))
    const position = camera.position.copy(focus).addScaledVector(back, Math.max(.22,boom))
    position.y = Math.max(position.y, ground(position.x,position.z)+.41)
    position.y += (1-smoothstep(boom, .25, 4.8)) * (.62 + seated*1.85)
    camera.lookAt(focus)
    if(indoor>0){
      focus.copy(player.position)
      focus.y+=1.624
      position.lerp(focus,indoor)
      camera.rotation.set(-lerp(angle,pitch,indoor),-heading,0,'YXZ')
    }
    atEye=indoor>.7
    initialized = true
  }
  return {reset,follow,get atEye(){return atEye}}
}
