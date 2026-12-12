import {exposure} from './acoustics.js'

const unit=x=>Math.max(0,Math.min(1,x))
const tau=2*Math.PI

export function morningWeight(hour){
  const t=unit(Math.min((hour-4.9)/1.1,(10-hour)/3.25))
  return t*t*(3-2*t)
}

// A whistle can bend up and back down in a single breath. Each row
// gives the onset, duration, two end pitches, bow of the curve and level.
function song(context,phrase){
  const rate=20000, buffer=context.createBuffer(1,rate*1.12,rate)
  const data=buffer.getChannelData(0)
  for(const [at,duration,from,to,bow,level] of phrase){
    const start=Math.round(at*rate)
    let phase=0
    for(let i=0;i<duration*rate;i++){
      const t=i/(duration*rate), arch=4*t*(1-t)
      const pitch=from+(to-from)*t+arch*bow+31*Math.sin(i*94/rate)
      phase+=tau*pitch/rate
      const breath=unit(t*7)*unit((1-t)*3)*(.68+.32*arch)
      data[start+i]=.021*level*breath*(Math.sin(phase)+.085*Math.sin(2*phase))
    }
  }
  // The far side of the street answers a little after the near facade.
  for(let i=829;i<data.length;i++)data[i]+=.13*data[i-829]+(i>=1783 ? .075*data[i-1783] : 0)
  return buffer
}

// Advance a damped sinusoid by recurrence. Retire short-lived upper
// partials once their energy has fallen below the audible tail.
function partial(data,start,angle,decay,level){
  const r=Math.exp(-decay), a=2*r*Math.cos(angle), b=r*r
  let y=level*Math.sin(angle), prev=0
  const end=Math.min(data.length,start+Math.ceil(7/decay))
  for(let i=start;i<end;i++){
    data[i]+=y*unit((i-start)/360)*unit((end-i)/1800)
    const next=a*y-b*prev
    prev=y
    y=next
  }
}

// Two bronze bells beyond Nob Hill. A low hum outlasts the minor third
// and the brighter upper modes. Render once instead of running a bank
// of oscillators each time the clock passes six.
function bells(context){
  const rate=12000, buffer=context.createBuffer(1,rate*6.4,rate)
  const data=buffer.getChannelData(0)
  const modes=[
    [.5,.009,.84],[1,.017,1.1],[1.003,.008,1.24],[1.19,.012,1.55],
    [1.49,.007,1.73],[2.01,.014,2.23],[2.73,.006,3.7],[4.12,.004,6.4]
  ]
  for(const [at,hz] of [[0,349],[1.34,261]]){
    const start=Math.round(at*rate)
    for(const [ratio,level,decay] of modes){
      partial(data,start,tau*hz*ratio/rate,decay/rate,level)
    }
  }
  for(let i=1453;i<data.length;i++)data[i]+=.21*data[i-1453]+(i>=3287 ? .14*data[i-3287] : 0)
  return buffer
}

// Clock time controls the extent of the chorus. The songs themselves
// use simulation seconds so the fast clock never speeds up the birds.
export function createMorningAudio(context,{cabin,pan,gain,target}){
  const songs=[
    [[0,.24,2160,2790,370,1],[.316,.16,2880,2090,520,.89],[.548,.18,2350,3010,140,.76]],
    [[0,.17,3160,2620,420,.84],[.25,.14,2940,2370,360,1],[.49,.08,2750,3430,420,.63],
      [.598,.074,2720,3410,440,.61],[.692,.068,2690,3190,410,.48],[.78,.06,2570,3040,380,.34]],
    [[0,.088,2090,2950,220,.62],[.21,.28,1770,2210,-180,1],[.56,.31,2460,1740,360,.88]]
  ]
  // The broadleaf trees by Lombard and cypresses on the winding street.
  // Offset each bird within its own period, leaving room for a little drift.
  const trees=[
    [-9.28,90,9.4,1.73,0],[17,69.32,11.7,4.19,2],[-9.28,28,13.1,6.7,1],
    [16.6,50.68,15.9,10.43,1],[-40.4,-14.1,12.1,3.54,2],[43.2,-14.1,9.8,1.44,0],
    [-18,-45.7,11.9,1.87,0],[17.6,-45.9,13.7,5.39,1],
    [-19.2,-74.4,14.6,8.61,1],[18.1,-74.3,10.7,3.78,2],
    [-41.4,-106,10.6,5.95,2],[42.5,-105.9,13.4,9.1,0]
  ]
  const buffers=[], active=[]
  let previous, lastHour, chime, nextBell=0

  function silence(){
    if(previous===undefined)return
    for(const voice of active){
      target(voice.level,0,.005)
      voice.source.stop(context.currentTime+.025)
    }
    active.length=0
    previous=undefined
  }

  function start(buffer,x,z,when,pitch){
    const position=pan(cabin), volume=gain(position)
    const source=context.createBufferSource()
    source.buffer=buffer
    source.playbackRate.value=pitch
    source.connect(volume)
    source.start(when)
    active.push({source,x,z,level:volume.gain,side:position.pan,end:when+buffer.duration/pitch})
  }

  return function update(p,yaw,time,hour,rate,weight,rain,street){
    if(!p)return silence()
    const dt=time-previous, elapsed=(hour-lastHour)*60
    const now=context.currentTime
    if(dt<0||dt>.5||elapsed<0||elapsed>dt*12+.001)silence()
    if(previous!==undefined){
      // Ignore jumps across six, including edits with a running clock.
      // Keep the cooldown across pause, mute and clock resets.
      if(rate>0&&lastHour<6&&hour>=6&&Math.abs(elapsed-dt*rate)<.001&&now>=nextBell){
        const d=Math.hypot(136-p.x,356-p.z)
        if(d<610){
          const delay=Math.max(0,d/343-(hour-6)*60/rate)
          start(chime??=bells(context),136,356,now+delay,1)
          nextBell=now+60
        }
      }
      for(const [x,z,period,offset,id] of trees){
        if(Math.abs(x-p.x)>=46||Math.abs(z-p.z)>=46)continue
        const d=Math.hypot(x-p.x,z-p.z)
        if(d>=46)continue
        const pass=Math.floor(time/period)
        const at=pass*period+offset+.68*Math.sin(x+pass*4.91)
        if(at<=previous||at>time)continue
        // Leave an occasional gap of a full phrase, independently per tree.
        if(pass>1&&Math.sin(pass*2.17+x)>.84)continue
        const pitch=1+.09*Math.sin(x-z)+.043*Math.sin(pass*2.8+z)
        start(buffers[id]??=song(context,songs[id]),x,z,now+Math.max(0,d/343-(time-at)),pitch)
      }
    }
    previous=time
    lastHour=hour
    for(let i=active.length-1;i>=0;i--){
      const v=active[i]
      if(v.end<=now){active.splice(i,1);continue}
      const x=v.x-p.x, z=v.z-p.z, d=Math.hypot(x,z)
      const bell=v.source.buffer===chime
      // Low bells carry over rooflines. Nearby whistles are screened by
      // shop fronts and fade in heavy rain.
      const level=bell ? (.64+.36*street)*unit((630-d)/265)
        : d<46 ? (1-.84*rain)*(1-d/46)**1.3*exposure(p,v.x,v.z) : 0
      target(v.level,level*weight,.035)
      target(v.side,(bell ? .64 : .88)*(x*Math.cos(yaw)+z*Math.sin(yaw))/Math.max(4,d),.046)
    }
  }
}
