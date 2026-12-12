import {seeded} from './acoustics.js'
import {cafeInterior,cafeX,cafeZ,doorAngle} from './cafe-layout.js'

const rate=12000, beat=2/3, bar=beat*4, tau=Math.PI*2
const unit=x=>Math.max(0,Math.min(1,x))

// "Last Cup on Hyde", 90 bpm in F. Each row contains the walking bass,
// piano voicing, then two choruses of swung eighths. Zero leaves space.
const chart=[
  [[41,45,48,47],[57,64,67],[72,0,0,74,76,79,77,0],[0,69,72,76,74,72,69,67]],
  [[46,50,53,52],[56,62,67],[74,0,72,0,0,67,70,0],[68,0,65,0,62,65,67,68]],
  [[45,40,43,44],[55,60,64],[0,72,76,79,0,76,72,0],[69,0,0,72,71,69,64,0]],
  [[38,42,45,44],[54,60,63],[0,0,72,75,74,0,0,0],[66,69,72,75,0,74,69,0]],
  [[43,46,50,49],[58,65,69],[70,0,69,70,74,0,77,0],[67,0,0,69,70,74,77,76]],
  [[48,43,46,40],[58,64,69],[76,0,0,79,0,74,0,0],[76,0,72,0,0,69,67,64]],
  [[41,45,48,43],[57,62,67],[72,0,0,69,67,0,74,0],[65,0,0,67,69,0,72,74]],
  [[41,45,51,47],[57,61,63],[0,69,73,75,0,0,0,0],[75,0,73,0,69,0,0,0]],
  [[46,50,53,52],[57,62,65],[74,0,0,77,81,0,79,0],[0,65,69,72,74,77,0,0]],
  [[46,41,43,44],[55,61,65],[77,0,0,73,72,0,0,0],[73,0,0,72,70,67,65,0]],
  [[45,40,43,44],[55,60,64],[0,72,76,0,79,0,76,0],[64,0,67,69,72,0,71,0]],
  [[38,42,45,44],[54,60,65],[77,0,74,0,0,69,66,0],[69,72,77,0,0,74,72,69]],
  [[43,46,50,49],[58,65,69],[0,69,70,74,77,0,0,0],[70,0,69,70,74,0,77,0]],
  [[48,47,46,40],[58,64,69],[74,0,0,67,72,0,0,0],[76,0,0,79,0,74,72,70]],
  [[41,45,48,49],[57,64,67],[69,0,67,0,65,0,0,0],[69,0,67,0,65,0,0,0]],
  [[48,43,46,40],[58,61,64],[0,0,0,73,72,0,67,0],[0,0,0,0,64,67,70,71]]
]

// Resample a few original instrument attacks into one mono radio signal.
// Rendering a bar ahead keeps the swing on the audio clock at low FPS.
function instrument(name){
  const random=seeded(711)
  const tap=new Float32Array(Math.ceil(rate*(name==='brush' ? .34 : 1.8)))
  let hiss=0
  for(let i=0;i<tap.length;i++){
    const t=i/rate, air=random()*2-1
    const attack=unit(t/.004)
    if(name==='brush'){
      hiss+=.67*(air-hiss)
      tap[i]=(air-hiss)*attack*(1-i/tap.length)**3
    }else if(name==='bass'){
      const a=tau*82.407*t+.08*Math.sin(t*23)
      tap[i]=attack*Math.exp(-3*t)*(.56*Math.sin(a)+.57*Math.sin(2*a)+.21*Math.sin(3*a)+air*.16*Math.exp(-78*t))
    }else if(name==='keys'){
      const a=tau*261.626*t
      tap[i]=attack*Math.exp(-2.35*t)*(.69*Math.sin(a)+.31*Math.sin(a*1.003)+.29*Math.sin(2*a)+.22*Math.sin(3.01*a)*Math.exp(-7*t))
    }else{
      const a=tau*523.251*t
      tap[i]=attack*Math.exp(-1.88*t)*(.86+.14*Math.cos(t*31))*(Math.sin(a)+.29*Math.sin(4.03*a)*Math.exp(-7*t))
    }
  }
  return tap
}

