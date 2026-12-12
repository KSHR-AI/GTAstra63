const rate=12000, tau=2*Math.PI, eighth=.3, bar=eighth*8
const unit=x=>Math.max(0,Math.min(1,x))
const frequency=key=>440*2**((key-69)/12)

// "Through the Steam", for gaohu and plucked strings. Each measure
// pairs a picked line (rests are zeroes) with the bow's entrances,
// pitches and lengths in eighths. Negative pitches slide up to the note.
const tune=[
  [[55,0,62,67,71,0,69,62], []],
  [[52,59,64,0,67,69,71,0], [[5.75,74,1],[6.75,76,1]]],
  [[55,62,0,71,67,0,62,0], [[0,-79,3.9],[4,76,1.6],[5.6,74,2.2]]],
  [[50,0,57,62,66,0,69,74], [[0,71,1],[1,74,3],[4,-69,2.25]]],
  [[52,59,0,64,67,0,71,0], [[0,67,2],[2,69,.7],[2.7,71,2.2],[5,-76,2.8]]],
  [[48,55,60,64,0,67,72,0], [[0,79,1.35],[1.35,76,.65],[2,74,1],[3,76,3.8]]],
  [[50,0,62,0,57,62,69,0], [[0,-81,3],[3,79,1],[4,76,1],[5,74,2.8]]],
  [[55,62,67,71,74,76,74,71], [[0,71,1.6],[1.6,69,.55],[2.15,67,2]]],
  [[52,0,59,64,71,0,76,0], [[2,-71,2.85],[5,74,1],[6,76,1.8]]],
  [[55,62,67,0,71,0,69,67], [[0,79,1],[1,81,1],[2,-83,3.5],[5.5,81,.5],[6,79,1.8]]],
  [[48,55,60,0,67,64,60,0], [[0,76,3.8],[4,74,1],[5,-76,2.8]]],
  [[50,57,62,66,69,74,76,81], [[0,69,1.35],[1.35,71,.65],[2,-74,3.75]]],
  [[55,0,62,67,71,0,74,0], [[0,-79,4.9],[5,76,1],[6,74,1.8]]],
  [[52,59,64,0,67,71,76,0], [[0,71,2.7],[3,69,1],[4,67,1],[5,-64,2.6]]],
  [[50,0,57,62,66,0,69,0], [[0,67,1],[1,69,2],[3,71,1],[4,-74,3.5]]],
  [[55,62,67,0,71,0,67,0], [[0,71,1],[1,69,.8],[1.8,-67,4]]]
]

// A damped mode. Advance the sinusoid by recurrence so many short-lived
// upper partials can share a buffer without needing live oscillators.
function ring(data,at,hz,decay,level){
  const start=Math.round(at*rate), step=tau*hz/rate, r=Math.exp(-decay/rate)
  const a=2*r*Math.cos(step), b=r*r
  let last=0, value=level*Math.sin(step)
  const end=Math.min(data.length,start+Math.ceil(7*rate/decay))
  for(let i=start;i<end;i++){
    data[i]+=value*unit((i-start)/18)*unit((end-i)/360)
    const next=a*value-b*last
    last=value
    value=next
  }
}

// One cycle of the bow, interpolated at the changing finger position.
function bowWave(){
  const wave=new Float32Array(1025)
  for(let i=0;i<wave.length;i++){
    const a=tau*i/1024
    wave[i]=Math.sin(a)+.51*Math.sin(2*a+.18)+.27*Math.sin(3*a-.17)+.16*Math.sin(4*a)
  }
  return wave
}

function measure(context,index,wave){
  const buffer=context.createBuffer(1,rate*(bar+1),rate)
  const data=buffer.getChannelData(0), [picked,bowed]=tune[index%tune.length]
  for(let i=0;i<picked.length;i++){
    if(!picked[i])continue
    const at=i*eighth+(i%2 ? .012 : 0), hz=frequency(picked[i])
    const weight=i===0 ? .155 : i%2 ? .079 : .107
    ring(data,at,hz,3.7,weight)
    ring(data,at,hz*2.002,5.4,.73*weight)
    ring(data,at,hz*3.008,8.6,.48*weight)
    ring(data,at,hz*5.04,19,.36*weight)
  }
  for(const [at,note,length] of bowed){
    const start=Math.round(at*eighth*rate), duration=length*eighth
    const step=1024*frequency(Math.abs(note))/rate
    let phase=0
    for(let i=0;i<duration*rate;i++){
      const t=i/rate, pressure=unit(t/.06)*unit((duration-t)/.125)
      const vibrato=unit((t-.08)*4)*Math.sin(34*t+at)
      phase+=step*(1+.008*vibrato-(note<0 ? .092*unit(1-t/.124)**2 : 0))
      if(phase>=1024)phase-=1024
      const j=Math.floor(phase)
      const bow=wave[j]+(phase-j)*(wave[j+1]-wave[j])
      data[start+i]+=.086*pressure*(.94+.06*vibrato)*bow
    }
  }
  // Short returns from the dining room decay over the next downbeat.
  for(let i=809;i<data.length;i++)data[i]+=.16*data[i-401]+.11*data[i-809]
  return buffer
}

