import {curbSound} from './curb-sound.js'
// Sound effects are synthesized locally. No AudioContext exists before a gesture.
import { parks } from './world.js'
import { exposure, bayExposure, streetExposure, seeded } from './acoustics.js'
import { createCableAudio } from './cable-audio.js'
import { createExhaust } from './coupe-exhaust.js'
import { createVehicleAudio, engineRPM } from './vehicle-audio.js'
import { createImpactAudio } from './impact-audio.js'
import { createRainAudio } from './rain-audio.js'
import { createJadeAudio } from './jade-audio.js'
import { createCinemaAudio } from './cinema-audio.js'
import { createCafeAudio } from './cafe-audio.js'
import { createWaterfrontAudio } from './waterfront-audio.js'
import { createNightAudio } from './night-audio.js'
import { createMorningAudio, morningWeight } from './morning-audio.js'
import { cityHour, clockRate, cycleMix } from './city-time.js'
import { night } from './daylight.js'
import { createFootAudio, surfaceAt } from './foot-audio.js'

let context, output, master, exterior, cabin, vehicle, impacts, footsteps
let refreshMix, driving=false
let city, wind, surf, level=1, surface='asphalt', pace=0
let nextTraffic=0, trafficWave, bay, bayGain, street=1
let fieldTime=-1, launch, alarms, cableAudio, waterfront, rainAudio, cafeAudio, cinemaAudio, jadeAudio, nightAudio, morningAudio
const variation=seeded(631)
const samples = new Map()
const lastPlayed = new Map()
const targets = new WeakMap()
const voices = []
const unit = x=>Math.max(0,Math.min(1,x))

// Duration, gain, initial/final frequency, noise fraction and delay.
const layers = {
  chime: [[.14,.065,590,588,.01],[.22,.055,882,880,.01,.075]],
  pulse: [[.29,.16,294,880,.04],[.19,.12,588,1760,.01,.035],[.27,.12,200,74,.19]],
  pulseBloom: [[.39,.15,880,880,.01,.09],[.52,.14,1320,1320,.01,.15],[.54,.09,1760,1760,.01,.22]],
  pulseReady: [[.21,.08,440,660,.02],[.26,.07,880,880,.01,.075]],
  pulseDrain: [[.56,.14,440,110,.04],[.42,.12,330,82,.05,.085]],
  shoot: [[.11,.37,125,47,.35], [.057,.23,1700,640,1], [.24,.09,640,160,1,.045]],
  enter: [[.063,.11,1300,550,.76], [.135,.14,240,162,.38,.057], [.25,.046,660,290,.98,.11]],
  exit: [[.1,.11,920,520,.73], [.11,.15,167,80,.3,.054], [.18,.045,260,610,.95,.085]],
  close: [[.24,.27,112,54,.22], [.1,.14,540,260,.77,.018], [.07,.093,1810,770,.65,.045], [.4,.08,78,71,.14,.049]],
  jump: [[.14,.07,280,680,1], [.065,.076,96,55,.31]],
  reload: [[.071,.14,1380,650,.6], [.12,.13,670,450,.75,.19], [.08,.14,460,180,.69,.29]],
  seam: [[.13,.069,131,59,.43], [.065,.043,1340,620,.87,.014], [.18,.023,597,573,.19,.02]],
  bird: [[.118,.029,2480,3990,.012], [.096,.018,3680,2620,.018,.116], [.16,.027,2890,3890,.014,.27]],
  cricket: [[.053,.012,4170,4110,.063], [.05,.011,4160,4110,.053,.042], [.04,.009,4150,4100,.082,.083]],
  halyard: [[.26,.095,526,513,.095], [.135,.064,1408,1397,.044], [.065,.093,2250,1430,.9], [.31,.049,859,845,.075,.132]],
  lap: [[.3,.095,163,73,.74], [.15,.09,640,199,.95,.036], [.24,.06,1730,420,1,.105]],
  grip: [[.15,.087,410,198,.61], [.094,.073,1283,665,.87,.061], [.28,.089,140,78,.34,.1]],
  rail: [[.21,.078,136,95,.29], [.067,.071,1470,611,.89,.012], [.29,.028,791,778,.021,.016]],
}

