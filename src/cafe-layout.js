import {MathUtils} from 'three'
import {height} from './street-surface.js'

// Local +x runs downhill along the shopfront's lettering, +z points out to
// Hyde. The floor clears the high end of the sloping sidewalk by 3 cm.
export const cafeX=14.36,cafeZ=90,cafeY=height(cafeX,cafeZ-5)+.18
export const threshold=1.65
const doorDepth=1.83
export const cafeAddress=(x,z)=>Math.abs(x-19.6)<.01 && z===cafeZ
export const atCafe=(x,z)=>x>=cafeX && x<=cafeX+8.7 && Math.abs(z-cafeZ)<=4.82

export const atCounter=(x,z)=>x>=17.1 && x<19.3 && Math.abs(z-cafeZ)<2.1

export function cafeInterior(x,z){
  return x<cafeX+8.7 && Math.abs(z-cafeZ)<4.82 ? MathUtils.smoothstep(x,14.1,15.45) : 0
}

// The same low ramp supports the geometry and the walking surface. Flared
// shoulders meet the original curb level along all three exposed edges.
export function cafeGround(x,z,sidewalk){
  const run=cafeX-x,across=Math.abs(z-cafeZ)
  if(run<=0)return atCafe(x,z)?cafeY:sidewalk
  const blend=MathUtils.clamp(Math.min(1-run/threshold,(1.58-across)/.54),0,1)
  return MathUtils.lerp(sidewalk,cafeY,blend)
}

// Called only inside the existing solid lot. Cut the door out of the front
// wall and keep both table rows and the behind-counter workspace solid.
export function cafeWall(x,z,r){
  const depth=x-cafeX,across=Math.abs(z-cafeZ)
  if(across>4.82-r || depth>4.93-r)return true
  if(depth < .11+r && across>.9-r)return true
  if(across>2.35-r && depth<4.28+r)return true
  // Clearance for the folded door and handle on the left jamb.
  if(depth<doorDepth+r && z<cafeZ-.83+r && z>cafeZ-1-r)return true
  return false
}

// The leaf swings inward. Include the camera probe on both sides of the
// glass and stop at the folded door and handle.
export function cafeThreshold(x,z){
  return x>cafeX-.27 && x<cafeX+doorDepth+.22 && Math.abs(z-cafeZ)<1.22
}

export function doorAngle(x,z){
  const distance=Math.hypot(Math.max(0,Math.abs(z-cafeZ)-.64),Math.max(cafeX-x,x-cafeX-1.82,0))
  return MathUtils.smoothstep(2.48-distance,0,1.82)*1.59
}
