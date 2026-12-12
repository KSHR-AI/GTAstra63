import {MathUtils} from 'three'

// Surface shared by the hood, belt moulding and tail. Keep panel joins
// in metres, even at the two distances where the doors are baked shut.
const {clamp,smoothstep}=MathUtils
const lobe=v=>Math.exp(-v*v)
export function roadsterLine(axle,arch,radius){
  function shoulder(z){
    // Rise above the wheel housings, dip past the driver's elbow and
    // turn down to the leading edge of the lights at the very front.
    return .804+.024*z+.046*lobe((z+axle)/.50)+.047*lobe((z-axle)/.45)
      -.027*lobe((z+.06)/.55)-.12*smoothstep(-z,1.57,2.22)-.069*smoothstep(z,1.72,2.19)
  }
  function sideX(z,y){
    const gap=Math.hypot(Math.abs(z)-axle,Math.max(0,y-radius))
    const end=clamp((Math.abs(z)-1.79)/.40,0,1)
    const wing=lobe((Math.abs(z)-axle)/.65)
    const edge=.65+.055*z
    const waist=lobe((y-edge)/.105)
    const scoop=lobe((z-.50)/.54)*lobe((y-.463)/.129)
    return .928+.044*wing-.111*end*end-.081*((y-.608)/.458)**2+
      .019*(1-smoothstep(gap,arch,arch+.116))+.022*waist-.069*scoop
  }
  // u runs from the centreline to the inner edge of the fender.
  function deck(z,u){
    const crown=z<0?.02-.06*lobe((z+1.55)/.54):.026-.036*lobe((z-1.39)/.37)
    return shoulder(z)+.075+(1-u*u)*(crown+.04*lobe((Math.abs(u)-.84)/.18))
  }
  return {roadster:true,shoulder,sideX,deck}
}