const originalEffects=event=>event==='shoot'||event==='reload'
function sample(event) {
  if (samples.has(event)) return samples.get(event)
  const rate = context.sampleRate
  const length = Math.max(...layers[event].map(([duration,,,,,delay=0]) => duration+delay))
  const buffer = context.createBuffer(1,Math.ceil(length*rate),rate)
  const data = buffer.getChannelData(0)
  const random=originalEffects(event)?Math.random:seeded(buffer.length)
  for (const [duration,gain,start,end,noise,delay=0] of layers[event]) {
    let phase=0, hiss=0
    const offset=Math.floor(delay*rate)
    for(let i=0; i<duration*rate; i++){
      const t=i/(duration*rate)
      const frequency=start+(end-start)*Math.sqrt(t)
      const alpha=1-Math.exp(-Math.PI*4*frequency/rate)
      hiss+=alpha*(random()*2-1-hiss)
      phase+=2*Math.PI*frequency/rate
      const envelope=Math.min(1,i/(rate*.002))*(1-t)**3
      data[i+offset]+=gain*envelope*(Math.sin(phase)*(1-noise)+noise*hiss*2.4)
    }
  }
  samples.set(event,buffer)
  return buffer
}

function target(param,value,seconds=.075) {
  if(targets.get(param)===value)return
  targets.set(param,value)
  param.setTargetAtTime(value,context.currentTime,seconds)
}

function gain(bus,volume=0) {
  const node=context.createGain()
  node.gain.value=volume
  node.connect(bus)
  return node
}

function pan(bus,side=0) {
  const node=context.createStereoPanner()
  node.pan.value=side
  node.connect(bus)
  return node
}

function lowpass(bus,hz) {
  const node=context.createBiquadFilter()
  node.type='lowpass'
  node.frequency.value=hz
  node.connect(bus)
  return node
}

// Refresh from current game state, even if the next draw is delayed.
export function onAudioChange(refresh){
  refreshMix=refresh
}

export function audioSuspended(){
  return context?.state==='suspended'||context?.state==='interrupted'
}

function start(Context) {
  context = new Context()
  master=gain(context.destination,level)
  output = context.createDynamicsCompressor()
  output.threshold.value=-12
  output.connect(master)
  exterior=gain(output,1)
  cabin=lowpass(exterior,17000)
  bayGain=gain(cabin,1)
  bay=lowpass(bayGain,16000)

  trafficWave=context.createPeriodicWave(
    new Float32Array(13), new Float32Array([0,.24,.84,.29,.54,.14,-.43,.09,.21,.16,-.14,.054,.18])
  )
  function engineTone(bus,timbre=trafficWave) {
    const source=context.createOscillator()
    source.setPeriodicWave(timbre)
    source.frequency.value=41
    source.connect(bus)
    source.start()
    return source
  }
  // Reuse one mono noise buffer at independent loop offsets and rates.
  const texture=context.createBuffer(1,context.sampleRate*4,context.sampleRate)
  const data=texture.getChannelData(0)
  const random=seeded(630)
  for(let i=0;i<data.length;i++)data[i]=2*random()-1
  function noise(bus,hz,type='lowpass',q) {
    const volume=gain(bus), tone=lowpass(volume,hz)
    tone.type=type
    if(q&&tone.Q)tone.Q.value=q
    const source=context.createBufferSource()
    source.buffer=texture
    source.loop=true
    source.playbackRate.value=.8+random()*.4
    source.connect(tone)
    source.start(0,random()*texture.duration)
    return {gain:volume.gain,hz:tone.frequency}
  }
  vehicle=createVehicleAudio(context,output,{gain,lowpass,noise,engineTone,pan,target,createExhaust})
  impacts=createImpactAudio(context,output)
  footsteps=createFootAudio(context,output)
  rainAudio=createRainAudio(context,output,{texture,gain,lowpass,pan,target})
  jadeAudio=createJadeAudio(context,cabin,{gain,pan,lowpass,target})
  cinemaAudio=createCinemaAudio(context,output,{gain,lowpass,target})
  cafeAudio=createCafeAudio(context,output,{gain,lowpass,pan,target})
  city=noise(cabin,190)
  wind=[noise(pan(cabin,-.77),460),noise(pan(cabin,.77),460)]
  surf=[noise(pan(bay,-.6),1360),noise(pan(bay,.6),1360)]
  for(let i=0;i<4;i++){
    const position=pan(cabin), volume=gain(position), tone=lowpass(volume,900)
    // Avoid stacking two resonant low-pass peaks over the same tire noise.
    if(tone.Q)tone.Q.value=-3
    voices.push({id:-1,pan:position.pan,gain:volume.gain,hz:tone.frequency,
      source:engineTone(gain(tone,.079)),variant:0,tires:noise(tone,1400)})
  }
  alarms=curbSound(context,cabin,{pan,gain,lowpass,target})
  cableAudio=createCableAudio(context,cabin,{pan,gain,lowpass,noise,target,play,ring})
  waterfront=createWaterfrontAudio(context,bay,{pan,gain,lowpass,target})
  let suspendTimer
  context.onstatechange=()=>{
    if(document.hidden)return
    refreshMix?.()
    if(audioSuspended())context.resume().catch(()=>{})
  }
  // Hidden tabs can stop receiving animation frames before the next mix.
  document.addEventListener('visibilitychange',()=>{
    clearTimeout(suspendTimer)
    if(document.hidden){
      // Let the master and the radio's 45 ms release finish on the audio
      // clock. A quick return cancels the pending suspend.
      master.gain.setTargetAtTime(0,context.currentTime,.004)
      targets.set(master.gain,0)
      vehicle.silence()
      impacts.silence()
      footsteps.silence()
      rainAudio()
      cafeAudio()
      cinemaAudio()
      jadeAudio()
      nightAudio?.()
      morningAudio?.()
      alarms()
      cableAudio()
      waterfront()
      suspendTimer=setTimeout(()=>context.suspend().catch(()=>{}),50)
    }else{
      context.resume().catch(()=>{})
      refreshMix?.()
    }
  })
}

