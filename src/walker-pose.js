import {Vector3} from 'three'
import {ground,height,clamp} from './world.js'

const sole = new Vector3()

// Absorb a sharp change in paving with the knee. Keep the ankle's
// forward reach and the sole angle while the hips follow the step.
function flex(foot,dy){
  const shin=foot.parent,thigh=shin.parent
  const a=-shin.position.y,b=-foot.position.y
  const upper=thigh.rotation.x,lower=upper+shin.rotation.x
  const reach=a*Math.sin(upper)+b*Math.sin(lower)
  const extension=Math.sqrt(Math.max(0,(a+b)**2-reach**2))
  const drop=Math.min(extension,a*Math.cos(upper)+b*Math.cos(lower)+dy)
  const bend=Math.acos(clamp((reach*reach+drop*drop-a*a-b*b)/(2*a*b),-1,1))
  const pitch=Math.atan2(reach,drop)+Math.atan2(b*Math.sin(bend),a+b*Math.cos(bend))
  thigh.rotation.x=pitch
  shin.rotation.x=-bend
  foot.rotation.x+=lower-pitch+bend
}

// The simplified pedestrian skeleton shares the player's shoe dimensions.
// Estimate camber across the stance, then place the loaded shoe on the
// actual paving. Bending the hips preserves the animated swing of both legs.
function plant(rig,weight,x,z,sin,cos,scale,dt,time) {
  const roll = Math.atan((ground(x+.11*cos,z-.11*sin)-ground(x-.11*cos,z+.11*sin))/.22)
  let gap = Infinity
  for (const foot of rig.feet) {
    foot.rotation.z += roll*weight
    foot.localToWorld(sole.set(0,-.086,-.05))
    gap = Math.min(gap,sole.y-ground(sole.x,sole.z))
  }
  const root=rig.hips.parent.position.y
  const target=root+rig.hips.position.y*scale+weight*clamp(.004-gap,-.09*scale,.115*scale)
  // The collision root can climb the full curb in one tick. Follow the
  // change in world height over several ticks and let the legs absorb it.
  const travel=target-rig.height
  const limit=dt*2.4
  const continuous=time>rig.time && time-rig.time<dt*1.5 && Math.abs(travel)<.4
  const delta=continuous ? clamp(travel,-limit,limit)-travel:0
  if(delta)for(const foot of rig.feet)flex(foot,delta/scale)
  rig.height=target+delta
  rig.time=time
  rig.hips.position.y=(rig.height-root)/scale
}

export function poseWalker(n,dt,time,dx,dz,heading,glance,range,reaction) {
  const {p,obj} = n
  const length = Math.hypot(dx,dz)
  let yaw = length>dt*.05 && n.curbAt===undefined ? Math.atan2(-dx,-dz) : heading
  if(reaction){
    const delta=reaction.yaw-yaw
    yaw+=reaction.weight*Math.atan2(Math.sin(delta),Math.cos(delta))
    const lead=reaction.yaw-(n.facing??yaw)
    glance=clamp(Math.atan2(Math.sin(lead),Math.cos(lead)),-.94,.94)*reaction.weight
  }
  // Keep updating heading when out of view. During a U-turn
  // the walker rotates on the spot before taking the first return step.
  const error = yaw-(n.facing ?? yaw)
  const rate = n.panic ? 9 : 4.2
  n.facing = (n.facing ?? yaw)+clamp(Math.atan2(Math.sin(error),Math.cos(error)),-rate*dt,rate*dt)
  obj.visible = range<84*84
  if (!obj.visible) return
  obj.userData.setRange?.(range)
  obj.rotation.y = n.facing
  obj.rotation.x = Math.min(1.53,n.stun*4)
  const s = Math.sin(n.facing), c = Math.cos(n.facing)
  const ahead=ground(p.x-.32*s,p.z-.32*c),behind=ground(p.x+.32*s,p.z+.32*c)
  // Keep the underlying street pitch while the feet straddle a step.
  const curb=Math.abs((ahead+behind)*.5-p.y+.02)>.04
  const grade=curb ? (height(p.x-.32*s,p.z-.32*c)-height(p.x+.32*s,p.z+.32*c))/.64 : (ahead-behind)/.64
  const scale = obj.scale?.y ?? 1
  obj.userData.animate(time,length/(dt*scale),false,false,grade)
  if (!obj.getObjectByName || n.stun) return
  n.rig ??= {
    hips:obj.getObjectByName('hips'),head:obj.getObjectByName('head'),
    arm:obj.getObjectByName('arm1'),fore:obj.getObjectByName('fore1'),
    chest:obj.getObjectByName('chest'),feet:[-1,1].map(i=>obj.getObjectByName('foot'+i))
  }
  const rig = n.rig
  if (!rig.head || !rig.chest || !rig.hips || !rig.feet[0] || !rig.feet[1]) return
  rig.head.rotation.y += .78*glance
  rig.chest.rotation.y += .2*glance
  if(reaction && rig.arm && rig.fore){
    rig.chest.rotation.x-=.2*reaction.recoil
    rig.arm.rotation.x+=.92*reaction.recoil
    rig.fore.rotation.x+=1.23*reaction.recoil
    rig.head.rotation.x-=.16*reaction.weight
  }
  if (range<36*36) plant(rig,clamp((1296-range)/720,0,1),p.x,p.z,s,c,scale,dt,time)
}