function strike(context,gate){
  const buffer=context.createBuffer(1,rate*(gate ? 2.9 : .58),rate)
  const data=buffer.getChannelData(0)
  // The two sides of a suspended bell beat slowly against each other.
  // The teacup settles on its saucer with a much shorter second tap.
  const taps=gate ? [[0,1175,.21],[.227,1568,.142],[.67,1319,.09]]
    : [[0,1735,.32],[.085,2081,.19],[.121,1735,.08]]
  for(const [at,hz,strength] of taps){
    const decay=gate ? 2.65 : 19
    ring(data,at,hz,decay,strength)
    ring(data,at,hz+(gate ? 3 : 24),decay*1.26,.73*strength)
    ring(data,at,hz*2.43,decay*2.7,.48*strength)
  }
  return buffer
}

const garden={x:106,z:19.6,radius:19,level:.43}
const eaves={z:45,radius:21,level:.126,gate:true}
const tea={radius:11,level:.155}
const cues=[
  {...eaves,x:110,period:13.73,at:1.24},
  {...eaves,x:130,period:17.35,at:6.87},
  {...tea,x:106,z:40.4,period:6.34,at:3.47},
  {...tea,x:134,z:30,period:8.19,at:.97},
  {...tea,x:106,z:-30,period:7.83,at:1.81},
  {...tea,x:134,z:-19.6,period:5.92,at:3.59}
]
const distance=(point,p)=>Math.hypot(point.x-p.x,point.z-p.z,point.gate ? 4.2 : 1.4)

export function createJadeAudio(context,output,{gain,pan,lowpass,target}){
  let previous, origin, next, bell, cup, wave, active

  function play(point,buffer,when,pitch=1){
    const position=pan(output), volume=gain(position), filter=lowpass(volume,3000)
    const source=context.createBufferSource()
    source.buffer=buffer
    source.playbackRate.value=pitch
    source.connect(filter)
    const now=context.currentTime
    source.start(Math.max(now,when),Math.max(0,now-when)*pitch)
    active.push({point,source,level:volume.gain,side:position.pan,hz:filter.frequency,end:when+buffer.duration/pitch})
  }

  function stop(voice){
    target(voice.level,0,.004)
    voice.source.stop(context.currentTime+.022)
  }

  return function update(p,yaw,time){
    const away=!p||Math.abs(p.x-120)>35||p.z< -41||p.z>66
    if(away||time<previous||time-previous>.5){
      if(active)for(const voice of active)stop(voice)
      previous=origin=active=undefined
      if(away)return
    }
    active??=[]
    const now=context.currentTime
    if(distance(garden,p)<garden.radius){
      // Follow the audio clock within each visit. Seek straight to the
      // current measure when entering earshot or after a stalled frame.
      if(origin===undefined){
        origin=now-time
        next=Math.floor(time/bar)
      }
      next=Math.max(next,Math.floor((now-origin)/bar))
      while(origin+bar*next<now+.18){
        play(garden,measure(context,next,wave??=bowWave()),origin+bar*next)
        next++
      }
    }else origin=undefined

    if(previous!==undefined)for(const point of cues){
      const {at,period,gate}=point
      const pass=Math.floor((time-at)/period)
      if(pass===Math.floor((previous-at)/period)||distance(point,p)>=point.radius)continue
      const buffer=gate ? (bell??=strike(context,true)) : (cup??=strike(context,false))
      play(point,buffer,now,1+.065*Math.sin(pass*2.1+point.x))
    }
    previous=time
    for(let i=active.length-1;i>=0;i--){
      const voice=active[i], point=voice.point
      if(voice.end<=now){active.splice(i,1);continue}
      const d=distance(point,p), reach=1-d/point.radius
      if(reach<=0){stop(voice);active.splice(i,1);continue}
      const side=((point.x-p.x)*Math.cos(yaw)+(point.z-p.z)*Math.sin(yaw))/d
      target(voice.side,.84*side,.044)
      target(voice.level,point.level*reach**1.6,.038)
      target(voice.hz,620+(point===garden ? 2830 : 5100)*reach,.08)
    }
  }
}
