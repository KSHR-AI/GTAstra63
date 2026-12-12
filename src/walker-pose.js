import {Vector3} from 'three'
import {ground,clamp} from './world.js'

const sole = new Vector3()

// The simplified pedestrian skeleton shares the player's shoe dimensions.
// Estimate camber across the stance, then place the loaded shoe on the
// actual paving. Bending the hips preserves the animated swing of both legs.
function plant(rig,weight,x,z,sin,cos,scale) {
  const roll = Math.atan((ground(x+.11*cos,z-.11*sin)-ground(x-.11*cos,z+.11*sin))/.22)
  let gap = Infinity
  for (const foot of rig.feet) {
    foot.rotation.z += roll*weight
    foot.localToWorld(sole.set(0,-.086,-.05))
    gap = Math.min(gap,sole.y-ground(sole.x,sole.z))
  }
  rig.hips.position.y += weight*clamp((.004-gap)/scale,-.09,.09)
}

export function poseWalker(n,dt,time,dx,dz,heading,glance,range) {
  const {p,obj} = n
  const length = Math.hypot(dx,dz)
  const yaw = length>dt*.05 && n.curbAt===undefined ? Math.atan2(-dx,-dz) : heading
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
  const grade = (ground(p.x-.32*s,p.z-.32*c)-ground(p.x+.32*s,p.z+.32*c))/.64
  const scale = obj.scale?.y ?? 1
  obj.userData.animate(time,length/(dt*scale),false,false,grade)
  if (!obj.getObjectByName || n.stun) return
  n.rig ??= {
    hips:obj.getObjectByName('hips'),head:obj.getObjectByName('head'),
    chest:obj.getObjectByName('chest'),feet:[-1,1].map(i=>obj.getObjectByName('foot'+i))
  }
  const rig = n.rig
  if (!rig.head || !rig.chest || !rig.hips || !rig.feet[0] || !rig.feet[1]) return
  rig.head.rotation.y += .78*glance
  rig.chest.rotation.y += .2*glance
  if (range<36*36) plant(rig,clamp((1296-range)/720,0,1),p.x,p.z,s,c,scale)
}
