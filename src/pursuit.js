import {Vector3} from 'three'
import {wall} from './world.js'
import {clearance} from './traffic.js'
import {advance,dispatch,obstructed,place,streets} from './pursuit-roads.js'
import {createDispatchView} from './pursuit-view.js'

const weightsDefault={'vehicle-taken':1,'pulse-burst':1,'parked-impact':.9}
const inRange=(n,max)=>Number.isFinite(n)&&n>=0&&n<=max
const count=(n,max)=>Number.isInteger(n)&&inRange(n,max)
const fields=(v,n)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===n
function validUnit(u){
  if(!fields(u,7)||!count(u.id,2)||!count(u.lane,streets().length-1))return false
  const lane=streets()[u.lane]
  return inRange(u.s,lane.length)&&inRange(u.velocity,26)&&count(u.stuck,3300)&&
    (u.next===null?u.t===0:lane.to.exits.some(r=>r.id===u.next)&&
      u.s===lane.length&&inRange(u.t,1))
}

export function validate(v){
  if(v===null)return true
  if(!fields(v,9)||!count(v.age,3299)||!count(v.level,3)||!count(v.lost,479)||
    !count(v.lock,329)||!count(v.remaining,480)||typeof v.caught!=='boolean'||
    !count(v.last,Number.MAX_SAFE_INTEGER)||!inRange(v.heat,3)||
    !Array.isArray(v.units)||v.units.length>v.level)return false
  if(!v.level)return v.remaining>0&&!v.heat&&!v.age&&!v.lock&&!v.lost&&!v.last
  return !v.remaining&&!v.caught&&v.heat>=.7&&v.units.every(validUnit)&&
    new Set(v.units.map(u=>u.id)).size===v.units.length
}

function fresh(){
  return {age:0,level:0,lost:0,lock:0,remaining:0,caught:false,last:0,heat:0}
}

// Buildings break the arcade signal. Test only candidates within range,
// never run a scene raycast against storefront detail or the entire city.
function connected(a,b,d){
  for(let i=2;i<d;i+=3){
    if(wall(a.x+(b.x-a.x)*i/d,a.z+(b.z-a.z)*i/d))return false
  }
  return true
}

