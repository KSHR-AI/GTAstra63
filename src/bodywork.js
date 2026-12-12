// Store small local contacts, independent of which mesh or LOD is active.
const limit=6
const clamp=(value,max)=>Math.max(-max,Math.min(max,value))
export const copyDamage=marks=>marks.map(({x,z,force})=>({x,z,force}))
export const validDamage=marks=>Array.isArray(marks)&&marks.length<=limit&&marks.every(m=>
  m&&Number.isFinite(m.x)&&Math.abs(m.x)<=1.15&&Number.isFinite(m.z)&&Math.abs(m.z)<=2.5&&
  Number.isFinite(m.force)&&m.force>=0&&m.force<=1)

export function panelContact(car,hit){
  const s=Math.sin(car.a),c=Math.cos(car.a)
  const dx=hit.x-car.p.x,dz=hit.z-car.p.z
  const x=c*dx+s*dz,z=-s*dx+c*dz
  return Math.abs(z)>1.69
    ? {x:clamp(x,.94),z:Math.sign(z)*2.24,force:hit.force}
    : {x:Math.sign(x)*.96,z:clamp(z,1.91),force:hit.force}
}

// Repeated pressure against one surface should not use all six slots or
// rebuild a mesh on each tick. Keep the strongest strikes on each car.
export function addDamage(marks=[],mark){
  if(mark.force<.11)return marks
  let slot=marks.findIndex(m=>Math.hypot(m.x-mark.x,m.z-mark.z)<.55)
  if(slot<0&&marks.length>=limit)
    slot=marks.reduce((lowest,m,i)=>m.force<marks[lowest].force?i:lowest,0)
  if(slot<0)return [...marks,mark]
  if(marks[slot].force>=mark.force)return marks
  return marks.with(slot,mark)
}
