// After Hours shares the simulation clock, the HUD's district boundaries and
// a dedicated manual save. No wall-clock rewards or per-frame bookkeeping.
import {isChinatown} from './jade-layout.js'
import {atCounter} from './cafe-layout.js'
import {southPosition} from './south-ridge.js'

const districts=['Russian Hill','Chinatown','Hyde Street Pier','Fisherman’s Wharf',
  'Juniper Ridge','Financial District','Pacific Heights','Nob Hill']
export const districtName=(x,z)=>districts[isChinatown(x,z)?1:z<-300?2:z<-205?3:
  z>=300?4:x>125?5:x<-105?6:z>125?7:0]

const slots=['garage','fares','pursuit','pulse','fog','traffic']
const incidents=['parked-impact','vehicle-taken','pulse-burst']
const outcomes=['pursuit-ended','pursuit-caught']
const fare='fare-complete'
const kinds=[...incidents,...outcomes,fare]
const startingCity=()=>({v:1,cash:120,rep:{},last:{},riders:[],coffee:false,modules:{}})
const whole=(n,max,min=0)=>Number.isSafeInteger(n)&&n>=min&&n<=max
const plain=o=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype
const record=(o,check)=>plain(o)&&Object.entries(o).every(([k,v])=>check(k,v))
const rider=id=>whole(id,65535)||typeof id==='string'&&id.length<=48&&!!id.trim()
const copy=data=>JSON.parse(JSON.stringify(data))
const maxCash=999999
const tip=rep=>rep>=20?6:rep>=5?3:0

// Only finite, bounded JSON may cross the module boundary. Check depth and
// element count before encoding, including cyclic and sparse module outputs.
function validModule(slot,data){
  if(!slots.includes(slot)||!plain(data))return false
  const limit=slot==='garage'?12288:4096
  let remaining=limit
  function visit(value,depth){
    if(--remaining<0||depth>8)return false
    if(typeof value==='string')return (remaining-=value.length)>=0
    if(value===null||typeof value==='boolean'||Number.isFinite(value))return true
    if(Array.isArray(value)){
      if(value.length>remaining)return false
      for(const item of value)if(!visit(item,depth+1))return false
      return true
    }
    return record(value,(key,item)=>key.length<=64&&!['__proto__','prototype','constructor'].includes(key)
      && (remaining-=key.length)>=0&&visit(item,depth+1))
  }
  return visit(data,0)&&new TextEncoder().encode(JSON.stringify(data)).length<=limit
}

export function validCity(data,tick){
  if(!whole(tick,Number.MAX_SAFE_INTEGER)||!plain(data)||data.v!==1||
     Object.keys(data).length!==7||!whole(data.cash,maxCash)||typeof data.coffee!=='boolean'||
     !record(data.rep,(name,n)=>districts.includes(name)&&whole(n,100,-100))||
     !record(data.last,(key,t)=>[...kinds,'purchase'].includes(key)&&whole(t,tick))||
     !record(data.modules,validModule)||!Array.isArray(data.riders)||data.riders.length>16)return false
  const pulse=data.modules.pulse
  if(pulse&&(pulse.v!==1||Object.keys(pulse).length!==2||data.last['pulse-burst']===undefined||
     !whole(pulse.release,tick,data.last['pulse-burst'])))return false
  let last=-1
  const ids=new Set()
  for(const r of data.riders){
    if(!plain(r)||Object.keys(r).length!==3||!rider(r.id)||ids.has(r.id)||
       !whole(r.trips,999,1)||!whole(r.tick,tick,last+1))return false
    ids.add(r.id)
    last=r.tick
  }
  return (data.last[fare]??-1)===last
}