function play(name,bus,rate,volume=1,side=0) {
  const source=context.createBufferSource()
  source.buffer=sample(name)
  source.playbackRate.value=rate
  if(side)bus=pan(bus,side)
  if(volume!==1)bus=gain(bus,volume)
  source.connect(bus)
  source.start()
}

// Fork only the existing in-game mix after the master volume. The speaker
// connection stays in place when the temporary recording track is released.
export function clipAudio(){
  sound('unlock')
  if(!context?.createMediaStreamDestination)return
  const source=master
  let destination,track
  try{
    destination=context.createMediaStreamDestination()
    track=destination.stream.getAudioTracks()[0]
    if(!track)return
    source.connect(destination)
  }catch{
    track?.stop()
    return
  }
  return {track,close(){
    if(!destination)return
    source.disconnect(destination)
    track.stop()
    destination=null
  }}
}

export function radioBus(){
  sound('unlock')
  if(context)return output
}

export function sound(event,hit) {
  if(event==='unlock'){
    const Context=globalThis.AudioContext || globalThis.webkitAudioContext
    if(!Context)return
    try{
      if(!context)start(Context)
      if(context.state!=='running')context.resume().catch(()=>{})
    }catch{
      // The browser may disallow audio entirely in embedded previews.
      context?.close().catch(()=>{})
      context=null
      voices.length=0
    }
    return
  }
  if(!context)return
  // Passengers use the same door cues. Only entry from the street
  // should arm the starter, even if the mix was muted at the stop.
  if(event==='enter'&&!driving)vehicle.enter()
  if(event==='close')vehicle.closeDoor()
  if(!level||document.hidden)return
  if(event==='crash')return impacts.play(hit)
  if(event==='step'||event==='land'){
    if(context.state==='running')footsteps.play(event,hit,surface,pace)
    return
  }
  if(!Object.hasOwn(layers,event))return
  const now=context.currentTime
  if(now-lastPlayed.get(event)<.04)return
  lastPlayed.set(event,now)
  const rate=.92+(originalEffects(event)?Math.random():variation())*.16
  play(event,output,rate)
}

export function engine(speed,time=context?.currentTime) {
  if(context)vehicle.engine(speed,time)
}

