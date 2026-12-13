import {afterHoursKey,tripLabel} from './saves.js'
import {tripAccess} from './trip-access.js'

const baseKeys={
  KeyW:'Forward',KeyS:'Back',KeyA:'Left',KeyD:'Right',ShiftLeft:'Sprint / handbrake',
  Space:'Jump / brake',KeyE:'Enter / exit',KeyZ:'Look left',KeyX:'Look right',
  KeyM:'City map',KeyC:'Camera',KeyT:'Cable car',KeyV:'Weather',KeyP:'Photo mode',KeyN:'Time of day',
  KeyB:'Record clip',KeyQ:'Walk',KeyL:'Car radio',KeyK:'Next track',
}
const keyName=code=>code.replace(/^Key|^Digit/,'').replace('ShiftLeft','Shift')
const pref='astra.controls'
const defaults=keys=>Object.fromEntries(Object.keys(keys).map(code=>[code,code]))
const clamp=(v,lo,hi,fallback)=>Number.isFinite(v)?Math.max(lo,Math.min(v,hi)):fallback

export function preferences(data={},motion=false,shortcuts={}){
  const keys={...baseKeys,...shortcuts}
  const allowed=/^(Key[A-Z]|Digit[0-9]|ShiftLeft|Space)$/
  const reserved=['KeyG','KeyH','KeyF','KeyR']
  const mapping=Object.keys(keys).map(code=>data?.mapping?.[code])
  // A saved layout can already use a new binding for movement. In that case
  // give the new shortcuts unclaimed keys instead of resetting the layout.
  for(const code of ['KeyM','KeyC','KeyT','KeyV','KeyP','KeyN','KeyB','KeyQ','KeyL','KeyK',...Object.keys(shortcuts)]){
    const i=Object.keys(keys).indexOf(code)
    if(mapping[i]===undefined){
      mapping[i]=[code,'KeyV','KeyB','KeyN','KeyP',...Object.keys(keys)]
        .find(k=>!mapping.includes(k))
    }
  }
  const valid=new Set(mapping).size===mapping.length && mapping.every(k=>allowed.test(k)&&!reserved.includes(k))
  return {
    volume:clamp(data?.volume,0,1,.65), sensitivity:clamp(data?.sensitivity,.25,2,1),
    music:clamp(data?.music,0,1,.6),
    reduced:typeof data?.reduced==='boolean'?data.reduced:motion,
    mapping:valid?Object.fromEntries(Object.keys(keys).map((code,i)=>[code,mapping[i]])):defaults(keys)
  }
}

