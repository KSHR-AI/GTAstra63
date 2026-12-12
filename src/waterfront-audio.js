import { exposure, seeded } from './acoustics.js'
import { seaLionCalls, seaLionCycle, seaLionSplashes } from './sea-lion-cues.js'
import { gullPosition, gullCount } from './gulls.js'

const rate=24000, tau=2*Math.PI
const unit=x=>Math.max(0,Math.min(1,x))
const taper=(t,attack,release)=>unit(t/attack)*unit((1-t)/release)

// A short pulse train excites two vocal resonances. Varying the pulse
// spacing and throat opening gives the barks their rough, brassy attack.
function resonance(hz,width) {
  const w=tau*hz/rate, r=Math.exp(-Math.PI*width/rate)
  const a=2*r*Math.cos(w), b=r*r, c=(1-r)*Math.sin(w)
  let y=0, previous=0
  return x=>{
    const next=a*y-b*previous+c*x
    previous=y
    y=next
    return y
  }
}

function bark(data,random) {
  const throat=resonance(465,156), mouth=resonance(1160,320)
  let phase=0, jitter=0
  for(let i=0;i<data.length;i++){
    const t=i/data.length, air=random()*2-1
    const open=taper(t,.19,.72)
    phase+=(98+64*open-28*t+jitter)/rate
    if(phase>=1){
      phase-=1
      jitter=air*12
    }
    const pulse=phase<.14?Math.sin(Math.PI*phase/.14):0
    const breath=pulse+.13*air
    const voice=throat(breath)+.93*mouth(breath)+.018*air
    data[i]=.165*Math.tanh(voice*7)*taper(t,.055,.42)*(.7+.3*open)
  }
}

function gull(data,random) {
  let phase=0
  for(let i=0;i<data.length;i++){
    const t=i/data.length
    const lift=taper(t,.11,.8)
    phase+=tau*(760+635*lift+35*Math.sin(49*t)+22*(random()-.5))/rate
    const cry=Math.sin(phase)+.5*Math.sin(phase*2)+.22*Math.sin(phase*3)
    data[i]=.059*taper(t,.07,.49)*(cry+.17*(random()-.5))
  }
}

function splash(data,random) {
  let bass=0, spray=0
  for(let i=0;i<data.length;i++){
    const t=i/data.length, water=random()*2-1
    bass+=.047*(water-bass)
    spray+=.41*(water-spray)
    const foam=taper(t,.24,.84)**2
    data[i]=.69*bass*taper(t,.018,.95)**4+.18*spray*foam
  }
}

const calls={
  bark:{draw:bark,seconds:.38,radius:114},
  splash:{draw:splash,seconds:.74,radius:72},
  gull:{draw:gull,seconds:.56,radius:122}
}
// The dock and its animation share a clock. Stagger the low passes of
// two gulls and an answering call farther out over the channel.
const cues=[
  ...seaLionCalls.map(([at,x,z])=>({kind:'bark',at,x,z})),
  ...seaLionSplashes.map(([at,x,z])=>({kind:'splash',at,x,z})),
  ...[[3.46,0],[8.83,1],[15.98,3],[22.69,0]].filter(([,id])=>id<gullCount)
    .map(([at,id])=>({kind:'gull',at,id}))
]

export function createWaterfrontAudio(context,bus,{gain,pan,lowpass,target}) {
  const cache=new Map(), active=[]
  let previous

  function sample(kind){
    if(!cache.has(kind)){
      const {draw,seconds}=calls[kind]
      const buffer=context.createBuffer(1,Math.round(rate*seconds),rate)
      draw(buffer.getChannelData(0),seeded(buffer.length))
      cache.set(kind,buffer)
    }
    return cache.get(kind)
  }

  function start({kind,x,z,id},at,time,p){
    const point={x,y:0,z}
    if(id!==undefined)gullPosition(id,at,point)
    const distance=Math.hypot(point.x-p.x,point.y-p.y,point.z-p.z)
    const {radius}=calls[kind]
    if(distance>=radius)return
    const source=context.createBufferSource()
    source.buffer=sample(kind)
    // Each resting place has a different register, with smaller changes
    // between neighboring barks in a single exchange.
    const pitch=kind==='bark'?1+.126*Math.sin(z+.8)+.036*Math.cos(at*13):1+.12*Math.cos(at*7)
    source.playbackRate.value=pitch
    const position=pan(bus), volume=gain(position), filter=lowpass(volume,9000)
    source.connect(filter)
    const when=context.currentTime+Math.max(0,distance/343-(time-at))
    source.start(when)
    active.push({source,point,id,radius,pan:position.pan,gain:volume.gain,hz:filter.frequency,
      end:when+source.buffer.duration/pitch})
  }

  return function update(p,yaw,time){
    const before=previous
    previous=time
    if(!p||p.z>=-246||before===undefined||time<before||time-before>.35){
      for(const v of active){
        target(v.gain,0,.004)
        v.source.stop(context.currentTime+.024)
      }
      active.length=0
      return
    }
    // A frame can straddle the cycle boundary. Compare absolute cue times
    // so each mouth opening or water impact sounds once at either frame rate.
    const cycle=Math.floor(time/seaLionCycle)*seaLionCycle
    for(const cue of cues){
      let at=cycle+cue.at
      if(at>time)at-=seaLionCycle
      if(at>before)start(cue,at,time,p)
    }
    for(let i=active.length-1;i>=0;i--){
      const v=active[i]
      if(context.currentTime>=v.end){active.splice(i,1);continue}
      if(v.id!==undefined)gullPosition(v.id,time,v.point)
      const dx=v.point.x-p.x, dz=v.point.z-p.z
      const d=Math.max(2,Math.hypot(dx,dz,v.point.y-p.y))
      const clear=exposure(p,v.point.x,v.point.z)
      const reach=unit((1-d/v.radius)*3)/Math.sqrt(1+(d/23)**2)
      const shore=unit((-p.z-246)/34)
      target(v.gain,reach*shore*(.16+.84*clear),.017)
      target(v.pan,.9*(dx*Math.cos(yaw)+dz*Math.sin(yaw))/d,.025)
      target(v.hz,540+clear*11000/(1+d/78),.04)
    }
  }
}
