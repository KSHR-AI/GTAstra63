import {clockRate,readRate,timeLabel} from './city-time.js'
import {coastDuration} from './coastal-weather.js'

export function skyPanel(light,weather,params,scripted){
  // The speed changes only the sun and the weather. The traffic and the
  // character always follow the same 60 Hz clock, even when the sky is held.
  const rateKey='astra.skyRate'
  let saved
  if(!scripted)try{saved=readRate(localStorage.getItem(rateKey))}catch{}
  clockRate.value=readRate(params.get('rate'))??saved??1
  const cycling=()=>light.mode==='cycle'
  const coastal=()=>weather.mode==='coast'
  function snapshot(){
    return {
      light:light.mode===light.day?'day':light.mode,weather:weather.mode,
      hour:light.hour,front:weather.phase,rate:clockRate.value
    }
  }
  function restore(sky){
    if(!sky)return
    light.transition(sky.light,true)
    weather.transition(sky.weather,true)
    if(cycling())light.seek(sky.hour)
    if(coastal())weather.seek(sky.front)
    clockRate.value=sky.rate
    light.syncUI?.()
    weather.syncUI?.()
    if(!scripted)sync()
  }
  if(scripted)return {snapshot,restore}

  const $=id=>document.getElementById(id)
  const panel=$('skyPace'),hours=$('clockHour'),front=$('front')
  const buttons=$('paceButtons').querySelectorAll('button')
  const hudHour=$('districtHour'),hudWeather=$('districtWeather')
  const note=$('paceNote')
  front.max=coastDuration-1
  function hud(){
    const hour=cycling()?timeLabel(light.hour):''
    const forecast=coastal()?weather.description():''
    if(hudHour.textContent!==hour){
      hudHour.textContent=hour
      hudHour.hidden=!hour
    }
    if(hudWeather.textContent!==forecast){
      hudWeather.textContent=forecast
      hudWeather.hidden=!forecast
    }
  }
  function sync(){
    hud()
    panel.hidden=!cycling()&&!coastal()
    if(panel.hidden)return
    $('clockRow').hidden=!cycling()
    $('frontRow').hidden=!coastal()
    if(cycling())slider(hours,Math.floor(light.hour*60+1e-7)%1440,timeLabel(light.hour))
    if(coastal())slider(front,Math.floor(weather.phase),weather.description())
    const rate=clockRate.value
    for(const button of buttons)button.setAttribute('aria-pressed',String(rate===Number(button.dataset.rate)))
    note.textContent=rate===0?'Held during play':cycling()?
      'One day in '+(24/rate)+' min':'One forecast in '+(coastDuration/60/rate)+' min'
  }
  function slider(input,at,label){
    input.value=at
    input.setAttribute('aria-valuetext',label)
    input.nextElementSibling.value=label
  }
  function updateLink(key,value){
    if(!params.has(key))return
    try{
      const url=new URL(location.href)
      url.searchParams.set(key,String(value))
      history.replaceState(history.state,'',url)
    }catch{} // Local files can have a read-only address.
  }
  hours.oninput=()=>{
    if(light.seek(hours.valueAsNumber/60))sync()
  }
  front.oninput=()=>{
    if(weather.seek(front.valueAsNumber))sync()
  }
  hours.onchange=()=>updateLink('hour',light.hour)
  front.onchange=()=>updateLink('front',weather.phase)
  for(const button of buttons)button.onclick=()=>{
    clockRate.value=Number(button.dataset.rate)
    try{localStorage.setItem(rateKey,String(clockRate.value))}catch{}
    updateLink('rate',clockRate.value)
    sync()
  }
  for(const id of ['lighting','conditions'])$(id).addEventListener('click',sync)
  sync()
  return {snapshot,restore,sync,hud}
}