export function setupSettings({workshop,onPause,save,load,reset,slot,graphics,enabled,shortcuts={}}){
  const keys={...baseKeys,...shortcuts}
  let saved
  try{saved=JSON.parse(localStorage.getItem(pref))}catch{}
  const settings=preferences(enabled?saved:null,enabled && matchMedia('(prefers-reduced-motion: reduce)').matches,shortcuts)
  const $=id=>document.getElementById(id)
  const menu=$('settings'), message=$('notice')
  let assign=null
  const label=code=>keyName(settings.mapping[code]||code)
  function command(code){
    if(code==='ShiftRight')code='ShiftLeft'
    return Object.keys(keys).find(k=>settings.mapping[k]===code)??(Object.hasOwn(keys,code)?null:code)
  }
  function persist(){
    try{localStorage.setItem(pref,JSON.stringify(settings))}catch{
      message.textContent='Settings apply until you close this tab.'
    }
  }
  function updateBindings(){
    $('openPhoto').querySelector('kbd').textContent=label('KeyP')
    $('recordClip').querySelector('kbd').textContent=label('KeyB')
    $('perspective').querySelector('kbd').textContent=label('KeyC')
    $('lighting').querySelector('kbd').textContent=label('KeyN')
    $('conditions').querySelector('kbd').textContent=label('KeyV')
    for(const key of $('quickStart').querySelectorAll('[data-key]'))key.textContent=label(key.dataset.key)
    for(const button of $('bindings').querySelectorAll('button')){
      const code=button.dataset.code
      button.querySelector('kbd').textContent=assign===code?'Press a key':label(code)
    }
  }
  function bind(code){
    if(!assign)return
    if(code!=='Escape'){
      if(!/^(Key[A-Z]|Digit[0-9]|ShiftLeft|Space)$/.test(code)||['KeyG','KeyH','KeyF','KeyR'].includes(code)){
        message.textContent='Choose a letter, number, left Shift or Space. G, H, F and R are reserved.'
        return
      }
      const other=command(code)
      if(Object.hasOwn(keys,other))settings.mapping[other]=settings.mapping[assign]
      settings.mapping[assign]=code
      persist()
    }
    assign=null
    updateBindings()
    message.textContent=''
  }
  let pending,seen
  const access=tripAccess(afterHoursKey,()=>menu.open&&!menu.inert&&!document.hidden&&document.hasFocus())
  function refresh(){
    const info=slot()
    seen=info.raw
    $('load').disabled=!info.data
    return info
  }
  function changed(){
    if(!menu.open||pending||access.busy)return
    const previous=seen,info=refresh()
    if(previous===seen)return
    message.textContent=info.data?.city?'Another tab saved · '+tripLabel(info.data)+'. Your trip is still open.':
      info.notice||'The save was removed in another tab.'
  }
  window.addEventListener('storage',e=>{
    if(e.key===afterHoursKey||e.key===null)changed()
  })
  window.addEventListener('focus',changed)
  function interrupt(){
    if(!access.busy)return
    access.cancel()
    if(pending)confirmSave()
    message.textContent='Trip request canceled. Your current trip is still open.'
  }
  window.addEventListener('blur',interrupt)
  window.addEventListener('pagehide',interrupt)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt()})
  function confirmSave(request){
    pending=request
    $('pauseOptions').hidden=!!request
    $('saveConfirm').hidden=!request
    menu.setAttribute('aria-labelledby',request?'saveQuestion':'where')
    if(request){
      $('savedTrip').textContent='Saved trip · '+request.label
      $('replaceWarning').textContent=(request.changed?'Your save has changed. ':'')+
        'Replacing it with your current trip cannot be undone. To continue the saved trip, keep it and choose Load save.'
      $('keepSave').focus()
    }else $('save').focus()
  }
  function keepSave(){
    access.cancel()
    confirmSave()
    const {notice}=refresh()
    message.textContent=notice||'Nothing replaced.'
  }
  function toggle(){
    if(!enabled)return
    if(pending)return keepSave()
    assign=null
    if(menu.open){
      access.cancel()
      seen=undefined
      menu.close()
      document.activeElement?.blur()
      onPause(false)
    }else{
      onPause(true)
      const {data,notice}=refresh()
      message.textContent=notice||(data?.city?'On device · '+tripLabel(data):'')
      const vehicle=workshop?.()
      $('workshop').hidden=!vehicle
      if(vehicle){
        $('repairCar').textContent=vehicle.label
        $('repair').onclick=()=>{
          vehicle.repair()
          $('workshop').hidden=true
          message.textContent='Bodywork restored. Save to keep this change.'
          $('resume').focus()
        }
      }
      $('quality').textContent=graphics.querySelector('b').textContent
      $('where').textContent=$('location').textContent
      updateBindings()
      menu.showModal()
    }
  }
  $('pause').onclick=toggle
  menu.oncancel=e=>{e.preventDefault();toggle()}
  $('resume').onclick=toggle
  $('quality').onclick=()=>{
    graphics.click()
    $('quality').textContent=graphics.querySelector('b').textContent
  }
  function failed(reason){
    if(pending)confirmSave()
    const info=refresh()
    message.textContent=reason+(info.data?.city?' On device · '+tripLabel(info.data):'')
  }
  function saveTrip(confirmation){
    access.run(confirmation?confirmation.raw:seen,guarded=>{
      const result=save(confirmation)
      if(result&&typeof result==='object')return confirmSave(result)
      if(pending)confirmSave()
      const info=refresh()
      if(result===true&&info.data?.city){
        message.textContent='This trip saved · '+tripLabel(info.data)+(guarded?'':'. Use one tab to avoid conflicts.')
      }else message.textContent=typeof result==='string'?result:'Save failed. Check storage or the current trip.'
    },reason=>failed('Not saved. '+reason))
  }
  $('save').onclick=e=>{if(!pending&&e.detail<2)saveTrip()}
  $('keepSave').onclick=keepSave
  $('replaceSave').onclick=e=>{if(pending&&e.detail<2)saveTrip(pending)}
  $('load').onclick=()=>access.run(seen,()=>{
    if(load())toggle()
    else message.textContent='This save could not be restored.'
  },reason=>failed('Not loaded. '+reason))
  $('recover').onclick=()=>{reset();toggle()}
  for(const name of ['volume','music','sensitivity']){
    const el=$(name)
    function update(){
      el.nextElementSibling.value=Math.round(settings[name]*100)+'%'
    }
    el.value=settings[name]
    update()
    el.oninput=()=>{settings[name]=el.valueAsNumber;update();persist()}
  }
  $('reduced').checked=settings.reduced
  $('reduced').onchange=()=>{settings.reduced=$('reduced').checked;persist()}
  for(const [code,name] of Object.entries(keys)){
    const btn=document.createElement('button')
    btn.dataset.code=code
    btn.append(name,document.createElement('kbd'))
    btn.onclick=()=>{assign=code;updateBindings();message.textContent='Press Escape to cancel.'}
    $('bindings').append(btn)
  }
  $('defaults').onclick=()=>{
    assign=null
    settings.mapping=defaults(keys)
    updateBindings()
    persist()
    message.textContent='Default keys restored.'
  }
  return {settings,label,command,toggle,bind,get assigning(){return assign!==null},get confirming(){return !!pending}}
}