function accepted(e,state,tick,vehicleCount,slot){
  if(!plain(e)||!kinds.includes(e.kind)||!whole(e.tick,Number.MAX_SAFE_INTEGER)||e.tick!==tick||
     !Number.isFinite(e.x)||!Number.isFinite(e.z)||e.z< -370||!southPosition(e.x,e.z)||
     !Number.isFinite(e.intensity)||e.intensity<0||e.intensity>1||
     (e.vehicleId!==undefined&&!whole(e.vehicleId,vehicleCount-1)))return false
  const {kind}=e
  if(tick<=(state.last[kind]??-1))return false
  // A return through a save stows Pulse, but cannot start a second
  // incident within the same three-second demonstration.
  if(kind==='pulse-burst'&&state.last[kind]!==undefined&&tick-state.last[kind]<180)return false
  if(kind===fare){
    // A new ride can have exactly the same rider and driving style. Its
    // pickup must follow the last payout, even after a save and reload.
    if(e.pickupTick!==undefined&&!whole(e.pickupTick,tick-1,(state.last[fare]??-1)+1))return false
    return slot==='fares'&&whole(e.amount,500,1)&&rider(e.riderId)&&
      (state.last[fare]===undefined||tick-state.last[fare]>=360)&&
      !state.riders.some(r=>r.id===e.riderId&&tick-r.tick<900)
  }
  if(e.amount!==undefined)return false
  // A pursuit resolves once, only following an actual incident.
  if(outcomes.includes(kind)){
    const ended=Math.max(...outcomes.map(k=>state.last[k]??-1))
    return incidents.some(k=>state.last[k]>ended)
  }
  return kind==='pulse-burst'||e.vehicleId!==undefined
}

function reputationChange(state,name,change){
  const rep=state.rep[name]??0
  state.rep[name]=Math.min(100,Math.max(-100,rep+change))
  const delta=state.rep[name]-rep
  return name+(delta?'  '+(delta>0?'+':'')+delta:'')
}

function applyEvent(state,e){
  const {kind,tick,district,amount,riderId}=e
  const previous=state.last[kind]
  state.last[kind]=tick
  if(kind===fare){
    const bonus=tip(state.rep[district])
    const paid=Math.min(maxCash-state.cash,amount+bonus)
    state.cash+=paid
    state.coffee=false
    const regular=state.riders.find(r=>r.id===riderId)
    state.riders=state.riders.filter(r=>r!==regular).slice(-15)
    state.riders.push({id:riderId,trips:Math.min(999,(regular?.trips??0)+1),tick})
    return [regular?'Welcome back':'Fare paid', '+$'+paid+'  ·  '+reputationChange(state,district,3)]
  }
  if(kind==='pursuit-caught'){
    const fine=Math.min(25,state.cash)
    state.cash-=fine
    return ['Caught','−$'+fine+'  ·  '+reputationChange(state,district,-4)]
  }
  if(kind==='pursuit-ended')return ['All clear',district]
  if(kind==='pulse-burst'&&e.warning)return ['Pulse · no penalty','Another burst within 15s can alert patrols.']
  // Keep delivering fresh incidents, but group repeated bursts into one
  // neighborhood reaction until there has been a little quiet.
  if(previous!==undefined&&tick-previous<180)return
  const loss=kind==='vehicle-taken'?6:1+Math.round(2*e.intensity)
  return [kind==='vehicle-taken'?'Claimed car':kind==='parked-impact'?'Car alarm':'Pulse disturbance',
    reputationChange(state,district,-loss)]
}