export function createPursuit({scene,camera,cars,crowd,tram,weather,city,onIncident,weights={}}){
  const units=[]
  const world={cars,crowd,tram,units}
  const view=scene&&createDispatchView(scene,camera,weather)
  const outOfView=view?.outOfView??(()=>true)
  let state=fresh(),nearest,d=Infinity,displaying=false

  function snapshot(){
    if(!state.level&&!state.remaining)return null
    return {...state,units:state.level?units.map(({id,lane,s,next,t,velocity,stuck})=>({
      id,lane:lane.id,s,next:next?.id??null,t,velocity,stuck
    })):[]}
  }
  function add(data){
    const unit={...data,p:new Vector3(),auto:16,variant:1,color:0x102449,patrol:true}
    place(unit)
    units.push(unit)
    return unit
  }
  function remove(i){
    if(units[i].obj)units[i].obj.visible=false
    units.splice(i,1)
  }
  function restore(data){
    if(!validate(data))return false
    while(units.length)remove(0)
    nearest=null;d=Infinity
    state=fresh()
    if(data){
      const {units:saved,...values}=data
      state=values
      for(const u of saved){
        const unit=add({...u,lane:streets()[u.lane],next:streets()[u.next]})
        // The base game re-seeds walkers and the coach when loading. A
        // newly occupied lane can be refilled without resetting the chase.
        if(obstructed(world,unit.p,unit))remove(units.length-1)
        else view?.update(unit,0,true,true,1)
      }
    }
    return true
  }
  function incident(event){
    if(state.remaining||!event||!Object.hasOwn(weightsDefault,event.kind)||
      !count(event.tick,Number.MAX_SAFE_INTEGER)||!inRange(event.intensity,1)||
      ![event.x,event.z].every(Number.isFinite)||state.level&&event.tick<=state.last)return false
    const weight=weights[event.kind]??weightsDefault[event.kind]
    const value=event.intensity*weight
    if(!Number.isFinite(value)||value<.7)return false
    state.heat=Math.min(3,state.heat+value)
    state.last=event.tick
    state.level=Math.max(1,state.level)
    state.lost=0
    city?.commit('pursuit',snapshot())
    return true
  }
  // Standalone only. Require both substantial driver speed and a hard,
  // nearly head-on contact. A passing car cannot trigger this at rest.
  function impact(hit,before,time){
    if(city||hit.other?.patrol||Math.abs(before)<20||hit.closing<19||hit.force<.82)return false
    return incident({kind:'parked-impact',x:hit.x,z:hit.z,tick:Math.round(time*60),intensity:hit.force})
  }
  function end(caught,{p,time,ride}){
    const event={kind:caught?'pursuit-caught':'pursuit-ended',x:p.x,z:p.z,
      tick:Math.round(time*60),intensity:state.level/3}
    if(ride&&cars.includes(ride))event.vehicleId=cars.indexOf(ride)
    state={...fresh(),caught,remaining:480}
    nearest=null
    if(city)city.commit('pursuit',snapshot(),{event})
    else onIncident?.(event)
  }
  function step(frame){
    const {time,p,speed,busy,reduced}=frame
    const s=state
    if(!s.level){
      if(!s.remaining)return
      // Dissolve the recalled cars over one second, even in a deadlock.
      if(--s.remaining===0){
        state=fresh()
        city?.commit('pursuit',null)
      }
      for(let i=units.length-1;i>=0;i--){
        const u=units[i]
        if(s.remaining<=420)remove(i)
        else view?.update(u,time,reduced,false,(s.remaining-420)/60)
      }
      return
    }
    // Once the player has broken contact, no new units spawn around
    // them. Units already on the street can still pick up the signal.
    const requested=s.age>=660||s.heat>=2.4?3:s.age>=360||s.heat>=1.5?2:1
    const level=s.lost?s.level:requested
    const escalation=level>s.level
    s.level=level
    if(units.length<level&&(!s.lost||!units.length&&s.age<180)&&(escalation||s.age%60===0)){
      let id=0
      while(units.some(u=>u.id===id))id++
      const data=dispatch(world,p,id,outOfView)
      if(data)add(data)
    }
    const hadSignal=!s.lost
    d=Infinity;nearest=null
    let signal=false,close=false
    for(let i=units.length-1;i>=0;i--){
      const unit=units[i]
      advance(world,unit,frame,level)
      const range=Math.hypot(unit.p.x-p.x,unit.p.z-p.z)
      if((range>175||unit.stuck>210&&range>27)&&outOfView(unit.p)){
        remove(i)
        continue
      }
      view?.update(unit,time,reduced,true,1)
      if(range<d){nearest=unit;d=range}
      if(range<46+4*level&&connected(unit.p,p,range)){
        signal=true
        if(range<15)close=true
      }
    }
    s.age++
    s.lost=signal?0:s.lost+1
    if(!busy){
      s.lock=close&&Math.abs(speed)<2.5?s.lock+1:Math.max(0,s.lock-3)
    }
    if(s.lock>=330||s.lost>=480||s.age>=3300)end(s.lock>=330,frame)
    else if(escalation||hadSignal!==signal)city?.commit('pursuit',snapshot())
  }
  function present(p,time,ready,inside,reduced){
    if(!displaying&&!state.level&&!state.remaining)return
    displaying=!!(state.level||state.remaining)
    view?.present({...state,nearest,d},p,time,ready,inside,reduced)
  }
  function blocks(p){
    return units.length>0&&units.some(unit=>clearance(p,unit)<1.36)
  }
  return {units,incident,impact,step,present,blocks,snapshot,restore,validate,
    get active(){return !!state.level},get pending(){return !!state.level||!!state.remaining}}
}