function renderBar(context,bank,index){
  const buffer=context.createBuffer(1,Math.ceil((bar+1.2)*rate),rate)
  const data=buffer.getChannelData(0), random=seeded(110+index%32)
  const chorus=index%32>=16
  const [bass,chord,head,solo]=chart[index%16]
  function note(name,n,at,duration,amplitude){
    const tap=bank[name]
    const root=name==='bass'?40:name==='vibes'?72:60
    const pitch=2**((n-root)/12)
    const offset=Math.round(at*rate)
    const length=Math.min(Math.floor((tap.length-1)/pitch),Math.round(duration*rate),data.length-offset)
    for(let i=0;i<length;i++){
      const phase=i*pitch, j=Math.floor(phase)
      const value=tap[j]+(phase-j)*(tap[j+1]-tap[j])
      data[i+offset]+=amplitude*value*unit((length-i)/540)
    }
  }
  for(let i=0;i<4;i++){
    note('bass',bass[i],beat*i,beat*(i===3 ? .74 : .94),i%2 ? .137 : .16)
    note('brush',60+i,beat*i,.28,i%2 ? .17 : .088)
    if(i%2)note('brush',67,beat*(i+.63),.15,.093)
  }
  // The pianist plays short offbeat answers behind the vibraphone.
  const accents=index%2?[.63,2,3.63]:[0,1.63,3]
  for(const at of accents){
    if(chorus&&at>=3)continue
    for(const key of chord){
      note('keys',key,beat*at+.016*random(),at%1 ? .29 : .65,(chorus ? .046 : .067)*(.74+.29*random()))
    }
  }
  const tune=chorus?solo:head
  for(let i=0;i<tune.length;i++){
    if(!tune[i])continue
    const at=beat*((i>>1)+(i%2)*.63)+.018
    note(chorus?'keys':'vibes',tune[i],at,tune[i+1] ? .39 : 1.17,(i%2 ? .104 : .127)*(.87+.15*random()))
  }
  // Very short reflections in the room around the small cabinet speaker.
  for(let i=887;i<data.length;i++)data[i]+=.14*data[i-887]
  return buffer
}

function effect(context,name){
  const length={bell:1.18,cup:.43,steam:1.95,slide:.85}[name]
  const buffer=context.createBuffer(1,Math.round(rate*length),rate)
  const data=buffer.getChannelData(0), random=seeded(data.length)
  if(name==='bell'||name==='cup'){
    // Pairs of detuned modes beat as the brass bell swings. Ceramic
    // damps much faster, with a second tap from the saucer.
    const brass=name==='bell'
    const taps=brass?[[0,1183,1],[.121,1574,.48],[.287,1183,.31]]:[[0,1781,.64],[.068,2167,.46]]
    for(const [start,hz,level] of taps){
      for(let i=Math.round(start*rate);i<data.length;i++){
        const t=i/rate-start, a=t*tau*hz
        const tail=Math.exp(-(brass?6.5:23)*t)
        data[i]+=level*tail*unit(t*860)*(.46*Math.sin(a)+.25*Math.sin(a*1.006)+.26*tail*Math.sin(a*2.38))
      }
    }
  }else{
    let low=0,high=0
    const steam=name==='steam'
    for(let i=0;i<data.length;i++){
      const t=i/data.length, grain=random()*2-1
      low+=.16*(grain-low)
      high+=.74*(grain-high)
      const swell=steam?unit(t*8)*unit((1-t)*5)*(.73+.16*Math.sin(42*t)+.09*Math.sin(97*t)):Math.sin(Math.PI*t)
      data[i]=swell*(steam?high-low:low+.16*high*Math.sin(27*t))
    }
  }
  return buffer
}

const instruments=['keys','bass','vibes','brush']
const counterCues=[[2.12,'cup'],[6.65,'steam'],[9.78,'cup'],[17.41,'cup'],[21.26,'steam']]

