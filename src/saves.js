// A save references the stable spawn order, so moving traffic can resume around
// a car the player left behind. Reject the entire record before mutating a scene.
const key='astra.free-roam'
const version=1
const validPosition=(v,limit)=>v && Number.isFinite(v.x)&&Math.abs(v.x)<=300 &&
  Number.isFinite(v.z)&&v.z>=limit && v.z<=300
const position=({x,z})=>({x,z})

export function snapshot({cars,player,ride,yaw,pitch,time}){
  return {
    version, savedAt:Date.now(), time, yaw, pitch, ride:cars.indexOf(ride),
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
  return data.cars.every(c=>validPosition(c,-290)&&Number.isFinite(c.a)&&
    Number.isFinite(c.auto)&&c.auto>=0&&c.auto<=40&&Number.isFinite(c.velocity)&&Math.abs(c.velocity)<=45)
}

export function loadSave(count){
  try{
    const data=JSON.parse(localStorage.getItem(key))
    return validSave(data,count)?data:null
  }catch{return null}
}

export function writeSave(state){
  const data=snapshot(state)
  if(!validSave(data,state.cars.length))return false
  try{localStorage.setItem(key,JSON.stringify(data));return true}catch{return false}
}
