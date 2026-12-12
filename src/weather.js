import {Matrix4, Vector4, MathUtils} from 'three'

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

export function chooseWeather(requested,saved,scripted=false){
  if(Object.hasOwn(climates,requested))return requested
  if(!scripted && Object.hasOwn(climates,saved))return saved
  return 'clear'
}

export function districtWeather(mode){
  const initial=climates[chooseWeather(mode)]
  const from={...initial}
  // Sunlight fades first. Dampness remains for a few seconds after the rain
  // stops so a long reflection does not disappear under a moving vehicle.
  const state={
    mode:chooseWeather(mode), time:unit(0),
    pavement:{
      image:unit(null),projection:unit(new Matrix4()),
      plane:unit(new Vector4(0,1,0,0)),strength:unit(0)
    }
  }
  let elapsed=Infinity
  for(const key of channels)state[key]=unit(initial[key])
  state.transition=(next,instant=false)=>{
    if(!Object.hasOwn(climates,next)||next===state.mode)return false
    for(const key of channels){
      from[key]=state[key].value
      if(instant)state[key].value=climates[next][key]
    }
    state.mode=next
    elapsed=instant?Infinity:0
    return true
  }
  state.step=(dt,seconds)=>{
    state.time.value=seconds
    if(elapsed===Infinity)return
    elapsed+=dt
    const target=climates[state.mode]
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
  const state=districtWeather(chooseWeather(params.get('weather'),saved,scripted))
  scene.userData.weather=state
  if(!scripted)bindConditions(state,params,'weather','conditions',()=>state.mode)
  return state
}

let timer
export function bindConditions(state,params,key,id,selected){
  const group=document.getElementById(id)
  const choices=[...group.querySelectorAll('button')]
  function mark(){
    for(const button of choices)button.setAttribute('aria-pressed',String(button.dataset.sky===selected()))
  }
  const status=document.querySelector('#forecast')
  function change(mode){
    if(!state.transition(mode))return
    mark()
    try{localStorage.setItem('astra.'+key,state.mode)}catch{}
    if(params.has(key)){
      try{
        const url=new URL(location.href)
        url.searchParams.set(key,state.mode)
        history.replaceState(history.state,'',url)
      }catch{} // Some local-file tabs allow only fragment changes.
    }
    clearTimeout(timer)
    if(!document.getElementById('settings').open){
      status.dataset.label=group.getAttribute('aria-label')
      status.textContent=choices.find(b=>b.dataset.sky===mode).textContent.trim()
      status.hidden=false
      timer=setTimeout(()=>{status.hidden=true},2100)
    }else status.hidden=true
  }
  for(const button of choices)button.onclick=()=>change(button.dataset.sky)
  state.cycle=()=>{
    const i=choices.findIndex(b=>b.dataset.sky===selected())
    change(choices[(i+1)%choices.length].dataset.sky)
  }
  mark()
}
