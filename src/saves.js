// A save references the stable spawn order, so moving traffic can resume around
// a car the player left behind. Reject the entire record before mutating a scene.
import {copyDamage,validDamage} from './bodywork.js'
import {cableStops} from './cable-line.js'
import {hitsObstacle} from './obstacles.js'
import {rates} from './city-time.js'
import {coastDuration} from './coastal-weather.js'
import {southPosition} from './south-ridge.js'
import {districtName,validCity} from './city.js'
import {inBay} from './motorworks.js'
const key='astra.free-roam'
export const afterHoursKey='astra.after-hours.v1'
const version=1
const validPosition=(v,limit)=>v && Number.isFinite(v.x) &&
  Number.isFinite(v.z)&&v.z>=limit && southPosition(v.x,v.z)
const position=({x,z})=>({x,z})
const eyePitch=value=>Number.isFinite(value)&&value>=-1.25&&value<=1.38
const legacyPitch=value=>Math.max(-1,Math.min(1,value))

export function snapshot({cars,player,ride,yaw,pitch,time,cable,recent,inside,firstPerson,sky,city}){
  return {
    version, savedAt:Date.now(), time, yaw, pitch, ride:cars.indexOf(ride),
    ...(city===undefined?{}:{city}),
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
  if(data.city!==undefined&&!validCity(data.city,Math.round(data.time*60)))return false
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

// Juniper appends two IDs, after both the normal and double-traffic rosters.
// Older v1 readers require an exact count and use the pre-expansion walls.
const originalCount=count=>count===85||count===139 ? count-2 : undefined

function outsideOriginal({x,z,a},car=false){
  const rx=car ? .98+1.22*Math.abs(Math.sin(a)) : .4
  const rz=car ? .98+1.22*Math.abs(Math.cos(a)) : .4
  if(z>294-rz)return true
  // The earlier Hyde blocks were solid rectangles, including today's stoops.
  return Math.abs(Math.abs(x)-30)<16+rx &&
    (Math.abs(z+150)<16+rz||Math.abs(z+210)<16+rz)
}

function originalBay(car,cars,player){
  // Keep the ID, paint and bodywork. Only move the out-of-bounds vehicle.
  const street=Math.round(car.x/60)*60
  for(const offset of [0,-60,60,-120,120]){
    const x=street+offset+6.6
    if(Math.abs(x)>247)continue
    for(const bay of availableBays({...car,x,z:Math.min(276,car.z),a:0,velocity:0})){
      if(Math.hypot(bay.x-player.x,bay.z-player.z)<3||cars.some(c=>occupied(bay,c)))continue
      if(clearCurb(bay))return bay
    }
  }
}

function originalSidewalk({x,z},cars){
  const centre=Math.round(x/60)*60, side=x<centre?-1:1
  for(const offset of [0,-60,60]){
    for(const sign of [side,-side]){
      const u=centre+offset+sign*11
      if(Math.abs(u)>293)continue
      for(let v=Math.max(-280,Math.min(z,286));v>=-285;v--){
        if(!hitsObstacle(u,v,.4)&&cars.every(c=>Math.hypot(c.x-u,c.z-v)>=3))return {x:u,z:v}
      }
    }
  }
}

function compatibleSave(data){
  const count=originalCount(data.cars.length)
  if(!count)return data
  // The old release ignores unknown fields. Commit the fallback and the
  // exact trip in ONE storage write so neither can outlive the other.
  const cars=data.cars.slice(0,count)
  for(let i=0;i<count;i++){
    if(!outsideOriginal(cars[i],true))continue
    cars[i]=originalBay(cars[i],cars,data.player)
    if(!cars[i])return null
  }
  const ride=data.ride<count?data.ride:-1
  const save={...data,cars,ride,juniper:data}
  // Only the full roster can interpret the vehicle IDs in the city record.
  delete save.city
  if(data.recent)save.recent=data.recent.filter(id=>id<count)
  if(ride!==-1){
    save.player=position(cars[ride])
    if(cars[ride]!==data.cars[ride])save.yaw=cars[ride].a
  }else if(data.ride!==-1||outsideOriginal(data.player)){
    // Never substitute another model for a car unavailable in this release.
    save.player=originalSidewalk(data.player,cars)
  }
  return validSave(save,count)?save:null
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
  return compatibleSave(data)
}

function read(data,count,initial){
  if(data?.juniper!==undefined && originalCount(count)){
    if(!validSave(data,originalCount(count))||!validSave(data.juniper,count)||
       data.juniper.savedAt!==data.savedAt)return null
    data=data.juniper
  }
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
  if(state.city!==undefined)return false
  const data=forStorage(state)
  if(!data)return false
  try{localStorage.setItem(key,JSON.stringify(data));return true}catch{return false}
}

// A different standalone filename does not reliably isolate localStorage.
// Read the earlier edition only when this edition has never saved. An
// unreadable or incompatible slot must not resurrect an older wallet.
export function afterHoursSave(count,initial){
  let raw
  try{
    raw=localStorage.getItem(afterHoursKey)
    if(raw===null){
      const data=loadSave(count,initial)
      return {raw,data,notice:data?'Load your earlier game. Saving here keeps that slot intact.':''}
    }
    const data=JSON.parse(raw)
    if(data?.city&&validSave(data,count))return {raw,data,notice:''}
  }catch{}
  return {raw,data:null,notice:raw===undefined?'Storage unavailable. Your trip cannot be saved.':
    'After Hours save unavailable for this city.'}
}

function storeTrip(state,expected){
  const data=snapshot(state)
  if(!data.city||!validSave(data,state.cars.length))return false
  try{
    const raw=JSON.stringify(data)
    if(expected!==undefined&&localStorage.getItem(afterHoursKey)!==expected)return false
    localStorage.setItem(afterHoursKey,raw)
    return localStorage.getItem(afterHoursKey)===raw?raw:false
  }catch{return false}
}

export function writeAfterHours(state){
  return !!storeTrip(state)
}

function tripPlace(data){
  return '$'+data.city.cash+' · '+districtName(data.player.x,data.player.z)
}

export function tripLabel(data){
  const light=data.sky?.light
  const elapsed=(data.time>=60?Math.floor(data.time/60)+'m ':'')+Math.floor(data.time%60)+'s'
  return tripPlace(data)+(light?' · '+light[0].toUpperCase()+light.slice(1):'')+(data.time>=1?' · '+elapsed+' played':'')
}

// Only loading or writing a trip grants permission for serial updates.
// Compare the full record, including for two tabs saving in the same millisecond.
// Menu previews, restarts and one-use update resumes never adopt a manual save.
export function manualTrips(slot,restore,initial){
  let owned=null
  function load(){
    const {raw,data}=slot()
    if(!data||!restore(data))return false
    owned=raw
    return true
  }
  function reset(){
    owned=null
    return restore(initial)
  }
  function save(state,confirmation){
    const {raw,data}=slot()
    if(raw===undefined)return 'Storage unavailable. Nothing saved.'
    if(confirmation&&confirmation.raw!==raw)return 'Save changed. Nothing replaced. Check Load save before trying again.'
    if(!confirmation&&raw!==null&&raw!==owned){
      const saved=data?tripPlace(data):'Unavailable in this city'
      return {raw,saved,label:data?tripLabel(data):saved,changed:owned!==null}
    }
    const written=storeTrip(state,raw)
    if(!written)return false
    owned=written
    return true
  }
  return {load,reset,save}
}

// Keep a one-use, tab-local resume point for an explicitly requested update.
// A failed installation, duplicate tab or ordinary visit must not replace a save.
const resumeKey='astra.updating'
const viewKey='astra.updating.view'
const lifetime=180000
// The original game discards unknown fields, rewrites savedAt and advances
// time in 1/60 s steps. Offset only its one-use restart clock by 0.5 ms.
// A new game or a separately loaded manual slot has its own tick sequence.
// The full snapshot and manual save keep the original time.
const restartOffset=.0005
// The Juniper reader consumes its own view receipt and omits unknown fields
// on the return trip. Tag only the tab's live simulation clock so a restart
// from an unrelated manual save cannot inherit another player's wallet.
const cityKey='astra.updating.city'
const cityOffset=.002
export function stageRestart(state,build){
  const save=forStorage(state)
  if(!save)return false
  try{
    sessionStorage.removeItem(viewKey)
    sessionStorage.removeItem(cityKey)
    const full=save.juniper??save
    if(full.city){
      const {time,savedAt,city}=full
      sessionStorage.setItem(cityKey,JSON.stringify({time,savedAt,city,count:full.cars.length}))
      full.time+=cityOffset
      save.time=full.time
    }
    // The original reader consumes the restart before validating it and
    // writes a new one without extensions on return. Retain both versions
    // so we can identify changes made on the trip.
    if(save.juniper){
      save.time+=restartOffset
      sessionStorage.setItem(viewKey,JSON.stringify(save))
    }
    sessionStorage.setItem(resumeKey,JSON.stringify({build,save}))
  }catch{
    try{sessionStorage.removeItem(viewKey);sessionStorage.removeItem(cityKey)}catch{}
    return false
  }
  // A rollback can consume the restart, then create a fresh one without
  // first-person fields. Remember just the view for a quick return from
  // the same spot in this tab. The manual slot is never consulted.
  if(!save.juniper && save.firstPerson && save.ride===-1 && !save.cable){
    const {savedAt,player,yaw}=save
    try{sessionStorage.setItem(viewKey,JSON.stringify({savedAt,player,yaw,pitch:state.pitch}))}
    catch{} // The trip is already safe even if there's no room for an extra view.
  }
  return true
}

const samePoint=(a,b)=>a.x===b.x&&a.z===b.z

function rejoin(save,previous,count){
  const size=originalCount(count),full=previous.juniper
  if(!size||!validSave(previous,size)||!validSave(save,size)||!validSave(full,count)||
     full.savedAt!==previous.savedAt||previous.time!==full.time+restartOffset)return save
  const elapsed=(save.time-previous.time)*60
  const ticks=Math.round(elapsed)
  if(elapsed<0||ticks>lifetime*60/1000||Math.abs(ticks-elapsed)>.001)return save

  // Start with the latest weather, camera and traffic. Recover only what
  // the smaller world could not express, never a whole stale snapshot.
  const cars=save.cars.concat(full.cars.slice(size))
  const result={...save,cars,savedAt:full.savedAt,time:full.time+ticks/60}
  if(full.city)result.city=full.city
  for(let i=0;i<size;i++){
    const current=cars[i],fallback=previous.cars[i],original=full.cars[i]
    if(!samePoint(fallback,original)&&samePoint(current,fallback)&&current.a===fallback.a&&
       (save.ride!==i||previous.ride===i)){
      cars[i]={...current,...position(original),a:original.a,velocity:original.velocity}
    }
  }
  if(save.ride===previous.ride&&samePoint(save.player,previous.player)&&!save.cable){
    result.player=full.player
    result.ride=full.ride
    // The earlier chase camera recentres itself while parked.
    if(save.yaw===previous.yaw||save.yaw===save.cars[save.ride]?.a)result.yaw=full.yaw
  }
  if(full.firstPerson!==undefined)result.firstPerson=full.firstPerson
  if(save.pitch===previous.pitch&&full.firstPersonPitch!==undefined)
    result.firstPersonPitch=full.firstPersonPitch

  // Keep the hidden cars in their original order behind any newly parked
  // vehicles. A shared car picked up in the old game leaves this list.
  if(full.recent?.some(id=>id>=size)){
    const latest=save.recent??[]
    // Parking moves an ID to the front. The unchanged suffix stays in
    // its previous order, including the IDs the old game couldn't list.
    let split=latest.length,before=full.recent.length
    while(split){
      const at=full.recent.indexOf(latest[split-1])
      if(at<0||at>=before)break
      before=at
      split--
    }
    result.recent=latest.slice(0,split).concat(full.recent.filter(
      id=>id>=size||latest.includes(id,split)))
  }
  return validSave(result,count)?result:save
}

function restoreView(save,view,count){
  if(!save||save.firstPerson!==undefined||save.juniper!==undefined||!view)return save
  const previous=JSON.parse(view)
  const {savedAt,player,yaw,pitch}=previous
  if(!Number.isFinite(savedAt)||savedAt>save.savedAt||Date.now()-savedAt>=lifetime)return save
  if(previous.juniper)return rejoin(save,previous,count)
  if(save.ride!==-1||save.cable||!player||!samePoint(player,save.player)||yaw!==save.yaw||
     !eyePitch(pitch)||legacyPitch(pitch)!==save.pitch)return save
  return {...save,firstPerson:true,pitch}
}

function restoreCity(save,receipt,count){
  const prior=JSON.parse(receipt)
  if(!save||!prior||prior.count!==count||!Number.isFinite(prior.time)||prior.time<0||
    !Number.isFinite(prior.savedAt)||prior.savedAt>save.savedAt||Date.now()-prior.savedAt>=lifetime||
    !validCity(prior.city,Math.round(prior.time*60)))return
  const elapsed=(save.time-(prior.time+cityOffset))*60
  const ticks=Math.round(elapsed)
  if(!Number.isFinite(elapsed)||ticks<0||ticks>lifetime*60/1000||Math.abs(elapsed-ticks)>.001)return
  save.time=prior.time+ticks/60
  if(!save.city){
    // Juniper has a solid lot here. Its normal collision recovery moves
    // the car outside. Keep that live position and release the bay only.
    const garage=prior.city.modules.garage
    const id=garage?.stored
    if(Number.isInteger(id)&&save.cars[id]&&(save.ride===id||!inBay(save.cars[id])))garage.stored=null
    save.city=prior.city
  }
}

export function resumeRestart(count,build,initial){
  try{
    const item=sessionStorage.getItem(resumeKey)
    const view=sessionStorage.getItem(viewKey)
    const city=sessionStorage.getItem(cityKey)
    sessionStorage.removeItem(viewKey)
    sessionStorage.removeItem(cityKey)
    if(!item)return null
    sessionStorage.removeItem(resumeKey)
    const entry=JSON.parse(item)
    if(entry.build===build)return null
    const age=Date.now()-entry.save.savedAt
    if(!(age>=0&&age<lifetime))return null
    try{entry.save=restoreView(entry.save,view,count)}catch{} // A damaged receipt must not cost the trip.
    const save=read(entry.save,count,initial)
    try{if(city)restoreCity(save,city,count)}catch{} // Optional rollback receipt.
    return save
  }catch{return null}
}