// Sample both ends of each axle. A crossing can catch the front tires,
// then stop or reverse before the rear tires reach the same joint.
const wheels=Array.from({length:4},()=>({x:0,z:0}))
const railSection=x=>Math.max(0,Math.min(3,Math.floor((x-1.5)/.75)))
function joints(p,heading,moving) {
  const sin=Math.sin(heading), cos=Math.cos(heading)
  for(let i=0;i<4;i++){
    const axle=i<2?1.38:-1.38, side=i%2 ? .829 : -.829
    const x=Math.abs(p.x+axle*sin+side*cos)
    const z=p.z-axle*cos+side*sin
    const prev=wheels[i]
    const section=railSection(x)
    const joint=x>1.9&&x<4.1&&Math.floor(z/12)!==Math.floor(prev.z/12)
    const crossing=section!==railSection(prev.x)
    prev.x=x
    prev.z=z
    if(!moving||pace<2||z< -282||z>280||!(joint||crossing))continue
    const key=i<2?'front':'rear'
    if(context.currentTime-lastPlayed.get(key)<.12)continue
    lastPlayed.set(key,context.currentTime)
    play('seam',output,i<2?1:.95,(.4+.6*unit(pace/18))*(i<2?1:.74))
  }
}

function traffic(p,yaw,ride,cars,now,wet) {
  if(now<nextTraffic)return
  const dt=now-nextTraffic+.05
  nextTraffic=now+.05
  const rightX=Math.cos(yaw), rightZ=Math.sin(yaw)
  function distance(car) {
    if(!car?.auto||car===ride)return Infinity
    return (car.p.x-p.x)**2+(car.p.z-p.z)**2
  }
  // Keep nearby voices attached to the same car through a pass. A small
  // distance bias prevents two equally distant cars stealing the same voice.
  for(const v of voices)v.score=distance(cars[v.id])*.85
  for(let i=0;i<cars.length;i++){
    const d=distance(cars[i])
    if(d>55**2||voices.some(v=>v.id===i))continue
    let far=voices[0]
    for(const v of voices)if(v.score>far.score)far=v
    if(d<far.score){
      far.score=d
      far.id=i
      far.distance=0
    }
  }
  for(const v of voices){
    if(v.score>55**2){
      target(v.gain,0)
      v.id=-1
      continue
    }
    const car=cars[v.id], speed=car.velocity??car.auto
    const x=car.p.x-p.x, z=car.p.z-p.z, d=Math.max(.5,Math.hypot(x,z))
    const closing=v.distance?(v.distance-d)/dt:0
    const clear=exposure(p,car.p.x,car.p.z)
    // Radial speed vanishes just when a passing car is closest.
    // Use relative travel for the rush and radial speed for Doppler.
    const travel=v.distance?Math.hypot(x-v.x,z-v.z)/dt:0
    v.x=x
    v.z=z
    v.distance=d
    // A broad rolling swell with a slower departure. Bring up the
    // low tread frequencies while the side of the car is in view.
    const rush=unit((travel-3)/20)*unit((18-d)/14)
    const receding=unit(-closing/16)
    const attenuation=unit((55-d)/24)/(1+(d/6.3)**1.8)
    target(v.gain,attenuation*(.19+.81*clear),.041+.058*receding)
    target(v.pan,.88*(x*rightX+z*rightZ)/d,.04)
    target(v.hz,280+clear*(1670-d*20-350*rush*receding),.081)
    const variant=car.variant===1||car.variant===2||car.variant===3?car.variant:0
    if(variant!==v.variant){
      v.source.setPeriodicWave(variant?vehicle.waves[variant]:trafficWave)
      v.variant=variant
    }
    const pitch=variant===3?engineRPM(3,speed)/120:variant===2?17+speed*2.4:variant===1?16+speed*5:20.5+speed*3.5
    const detune=(v.id%7)*(variant ? .55:1)
    target(v.source.frequency,(pitch+detune)*(1+Math.max(-.13,Math.min(.13,closing/343))),.043)
    target(v.tires.hz,1400+wet*1350-385*rush,.078)
    target(v.tires.gain,(.155*unit(speed/11)+.123*rush)*(1+.45*wet),.067)
  }
}

// Schedule the longer resonances directly on the audio thread. Each partial
// has its own decay, leaving the fundamental audible after the strike.
const horn=[[145,.045,2.4],[218,.024,2],[290,.012,1.7]]
function ring(partials,when,side,level,attack,bus=cabin) {
  const position=pan(bus,side)
  for(const [hz,volume,length] of partials){
    const voice=context.createOscillator()
    const envelope=gain(position)
    voice.connect(envelope)
    voice.frequency.value=hz
    envelope.gain.setValueAtTime(0,when)
    envelope.gain.linearRampToValueAtTime(volume*level,when+attack)
    envelope.gain.setTargetAtTime(0,when+attack,length*.21)
    voice.start(when)
    voice.stop(when+length)
  }
}

