import {seeded} from './acoustics.js'
import {windscreenPhase} from './windscreen.js'

const unit=x=>Math.max(0,Math.min(1,x))
const rate=16000

// Render short taps into stereo textures once, with independent repeat
// lengths. Hundreds of impacts per second cost just one source per layer.
function droplets(context,kind){
  const fine=kind==='fine', roof=kind==='roof'
  const length=Math.round(rate*(fine?4.31:roof?5.77:7.97))
  const buffer=context.createBuffer(2,length,rate)
  const left=buffer.getChannelData(0), right=buffer.getChannelData(1)
  const random=seeded(length)
  if(fine){
    // A diffuse bed of distant impacts beneath the closer individual taps.
    for(let i=0;i<length;i++){
      left[i]=(random()-.5)*.22
      right[i]=(random()-.5)*.22
    }
  }
  const taps=Array.from({length:16},()=>{
    const hz=(fine?2800:roof?345:1090)*(.7+random()*.8)
    const duration=(fine ? .013 : roof ? .049 : .033)*(.7+.65*random())
    const tap=new Float32Array(Math.round(rate*duration))
    let phase=0, noise=0
    for(let i=0;i<tap.length;i++){
      const t=i/tap.length
      // A splash rises in pitch as trapped air escapes. A metal panel
      // rings lower and longer, with a second, inharmonic mode.
      phase+=2*Math.PI*hz/rate*(roof?1:1+.86*t)
      noise+=((random()*2-1)-noise)*(fine ? .94 : roof ? .46 : .71)
      const ring=roof ? .48*Math.sin(phase)+.25*Math.sin(phase*2.37) : .32*Math.sin(phase)
      tap[i]=Math.min(1,i/5)*(1-t)**4*(noise+ring)
    }
    return tap
  })
  const count=length/rate*(fine?350:roof?69:23)
  for(let i=0;i<count;i++){
    const tap=taps[i%taps.length], offset=Math.floor(random()*length)
    const loudness=(.14+.62*random()**2)*(fine ? .47 : .86)
    const side=.12+.76*random()
    const l=loudness*Math.sqrt(side), r=loudness*Math.sqrt(1-side)
    for(let j=0;j<tap.length;j++){
      const k=(offset+j)%length
      left[k]+=l*tap[j]
      right[k]+=r*tap[j]
    }
  }
  return buffer
}

export function createRainAudio(context,output,{texture,gain,lowpass,pan,target}){
  const buffers=new Map(), voices=new Map()
  let rendered
  function loop(name,level,hz,seconds=.11,side){
    let voice=voices.get(name)
    if(!voice){
      if(level<=0)return
      const noise=name==='spray'||name==='blade'
      // Spread the first shower's synthesis across display frames.
      if(!noise&&!buffers.has(name)){
        if(rendered)return
        buffers.set(name,droplets(context,name))
        rendered=true
      }
      const position=side===undefined?null:pan(output)
      const volume=gain(position||output), filter=lowpass(volume,hz)
      const source=context.createBufferSource()
      source.buffer=noise?texture:buffers.get(name)
      if(noise)filter.type='bandpass'
      source.loop=true
      source.connect(filter)
      const offset=name==='blade'?1.7:0
      source.start(0,(context.currentTime+offset)%source.buffer.duration)
      voice={source,position,level:volume.gain,hz:filter.frequency}
      voices.set(name,voice)
    }
    target(voice.level,level,seconds)
    if(level<=0){
      voice.source.stop(context.currentTime+seconds*6)
      voices.delete(name)
      return
    }
    target(voice.hz,hz,seconds)
    if(voice.position)target(voice.position.pan,side,seconds)
    return voice
  }

  function silence(immediate){
    if(!voices.size)return
    for(const voice of voices.values()){
      if(!immediate)target(voice.level,0,.022)
      voice.source.stop(context.currentTime+(immediate?0:.14))
    }
    voices.clear()
  }

  return function update(weather,ride,inside,aboard,speed,surface,street,room=0){
    if(!weather)return silence(true)
    const rain=weather.rain.value, wet=weather.wet.value
    if(rain<=.001&&(!ride||wet<=.001))return silence(false)
    rendered=false
    const time=weather.time.value
    const enclosed=ride&&inside&&ride.variant!==3
    const soft=surface==='grass', wood=surface==='timber'||surface==='plank'
    const shelter=enclosed ? .33 : aboard ? .62 : (.7+.3*street)*(1-.73*room)
    const gust=.94+.08*Math.sin(time*.77)+.055*Math.cos(time*1.68)
    const fall=rain>.001?Math.sqrt(rain)*gust:0
    loop('fine',fall*.19*shelter,enclosed?1190:aboard?2800:soft?3200:5740/(1+4*room))
    const drops=loop('large',fall*rain*.46*shelter*(soft ? .57 : wood ? 1.16 : 1),enclosed?810:wood?1650:4270/(1+4*room))
    if(drops){
      // A broad timber deck rings lower than the tightly spaced pavers.
      const pitch=wood ? .65 : soft ? .83 : surface==='brick' ? .91 : surface==='concrete' ? 1.14 : 1
      target(drops.source.playbackRate,pitch,.12)
    }
    loop('roof',fall*(enclosed ? .39 : aboard ? .26 : 0),aboard?970:1790)

    const roll=unit((speed-.45)/24)
    const spray=ride&&wet>.001?wet*roll*(soft ? .38 : 1):0
    // The coupe's wheel wells dull high-speed spray heard through the
    // floor. Preserve the windscreen and roof taps above it.
    const shielded=enclosed&&ride.variant===0
    loop('spray',spray*(shielded ? .102 : enclosed ? .135 : .19)*(1+.06*Math.sin(time*3.75)),
      (enclosed?530:1090)+roll*(shielded?510:enclosed?840:2210))

    // Match the rendered blades even after a pause, a seek or a camera
    // switch. Rubber flexes at the ends of travel and hisses mid-stroke.
    if(ride&&inside&&fall){
      const phase=windscreenPhase(time,rain)*2*Math.PI
      const velocity=Math.sin(phase)
      const motion=Math.abs(velocity), reversal=(1-motion)**5
      const level=fall*(.086*motion+.21*reversal)
      loop('blade',level,192+motion*960+velocity*150,.022,.45*Math.cos(phase))
    }else loop('blade',0,0,.022)
  }
}