export function createCafeAudio(context,output,{gain,pan,lowpass,target}){
  const bank={}, effects={}, playing=[]
  let prepared=0, room, previous, lastServe, origin, next, armed
  function channel(){
    const position=pan(output), volume=gain(position), filter=lowpass(volume,3200)
    return {filter,level:volume.gain,side:position.pan}
  }

  function play(channel,buffer,when=context.currentTime){
    const source=context.createBufferSource()
    source.buffer=buffer
    source.connect(channel.filter)
    source.start(Math.max(when,context.currentTime),Math.max(0,context.currentTime-when))
    playing.push({source,end:when+buffer.duration})
  }

  function cue(name){
    play(room[name],effects[name]??=effect(context,name))
  }

  function silence(){
    if(!room)return 0
    for(const channel of Object.values(room))target(channel.level,0,.005)
    for(const voice of playing)voice.source.stop(context.currentTime+.026)
    playing.length=0
    room=previous=lastServe=origin=next=undefined
    return 0
  }

  return function update(p,yaw,time,baristaTime){
    if(!p||p.x<cafeX-5||p.x>cafeX+8.7||Math.abs(p.z-cafeZ)>5)return silence()
    const inside=cafeInterior(p.x,p.z)
    const distance=Math.hypot(p.x-cafeX,p.z-cafeZ)
    if(!inside&&(distance>=5||p.x>cafeX))return silence()
    if(room&&(time<previous||time-previous>.5))silence()
    const angle=doorAngle(p.x,p.z)
    if(!room){
      room={radio:channel(),bell:channel(),cup:channel(),slide:channel(),steam:channel()}
      armed=angle<.18
    }
    const now=context.currentTime
    for(let i=playing.length-1;i>=0;i--){
      if(playing[i].end<=now)playing.splice(i,1)
    }
    const door=angle/1.59, leak=unit(1-distance/5)**2
    const rightX=Math.cos(yaw), rightZ=Math.sin(yaw)
    function place(channel,x,z,level,cutoff){
      // From the sidewalk the opening itself acts as the source.
      const dx=cafeX+(x-cafeX)*inside-p.x, dz=cafeZ+(z-cafeZ)*inside-p.z
      const d=Math.hypot(dx,dz)
      target(channel.side,.78*(dx*rightX+dz*rightZ)/Math.max(1.2,d),.044)
      target(channel.level,level/Math.sqrt(1+(d/6)**2),.07)
      target(channel.filter.frequency,cutoff,.09)
    }
    const through=inside+(1-inside)*leak*(.1+.45*door)
    place(room.radio,22.6,93.36,.71*through,580+580*door+3180*inside)
    place(room.bell,cafeX,cafeZ,.122,6800)
    place(room.cup,20.73,90,.116*through,700+4700*inside)
    place(room.slide,20.08,89.93,.056*inside,1680)
    place(room.steam,19.74,87.8,.043*through,740+3400*inside)

    // Prepare one timbre per frame, just on the first approach.
    if(prepared<instruments.length){
      const name=instruments[prepared++]
      bank[name]=instrument(name)
    }else{
      // Skip missed bars if the audio clock advanced during a long frame.
      if(origin===undefined)origin=now-time
      next=Math.max(next??0,Math.floor((now-origin)/bar))
      while(origin+next*bar<now+.23){
        play(room.radio,renderBar(context,bank,next),origin+next*bar)
        next++
      }
    }

    if(angle<.15)armed=true
    if(armed&&angle>.61){
      cue('bell')
      armed=false
    }
    if(inside>.4&&previous!==undefined){
      for(const [phase,name] of counterCues){
        if(Math.floor((time-phase)/27)!==Math.floor((previous-phase)/27))cue(name)
      }
      if(lastServe<.54&&baristaTime>=.54)cue('slide')
      if(lastServe<1.38&&baristaTime>=1.38)cue('cup')
    }
    previous=time
    lastServe=baristaTime
    return inside
  }
}
