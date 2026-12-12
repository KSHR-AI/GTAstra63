// A save references the stable spawn order, so moving traffic can resume around
// a car the player left behind. Reject the entire record before mutating a scene.
import {cableStops} from './cable-line.js'
const key='astra.free-roam'
const version=1
const validPosition=(v,limit)=>v && Number.isFinite(v.x)&&Math.abs(v.x)<=300 &&
  Number.isFinite(v.z)&&v.z>=limit && v.z<=300
const position=({x,z})=>({x,z})

export function snapshot({cars,player,ride,yaw,pitch,time,cable,recent,inside}){
  return {
    version, savedAt:Date.now(), time, yaw, pitch, ride:cars.indexOf(ride),
    ...(cable?{cable}:{}),
    ...(recent?{recent:recent.slice()}:{}),
    ...(typeof inside==='boolean'?{inside}:{}),
    player:position(ride?ride.p:player.position),
    cars:cars.map(({p,a,auto,velocity})=>({...position(p),a,auto,velocity:velocity??0}))
  }
}

export function validSave(data,count){
  if(!data || data.version!==version || !Array.isArray(data.cars) || data.cars.length!==count)return false
  if(![data.time,data.yaw,data.pitch,data.savedAt].every(Number.isFinite) || data.time<0 ||
    Math.abs(data.pitch)>1 || !validPosition(data.player,-370))return false
  if(!Number.isInteger(data.ride) || data.ride < -1 || data.ride>=count)return false
  if(data.ride!==-1 && data.cars[data.ride]?.auto!==0)return false
  if(data.inside!==undefined && typeof data.inside!=='boolean')return false
  if(data.recent!==undefined){
    const list=data.recent
    if(!Array.isArray(list)||list.length>count||list.length!==new Set(list).size||
      list.some(id=>!Number.isInteger(id)||id<0||id>=count||id===data.ride||data.cars[id]?.auto!==0))return false
  }
  if(data.cable!==undefined){
    const c=data.cable
    if(data.ride!==-1||!c||!cableStops.some(s=>s.name===c.stop)||
      c.destination!==undefined&&!cableStops.some(s=>s.name===c.destination)||
      ![1,-1].includes(c.direction)||![1,-1].includes(c.side)||typeof c.exterior!=='boolean')return false
  }
  return data.cars.every(c=>validPosition(c,-290)&&Number.isFinite(c.a)&&
    Number.isFinite(c.auto)&&c.auto>=0&&c.auto<=40&&Number.isFinite(c.velocity)&&Math.abs(c.velocity)<=45)
}

// The added bays are along Hyde. Offer the original spot first, then the
// closest free bay on the same curb. Stay 16 m clear of every junction.
function* availableBays(spot){
  yield {...spot}
  const bays=[]
  for(let block=-300;block<300;block+=60){
    for(let z=block+16;z<=block+44;z+=7)bays.push(z)
  }
  bays.sort((a,b)=>Math.abs(a-spot.z)-Math.abs(b-spot.z))
  for(const z of bays)yield {...spot,z}
  for(const z of bays)yield {...spot,x:-spot.x,z,a:spot.a===0?Math.PI:0}
}

// Only append vehicles introduced after this save. Keep existing IDs,
// positions and the original on-disk snapshot intact until the next save.
function upgrade(data,count,initial){
  if(validSave(data,count))return data
  const size=data?.cars?.length
  if(![59,60].includes(count)||![55,59].includes(size)||size>=count||
    !validSave(data,size)||initial?.cars?.length!==count)return null
  for(const spot of initial.cars.slice(size)){
    let parked
    for(const bay of availableBays(spot)){
      if(Math.hypot(bay.x-data.player.x,bay.z-data.player.z)<3)continue
      if(data.cars.some(c=>Math.abs(c.x-bay.x)<3.4 && Math.abs(c.z-bay.z)<4.7))continue
      parked=bay
      break
    }
    if(!parked)return null
    data.cars.push(parked)
  }
  return validSave(data,count)?data:null
}

export function loadSave(count,initial){
  try{
    const data=JSON.parse(localStorage.getItem(key))
    return upgrade(data,count,initial)
  }catch{return null}
}

export function writeSave(state){
  const data=snapshot(state)
  if(!validSave(data,state.cars.length))return false
  try{localStorage.setItem(key,JSON.stringify(data));return true}catch{return false}
}

// Keep a one-use, tab-local resume point for an explicitly requested update.
// A failed installation, duplicate tab or ordinary visit must not replace a save.
const resumeKey='astra.updating'
export function stageRestart(state,build){
  const save=snapshot(state)
  if(!validSave(save,state.cars.length))return false
  try{
    sessionStorage.setItem(resumeKey,JSON.stringify({build,save}))
    return true
  }catch{return false}
}

export function resumeRestart(count,build,initial){
  try{
    const item=sessionStorage.getItem(resumeKey)
    if(!item)return null
    sessionStorage.removeItem(resumeKey)
    const entry=JSON.parse(item)
    if(entry.build===build)return null
    const age=Date.now()-entry.save.savedAt
    return age>=0&&age<180000?upgrade(entry.save,count,initial):null
  }catch{return null}
}
