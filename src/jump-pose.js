import { MathUtils } from 'three'

const {clamp,lerp,smoothstep}=MathUtils

// Keep running the street contact solver underneath the pose. Only blend
// away from it while clear of the street, then meet the incoming stride
// at heel strike, with the shoe already moving back at street speed.
export function jumpPose(hips,chest,head,limbs){
  let lead=1, air=false, run=0, load=0, sink=0, brace=0
  let plant=0, step=0, remaining=0
  const jump={advance,pushOff,pose,drop:0}
  function advance(flight,phase,stance,rate,restLead,dt){
    const wasAir=air
    air=flight?.phase==='air'
    if(!flight)return phase
    const {progress:t,elapsed,speed,impact}=flight
    const landing=flight.phase==='land'
    if(flight.phase==='lift' || (air && !wasAir)){
      // Project the stride to toe-off. Keep the loaded shoe through
      // stance, or shorten the incoming step if both feet would be up.
      const until=air?0:flight.duration-elapsed
      const strike=(phase+rate*until)%1
      const offset=strike%.5
      const next=offset>stance+.026
      const support=(strike<.5?1:-1)*(next?-1:1)
      lead=speed>.5?-support:restLead
      step=next?.13:(stance*.5-offset)*speed/Math.max(rate,.1)
    }
    run=air && !wasAir?smoothstep(speed,0,5.8):MathUtils.damp(run,smoothstep(speed,0,5.8),9,dt)
    plant=landing?0:air?1-smoothstep(t,.25,.4):smoothstep(t,0,.93)
    remaining=speed*(air?-elapsed:flight.duration-elapsed)
    if(air && t<=.5){
      // Carry a little of the last step into push-off, then suspend
      // the cycle. Resume at the same rate just before foot contact.
      phase=(phase+1-dt*rate*smoothstep(elapsed,0,.055))%1
    }else if(air || (wasAir && landing)){
      const until=air?.068*Math.tanh((flight.duration-elapsed)/.068):-elapsed
      phase=((lead>0?1:1.5)-rate*until)%1
    }

    // Wind up, extend through toe-off, then absorb the actual descent
    // speed. A short overshoot lets the knees settle after the rebound.
    load=landing?0:air?1-smoothstep(elapsed,-.035,.034):
      smoothstep(t,0,.65)*(1-smoothstep(t,.65,1.34))
    const absorb=Math.min(1,t/.285)
    sink=landing?absorb*(2-absorb)*(1-smoothstep(t,.285,.77))*clamp(impact/6,.55,1.27):0
    const soften=landing?1-smoothstep(t,0,.35):air?smoothstep(t,.78,1):0
    const settle=landing?Math.sin(Math.PI*clamp((t-.73)/.27,0,1))**2:0
    jump.drop=(.14-.057*run)*load+(.187-.064*run)*sink+.034*soften+.009*settle
    brace=landing?1-smoothstep(t,.06,.77):air?smoothstep(t,.52,.93):0
    return phase
  }

  function pushOff(leg,speed){
    if(!plant || speed<.6 || leg.s===lead)return
    const press=plant*smoothstep(speed,.6,1.4)
    if(leg.lift===0 && !air)return
    leg.step=lerp(leg.step,clamp(step+remaining,-.46,.425),press)
    leg.pitch*=1-press
    leg.lift*=1-press
  }

  function pose({progress:t,vy},aiming){
    const weight=air?smoothstep(t,0,.235)*(1-smoothstep(t,.72,1)):0
    const drive=smoothstep(vy,-2.8,4.2)
    const tuck=smoothstep(t,.075,.43)*(1-smoothstep(t,.47,.925))
    const reach=smoothstep(t,.54,.94)
    const twist=lead*(.075+.14*run)*(.63+.37*tuck)
    hips.position.y=lerp(hips.position.y,.92-.061*tuck,weight)
    hips.rotation.y=lerp(hips.rotation.y,twist,weight)
    chest.rotation.x=lerp(chest.rotation.x,-.077-.109*run-.157*tuck+.11*drive,weight)
    chest.rotation.x-=.234*load+(.276-.106*run)*sink
    if(!aiming){
      chest.rotation.y=lerp(chest.rotation.y,-2.12*twist,weight)
      chest.rotation.z=lerp(chest.rotation.z,-lead*(.036+.09*drive),weight)
      head.rotation.y=lerp(head.rotation.y,.9*twist,weight)
      head.rotation.z=lerp(head.rotation.z,-.68*chest.rotation.z,weight)
    }
    head.rotation.x=-.88*chest.rotation.x+weight*(.17*drive-.111)-.081*brace-.094*sink

    for(const {s,thigh,shin,foot,arm,fore} of limbs){
      const front=s===lead
      if(weight){
        // The free knee rises first. The trailing heel curls up toward
        // the seat slightly later, then unwinds as the lead leg reaches.
        const thighX=front?1.23+.23*run+.14*tuck-.76*reach:.28-.51*run+.57*tuck+.12*reach
        const shinX=front?-1.42-.55*tuck+.66*reach:-.9-.99*tuck-.42*reach
        thigh.rotation.x=lerp(thigh.rotation.x,thighX,weight)
        thigh.rotation.y=lerp(thigh.rotation.y,-twist-s*.105,weight)
        thigh.rotation.z=lerp(thigh.rotation.z,s*(.065+.082*tuck),weight)
        shin.rotation.x=lerp(shin.rotation.x,shinX,weight)
        const toe=front?-.34+.34*reach:-.58-.51*run-.185*drive
        foot.rotation.x=lerp(foot.rotation.x,clamp(toe-thighX-shinX,-.76,.55),weight)
        foot.rotation.y*=1-weight
        foot.rotation.z=lerp(foot.rotation.z,-s*.076,weight)
      }
      if(aiming && s===1)continue
      // Swing both arms on a standing jump. At speed, pump the arm
      // opposite the raised knee and open both elbows for balance.
      const swing=front?.94-1.8*run-.24*tuck:1.22-.46*tuck
      const elbow=front?.63-.22*run:1.24-.29*tuck
      arm.rotation.x=lerp(arm.rotation.x,swing,weight)-.43*load
      arm.rotation.z=lerp(arm.rotation.z,s*(.345+.24*tuck),weight)+s*.12*load
      fore.rotation.x=lerp(fore.rotation.x,elbow,weight)
      arm.rotation.x=lerp(arm.rotation.x,-.23-(front?.43:-.35)*run,.79*brace)-.27*sink
      arm.rotation.z=lerp(arm.rotation.z,s*(.88-.26*run),brace)
      fore.rotation.x=lerp(fore.rotation.x,.47+.26*run,brace)
    }
  }
  return jump
}
