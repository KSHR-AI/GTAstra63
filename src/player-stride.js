import { MathUtils } from 'three'

const { clamp,lerp,smoothstep }=MathUtils

// Player-only contact tracking. Position comes from the collision solver,
// while scripted previews may animate in place with just a nominal speed.
export function strideTracker(root,limbs){
  let x,z,yaw, moving=false, tracked=false, elapsed=1
  let facing=0, sin=0, cos=1, start=false, distance=0, reset=false
  function advance(dt,requested,enabled){
    const p=root.position
    const first=x===undefined || !dt
    const travel=first?0:Math.hypot(p.x-x,p.z-z)
    reset=!enabled || first || travel>12*dt
    if(reset) tracked=false
    else if(travel>1e-6 || root.userData.ground) tracked=true
    const speed=tracked?travel/dt:requested
    // The controller can turn instantly. Let the hips finish the turn
    // after the shoulders, always taking the shortest path through +/-pi.
    // Project the forward vector. Euler yaw can fold at +/-90 degrees
    // while the body is interpolating into a sloping vehicle.
    const q=root.quaternion
    const angle=Math.atan2(2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y))
    if(reset) facing=angle
    const error=facing-angle
    const turn=Math.atan2(Math.sin(error),Math.cos(error))*Math.exp(-dt*15)
    facing=angle+turn
    sin=Math.sin(facing)
    cos=Math.cos(facing)
    x=p.x
    z=p.z
    yaw=turn
    const stepping=enabled && speed>.03
    start=stepping && !moving && !reset
    if(reset) elapsed=1
    else if(moving!==stepping){
      elapsed=distance=0
      const firstLeg=limbs[0].lift>limbs[1].lift?limbs[0]:limbs[1]
      for(const leg of limbs){
        leg.delay=leg===firstLeg?0:.127
        leg.from=leg.step
        leg.height=leg.lift
        leg.toe=leg.pitch
      }
    }
    if(elapsed<.12) distance+=speed*dt
    moving=stepping
    elapsed+=dt
    return speed
  }

  // Recover the airborne foot first. Keep the loaded foot planted until
  // the other can take the weight, then step into a staggered stance.
  function settle(leg){
    const rest=leg.s*.139
    if(moving && elapsed<.12){
      // Start over the leading shoe. During push-off its world position
      // stays fixed, while the trailing foot unweights and comes forward.
      const t=smoothstep(elapsed,0,.12)
      leg.step=lerp(leg.from-Math.min(distance,.31),leg.step,t)
      leg.lift=lerp(leg.height,leg.lift,t)+(leg.s<0?.08:0)*Math.sin(Math.PI*t)
      leg.pitch=lerp(leg.toe,leg.pitch,t)
    }else if(!moving && elapsed<.32){
      const t=smoothstep(elapsed-leg.delay,0,.172)
      const arc=Math.sin(Math.PI*t)
      leg.step=lerp(leg.from,rest,t)
      leg.lift=leg.height*(1-t)+arc*Math.min(.083,.27*Math.abs(leg.from-rest))
      leg.pitch=leg.toe*(1-t)-Math.min(.21,.85*Math.abs(leg.from-rest))*arc
    }else if(!moving){
      leg.step=rest
      leg.lift=leg.pitch=0
    }
  }

  // Fit a plane through the heel, toe and outboard edge. Rotate the shoe
  // about its ankle, accounting for sole thickness and the street's camber.
  function place(leg,target,ground){
    const ox=x+leg.plantX*cos-target*sin, oz=z-leg.plantX*sin-target*cos
    const heel=ground(ox+.08*sin,oz+.08*cos)
    const toe=ground(ox-.18*sin,oz-.18*cos)
    const slope=clamp((toe-heel)/.26,-.45,.45)
    const center=heel+.08*slope
    const across=clamp((ground(ox+.08*cos,oz-.08*sin)-center)/.08,-.4,.4)
    leg.roll=Math.atan(across/Math.hypot(1,slope))
    leg.ankle=center-root.position.y+.086*Math.hypot(1,slope,across)+leg.lift+.003
    leg.solePitch=Math.atan(slope)+leg.pitch
  }
  return {
    advance,settle,place,
    get turn(){return yaw},
    get leavingStance(){return moving?1-smoothstep(elapsed,0,.12):0},
    get departing(){return start},
    get reset(){return reset}
  }
}