const gardens=Array.from(parks,key=>{
  const [x,z]=key.split(',').map(Number)
  return {x,z}
})

function passingLaunch(boat,p,rightX,rightZ,time) {
  const d=boat?Math.hypot(boat.x-p.x,boat.z-p.z):Infinity
  if(d>=180){
    if(launch)target(launch.gain,0,.3)
    return
  }
  // There is one motor launch under way. Start a single quiet, low
  // propeller note only if the listener comes within earshot of its run.
  if(!launch){
    const position=pan(bay), volume=gain(position)
    const voice=context.createOscillator()
    voice.type='triangle'
    voice.connect(volume)
    voice.start()
    launch={gain:volume.gain,hz:voice.frequency,pan:position.pan}
  }
  target(launch.hz,51+boat.speed*5+.9*Math.sin(8*time))
  target(launch.pan,.86*((boat.x-p.x)*rightX+(boat.z-p.z)*rightZ)/Math.max(1,d))
  target(launch.gain,.032*(1-d/180),.25)
}

function localSounds(p,yaw,time,boats,dark,morning) {
  // Trigger once as the simulation passes each phase. Don't replay missed
  // cues after a restore, paused tab or long break between frames.
  const before=fieldTime<0||time-fieldTime>.5||time<fieldTime ? time-.05 : fieldTime
  const crossed=(period,offset)=>Math.floor((time+offset)/period)!==Math.floor((before+offset)/period)
  const rightX=Math.cos(yaw), rightZ=Math.sin(yaw)
  function emit(name,x,z,radius,gain,rate) {
    const dx=x-p.x, dz=z-p.z
    const d=Math.hypot(dx,dz)
    if(d>=radius)return
    const amount=gain*unit(1-d/radius)**1.4*exposure(p,x,z)
    if(amount>.026)play(name,cabin,rate,amount,.87*(dx*rightX+dz*rightZ)/Math.max(d,3))
  }
  for(const {x,z} of gardens){
    if(Math.abs(x-p.x)>51||Math.abs(z-p.z)>51)continue
    // Two trees on opposite edges of the flower beds.
    const offset=x*.041+z*.017
    // On Hyde, the morning chorus gives way to the usual daytime calls.
    const chorus=Math.abs(x)===30 ? morning : 0
    if(dark<1&&crossed(5.7,offset))emit('bird',x-13*Math.sign(x),z+9,42,1.1*(1-dark)**2*(1-chorus),.82+.15*Math.sin(offset+time*.3))
    if(crossed(1.17,offset))emit('cricket',x+14*Math.sign(x),z-5,27,(.79+.24*dark)*(1-.8*chorus),1+.08*Math.cos(offset))
  }
  let underway
  if(p.z< -225)for(const boat of boats){
    const {x,z,phase,size,type}=boat
    if(type==='launch'&&boat.speed>0)underway=boat
    // Synchronized to the hull roll. A slack halyard strikes the mast at
    // one extreme and water slaps the hull half a cycle later.
    const period=2*Math.PI/1.36, offset=phase/1.36
    if(type!=='launch'&&crossed(period,offset))emit('halyard',x,z,79,.94,1.08/Math.sqrt(size))
    if(crossed(period,offset+period/2))emit('lap',x,z,69,1.35,1/Math.sqrt(size))
  }
  passingLaunch(underway,p,rightX,rightZ,time)
  const now=context.currentTime
  if(crossed(41.2,-7)&&p.z< -160){
    ring(horn,now,-.74*Math.sin(yaw+.43),unit((-p.z-105)/192),.36,bay)
  }
  fieldTime=time
}

