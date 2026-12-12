import {MathUtils} from 'three'
import {height} from './street-surface.js'

// Origin at the cut-off corner of the lot. The auditorium faces east.
// Measure the threshold along its diagonal, perpendicular to the two leaves.
export const houseX=14.72,houseZ=74.72
export const houseY=height(15.67,75.67)+.274
export const rampLength=1.67
const {smoothstep,clamp,lerp}=MathUtils
const across=(x,z)=>Math.abs((x-houseX)-(z-houseZ))*Math.SQRT1_2
const depth=(x,z)=>(x-houseX+z-houseZ-2)*Math.SQRT1_2

export function atPaloma(x,z){
  return x>=houseX&&x<=houseX+9.86&&z>=houseZ&&z<=houseZ+9.86&&depth(x,z)>=0
}

export function palomaGround(x,z,sidewalk){
  if(atPaloma(x,z))return houseY
  const d=depth(x,z)
  if(d>=0||d<=-rampLength)return sidewalk
  const blend=clamp(Math.min(1+d/rampLength,(1.41-across(x,z))/.32),0,1)
  return lerp(sidewalk,houseY,blend)
}

// Called inside the old solid block for people and cameras only.
// Leave the continuous side aisles and central walkway clear.
export function palomaWall(x,z,r){
  const u=x-houseX,v=z-houseZ
  if(depth(x,z)<.55+r)return across(x,z)>.952-r
  if(u<.19+r||v<.19+r||u>8.16-r||v>9.67-r)return true
  if(u<1.12+r&&v>6.17-r&&v<9.35+r)return true
  if(u>6.1-r&&u<6.5+r&&Math.abs(v-7.38)<.32+r)return true
  const side=Math.abs(v-4.93)
  return u>2.62-r&&u<6.14+r&&side>.75-r&&side<3.47+r
}

export function palomaApproach(x,z){
  if(x<houseX-2||z<houseZ-2||x>houseX+9.86||z>houseZ+9.86)return 0
  if(atPaloma(x,z))return 1
  const d=depth(x,z)
  return smoothstep(d,-2.45,-.26)*(1-smoothstep(across(x,z),.88,1.99))
}

export function palomaThreshold(x,z){
  return x>houseX-.25&&z>houseZ-.25&&x<houseX+2.25&&z<houseZ+2.25&&
    Math.abs(depth(x,z))<.24
}

export function palomaDoor(x,z){
  const distance=Math.hypot(depth(x,z)-.34,Math.max(0,across(x,z)-.55))
  return 1-smoothstep(distance,.93,2.63)
}

export function palomaRoom(x,z){
  return atPaloma(x,z)?smoothstep(depth(x,z),0,1.54):0
}

export function canWatch(x,z){
  return atPaloma(x,z)&&depth(x,z)>1.05
}