// The standard Gamepad mapping is read once per simulation tick. Edge actions
// fire once even at a different display refresh rate.
export function createController(){
  const menuButtons=[0,1,9,12,13,14,15]
  let previous=[]
  const dead=v=>Math.abs(v)<.15?0:Math.sign(v)*(Math.abs(v)-.15)/.85
  return function controller(){
    let pad
    try{pad=Array.from(navigator.getGamepads?.()??[]).find(p=>p?.mapping==='standard')}catch{}
    if(!pad){previous=[];return null}
    const pressed=pad.buttons.map(b=>b.pressed)
    const edge=i=>pressed[i]&&!previous[i]
    const controls={
      menuReleased:!menuButtons.some(i=>pressed[i]),
      local:edge(11),
      pulse:edge(7),map:edge(8),camera:edge(2),cable:edge(5),cancel:edge(1),up:edge(12),down:edge(13),left:edge(14),right:edge(15),
      x:dead(pad.axes[0]||0),y:dead(pad.axes[1]||0),rx:dead(pad.axes[2]||0),ry:dead(pad.axes[3]||0),
      throttle:(pad.buttons[7]?.value||0)-(pad.buttons[6]?.value||0),
      pause:edge(9),walk:pressed[4],jump:edge(0),brake:pressed[0],sprint:pressed[10]||pressed[1],handbrake:pressed[1],use:edge(3)
    }
    controls.mapDevice=pad.index+':'+pad.id
    controls.mapReleased=controls.menuReleased&&!pressed[8]&&!pressed[11]
    controls.neutral=!pressed.some(Boolean)&&!controls.x&&!controls.y&&!controls.rx&&!controls.ry&&
      !(pad.buttons[6]?.value>.05)&&!(pad.buttons[7]?.value>.05)
    previous=pressed
    return controls
  }
}
