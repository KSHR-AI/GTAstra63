// A save references the stable spawn order, so moving traffic can resume around
// a car the player left behind. Reject the entire record before mutating a scene.
import {cableStops} from './cable-line.js'
const key='astra.free-roam'
const version=1
const validPosition=(v,limit)=>v && Number.isFinite(v.x)&&Math.abs(v.x)<=300 &&
  Number.isFinite(v.z)&&v.z>=limit && v.z<=300
const position=({x,z})=>({x,z})

export function snapshot({cars,player,ride,yaw,pitch,time,cable}){
  return {
    version, savedAt:Date.now(), time, yaw, pitch, ride:cars.indexOf(ride),
    ...(cable?{cable}:{}),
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
  if(data.cable!==undefined){
    const c=data.cable
    if(data.ride!==-1||!c||!cableStops.some(s=>s.name===c.stop)||
      c.destination!==undefined&&!cableStops.some(s=>s.name===c.destination)||
      ![1,-1].includes(c.direction)||![1,-1].includes(c.side)||typeof c.exterior!=='boolean')return false
  }
  return data.cars.every(c=>validPosition(c,-290)&&Number.isFinite(c.a)&&
    Number.isFinite(c.auto)&&c.auto>=0&&c.auto<=40&&Number.isFinite(c.velocity)&&Math.abs(c.velocity)<=45)
}

// The first district had 55 vehicles. Keep their saved positions, even
// when somebody has left a car in one of the new parking spots on Hyde.
function addParking(data,initial){
  for(const spot of initial.cars.slice(55)){
    let parked
    for(const offset of [0,60,-60,120,-120,180,-180,240,-240]){
      const z=spot.z+offset
      if(Math.abs(z)>280 || Math.hypot(spot.x-data.player.x,z-data.player.z)<3)continue
      if(data.cars.some(c=>Math.abs(c.x-spot.x)<3.4 && Math.abs(c.z-z)<4.7))continue
      parked={...spot,z}
      break
    }
    if(!parked)return false
    data.cars.push(parked)
  }
  return true
}

export function loadSave(count,initial){
  try{
    const data=JSON.parse(localStorage.getItem(key))
    if(count===59 && initial && validSave(data,55) && !addParking(data,initial))return null
    return validSave(data,count)?data:null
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

export function resumeRestart(count,build){
  try{
    const item=sessionStorage.getItem(resumeKey)
    if(!item)return null
    sessionStorage.removeItem(resumeKey)
    const entry=JSON.parse(item)
    if(entry.build===build||!validSave(entry.save,count))return null
    const age=Date.now()-entry.save.savedAt
    return age>=0&&age<180000?entry.save:null
  }catch{return null}
}
