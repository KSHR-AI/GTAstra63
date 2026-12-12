import {block,parks,wall} from './world.js'

// Sample the collision footprints at ear height. Garden terraces, map
// boundaries and the invisible barrier around the pier do not stop sound.
// The 4 m transition around a facade lets sound open up around its edge.
export function exposure(p,x,z) {
  const dx=x-p.x, dz=z-p.z
  const steps=Math.ceil(Math.hypot(dx,dz)/2)
  if(steps<2)return 1
  const sx=dz/steps, sz=-dx/steps
  let clear=3
  for(let i=1;i<steps;i++){
    const a=p.x+dx*i/steps, b=p.z+dz*i/steps
    if(b< -283||b>291||Math.abs(a)>291)continue
    // Only zero-radius probes ignore street furniture.
    const hits=wall(a,b)+wall(a+sx,b+sz)+wall(a-sx,b-sz)
    if(!hits||parks.has(block(a)+','+block(b)))continue
    if(hits===3)return 0
    clear=Math.min(clear,3-hits)
  }
  return clear/3
}

export function bayExposure(p) {
  if(p.z<=-276)return 1
  // A broad source across the seawall. Even when one corner is occluded,
  // a straight downhill street can still carry surf and harbor horns.
  return .6*exposure(p,p.x,-285)+.2*exposure(p,p.x-16,-285)+.2*exposure(p,p.x+16,-285)
}

export function streetExposure(p) {
  return (exposure(p,p.x-42,p.z)+exposure(p,p.x+42,p.z)
    +exposure(p,p.x,p.z-42)+exposure(p,p.x,p.z+42))*.25
}

// Keep each texture and the timing of each distant emitter independent.
export function seeded(seed) {
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
