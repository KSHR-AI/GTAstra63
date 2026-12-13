import { MathUtils } from 'three'

const { clamp,lerp,smoothstep }=MathUtils

// Street faces are 8 m from each centreline on the 60 m grid. Probe the
// actual lip so crossings, driveways and continuous slopes stay unchanged.
function curbAt(x,z,ground){
  const u=x-60*Math.round(x/60), v=z-60*Math.round(z/60)
  const alongX=Math.abs(u)<Math.abs(v)
  const d=Math.min(Math.abs(u),Math.abs(v))-8
  if(Math.abs(d)>1 || !ground)return
  const nx=alongX?Math.sign(u):0, nz=alongX?0:Math.sign(v)
  const a=x-d*nx,b=z-d*nz
  const rise=ground(a,b)-ground(a-nx*.00001,b-nz*.00001)
  if(rise>.02 && rise<.16)return {nx,nz,d,rise}
}

// Contact tracking. Position comes from the collision solver,
// while scripted previews may animate in place with just a nominal speed.
export function strideTracker(root,limbs){
  let x,z,yaw, moving=false, tracked=false, elapsed=1, curb
  let facing=0, sin=0, cos=1, start=false, distance=0, reset=false
  let lead=1, duration=.12, forward=1, right=0, across=0

  function fitCurb(slope,enabled){
    curb=enabled && curbAt(x,z,root.userData.ground)
    // Blend in space. Stopping or reversing at the lip never leaves
    // an easing tail, and the collision position still steps instantly.
    root.userData.curbLift=curb?curb.rise*(smoothstep(curb.d,-.55,.55)-Number(curb.d>=0)):0
    if(!curb || !slope)return slope
    // Remove the step from the metre-ahead slope used for hip and
    // ankle reach. A raised sidewalk isn't a sudden change of grade.
    const {nx,nz,d,rise}=curb
    const {y}=root.rotation
    const ahead=d-nx*Math.sin(y)-nz*Math.cos(y)
    return slope-rise*(Number(ahead>=0)-Number(d>=0))
  }

  function advance(dt,requested,enabled,velocity){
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
    const stepping=enabled && speed>(velocity?0:.03)
    start=stepping && !moving && !reset
    // In first person the feet can travel across or away from the gaze.
    // Express that motion in the turning pelvis frame. Ease reversals so
    // the airborne knee doesn't swap sides in a single frame.
    if(!velocity || reset){
      forward=1
      right=across=0
    }
    if(velocity && stepping){
      const {forward:f,right:r}=velocity
      const length=Math.hypot(f,r)
      if(length){
        const c=Math.cos(turn)/length,s=Math.sin(turn)/length
        const blend=start||reset?1:1-Math.exp(-dt*18)
        forward=lerp(forward,f*c-r*s,blend)
        const lateral=r*c+f*s
        right=lerp(right,lateral,blend)
        // Keep the wide stance through a change from left to right.
        across=lerp(across,Math.abs(lateral),blend)
      }
    }
    if(reset){
      elapsed=1
      lead=1
      for(const leg of limbs)leg.curb=0
    }else if(moving!==stepping){
      elapsed=distance=0
      // Recover into the nearer stagger. Reversing a stride by always
      // forcing the right foot forward makes both shoes slide at stops.
      lead=limbs[0].step>limbs[1].step?-1:1
      if(start && velocity){
        // When reversing mid-step keep the loaded foot, even if it's
        // behind us. From rest, step out with the outside leg.
        if(limbs[0].lift>.004 || limbs[1].lift>.004)lead=limbs[0].lift<limbs[1].lift?-1:1
        else if(across>.55)lead=-Math.sign(right)
        else if(forward<0)lead=-lead
      }
      duration=clamp(.54/Math.max(speed,.1),.127,.19)
      const firstLeg=limbs[0].lift>limbs[1].lift?limbs[0]:limbs[1]
      for(const leg of limbs){
        leg.delay=leg===firstLeg?0:.127
        leg.from=leg.step
        leg.fromX=leg.plantX
        leg.pinned=false
        leg.recovery=0
        // Fold a long airborne stride inward before lowering the heel.
        // A grounded shoe keeps all of its original forward reach.
        leg.landing=lerp(leg.from,clamp(leg.from,-.26,.26),smoothstep(leg.lift,.007,.1))
        leg.spread=leg.balance??0
        leg.height=leg.lift
        leg.toe=leg.pitch
      }
    }
    if(elapsed<duration)distance+=speed*dt/root.scale.y
    moving=stepping
    elapsed+=dt
    return speed
  }

  // Start at the point in the stride that puts the supporting heel where
  // it was at rest. The stance segment advances at exactly ground speed.
  function launch(reach,length,stance,width){
    const front=lead>0?limbs[1]:limbs[0]
    const along=front.from*forward+(front.fromX-lead*width)*right
    return (lead<0?.5:0)+clamp((reach-along)/length,0,stance)
  }

  // Recover the airborne foot first. Widen each ankle's lateral stance
  // only during its own swing, preserving the loaded foot in world space.
  function settle(leg,swing,width){
    const rest=leg.s*lead*.139
    leg.shift=0
    if(moving){
      leg.shift=leg.s*(width-.093)+clamp(leg.step*right,.093-width,width-.093)
      leg.step*=forward
      if(elapsed<duration && leg.s!==lead){
        const t=smoothstep(elapsed,0,duration)
        const drift=Math.min(distance,.31)
        leg.step=lerp(leg.from-drift*forward,leg.step,t)
        if(across)leg.shift=lerp(leg.fromX-leg.s*(.093+.019*leg.spread)-drift*right,leg.shift,t)
        leg.lift=lerp(leg.height,leg.lift,t)+.071*Math.sin(Math.PI*t)
        leg.pitch=lerp(leg.toe,leg.pitch,t)
        leg.balance=leg.spread*(1-t)
      }else if(!reset && leg.s===lead && leg.balance>0){
        leg.balance=Math.min(leg.balance,leg.spread*(1-smoothstep(swing,0,.28)))
      }else leg.balance=0
    }else if(elapsed<.32){
      const t=smoothstep(elapsed-leg.delay,0,.172)
      const arc=Math.sin(Math.PI*t)
      const land=leg.delay?1-smoothstep(elapsed,0,.1):1-t
      const initial=leg.delay?lerp(leg.landing,leg.from,land):leg.from
      const restX=.112*leg.s
      const travel=Math.hypot(initial-rest,restX-leg.fromX,.01*(1-leg.spread))
      leg.step=lerp(initial,rest,t)
      leg.balance=lerp(leg.spread,1,t)
      leg.restX=lerp(leg.fromX,restX,t)
      // If a run stops in flight, land the lower shoe before asking it
      // to take a recovery step. Never hang on to its airborne height.
      leg.lift=leg.height*land+arc*Math.min(.083,.27*travel)
      leg.pitch=leg.toe*land-Math.min(.21,.85*travel)*arc
    }else{
      leg.step=rest
      leg.balance=1
      leg.lift=leg.pitch=0
    }
  }

  // A turn, grade break or change of stride length moves the nominal ankle.
  // Keep the supporting sole over its old world point until toe-off.
  // A reversal can take that point behind the other leg in one tick.
  // In that case push off early and carry the foot into the next swing.
  function pivot(leg,target,dt,enabled){
    const offset=.054,duration=.116,loaded=leg.lift<.004
    if(reset || !tracked || !enabled){
      leg.support=leg.pinned=false
      leg.recovery=0
      if(!enabled)return target
    }
    if(!moving && elapsed<.32)leg.plantX=leg.restX
    const gradeShift=target-leg.step
    if(leg.support && moving && loaded){
      const dx=leg.contactX-x, dz=leg.contactZ-z
      const lateral=dx*cos-dz*sin
      const ahead=-dx*sin-dz*cos-offset
      const side=leg.s*(across?clamp(leg.s*lateral,.075,.46):clamp(leg.s*lateral,.055,.31))
      const reach=Math.sqrt(.42**2-(side-leg.s*.093)**2)
      leg.pinned=side===lateral && Math.abs(ahead-gradeShift)<=reach
      leg.sideShift=side-leg.plantX
      leg.stepShift=clamp(ahead-gradeShift,-reach,reach)-leg.step
      if(!leg.pinned){
        leg.recovery=duration
        leg.pushOff=true
      }
    }else if(leg.pinned){
      // On a normal toe-off blend out the correction during the swing.
      // Keep the stride's own lift instead of adding a second hop.
      leg.pinned=false
      leg.recovery=duration
      leg.pushOff=false
    }
    let weight=leg.pinned?1:0
    if(leg.recovery>0){
      leg.recovery=Math.max(0,leg.recovery-dt)
      const t=leg.recovery/duration
      weight=smoothstep(t,0,1)
      if(leg.pushOff)leg.lift=Math.max(leg.lift,.064*Math.sin(Math.PI*t))
      // Braking can bring the shoe down before the blend finishes.
      else if(loaded)leg.recovery=0
    }
    if(weight){
      leg.plantX+=weight*leg.sideShift
      target+=weight*leg.stepShift
      // A stop on the next frame must recover from the actual ankle.
      leg.step=target-gradeShift
    }
    if(across)leg.plantX=leg.s*clamp(leg.s*leg.plantX,.075,.46)
    if(!leg.pinned){
      leg.support=!leg.recovery && loaded
      leg.contactX=x+leg.plantX*cos-(target+offset)*sin
      leg.contactZ=z-leg.plantX*sin-(target+offset)*cos
    }
    return target
  }

  // Fit a plane through the heel, toe and outboard edge. Rotate the shoe
  // about its ankle, accounting for sole thickness and the street's camber.
  function place(leg,target,ground,dt){
    const ox=x+leg.plantX*cos-target*sin, oz=z-leg.plantX*sin-target*cos
    let heel=ground(ox+.08*sin,oz+.08*cos)
    let toe=ground(ox-.18*sin,oz-.18*cos)
    let edge=ground(ox+.08*cos,oz-.08*sin)
    if(curb){
      // The heel and toe can be on opposite levels. Fit the underlying
      // grade, then clear the higher level with the whole sneaker.
      const {nx,nz,d,rise}=curb
      const ankle=d+nx*(ox-x)+nz*(oz-z), along=nx*sin+nz*cos, side=nx*cos-nz*sin
      const lip=ankle+Math.max(.10*along,-.22*along)+.075*Math.abs(side)
      const support=smoothstep(lip,-.035-Math.min(.3,2*leg.lift),-.005)
      // Allow for the moulded curb cap, counting the swing's existing
      // clearance as the toe approaches the lip.
      const liftNeeded=rise+.004-Math.min(rise,leg.lift*.5)
      const level=support*lerp(liftNeeded,rise,smoothstep(ankle,.22,.5))
      // After the heel clears, lower the foot over the next few ticks.
      const lift=Math.max(level,leg.curb-2*dt)
      leg.curb=lift
      heel+=lift-(ankle+.08*along>=0?rise:0)
      toe+=lift-(ankle-.18*along>=0?rise:0)
      edge+=lift-(ankle+.08*side>=0?rise:0)
    }else leg.curb=0
    const slope=clamp((toe-heel)/.26,-.45,.45)
    const center=heel+.08*slope
    const across=clamp((edge-center)/.08,-.4,.4)
    leg.roll=Math.atan(across/Math.hypot(1,slope))
    leg.ankle=center-root.position.y+.086*Math.hypot(1,slope,across)+leg.lift+.003
    leg.solePitch=Math.atan(slope)+leg.pitch
  }
  return {
    advance,settle,place,launch,pivot,fitCurb,
    get forward(){return forward},
    get right(){return right},
    get across(){return across},
    get lead(){return lead},
    get settling(){return !moving && elapsed<.32},
    get turn(){return yaw},
    get leavingStance(){return moving?1-smoothstep(elapsed,0,.12):0},
    get departing(){return start},
    get reset(){return reset}
  }
}
