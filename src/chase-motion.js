import { MathUtils } from 'three'

const { clamp, smoothstep } = MathUtils

// Exact critically damped response for a constant target over one tick.
// Keep the velocity when the driver reverses a steering or pedal input.
function spring(rate) {
  return {
    x:0, v:0,
    clear() { this.x = this.v = 0 },
    step(target, dt) {
      const gap = this.x-target
      const slope = this.v+rate*gap
      const decay = Math.exp(-rate*dt)
      this.x = target+(gap+slope*dt)*decay
      this.v = (this.v-rate*slope*dt)*decay
    }
  }
}

export function chaseMotion() {
  const pace = spring(9), load = spring(11), heave = spring(12), pan = spring(19)
  let vehicle, lastSpeed, lastGrade, manual
  function reset() {
    if (!vehicle) return
    vehicle = undefined
    manual = false
    pace.clear()
    load.clear()
    heave.clear()
    pan.clear()
  }
  function step(dt, ride, speed, grade, yawStep, nose, turning) {
    if (ride !== vehicle) {
      reset()
      vehicle = ride
      lastSpeed = speed
      lastGrade = grade
    }
    if (dt <= 0) return
    const weight = turning ? 0 : smoothstep(speed,0,9)
    const acceleration = (speed-lastSpeed)/dt
    // followGrade is positive downhill. Float above the axle plane as
    // the road falls away, compress as it levels out. Never add roll.
    const drop = speed*(grade-lastGrade)/dt
    lastSpeed = speed
    lastGrade = grade
    pace.step(weight,dt)
    load.step(weight*clamp(acceleration/18,-1,.8),dt)
    heave.step(weight*clamp(drop/10,-1,1),dt)

    // Track an absolute bearing between the existing slip-aware chase
    // and the nose. Store it relative to yaw so it crosses ±pi cleanly.
    // Manual orbit and its fast return must not wind up the spring.
    // A held look button can also freeze yaw without pointer motion.
    if (turning || yawStep===0 || Math.abs(yawStep)>3.5*dt) {
      if (!manual) pan.v = 0
      manual = true
    } else if (Math.abs(nose)<.05) manual = false
    if (manual) {
      pan.step(0,dt)
    } else {
      // At parking speeds keep the centered view of both curbs.
      const lead = smoothstep(speed,5,12)
      pan.x -= lead*yawStep
      pan.step(lead*.48*Math.tanh(1.5*nose),dt)
    }
  }
  return {
    reset, step,
    get aim() { return clamp(pan.x,-.36,.36) },
    get lift() { return .085*pace.x-.025*load.x+.024*heave.x }
  }
}
