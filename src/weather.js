import {hydeFront} from './hyde-inversion.js'
import {Matrix4, Vector4, MathUtils} from 'three'
import {coastDuration,sampleCoast,startFront} from './coastal-weather.js'

// A weather selection changes the whole district together. Shader materials
// share uniform objects for the lifetime of the scene, including after a
// graphics mode switch or a restored WebGL context.
const climates={
  clear:{cloud:0,mist:0,rain:0,wet:0},
  fog:{cloud:.78,mist:1,rain:0,wet:.36},
  rain:{cloud:1,mist:.61,rain:1,wet:1}
}
const channels=Object.keys(climates.clear)
const preference='astra.weather'
const unit=value=>({value})
const valid=mode=>mode==='coast'||(typeof mode==='string'&&Object.hasOwn(climates,mode))

export function chooseWeather(requested,saved,scripted=false){
  if(valid(requested))return requested
  if(!scripted && valid(saved))return saved
  return 'clear'
}

export function districtWeather(mode,phaseSeconds=0){
  mode=chooseWeather(mode)
  const coast={...climates.clear},from={}
  let forecast
  // Sunlight fades first. Dampness remains for a few seconds after the rain
  // stops so a long reflection does not disappear under a moving vehicle.
  const state={
    mode,phase:0,time:unit(0),bank:unit(hydeFront(0)),
    pavement:{
      image:unit(null),projection:unit(new Matrix4()),
      plane:unit(new Vector4(0,1,0,0)),strength:unit(0)
    }
  }
  const previous=hydeFront(0)
  let elapsed=Infinity
  for(const key of channels)state[key]=unit(0)
  function sample(seconds){
    const phase=seconds%coastDuration
    state.phase=phase>0?phase:(phase+coastDuration)%coastDuration
    forecast=sampleCoast(state.phase,coast)
  }
  function apply(target){
    hydeFront(state.phase,state.bank.value)
    for(const key of channels)state[key].value=target[key]
  }
  state.description=()=>state.mode==='coast'?forecast:state.mode[0].toUpperCase()+state.mode.slice(1)
  state.seek=seconds=>{
    if(state.mode!=='coast'||!Number.isFinite(seconds))return false
    sample(seconds)
    apply(coast)
    elapsed=Infinity
    return true
  }
  if(mode==='coast')state.seek(Number.isFinite(phaseSeconds)?phaseSeconds:0)
  else apply(climates[mode])
  state.transition=(next,instant=false)=>{
    if(!valid(next))return false
    if(next===state.mode&&(!instant||elapsed===Infinity))return false
    for(const key of channels)from[key]=state[key].value
    previous.copy(state.bank.value)
    if(next==='coast')sample(0)
    else state.phase=0
    state.mode=next
    if(instant)apply(climates[next]??coast)
    elapsed=instant?Infinity:0
    return true
  }
  state.step=(dt,seconds,rate=1)=>{
    state.time.value=seconds
    if(state.mode==='coast'){
      const advance=dt*rate
      if(advance&&Number.isFinite(advance))sample(state.phase+advance)
      if(elapsed===Infinity)return apply(coast)
    }else if(elapsed===Infinity)return
    elapsed+=dt
    const fade=MathUtils.smoothstep(elapsed,0,2.9)
    const bank=hydeFront(state.phase,state.bank.value)
    if(fade<1){
      const weight=previous.x*(1-fade)
      const strength=weight+bank.x*fade
      if(weight>0)bank.lerp(previous,weight/strength)
      bank.x=strength
    }
    const target=climates[state.mode]??coast
    for(const key of channels){
      const drying=key==='wet' && from[key]>target[key]
      const start=drying ? .68 : key==='rain'&&target.rain ? .26 : 0
      const stop=drying?4.8:key==='rain'?1.26:key==='mist'?2.9:1.88
      const t=MathUtils.smoothstep(elapsed,start,stop)
      state[key].value=t===1?target[key]:MathUtils.lerp(from[key],target[key],t)
    }
    if(elapsed>=4.8)elapsed=Infinity
  }
  return state
}

export function setupWeather(scene,params,scripted){
  let saved
  if(!scripted)try{saved=localStorage.getItem(preference)}catch{}
  const mode=chooseWeather(params.get('weather'),saved,scripted)
  const state=districtWeather(mode,startFront(params))
  scene.userData.weather=state
  if(!scripted)bindConditions(state,params,'weather','conditions',()=>state.mode)
  return state
}

let timer
export function bindConditions(state,params,key,id,selected){
  const group=document.getElementById(id)
  const choices=[...group.querySelectorAll('button')]
  const status=document.querySelector('#forecast')
  const offset=key==='weather'?'front':'hour'
  state.syncUI=(persist=false)=>{
    for(const button of choices)button.setAttribute('aria-pressed',String(button.dataset.sky===selected()))
    clearTimeout(timer)
    status.hidden=true
    if(!persist)return
    try{localStorage.setItem('astra.'+key,state.mode)}catch{}
    if(params.has(key)||params.has(offset)){
      try{
        const url=new URL(location.href)
        if(params.has(key))url.searchParams.set(key,state.mode)
        url.searchParams.delete(offset)
        history.replaceState(history.state,'',url)
      }catch{} // Some local-file tabs allow only fragment changes.
    }
  }
  function change(mode){
    if(!state.transition(mode))return
    state.syncUI(true)
    if(!document.getElementById('settings').open){
      status.dataset.label=group.getAttribute('aria-label')
      status.textContent=choices.find(b=>b.dataset.sky===mode).textContent.trim()
      status.hidden=false
      timer=setTimeout(()=>{status.hidden=true},2100)
    }
  }
  for(const button of choices)button.onclick=()=>change(button.dataset.sky)
  state.cycle=()=>{
    const i=choices.findIndex(b=>b.dataset.sky===selected())
    change(choices[(i+1)%choices.length].dataset.sky)
  }
  state.syncUI()
}
