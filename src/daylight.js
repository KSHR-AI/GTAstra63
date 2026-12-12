import {bindConditions} from './weather.js'

// The renderer, instruments and audio read the same continuous mix. Keep the
// binding stable when changing profiles or restoring a lost WebGL context.
export const night={value:0}

export function chooseLight(requested,saved,scripted=false){
  if(['noon','afternoon','night'].includes(requested))return requested
  return !scripted && saved==='night'?'night':'afternoon'
}

// Keep a single phase so reversing the clock midway through dusk doesn't
// cause an exposure jump or prolong the transition.
export function daylight(mode){
  const day=mode==='noon'?'noon':'afternoon'
  let phase=mode==='night'?1:0
  night.value=phase
  return {
    mode,
    transition(next){
      if(next!=='day'&&next!=='night')return false
      const requested=next==='night'?next:day
      if(this.mode===requested)return false
      this.mode=requested
      return true
    },
    step(dt){
      const to=this.mode==='night'?1:0
      if(phase===to)return
      phase=Math.min(1,Math.max(0,phase+(to?1:-1)*dt/4))
      night.value=phase*phase*(3-2*phase)
    }
  }
}

export function setupDaylight(params,scripted){
  let saved
  if(!scripted)try{saved=localStorage.getItem('astra.light')}catch{}
  const state=daylight(chooseLight(params.get('light'),saved,scripted))
  if(!scripted)bindConditions(state,params,'light','lighting',()=>state.mode==='night'?'night':'day')
  return state
}
