// Callback start to callback start, attributed to the scene drawn by the
// earlier callback. Keep the simulation clock and its catch-up cap out of it.
export const limit=262144
const groups={other:0,fare:1,tide:2,pulse:4,night:8,coast:16}
const activityBits=groups.fare|groups.tide|groups.pulse

function flags({fares,pursuit,pulse,daylight,weather}){
  return (fares.busy?groups.fare:0) | (pursuit.active?groups.tide:0) |
    (pulse.state.active?groups.pulse:0) | (daylight.mode==='night'?groups.night:0) |
    (weather.mode==='coast'?groups.coast:0)
}

export function createSample(build,quality,width,height){
  const gaps=new Float64Array(limit), tags=new Uint8Array(limit)
  let count=0,previous,mask
  return {
    interrupt(){previous=undefined},
    get count(){return count},
    frame(now,activities){
      if(count===limit)return true
      if(previous!==undefined && now>previous){
        gaps[count]=now-previous
        tags[count++]=mask
      }
      previous=now
      mask=flags(activities)
      return count===limit
    },
    // Sort only on manual download. Reuse the same scratch space for each subset.
    report(stopped){
      if(!count)return null
      const scratch=new Float64Array(count)
      function summarize(bit){
        let intervals=0,activeMs=0,over100ms=0
        for(let i=0;i<count;i++){
          if(bit===groups.other ? tags[i]&activityBits : bit && !(tags[i]&bit))continue
          const gap=gaps[i]
          scratch[intervals++]=gap
          activeMs+=gap
          if(gap>100)over100ms++
        }
        if(!intervals)return
        scratch.subarray(0,intervals).sort()
        const percentile=p=>Number(scratch[Math.ceil(p*intervals)-1].toFixed(2))
        return {intervals,activeMs:Number(activeMs.toFixed(2)),medianMs:percentile(.5),
          p95ms:percentile(.95),p99ms:percentile(.99),worstMs:percentile(1),over100ms}
      }
      const activities={}
      for(const [name,bit] of Object.entries(groups)){
        const summary=summarize(bit)
        if(summary)activities[name]=summary
      }
      return {schema:'astra.after-hours.callbacks.v1',classification:'Diagnostic only',
        build,quality,width,height,stopped,callbacks:summarize(),activities}
    }
  }
}

function download(data){
  const link=document.createElement('a')
  link.download='astra-after-hours-'+data.quality+'-'+data.build+'.json'
  link.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}

// Installed only by the explicit free-roam link. No extra animation loop.
export function measurePlay({build,gl,graphics,button,activities,playing,play,detach}){
  const controller=new AbortController(), options={signal:controller.signal}
  const controls=document.createElement('div')
  controls.className='actions'
  const status=document.createElement('small'), stop=document.createElement('button')
  status.setAttribute('role','status')
  controls.append(status,stop)
  document.querySelector('#pauseOptions .actions').after(controls)
  let sample,ready=false,ended=false

  function interrupt(){
    sample?.interrupt()
    status.textContent='After Hours · Diagnostic only · '+(sample?.count??0)+' intervals'
  }
  function finish(reason){
    if(ended)return
    ended=true
    controller.abort()
    detach()
    const count=sample?.count??0
    status.textContent='Diagnostic only · Stopped ('+reason+') · '+count+' intervals'
    stop.disabled=!count
    stop.textContent=count?'Download JSON':'No samples'
    let data
    stop.onclick=count?()=>{
      data??=sample.report(reason)
      sample=null
      download(data)
    }:null
  }
  interrupt()
  stop.textContent='Stop measurement'
  stop.onclick=()=>finish('manual')
  window.addEventListener('blur',interrupt,options)
  document.addEventListener('visibilitychange',interrupt,options)
  window.addEventListener('resize',()=>{if(sample)finish('resize')},options)
  button.addEventListener('click',()=>finish('profile change'),options)
  gl.canvas.addEventListener('webglcontextlost',()=>finish('context loss'),options)

  function frame(now){
    if(ended)return play(now)
    const start=performance.now()
    play(now)
    if(ended)return
    if(!playing()||document.hidden||!document.hasFocus()){
      sample?.interrupt()
      return
    }
    // Exclude the loading draw. Keep every subsequent active gap, even seconds long.
    if(!ready){ready=true;return}
    sample??=createSample(build,graphics.name,gl.drawingBufferWidth,gl.drawingBufferHeight)
    if(sample.frame(start,activities))finish('limit')
  }
  return {frame,interrupt}
}
