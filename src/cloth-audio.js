import {seeded} from './acoustics.js'

const rate=22050
const unit=x=>Math.max(0,Math.min(1,x))

// Time to the main fold, width of the stroke and total length in seconds.
const strokes={
  gather:[.1,.16,.27],
  settle:[.06,.16,.29],
  jump:[.132,.194,.31],
  land:[.086,.16,.32]
}

// Separate entry and exit speeds keep a wavering stick quiet.
function paceBand(speed,previous){
  if(speed>(previous===3 ? 6 : 7))return 3
  if(speed>(previous>=2 ? 2.5 : 3.5))return 2
  return speed>(previous ? .24 : .55) ? 1 : 0
}

function render(context,event,speed,side,impact,random){
  const land=event==='land'
  const run=unit((speed-1.6)/3.2), sprint=unit((speed-4.8)/4.2)
  // Sleeves pass the ribs about a quarter of a gait cycle after contact.
  // The faster the swing, the shorter and brighter the rub.
  const [peak,length,duration]=strokes[event]??[.237-.103*run-.056*sprint,.179-.047*run-.049*sprint]
  const buffer=context.createBuffer(2,Math.ceil(rate*(duration??peak+length)),rate)
  const left=buffer.getChannelData(0), right=buffer.getChannelData(1)
  const force=land ? .68+.62*unit(impact/8) : event==='jump' ? 1 : .54+.46*unit(speed/9)
  const level=force*(.85+.3*random())

  // Overlapping folds catch and release at slightly different points.
  // Modulate friction pressure on a finer scale within each stroke.
  function rub(at,span,hz,gain,pan){
    const start=Math.round(at*rate), n=Math.round(span*rate)
    const a=1-Math.exp(-2*Math.PI*hz/rate), b=a*.27
    let fast=0,slow=0,band=0,pressure=0,load=0
    for(let i=0;i<n && start+i<left.length;i++){
      if(i%82===0)load=.28+random()
      pressure+=.037*(load-pressure)
      fast+=a*(2*random()-1-fast)
      slow+=b*(fast-slow)
      band+=a*(fast-slow-band)
      const t=i/n, envelope=4*t*(1-t)
      const v=level*gain*band*pressure*envelope*envelope
      left[start+i]+=v*(1-pan)
      right[start+i]+=v*(1+pan)
    }
  }
  const pan=side*(land ? .08 : .25)
  rub(peak-length*.36,length*1.2,1120+420*run,.032,pan)
  for(let j=0;j<7;j++){
    const at=peak+length*(random()-.58)*.59
    rub(at,length*(.09+.34*random()),1500+2350*random(),.006+.009*random(),pan)
  }
  // The sling bears on the right shoulder. It tugs a little behind the
  // cotton shell, then drops back against it as the knees straighten.
  rub(peak+.007,length*.59,650+260*random(),.028,.32)
  if(land||event==='settle')rub(peak+.093,.13,land?970:740,.025,.19)
  return buffer
}

export function createClothAudio(context,output){
  const active=new Set(), random=seeded(46309)
  let previousTime,gait=0,air=false,lastChange=-Infinity,lastSound=-Infinity
  function play(event,speed,side=0,impact=0){
    const now=context.currentTime
    if(event==='step' && now-lastSound<.09)return
    lastSound=now
    const source=context.createBufferSource()
    source.buffer=render(context,event,speed,side,impact,random)
    source.connect(output)
    source.onended=()=>active.delete(source)
    active.add(source)
    source.start()
  }
  function silence(){
    for(const source of active)source.stop()
    active.clear()
    previousTime=undefined
    gait=0
    air=false
    lastChange=lastSound=-Infinity
  }
  function update(enabled,time,speed,flight){
    if(!enabled){
      if(previousTime!==undefined||active.size)silence()
      return
    }
    if(previousTime!==undefined&&(time<previousTime||time-previousTime>.5))silence()
    const next=paceBand(speed,gait)
    const flying=flight?.phase==='air'
    if(previousTime!==undefined){
      if(flying&&!air)play('jump',speed)
      // Count a full acceleration from rest to sprint as one pull on the coat.
      if(!flight&&next!==gait&&time-lastChange>.28){
        play(next>gait?'gather':'settle',speed)
        lastChange=time
      }
    }
    previousTime=time
    gait=next
    air=flying
  }
  return {play,update,silence}
}
