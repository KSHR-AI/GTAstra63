// Static footprints belong to the generated world, independent of which
// instances the camera can see. Each 8 m cell stores footprint centres once.
const cells=new Map()
const cell=v=>Math.floor(v/8)
const key=(i,j)=>i+j*128 // The city is less than 128 cells wide.
let reach=0

export function resetObstacles(){
  cells.clear()
  nearby.length=contacts.length=0
  reach=0
}

// halfZ extends the centre line along Z, e.g. for a slatted pier bench.
export function record(x,z,radius,halfZ=0,top=Infinity){
  const id=key(cell(x),cell(z))
  if(!cells.has(id))cells.set(id,[])
  cells.get(id).push({x,z,radius,halfZ,top})
  reach=Math.max(reach,radius+halfZ)
}

// Keep traffic's nearby list intact while it tries alternative walking steps.
const nearby=[], contacts=[]
export function obstaclesNear(x,z,range,result=nearby){
  result.length=0
  const span=range+reach
  for(let j=cell(z-span);j<=cell(z+span);j++){
    for(let i=cell(x-span);i<=cell(x+span);i++){
      const props=cells.get(key(i,j))
      if(!props)continue
      for(const prop of props){
        const dx=x-prop.x, dz=Math.max(0,Math.abs(z-prop.z)-prop.halfZ)
        if(dx*dx+dz*dz<(range+prop.radius)**2)result.push(prop)
      }
    }
  }
  return result
}

export function hitsObstacle(x,z,r,heading=0,base=-Infinity,hit){
  if(!cells.size)return false
  if(r<=1){
    for(const object of obstaclesNear(x,z,r,contacts))if(object.top>=base)return true
    return false
  }

  // Match traffic's vehicle capsule. The 2.2 m clearance used for buildings
  // would otherwise catch parallel-parked cars on poles along the curb.
  const half=1.25, width=.98
  const s=Math.sin(heading), c=Math.cos(heading)
  for(const prop of obstaclesNear(x,z,half+width,contacts)){
    const dx=prop.x-x
    let dz=prop.z-z
    if(prop.halfZ){
      // Find the closest point along an extended prop. Use the car spine's
      // crossing with its vertical line, clamped to both finite segments.
      const along=s ? Math.max(-half,Math.min(half,dx/s)) : 0
      dz=Math.max(dz-prop.halfZ,Math.min(dz+prop.halfZ,-along*c))
    }
    const lateral=dx*c+dz*s
    const overhang=Math.max(0,Math.abs(dx*s-dz*c)-half)
    if(lateral*lateral+overhang*overhang<(width+prop.radius)**2){
      if(hit){
        hit.kind='prop'
        hit.other={x:prop.x,z:z+dz,radius:prop.radius,top:prop.top}
      }
      return true
    }
  }
  return false
}
