// A save references the stable spawn order, so moving traffic can resume around
// a car the player left behind. Reject the entire record before mutating a scene.
import {copyDamage,validDamage} from './bodywork.js'
import {cableStops} from './cable-line.js'
import {hitsObstacle} from './obstacles.js'
import {rates} from './city-time.js'
import {coastDuration} from './coastal-weather.js'
import {southPosition} from './south-ridge.js'
const key='astra.free-roam'
const version=1
const validPosition=(v,limit)=>v && Number.isFinite(v.x) &&
  Number.isFinite(v.z)&&v.z>=limit && southPosition(v.x,v.z)
const position=({x,z})=>({x,z})
const eyePitch=value=>Number.isFinite(value)&&value>=-1.25&&value<=1.38
const legacyPitch=value=>Math.max(-1,Math.min(1,value))

export function snapshot({cars,player,ride,yaw,pitch,time,cable,recent,inside,firstPerson,sky}){
  return {
    version, savedAt:Date.now(), time, yaw, pitch, ride:cars.indexOf(ride),
    ...(cable?{cable}:{}),
    ...(sky?{sky:{...sky}}:{}),
    ...(recent?{recent:recent.slice()}:{}),
    ...(typeof inside==='boolean'?{inside}:{}),
    ...(typeof firstPerson==='boolean'?{firstPerson}:{}),
    player:position(ride?ride.p:player.position),
    cars:cars.map(({p,a,auto,velocity,damage})=>({...position(p),a,auto,velocity:velocity??0,
      ...(damage?.length?{damage:copyDamage(damage)}:{})}))
  }
}

export function validSave(data,count){
  if(!data || data.version!==version || !Array.isArray(data.cars) || data.cars.length!==count)return false
  if(![data.time,data.yaw,data.savedAt].every(Number.isFinite) || data.time<0 ||
    !eyePitch(data.pitch) || (!data.firstPerson&&Math.abs(data.pitch)>1) ||
    !validPosition(data.player,-370))return false
  const exact=data.firstPersonPitch
  if(exact!==undefined && (!data.firstPerson || !eyePitch(exact) ||
    Math.abs(exact)<=1 || data.pitch!==legacyPitch(exact)))return false
  if(!Number.isInteger(data.ride) || data.ride < -1 || data.ride>=count)return false
  if(data.ride!==-1 && data.cars[data.ride]?.auto!==0)return false
  if(data.inside!==undefined && typeof data.inside!=='boolean')return false
  if(data.firstPerson!==undefined && typeof data.firstPerson!=='boolean')return false
  if(data.sky!==undefined){
    const s=data.sky
    if(!s||!['day','sunset','night','cycle'].includes(s.light)||
       !['clear','fog','rain','coast'].includes(s.weather)||!rates.includes(s.rate)||
       !Number.isFinite(s.hour)||s.hour<0||s.hour>=24||
       !Number.isFinite(s.front)||s.front<0||s.front>=coastDuration)return false
  }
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
    (c.damage===undefined||validDamage(c.damage))&&
    Number.isFinite(c.auto)&&c.auto>=0&&c.auto<=40&&Number.isFinite(c.velocity)&&Math.abs(c.velocity)<=45)
}

// Prefer the intended spot. If a saved vehicle occupies it, search along
// the same curb before crossing to the other side of the same street.
function* availableBays(spot){
  yield {...spot}
  const alongX=Math.abs(Math.sin(spot.a))>.5
  const axis=alongX?'x':'z',side=alongX?'z':'x'
  const centre=Math.round(spot[side]/60)*60
  if(spot.z>300){
    // Preserve the moving car's lane and direction when filling a new slot.
    const positions=spot.auto?[439,453,461,400,392]:[323,343,349,377,386]
    for(const z of positions)yield {...spot,z}
    return
  }
  const bays=[]
  for(let block=-300;block<300;block+=60){
    for(const offset of [19,26,34,41])bays.push(block+offset)
  }
  bays.sort((a,b)=>Math.abs(a-spot[axis])-Math.abs(b-spot[axis]))
  for(const t of bays)yield {...spot,[axis]:t}
  const a=alongX?-spot.a:spot.a===0?Math.PI:0
  for(const t of bays)yield {...spot,[axis]:t,[side]:2*centre-spot[side],a}
}

function occupied(bay,c){
  // Project both car spines, including a saved vehicle parked at an angle.
  return Math.abs(bay.x-c.x)<2.2+1.25*(Math.abs(Math.sin(bay.a))+Math.abs(Math.sin(c.a))) &&
    Math.abs(bay.z-c.z)<2.2+1.25*(Math.abs(Math.cos(bay.a))+Math.abs(Math.cos(c.a)))
}