export const coffeeCost=5
export function createCity({now,vehicleCount,onIncident,feedback,modules={}}){
  let state=startingCity()
  const reputation=(x,z)=>state.rep[districtName(x,z)]??0
  function read(slot){
    return slots.includes(slot)&&state.modules[slot]?copy(state.modules[slot]):null
  }
  function snapshot(){
    const data=copy(state)
    for(const [slot,module] of Object.entries(modules)){
      if(!module.snapshot)continue
      const value=module.snapshot()
      if(value===null)delete data.modules[slot]
      else if(!validModule(slot,value)||module.validate&&!module.validate(value))return null
      else data.modules[slot]=copy(value)
    }
    return data
  }
  // Previewing a manual slot must never run a rider or pursuit restore hook.
  function canRestore(data,tick){
    if(data===undefined)return true
    if(!validCity(data,tick))return false
    for(const [slot,value] of Object.entries(data.modules)){
      const check=modules[slot]?.validate
      if(check&&!check(copy(value)))return false
    }
    return true
  }
  function restore(data,tick){
    if(!canRestore(data,tick))return false
    state=data===undefined?startingCity():copy(data)
    for(const [slot,module] of Object.entries(modules))module.restore?.(read(slot))
    return true
  }

  // Charge, change the owned item and record any consequences in one swap.
  // A refused payment, replayed event or bad module leaves every slot alone.
  function transact(slot,value,options){
    const tick=now()
    if(!whole(tick,Number.MAX_SAFE_INTEGER)||!plain(options))return false
    const {cost=0,event}=options
    if(!whole(cost,state.cash)||cost&&state.last.purchase>tick)return false
    // The workshop pauses the clock. Each confirmed fitting quotes the
    // pre-debit balance, which strictly decreases until the desk closes.
    // A stale order cannot spend twice, even after a reload at this tick.
    if(cost){
      const fitting=slot==='garage'&&!event&&options.quotedCash!==undefined
      if(fitting?options.quotedCash!==state.cash:state.last.purchase===tick)return false
    }
    if(event!==undefined&&!accepted(event,state,tick,vehicleCount,slot))return false
    if(slot!==null&&(!slots.includes(slot)||value!==null&&
        (!validModule(slot,value)||modules[slot]?.validate&&!modules[slot].validate(copy(value)))))return false
    if(cost||event?.kind===fare){
      if(!value)return false
      // A repair-only work order changes the physical panels, whose dents
      // live with the car rather than in the rack of finishes.
      const repair=slot==='garage'&&cost===25&&whole(options.repairId,vehicleCount-1)&&
        modules.garage?.damaged?.(options.repairId)
      if(!repair&&(cost||event.pickupTick===undefined)&&JSON.stringify(value)===JSON.stringify(state.modules[slot]))return false
    }
    const next={...state,rep:{...state.rep},last:{...state.last},modules:{...state.modules}}
    if(slot!==null){
      if(value===null)delete next.modules[slot]
      else next.modules[slot]=copy(value)
    }
    if(cost){
      next.cash-=cost
      next.last.purchase=tick
    }
    const e=event&&{...event,district:districtName(event.x,event.z)}
    if(e?.kind==='pulse-burst'&&modules.pursuit){
      const repeated=tick-(state.last[e.kind]??-Infinity)<=900
      e.warning=!repeated&&!state.modules.pursuit?.level
      if(!e.warning)e.intensity=Math.min(1,e.intensity*2)
    }
    const message=e?applyEvent(next,e):cost?['Payment','−$'+cost+'  ·  $'+next.cash+' left']:null
    state=next
    if(message)feedback?.(...message)
    if(e&&incidents.includes(e.kind))onIncident?.(e)
    return true
  }
  function payForward(x,z){
    if(!atCounter(x,z)||state.coffee||state.cash<coffeeCost)return false
    state.coffee=true
    state.cash-=coffeeCost
    const change=reputationChange(state,districtName(x,z),5)
    feedback?.('Coffee for a neighbor','−$'+coffeeCost+'  ·  '+change)
    return true
  }
  return {
    get cash(){return state.cash},
    get coffee(){return state.coffee},
    district:districtName,reputation,tip:(x,z)=>tip(reputation(x,z)),
    snapshot,canRestore,restore,read,payForward,
    emit:event=>event!==undefined&&transact(null,null,{event}),
    commit:(slot,value,options={})=>slots.includes(slot)&&transact(slot,value,options)
  }
}
