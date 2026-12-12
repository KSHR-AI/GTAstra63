import {bindConditions} from './weather.js'

// The renderer, instruments and audio read the same continuous mix. Keep the
// binding stable when changing profiles or restoring a lost WebGL context.
export const night={value:0}
export const sunset={value:0}

// A separate horizon weight lets the air, shadows and bay follow the sun
// down, then return to the normal moon direction as the sky goes dark.
const sundown=.39
const ease=x=>x*x*(3-2*x)
function expose(phase){
  night.value=ease(phase)
  // Keep the disc near the horizon until it fades at night = .64.
  // Only then turn the light back toward the rising moon.
  sunset.value=phase<sundown ? ease(phase/sundown)
    : 1-ease(Math.max(0,Math.min(1,(phase-.60)/.36)))
}
const hour=mode=>mode==='night'?1:mode==='sunset'?sundown:0

export function chooseLight(requested,saved,scripted=false){
  if(['noon','afternoon','sunset','night'].includes(requested))return requested
  return !scripted && (saved==='night'||saved==='sunset')?saved:'afternoon'
}

// Keep a single phase so reversing the clock midway through dusk doesn't
// cause an exposure jump or prolong the transition.
export function daylight(mode){
  const day=mode==='noon'?'noon':'afternoon'
  let phase=hour(mode)
  expose(phase)
  return {
    mode,
    transition(next){
      if(next!=='day'&&next!=='sunset'&&next!=='night')return false
      const requested=next==='day'?day:next
      if(this.mode===requested)return false
      this.mode=requested
      return true
    },
    step(dt){
      const to=hour(this.mode)
      if(phase===to)return
      phase=to>phase ? Math.min(to,phase+dt/4) : Math.max(to,phase-dt/4)
      expose(phase)
    }
  }
}

export function setupDaylight(params,scripted){
  let saved
  if(!scripted)try{saved=localStorage.getItem('astra.light')}catch{}
  const state=daylight(chooseLight(params.get('light'),saved,scripted))
  if(!scripted)bindConditions(state,params,'light','lighting',()=>hour(state.mode)?state.mode:'day')
  return state
}
