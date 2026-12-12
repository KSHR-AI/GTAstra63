import { MathUtils, Vector3 } from 'three'
import { blocksTram } from './cable-line.js'
import { followGrade } from './driving.js'
import { ground, wall } from './world.js'

const { clamp, damp, lerp, smoothstep } = MathUtils
const turn = (a, b) => Math.atan2(Math.sin(b-a), Math.cos(b-a))

// Compose the street from just behind the walker. As the player starts moving,
// widen the field of view and follow the chosen heading. Keep the orbit outside
// gameplay state so the opening composition can't steer a recorded walk.
export function followCamera(camera) {
  const focus = new Vector3(), back = new Vector3(), test = new Vector3()
  let initialized = false, opening, offset, grade, distance, boom, fov, elevation
  let shoulder, eye, view, prevYaw
  function reset(atCrest = false) {
    initialized = false
    prevYaw = undefined
    opening = atCrest
  }
  function follow({dt, player, ride, transfer, tram, yaw, pitch, speed, aiming, reduced, turning}) {
    const car = transfer?.car || ride
    const progress = transfer ? transfer.elapsed / transfer.duration : 0
    const seated = transfer ? smoothstep(transfer.enter ? progress : 1-progress, .04, .94) : ride ? 1 : 0
    if (transfer) focus.copy(player.position).lerp(car.p, seated)
    else focus.copy(ride ? ride.p : player.position)
    // Pull out gradually through a door transition, while the focus point
    // travels with the actor from the curb to the middle of the cabin.
    const footSpeed = ride || transfer ? 0 : speed
    const moving = smoothstep(footSpeed, 0, 5)
    const driving = smoothstep(Math.abs(speed), 2, 35) * seated
    const motion = reduced ? 0 : 1
    const aspect = clamp(camera.aspect / (16 / 9), .48, 1)
    const follow = (value, target, rate = 6) => initialized ? damp(value,target,rate,dt) : target
    const look = turning || aiming || Math.abs(turn(prevYaw ?? yaw, yaw)) > .002
    if (look || (initialized && speed) || transfer || ride || reduced) opening = false
    offset = follow(offset, opening ? .199 * aspect : 0, look ? 15 : 4)
    // During entry the game heading changes to the car heading immediately.
    // Take the shorter arc around the actor without making manual look lag.
    if (!initialized) view = yaw
    else if (transfer) view += turn(view, yaw) * (1 - Math.exp(-dt * 4))
    else view += turn(prevYaw, yaw) + turn(view, prevYaw) * (1 - Math.exp(-dt * 10))
    prevYaw = yaw
    const heading = view + offset
    const targetGrade = followGrade(focus,heading,seated > .5)
    grade = follow(grade, targetGrade * (reduced ? .35 : 1))
    elevation = follow(elevation, pitch + (opening ? .022 : 0), look ? 48 : 6)
    const angle = clamp(elevation + grade * (.4 + seated * .4), -.65, .88)
    eye = follow(eye, lerp(aiming ? 1.35 : opening ? 1.35 : 1.17, 1.22, seated))
    shoulder = follow(shoulder, (aiming ? .78 : opening ? .74 : .69) * (1-seated) * aspect, 8)
    focus.x += Math.cos(heading) * shoulder
    focus.y += eye
    focus.z += Math.sin(heading) * shoulder
    back.set(-Math.sin(heading)*Math.cos(angle), Math.sin(angle), Math.cos(heading)*Math.cos(angle))
    const pull = aiming ? 3.12 : opening ? 4.14 : 4 + moving * .48 * motion
    distance = follow(distance, lerp(pull, 7.25 + driving * 1.22 * motion, seated) + (1-aspect) * 1.3, 7)
    const walkFov = aiming ? 50 : opening ? 45 : 50 + motion * (moving * 2 + smoothstep(footSpeed,5,9) * 3)
    fov = follow(fov, lerp(walkFov, 53 + driving * 6 * motion, seated) + (1-aspect) * 14)
    if (Math.abs(camera.fov-fov) > .001) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    // Retraction is immediate on obstruction. Ease back out when a wall
    // clears, and raise the lens over the roof if backed up to a building.
    let limit = distance
    for (let d = .24; d <= distance + .18; d += .18) {
      test.copy(focus).addScaledVector(back, Math.min(distance,d))
      if (test.z > -285 && (wall(test.x,test.z,.22,0,test.y-.08)||blocksTram(tram,test,.18))) {
        limit = Math.max(.22,d-.2)
        break
      }
    }
    boom = Math.min(limit,follow(boom,limit,6))
    const position = camera.position.copy(focus).addScaledVector(back, Math.max(.22,boom))
    position.y = Math.max(position.y, ground(position.x,position.z)+.41)
    position.y += (1-smoothstep(boom, .25, 4.8)) * (.62 + seated*1.85)
    camera.lookAt(focus)
    initialized = true
  }
  return {reset,follow}
}
