import {Vector3} from 'three'

// Sample the animated shoe in world space, using the sole datum shared
// with the contact shadows and the replay logger. A shoe must leave the
// ground before it can sound again, including when a wall stops the root.
export function footfalls(player,ground){
  const feet=[-1,1].map(side=>({side,node:player.getObjectByName('foot'+side),p:new Vector3()}))
  let silence
  function reset(){
    silence=0
    for(const foot of feet){
      foot.gap=0
      foot.armed=false
      foot.dropping=0
    }
  }
  function sample(dt,speed,landing,wet,reduced){
    const flight=player.userData.flight
    let strike
    silence=Math.max(0,silence-dt)
    for(const foot of feet){
      const {p,node}=foot
      node.localToWorld(p.set(0,-.086,-.054))
      const gap=p.y-ground(p.x,p.z)
      if(landing){
        if(!strike||gap<strike.gap)strike=foot
      }else if((flight&&flight.phase!=='land')||speed<.15){
        foot.armed=false
      }else if(gap>.045){
        foot.armed=true
      }else if(gap<.017&&foot.armed){
        if(!silence&&(!strike||gap<strike.gap))strike=foot
        foot.armed=false
      }
      foot.dropping=Math.max(0,(foot.gap-gap)/dt,foot.dropping*.68)
      foot.gap=gap
    }
    if(!strike)return
    const {side,node,p}=strike
    const basis=node.matrixWorld.elements
    silence=landing ? .13 : .105
    return {x:p.x,y:p.y-strike.gap,z:p.z,a:Math.atan2(-basis[8],basis[10]),
      side,speed,impact:landing?flight.impact:Math.min(4,strike.dropping),landing,wet,reduced}
  }
  reset()
  return {sample,reset}
}
