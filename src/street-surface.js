import { MathUtils } from 'three'
import {southGrade,southWidth} from './south-ridge.js'

// Height along Hyde, then the fraction of that height on each parallel street.
const hill = [
  [-300,0],[-285,0],[-250,1.5],[-230,2],[-190,7],[-170,8],
  [-130,15],[-110,16],[-70,25],[-50,26],[-10,37],[10,38],
  [50,49.9],[70,53.78],[110,51.42],[130,49],[170,42],[190,41],
  [230,36],[250,35],[300,27]
]
const ridge = [.58,.68,.75,.88,.98,1,.94,.8,.65,.55,.46].map((h,i)=>[i*60-300,h])

// Parabolic vertical curves meet both straight grades tangentially, eight
// metres either side of a grade break. Keep the promenade completely flat.
function profile(keys) {
  const slopes = keys.slice(1).map(([x,h],i)=>(h-keys[i][1])/(x-keys[i][0]))
  return x => {
    let i = 0
    while(i < slopes.length-1 && x > keys[i+1][0]) i++
    let h = keys[i][1] + slopes[i]*(x-keys[i][0])
    const nearest = x-keys[i][0] < 8 ? i : i+1
    if(nearest > 0 && nearest < slopes.length && keys[nearest][0] !== -285) {
      const d = 8-Math.abs(x-keys[nearest][0])
      if(d > 0) h += (slopes[nearest]-slopes[nearest-1])*d*d/32
    }
    return h
  }
}

const longitudinal = profile(hill), lateral = profile(ridge)
export function height(x,z) {
  return z <= -285 ? 0 : (z>300&&(Math.abs(x)<=southWidth||z>315)?southGrade(z):longitudinal(z))*lateral(MathUtils.clamp(x,-300,300))
}

// Hyde meets the seawall at street level. The six-metre opening rises
// to the promenade over two metres, with a one-metre flare at each end.
export function promenadeRise(x,z) {
  return .15*Math.min(1,(-286-z)/2+Math.max(0,Math.abs(x)-3))
}

// Distances inward from the two nearest curb faces. Lower the corner
// around the crossing, with two metre runs and flared sides.
export function sidewalkRise(dx,dz) {
  const run = Math.min(dx,dz)/2
  const flare = Math.max(0,Math.max(dx,dz)-3)
  return .15*Math.min(1,run+flare)
}

// Put samples closest together on the tightest vertical curves. Share the
// cuts across adjacent surfaces, including the edges of markings.
function cuts(keys,threshold) {
  const samples = new Set()
  for(let x=-300;x<=300;x+=4) samples.add(x)
  for(let i=1;i<keys.length-1;i++) {
    const [x,y]=keys[i], [l,a]=keys[i-1], [r,b]=keys[i+1]
    const change=Math.abs((b-y)/(r-x)-(y-a)/(x-l))
    const spacing=change<threshold?2:1
    for(let u=x-8;u<=x+8;u+=spacing) samples.add(u)
  }
  return [...samples].sort((a,b)=>a-b)
}
const rows = cuts(hill,.13), cols = cuts(ridge,1)
function span(samples,a,b) {
  const points = [a]
  for(const x of samples) {
    if(x >= b) break
    if(x > a) points.push(x)
  }
  points.push(b)
  return points
}
export const crossCuts = (left,right)=>span(cols,left,right)
export const gradeCuts = (front,back)=>span(rows,front,back)

export const pathCenter = (x,z)=>x+8*Math.sin(z*Math.PI/9)
export const isDrive = (x,z)=>x===-30 && (z===-30 || z===-90)
export const driveHalfWidth = 4.25
export function windingCenter(z) {
  if(z<=-120 || z>=0) return -30
  const local = z-(z<-60 ? -90 : -30)
  // Cosine arcs meet with a common horizontal tangent at each apex.
  // The outside bends are shallower to allow room to line up at each exit.
  const t = Math.abs(local)
  if(t>=22) return -30
  const offset = t<=5 ? 3.8*Math.sin(t*Math.PI/10)
    : t<=15 ? .45+3.35*Math.cos((t-5)*Math.PI/10)
    : -1.45*(1+Math.cos((t-15)*Math.PI/7))
  return -30+Math.sign(local)*offset
}

// Both sides of the approach flatten at the junction and at the garden.
export const apron = 6.25
export function pavementRise(x,z,a,b) {
  const dx = Math.abs(x-a), dz = Math.abs(z-b)
  if(isDrive(a,b) && dx<=apron+1 && dz>=18) {
    const ramp = .15*MathUtils.smoothstep(22-dz,0,4)
    return MathUtils.lerp(ramp,.15,Math.max(0,dx-apron))
  }
  return sidewalkRise(22-dx,22-dz)
}
export function driveRise(z,b) {
  return .166*MathUtils.smoothstep(22-Math.abs(z-b),0,4)
}

// A low wall runs from the edge of each garden to the inside of a bend.
export const terraces=[]
for(const a of [-30,30]) for(const b of [-30,-90]) {
  const drive=isDrive(a,b)
  for(let k=-13.5;k<18;k+=9) {
    const z=b+k
    const center=drive?windingCenter(z):pathCenter(a,k)
    const sign=Math.sign(center-a)
    const start=a-sign*16, end=center-sign*((drive?driveHalfWidth:2)+1.2)
    terraces.push({left:Math.min(start,end),right:Math.max(start,end),front:z,back:z+.32})
  }
}
