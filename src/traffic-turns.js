// Local drivers circulate clockwise around rectangular groups of blocks.
// The stable district slots keep the same routes after loading an old trip.
// Hyde is only ever a west edge, so its southbound rail lane stays clear.
const quarter = Math.PI/2, radius = 6
const length = quarter*radius
const routes = new Map()

function circuit(ids,west,north,east,south) {
  const corners = rectangle(west,north,east,south)
  for (const id of ids) routes.set(id,corners)
}
function rectangle(west,north,east,south){
  return [
    corner(west,north,0,-1),corner(east,north,1,0),
    corner(east,south,0,1),corner(west,south,-1,0)
  ]
}
function corner(x,z,dx,dz) {
  // The two lane centrelines have slightly different offsets.
  const cx = x-(dx+dz)*(radius+3.4)
  const cz = z+(dx-dz)*(radius+3.2)
  const a = Math.atan2(dx,-dz)
  const inset = radius+(dx ? 3.4 : 3.2)
  const path = {cx,cz,dx,dz,inset,probes:[]}
  for (let s=0; s<=length+7; s+=1.5) {
    const p = {}
    const yaw = turnPoint(p,path,s,a)
    path.probes.push({s,p,a:yaw})
  }
  return path
}

// Pedestrians walking parallel to the approach can enter the exit lane
// from either side. Let them keep walking without blocking the crosswalk.
export function crossingRoom({cx,cz,dx,dz,inset},n) {
  const x = n.p.x-cx, z = n.p.z-cz
  const along = z*dx-x*dz
  const side = x*dx+z*dz-radius
  const toward = side*n.dir*(n.alongX ? dx : dz)<0
  // Allow for people walking into the lane during braking. Ignore people
  // waiting at either curb until they actually enter the crosswalk.
  const crossing = Math.abs(x*dx+z*dz-inset)<8.5
  if (along>=-1.5 && along<6 && Math.abs(side)<(toward && crossing ? 6.5 : 1.85)) return length+along-4
  return Infinity
}

circuit([5,59],-240,120,-120,240)
circuit([17,71],-120,-180,-60,-60)
circuit([26],0,-60,60,0)
circuit([29],0,60,120,120)
circuit([32,80],0,0,60,120)
circuit([83],0,120,60,180)
circuit([33,87],120,-60,180,60)
circuit([38],60,120,120,240)
circuit([92],60,-240,120,-120)
circuit([41,95],120,-180,240,-60)
circuit([47,101],180,-60,240,120)

// Signed metres from the entry tangent. A position on the arc is entirely
// specified by its yaw and pivot, including when restored at zero speed.
const ridgeCircuit=rectangle(-60,360,60,480)

export function localTurn(id,c) {
  const route = c.ridge ? ridgeCircuit : routes.get(id)
  if (!route) return
  const arm = Math.floor((c.a+1e-8)/quarter)
  const path = route[(arm%4+4)%4]
  const {cx,cz,dx,dz} = path
  const x = c.p.x-cx, z = c.p.z-cz
  const entry = arm*quarter
  const s = (c.a-entry)*radius
  if (s>1e-7) {
    if (Math.abs(x+radius*Math.cos(c.a))<1e-6 && Math.abs(z+radius*Math.sin(c.a))<1e-6)
      return {path,entry,s}
    return
  }
  const along = x*dx+z*dz
  if (along>=-18 && along<=0 && Math.abs(x*dz-z*dx-radius)<1e-6)
    return {path,entry,s:along}
}

// Spend any remainder of the tick on the exit tangent.
export function turnPoint(point,path,s,entry) {
  const a = entry+Math.min(s,length)/radius
  const tail = Math.max(0,s-length)
  point.x = path.cx-radius*Math.cos(a)-path.dz*tail
  point.z = path.cz-radius*Math.sin(a)+path.dx*tail
  return a
}
