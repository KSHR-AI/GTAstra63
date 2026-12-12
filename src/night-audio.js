import {exposure} from './acoustics.js'

const unit=x=>Math.max(0,Math.min(1,x))
const tau=2*Math.PI

// Inward-facing cypress beds on the four terraced slopes. Different
// phrase lengths keep the two sides of Hyde from singing in unison.
const beds=[
  {x:-18,z:-45.7,period:3.83,start:.61,pitch:.94},
  {x:17.6,z:-45.9,period:4.57,start:2.28,pitch:1.13},
  {x:-19.2,z:-74.4,period:4.21,start:1.48,pitch:1.04},
  {x:18.1,z:-74.3,period:3.68,start:.29,pitch:.86}
]
const channel={x:-171,z:-556,period:20.6,start:10.34,pitch:1}

function crickets(context){
  const rate=16000, buffer=context.createBuffer(1,rate*.72,rate)
  const data=buffer.getChannelData(0)
  // Each closing stroke of a wing excites a short descending pulse.
  for(const [start,count,strength] of [[.006,5,.73],[.266,4,1],[.547,5,.62]]){
    for(let pulse=0;pulse<count;pulse++){
      const at=Math.round(rate*(start+pulse*.031))
      const hz=3650+80*Math.sin(47*start+pulse*.85)
      for(let i=0;i<rate*.024;i++){
        const t=i/rate
        const envelope=Math.sin(Math.PI*t/.024)**2
        data[at+i]=.017*strength*envelope*Math.sin(tau*t*(hz-2200*t))
      }
    }
  }
  return buffer
}

function foghorn(context){
  const rate=8000, buffer=context.createBuffer(1,rate*3.4,rate)
  const delay=Math.round(rate*.432)
  const data=buffer.getChannelData(0)
  // A slow rise to pressure, a beating second partial and the diffuse
  // return from the headland behind the channel.
  for(let i=0;i<data.length;i++){
    const t=i/rate
    const pressure=unit(t/.42)**2*unit((2.45-t)/1.38)**2
    const a=tau*(103*t+.44*Math.exp(-6*t))
    const body=Math.sin(a)+.42*Math.sin(2*a)+.19*Math.sin(2.007*a)+.08*Math.sin(3*a)
    data[i]=.024*pressure*body
    if(i>=delay)data[i]+=.19*data[i-delay]
  }
  return buffer
}

// Called on the existing acoustic probe tick, only while the sky is dark.
export function createNightAudio(context,{cabin,bay,gain,pan,target}){
  const active=[]
  let previous, insects, signal
  function silence(){
    for(const voice of active){
      target(voice.level,0,.005)
      voice.source.stop(context.currentTime+.025)
    }
    active.length=0
    previous=undefined
  }

  return function update(p,yaw,time,dark,weather,morning=0){
    if(!p)return silence()
    if(time<previous||time-previous>.5)silence()
    const air=dark*(1-.79*(weather?.rain?.value??0))*(1-.8*morning)
    const mist=weather?.mist?.value??0
    const now=context.currentTime
    function trigger(point){
      const {period,start,x,z,pitch}=point
      const pass=Math.floor((time-start)/period)
      if(previous===undefined||Math.floor((previous-start)/period)===pass)return
      const at=start+pass*period
      const offshore=point===channel
      const d=Math.hypot(x-p.x,z-p.z)
      if(!offshore&&d>=31)return
      const position=pan(offshore?bay:cabin), volume=gain(position)
      const source=context.createBufferSource()
      source.buffer=offshore?(signal??=foghorn(context)):(insects??=crickets(context))
      const speed=pitch*(1+(offshore ? .012 : .049)*Math.sin(pass*5.6+x))
      source.playbackRate.value=speed
      source.connect(volume)
      const when=now+Math.max(0,d/343-(time-at))
      source.start(when)
      active.push({source,point,level:volume.gain,side:position.pan,end:when+source.buffer.duration/speed})
    }

    if(Math.abs(p.x)<51&&p.z>-106&&p.z< -14){
      for(const bed of beds)trigger(bed)
    }
    if(p.z< -80)trigger(channel)
    for(let i=active.length-1;i>=0;i--){
      const voice=active[i]
      if(voice.end<=now){active.splice(i,1);continue}
      const {x,z}=voice.point
      const dx=x-p.x, dz=z-p.z, d=Math.hypot(dx,dz)
      const side=(dx*Math.cos(yaw)+dz*Math.sin(yaw))/Math.max(2,d)
      target(voice.side,.82*side,.048)
      // The bay bus already follows building occlusion. The smaller
      // sources use individual sight lines through the garden walls.
      let level=0
      if(voice.point===channel){
        level=dark*(.66+.34*mist)*unit((-p.z-80)/190)/Math.sqrt(1+(d/390)**2)
      }else if(d<31){
        level=air*unit(1-d/31)**1.36*exposure(p,x,z)
      }
      target(voice.level,level,.03)
    }
    previous=time
  }
}