function clearCurb({x,z,a}){
  if(hitsObstacle(x,z,2.2,a))return false
  const s=Math.sin(a),c=Math.cos(a)
  // Leave room for the passenger door to open beside the curb.
  for(const t of [-.32,.32,.94]){
    if(hitsObstacle(x+2.18*c-t*s,z+2.18*s+t*c,.4))return false
  }
  return true
}

// Only append vehicles introduced after this save. Keep existing IDs,
// positions and the original on-disk snapshot intact until the next save.
function upgrade(data,count,initial){
  if(validSave(data,count))return data
  const size=data?.cars?.length
  // Double traffic inserts one more 54-car district before the added bays.
  const extra=[132,133,137,139].includes(count)?54:0
  const rosters=[55,59,60,78,79,83,85]
  if(!rosters.includes(count-extra)||!rosters.includes(size-extra)||size>=count||
    !validSave(data,size)||initial?.cars?.length!==count)return null
  for(let i=size;i<count;i++){
    const spot=initial.cars[i]
    let parked
    for(const bay of availableBays(spot)){
      if(Math.hypot(bay.x-data.player.x,bay.z-data.player.z)<3)continue
      if(data.cars.some(c=>occupied(bay,c)) || !clearCurb(bay))continue
      // A displaced car must not consume the next new car's planned bay.
      if(initial.cars.some((c,j)=>j>i && occupied(bay,c)))continue
      parked=bay
      break
    }
    if(!parked)return null
    data.cars.push(parked)
  }
  return validSave(data,count)?data:null
}

// Early version-1 readers reject the entire game outside ±1 radian. Keep
// that field readable, carrying any extra range only where it is needed.
// Validate before encoding so a broken camera can't replace a good save.
function forStorage(state){
  const data=snapshot(state)
  if(!validSave(data,state.cars.length))return null
  if(Math.abs(data.pitch)>1){
    data.firstPersonPitch=data.pitch
    data.pitch=legacyPitch(data.pitch)
  }
  return data
}

function read(data,count,initial){
  const save=upgrade(data,count,initial)
  if(save?.firstPersonPitch!==undefined){
    save.pitch=save.firstPersonPitch
    delete save.firstPersonPitch
  }
  return save
}

export function loadSave(count,initial){
  try{
    const data=JSON.parse(localStorage.getItem(key))
    return read(data,count,initial)
  }catch{return null}
}

export function writeSave(state){
  const data=forStorage(state)
  if(!data)return false
  try{localStorage.setItem(key,JSON.stringify(data));return true}catch{return false}
}

// Keep a one-use, tab-local resume point for an explicitly requested update.
// A failed installation, duplicate tab or ordinary visit must not replace a save.
const resumeKey='astra.updating'
const viewKey='astra.updating.view'
const lifetime=180000
export function stageRestart(state,build){
  const save=forStorage(state)
  if(!save)return false
  try{
    sessionStorage.removeItem(viewKey)
    sessionStorage.setItem(resumeKey,JSON.stringify({build,save}))
  }catch{return false}
  // A rollback can consume the restart, then create a fresh one without
  // first-person fields. Remember just the view for a quick return from
  // the same spot in this tab. The manual slot is never consulted.
  if(save.firstPerson && save.ride===-1 && !save.cable){
    const {savedAt,player,yaw}=save
    try{sessionStorage.setItem(viewKey,JSON.stringify({savedAt,player,yaw,pitch:state.pitch}))}
    catch{} // The trip is already safe even if there's no room for an extra view.
  }
  return true
}

function restoreView(save,view){
  if(!save || save.firstPerson!==undefined || save.ride!==-1 || save.cable || !view)return
  const {savedAt,player,yaw,pitch}=JSON.parse(view)
  if(!Number.isFinite(savedAt) || savedAt>save.savedAt || Date.now()-savedAt>=lifetime ||
    !player || player.x!==save.player.x || player.z!==save.player.z || yaw!==save.yaw ||
    !eyePitch(pitch) || legacyPitch(pitch)!==save.pitch)return
  save.firstPerson=true
  save.pitch=pitch
}

export function resumeRestart(count,build,initial){
  try{
    const item=sessionStorage.getItem(resumeKey)
    const view=sessionStorage.getItem(viewKey)
    sessionStorage.removeItem(viewKey)
    if(!item)return null
    sessionStorage.removeItem(resumeKey)
    const entry=JSON.parse(item)
    if(entry.build===build)return null
    const age=Date.now()-entry.save.savedAt
    if(!(age>=0&&age<lifetime))return null
    const save=read(entry.save,count,initial)
    try{restoreView(save,view)}catch{} // An unreadable optional view must not cost the trip.
    return save
  }catch{return null}
}
