import {clipAudio} from './audio.js'
import {canRecord,recordClip} from './clip-recorder.js'

// A single local download remains available in the pause menu. Keep it
// through failed attempts and release the URL on the next successful take.
export function clipPanel(canvas,menu,graphics){
  const get=id=>document.getElementById(id)
  const panel=get('clips'),record=get('recordClip'),stopButton=get('stopClip')
  const save=get('saveClip'),archive=get('lastClip'),status=get('clipMessage')
  const timer=stopButton.querySelector('time'),notice=panel.querySelector('output')
  let active,clock,timeout,url

  function message(text){
    notice.textContent=status.textContent=text
    status.hidden=!text
  }
  function dismissSoon(){
    clearTimeout(timeout)
    timeout=setTimeout(()=>{panel.hidden=true},9000)
  }
  function stop(){
    if(!active)return
    clearInterval(clock)
    stopButton.hidden=true
    notice.textContent='Finishing clip…'
    active.stop()
  }
  function result({blob,extension,hasAudio,error}){
    active=null
    clearInterval(clock)
    stopButton.hidden=true
    record.disabled=false
    if(error||!blob?.size){
      message('Could not record. Try a longer clip or another browser.')
    }else{
      const previous=url
      url=URL.createObjectURL(blob)
      const stamp=new Date().toISOString().slice(0,19).replaceAll(':','-')
      for(const link of [save,archive]){
        link.href=url
        link.download='Astra-'+stamp+'.'+extension
        link.hidden=false
      }
      const info=extension.toUpperCase()+' · '+(blob.size/1e6).toFixed(1)+' MB'
      archive.querySelector('small').textContent=info+(hasAudio?'':' · Silent')
      message(hasAudio?'':'Video only')
      if(previous)URL.revokeObjectURL(previous)
    }
    dismissSoon()
  }
  function toggle(){
    if(active)return stop()
    if(record.disabled)return
    if(get('settings').open)menu.toggle()
    clearTimeout(timeout)
    panel.hidden=false
    save.hidden=true
    message('')
    record.disabled=true
    const audio=clipAudio()
    const finished=data=>{
      audio?.close()
      result(data)
    }
    try{
      active=recordClip(canvas,audio?.track,finished)
    }catch{
      finished({error:true})
      return
    }
    const start=performance.now()
    stopButton.querySelector('kbd').textContent=menu.label('KeyB')
    const elapsed=()=>{
      const seconds=Math.min(30,Math.floor((performance.now()-start)/1000))
      timer.textContent='0:'+String(seconds).padStart(2,'0')+' / 0:30'
    }
    elapsed()
    clock=setInterval(elapsed,250)
    stopButton.hidden=false
  }

  if(!canRecord(canvas)){
    record.disabled=true
    record.title='Video recording is unavailable in this browser'
    return {stop,toggle}
  }
  record.onclick=toggle
  stopButton.onclick=stop
  // Stop before the drawing buffer changes size. The recorder handles a
  // hidden tab, context loss and its own time limit.
  graphics.addEventListener('click',stop,true)
  window.addEventListener('resize',stop,true)
  return {stop,toggle}
}