function ambience(p,yaw,time,boats,weather,airflow) {
  const coast=unit((-p.z-105)/192), hill=unit(p.y/51)
  // Probe buildings at 10 Hz. Smooth the result with the audio clock.
  if(fieldTime<0||time<fieldTime||time-fieldTime>=.099){
    street=streetExposure(p)
    const sea=coast>0?bayExposure(p):1
    target(bayGain.gain,.15+.85*sea,.18)
    target(bay.frequency,275+sea**2*15725,.14)
    const dark=night.value
    const morning=cycleMix.value&&cycleMix.value*morningWeight(cityHour.value)
    target(city.hz,(160+street*240)*(1-.16*dark),.2)
    target(city.gain,(.14+(p.x>90 ? .05 : 0))*(1-.87*coast)*(.34+.66*street)*(1-.23*dark-.23*morning),.3)
    localSounds(p,yaw,time,boats,dark,morning)
    if(morning>0){
      morningAudio??=createMorningAudio(context,{cabin,gain,pan,target})
      morningAudio(p,yaw,time,cityHour.value,clockRate.value,morning,weather?.rain?.value??0,street)
    }else morningAudio?.()
    if(dark>0){
      nightAudio??=createNightAudio(context,{cabin,bay,gain,pan,target})
      nightAudio(p,yaw,time,dark,weather,morning)
    }else if(nightAudio){
      nightAudio()
      nightAudio=undefined
    }
  }
  const gust=.75+.16*Math.sin(time*.47)+.09*Math.cos(time*1.3)
  const edge=unit((-p.z-300)/7)*unit((Math.abs(p.x)-2)/5)
  const wash=edge*Math.sign(p.x)*Math.cos(yaw)
  for(let i=0;i<2;i++){
    const swell=.63+.27*Math.sin(time*1.15+i*.76)+.1*Math.sin(time*2.57-i)
    // Air spilling over the roadster's windshield buffets each ear a
    // little differently. Reuse the two independent outdoor wind loops.
    const rush=airflow?airflow*(.9+.1*Math.sin(time*(5+i)+i)):0
    target(wind[i].gain,(.026+.048*hill+.04*coast)*gust*(.68+.32*street)+.14*rush,.4)
    target(wind[i].hz,230+390*gust+i*50+910*rush,.4)
    target(surf[i].gain,.117*coast**1.5*swell*(1+.16*edge+.28*(2*i-1)*wash),.2)
    target(surf[i].hz,650+1100*swell,.3)
  }
}

export function mix({p,yaw,ride,cars,speed,time,focus,volume=1,boats=[],tram,incidents,inside=false,weather,slide,baristaTime,cinema,firstPerson=false,flight}) {
  driving=!!ride
  level=focus&&!globalThis.document?.hidden?unit(volume):0
  if(!context)return false
  if(!level||context.state!=='running'){
    target(master.gain,0,.012)
    alarms()
    cableAudio()
    waterfront()
    vehicle.silence()
    impacts.silence()
    footsteps.silence()
    rainAudio()
    cafeAudio()
    cinemaAudio()
    jadeAudio()
    nightAudio?.()
    morningAudio?.()
    fieldTime=time
    return false
  }
  const now=context.currentTime
  target(master.gain,level,.025)
  pace=Math.abs(speed)
  const walker=ride||tram?.riding?null:p
  footsteps.update(firstPerson&&!!walker,time,pace,flight)
  const cafe=cafeAudio(walker,yaw,time,baristaTime)
  const room=Math.max(cafe,cinemaAudio(walker,cinema))
  surface=cafe>.5?'tile':surfaceAt(p.x,p.z)
  const wet=weather?.wet.value??0
  if(ride){
    const rough=surface==='brick'||surface==='grass'
    const car=vehicle.drive(ride,p,speed,time,rough,inside,slide,wet)
    joints(p,ride.a,car.continuous)
    target(exterior.gain,car.exterior,.17)
    target(cabin.frequency,car.cabin,.11)
  }else{
    vehicle.silence(true)
    target(exterior.gain,tram?.riding ? .78 : 1-.74*room,.17)
    target(cabin.frequency,tram?.riding?7800:17000/(1+17*room*room),.11)
  }
  jadeAudio(p,yaw,time)
  traffic(p,yaw,ride,cars,now,wet)
  alarms(incidents,p,yaw,time)
  cableAudio(tram,p,yaw,time)
  const airflow=ride?.variant===3&&inside?unit((pace-2)/40)**1.5:0
  ambience(p,yaw,time,boats,weather,airflow)
  rainAudio(weather,ride,inside,tram?.riding,pace,surface,street,room)
  waterfront(p,yaw,time)
  return true
}
