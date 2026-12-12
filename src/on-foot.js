// Ground speeds are metres per second. The same controller moves a player
// through free roam, a recorded walk, or the on-foot parts of a drive.
export const pace={walk:1.62,run:4.8,sprint:9}

// The last step out of a car must fit the same footprint as the first walking step.
export const walkRadius=.4, walkCarGap=1.28

const gravity=17, windup=.10, recovery=.30
const clamp=(v,low,high)=>Math.max(low,Math.min(high,v))
const phase=(flight,name,duration,elapsed=0)=>{
  flight.phase=name
  flight.duration=duration
  flight.elapsed=elapsed
  flight.progress=Math.min(1,elapsed/duration)
}

export function createOnFoot(player,ground,blocked){
  const p=player.position
  const flight={speed:0,height:0,vy:0,impact:0}
  let vx=0,vz=0,airY=0,grade=0,touchdown=false,takeoff=false
  const floor=()=>ground(p.x,p.z)+.02
  function reset(){
    player.userData.flight=null
    vx=vz=0
    touchdown=takeoff=false
  }

  function jump(){
    if(player.userData.flight)return
    phase(flight,'lift',windup)
    flight.vy=flight.height=flight.impact=0
    flight.speed=Math.hypot(vx,vz)
    player.userData.flight=flight
  }

  function launch(){
    // Match the approach grade at launch, then let gravity act in world
    // space. A turn, curb or grade break can change the landing time.
    airY=floor()
    const span=.16
    grade=clamp((ground(p.x+vx*span,p.z+vz*span)+.02-airY)/span,-2.8,2.8)
    flight.vy=5.68+.78*grade
    phase(flight,'air',2*(flight.vy-grade)/gravity)
    takeoff=true
  }

  function advanceJump(dt,base,previous){
    flight.speed=Math.hypot(vx,vz)
    if(flight.phase==='lift'){
      if(flight.elapsed+dt>=windup-1e-9)launch()
      else phase(flight,'lift',windup,flight.elapsed+dt)
    }else if(flight.phase==='air'){
      airY+=flight.vy*dt-gravity*dt*dt*.5
      flight.vy-=gravity*dt
      const height=airY-base
      // Filter local grade for pose timing only. A curb should not
      // accelerate the player or make the legs cycle backwards.
      grade+=(clamp((base-previous)/dt,-3.5,3.5)-grade)*(1-Math.exp(-dt*10))
      if(height>0){
        flight.height=height
        flight.elapsed+=dt
        const v=flight.vy-grade
        const remaining=(v+Math.sqrt(v*v+2*gravity*height))/gravity
        flight.duration=flight.elapsed+remaining
        flight.progress=Math.max(flight.progress,flight.elapsed/flight.duration)
      }else{
        const remainder=dt*(-height)/Math.max(.000001,flight.height-height)
        phase(flight,'land',recovery,remainder)
        flight.impact=Math.max(0,grade-flight.vy-gravity*remainder)
        flight.height=flight.vy=0
        touchdown=true
      }
    }else if(flight.elapsed+dt>=recovery)player.userData.flight=null
    else phase(flight,'land',recovery,flight.elapsed+dt)
  }

  function step(dt,{f,r,yaw,sprint,walk,aiming}){
    const active=player.userData.flight
    takeoff=touchdown=false
    const speed=(sprint?pace.sprint:walk?pace.walk:pace.run)/Math.max(1,Math.hypot(f,r))
    const s=Math.sin(yaw),c=Math.cos(yaw)
    // Ease into a new heading in velocity space, including short taps
    // and complete reversals. A launched runner retains most momentum.
    const response=1-Math.exp(-dt*(active?.phase==='air'?1.35:13.5))
    vx+=((f*s+r*c)*speed-vx)*response
    vz+=((r*s-f*c)*speed-vz)*response
    if(Math.hypot(vx,vz)<.025)vx=vz=0
    const {x,z}=p
    const previous=active?.phase==='air'?floor():0
    if(vx){
      p.x+=vx*dt
      if(blocked(p)){p.x=x;vx=0}
    }
    if(vz){
      p.z+=vz*dt
      if(blocked(p)){p.z=z;vz=0}
    }
    if(aiming)player.rotation.y=-yaw
    else if(vx||vz)player.rotation.y=Math.atan2(-vx,-vz)
    const base=floor()
    if(active)advanceJump(dt,base,previous)
    p.y=base+(active?.height??0)
    return Math.hypot(vx,vz)
  }
  reset()
  // The rig was assembled at the origin. Plant both shoes at the spawn
  // point before the first input, just as restore does on later trips.
  player.userData.animate?.(0)
  return {step,reset,jump,
    get airborne(){return player.userData.flight?.phase==='air'},
    get busy(){return !!player.userData.flight && flight.phase!=='land'},
    get touchdown(){return touchdown},
    get takeoff(){return takeoff}}
}
