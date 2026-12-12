import {bindConditions} from './weather.js'
import {cityHour,cycleMix,dawn,highSun,startHour,wrapHour} from './city-time.js'

// The renderer, instruments and audio read the same continuous mix. Keep the
// binding stable when changing profiles or restoring a lost WebGL context.
export const night={value:0}
export const sunset={value:0}
export const fixedArc={value:0}

// A separate horizon weight lets the air, shadows and bay follow the sun
// down, then return to the normal moon direction as the sky goes dark.
const sundown=.39
const ease=x=>x*x*(3-2*x)
const ramp=(t,a,b)=>ease(Math.max(0,Math.min(1,(t-a)/(b-a))))
function arc(phase){
  // Keep the disc near the horizon until it fades at night = .64.
  // Only then turn the light back toward the rising moon.
  return phase<sundown ? ease(phase/sundown)
    : 1-ease(Math.max(0,Math.min(1,(phase-.60)/.36)))
}

// Use the same exposure curve in both directions. Match the original
// presets exactly at 06:00, noon, 17:00, 18:45 and midnight.
export function solarPhase(h){
  if(h<6)return 1-(1-sundown)*ramp(h,4.4,6)
  if(h<8)return sundown*(1-ramp(h,6,8))
  if(h<17)return 0
  if(h<18.75)return sundown*ramp(h,17,18.75)
  return sundown+(1-sundown)*ramp(h,18.75,20.8)
}
const phaseOf=mode=>mode==='night'?1:mode==='sunset'?sundown:0
const presetHour=mode=>mode==='night'?0:mode==='sunset'?18.75:mode==='noon'?12:17
const approach=(now,to,step)=>now<to?Math.min(to,now+step):Math.max(to,now-step)

export function chooseLight(requested,saved,scripted=false){
  if(['noon','afternoon','sunset','night','cycle'].includes(requested))return requested
  return !scripted && ['night','sunset','cycle'].includes(saved)?saved:'afternoon'
}

// Keep a single phase so reversing the clock midway through dusk doesn't
// cause an exposure jump or prolong the transition.
export function daylight(mode,initialHour=presetHour(mode)){
  let day=mode==='noon'?'noon':'afternoon'
  let fixed=mode==='cycle'?day:mode
  let phase=phaseOf(fixed)
  let blend=mode==='cycle'?1:0
  let hour=wrapHour(initialHour)
  function expose(){
    const p=solarPhase(hour)
    const amount=cycleMix.value=ease(blend)
    cityHour.value=hour
    fixedArc.value=arc(phase)
    night.value=ease(phase)*(1-amount)+ease(p)*amount
    sunset.value=fixedArc.value*(1-amount)+arc(p)*amount
    dawn.value=amount*ramp(hour,3.9,5)*(1-ramp(hour,7,9))
    highSun.value=(day==='noon'?1-amount:0)+amount*ramp(hour,7,12)*(1-ramp(hour,12,17))
  }
  expose()
  return {
    mode,
    get hour(){return hour},
    get day(){return day},
    seek(next){
      if(this.mode!=='cycle'||!Number.isFinite(next))return false
      hour=wrapHour(next)
      blend=1
      expose()
      return true
    },
    transition(next,instant=false){
      if(!['day','sunset','night','cycle','afternoon','noon'].includes(next))return false
      const requested=next==='day'?day:next
      if(this.mode===requested&&!instant)return false
      if(requested==='cycle'){
        if(!blend)hour=presetHour(fixed)
      }else{
        fixed=requested
        if(requested==='noon'||requested==='afternoon')day=requested
      }
      this.mode=requested
      if(instant){
        phase=phaseOf(fixed)
        blend=requested==='cycle'?1:0
        expose()
      }
      return true
    },
    step(dt,rate=1){
      const moving=this.mode==='cycle'
      const to=phaseOf(fixed)
      if(!moving&&phase===to&&!blend)return
      if(moving)hour=wrapHour(hour+dt*rate/60)
      blend=approach(blend,moving?1:0,dt/4)
      phase=approach(phase,to,dt/4)
      expose()
    }
  }
}

export function setupDaylight(params,scripted){
  let saved
  if(!scripted)try{saved=localStorage.getItem('astra.light')}catch{}
  const mode=chooseLight(params.get('light'),saved,scripted)
  const state=daylight(mode,startHour(params,presetHour(mode)))
  if(!scripted)bindConditions(state,params,'light','lighting',()=>state.mode===state.day?'day':state.mode)
  return state
}
