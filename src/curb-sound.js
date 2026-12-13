import {exposure} from './acoustics.js'

// A pair of slightly detuned diaphragms. The long high blast and short
// answer share one lamp cycle. Render once, only on first audible contact.
function alarm(context){
  const rate=24000
  const buffer=context.createBuffer(1,rate*.8,rate)
  const data=buffer.getChannelData(0)
  for(const [start,length,hz] of [[.06,.31,487],[.47,.16,416]]){
    let phase=0
    for(let i=0;i<rate*length;i++){
      const t=i/rate
      const envelope=Math.min(1,t*90,(length-t)*26)
      phase+=2*Math.PI*hz/rate*(1-.18*Math.exp(-t*100)-.05*(1-envelope))
      data[i+rate*start]=envelope*(.071*Math.sin(phase)+.046*Math.sin(1.213*phase)
        +.036*Math.sin(2*phase)+.024*Math.sin(3.004*phase)+.021*Math.sin(2.426*phase))
    }
  }
  return buffer
}

export function curbSound(context,bus,{gain,pan,lowpass,target}){
  let sample
  const voices=new Map()
  const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z,(a.y??0)-(b.y??0))
  return function update(events,p,yaw,time){
    for(const [event,v] of voices){
      if(events?.includes(event) && time<event.time+event.sound &&
        range(p,event.car.p)<68)continue
      target(v.level.gain,0,.006)
      v.source.stop(context.currentTime+.04)
      voices.delete(event)
    }
    if(!events?.length)return
    for(const event of events){
      const age=time-event.time
      if(age>=event.sound)continue
      const car=event.car.p,x=car.x-p.x,z=car.z-p.z
      const d=range(p,car)
      if(d>=68)continue
      let voice=voices.get(event)
      if(!voice){
        const stereo=pan(bus),level=gain(stereo),filter=lowpass(level,9000)
        const source=context.createBufferSource()
        source.buffer=sample??=alarm(context)
        source.loop=true
        source.connect(filter)
        // Also cap playback on the audio clock if rendering stalls.
        source.start(0,age%.8,event.sound-age)
        voice={source,level,stereo,filter}
        voices.set(event,voice)
      }
      const clear=exposure(p,car.x,car.z)
      const falloff=Math.min(1,(68-d)/20)/(1+(d/15)**1.7)
      target(voice.level.gain,falloff*(.13+.87*clear)*(.6+.5*event.intensity),.025)
      target(voice.stereo.pan,.94*(x*Math.cos(yaw)+z*Math.sin(yaw))/Math.max(2,d),.04)
      target(voice.filter.frequency,490+clear*(10400-110*d))
    }
  }
}
