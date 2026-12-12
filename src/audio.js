// All samples are synthesized locally. No AudioContext exists before a gesture.
import { block, parks, wall } from './world.js'
import { driveHalfWidth, isDrive, pathCenter, windingCenter } from './street-surface.js'

let context, output, master, exterior, cabin, motor, throttle, filter, tires
let city, wind, surf, level=1, load=0, foot=.1, surface='step', pace=0
let nextBell=4, nextHorn=7, nextTraffic=0
const samples = new Map()
const lastPlayed = new Map()
const targets = new WeakMap()
const voices = []
const last = {x:0,y:0,z:0,speed:0,time:0,ride:null}
const unit = x=>Math.max(0,Math.min(1,x))

// Duration, gain, initial/final frequency, noise fraction and delay.
const layers = {
  shoot: [[.11,.37,125,47,.35], [.057,.23,1700,640,1], [.24,.09,640,160,1,.045]],
  enter: [[.063,.11,1300,550,.76], [.135,.14,240,162,.38,.057], [.25,.046,660,290,.98,.11]],
  exit: [[.1,.11,920,520,.73], [.11,.15,167,80,.3,.054], [.18,.045,260,610,.95,.085]],
  close: [[.24,.27,112,54,.22], [.1,.14,540,260,.77,.018], [.07,.093,1810,770,.65,.045], [.4,.08,78,71,.14,.049]],
  crash: [[.3,.36,136,41,.53], [.18,.23,920,205,1], [.31,.12,2100,570,1,.052]],
  jump: [[.14,.07,280,680,1], [.065,.076,96,55,.31]],
  reload: [[.071,.14,1380,650,.6], [.12,.13,670,450,.75,.19], [.08,.14,460,180,.69,.29]],
  step: [[.086,.08,98,54,.28], [.09,.048,1210,820,1,.018]],
  concrete: [[.09,.085,152,96,.32], [.06,.042,2370,910,.91,.009], [.07,.042,310,130,.74,.052]],
  brick: [[.11,.088,125,86,.43], [.1,.064,1440,460,.93,.01], [.04,.049,1960,530,.91,.063]],
  grass: [[.1,.046,84,57,.56], [.21,.046,1190,285,1,.028], [.064,.025,3200,830,1,.062]],
  plank: [[.18,.091,137,128,.23], [.12,.047,364,311,.33,.009], [.06,.055,1330,580,1,.025]],
  seam: [[.13,.069,131,59,.43], [.065,.043,1340,620,.87,.014], [.18,.023,597,573,.19,.02]],
}

function sample(event) {
  if (samples.has(event)) return samples.get(event)
  const rate = context.sampleRate
  const length = Math.max(...layers[event].map(([duration,,,,,delay=0]) => duration+delay))
  const buffer = context.createBuffer(1,Math.ceil(length*rate),rate)
  const data = buffer.getChannelData(0)
  for (const [duration,gain,start,end,noise,delay=0] of layers[event]) {
    let phase=0, hiss=0
    const offset=Math.floor(delay*rate)
    for(let i=0; i<duration*rate; i++){
      const t=i/(duration*rate)
      const frequency=start+(end-start)*Math.sqrt(t)
      const alpha=1-Math.exp(-Math.PI*4*frequency/rate)
      hiss+=alpha*(Math.random()*2-1-hiss)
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

function start(Context) {
  context = new Context()
  master=gain(context.destination,level)
  output = context.createDynamicsCompressor()
  output.threshold.value=-12
  output.connect(master)
  exterior=gain(output,1)
  cabin=lowpass(exterior,17000)

  const wave=context.createPeriodicWave(
    new Float32Array(9), new Float32Array([0,.91,.26,.17,.34,.1,.14,.04,.09])
  )
  function engineTone(bus) {
    const source=context.createOscillator()
    source.setPeriodicWave(wave)
    source.frequency.value=41
    source.connect(bus)
    source.start()
    return source
  }
  // Reuse one mono noise buffer at independent loop offsets and rates.
  const texture=context.createBuffer(1,context.sampleRate*4,context.sampleRate)
  const data=texture.getChannelData(0)
  for(let i=0;i<data.length;i++)data[i]=2*Math.random()-1
  function noise(bus,hz) {
    const volume=gain(bus), tone=lowpass(volume,hz)
    const source=context.createBufferSource()
    source.buffer=texture
    source.loop=true
    source.playbackRate.value=.8+Math.random()*.4
    source.connect(tone)
    source.start(0,Math.random()*texture.duration)
    return {gain:volume.gain,hz:tone.frequency}
  }
  const body=context.createBiquadFilter()
  body.type='peaking'
  body.frequency.value=137
  body.gain.value=3.5
  body.connect(output)
  throttle=gain(body)
  filter=lowpass(throttle,230)
  motor=engineTone(filter)
  tires=noise(body,570)
  city=noise(cabin,190)
  wind=[noise(pan(cabin,-.77),460),noise(pan(cabin,.77),460)]
  surf=[noise(pan(cabin,-.6),1360),noise(pan(cabin,.6),1360)]
  for(let i=0;i<4;i++){
    const position=pan(cabin), volume=gain(position), tone=lowpass(volume,900)
    voices.push({id:-1,pan:position.pan,gain:volume.gain,hz:tone.frequency,
      rpm:engineTone(gain(tone,.066)).frequency,tires:noise(tone,1400)})
  }
  // Hidden tabs can stop receiving animation frames before the next mix.
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){
      master.gain.setValueAtTime(0,context.currentTime)
      targets.set(master.gain,0)
      last.ride=null
      context.suspend().catch(()=>{})
    }else context.resume().catch(()=>{})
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

export function sound(event) {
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
  if(!context||!level||document.hidden)return
  if(event!=='land'&&!Object.hasOwn(layers,event))return
  const now=context.currentTime
  if(now-lastPlayed.get(event)<(event==='crash' ? .3 : .04))return
  lastPlayed.set(event,now)
  const rate=.92+Math.random()*.16
  if(event==='step'||event==='land'){
    foot=-foot
    if(event==='land')play(surface,output,rate*.8,1.75)
    else play(surface,output,rate,pace>6?1.32:1,foot)
  }else play(event,output,rate)
}

export function engine(speed) {
  if(!context)return
  const v=Math.max(0,Math.min(speed,54))
  // Step down the pitch at each upshift and let the motor coast into idle.
  const gear=v<10?0:v<19?1:v<31?2:3
  const hz=[41,79,87,93][gear]+(v-[0,10,19,31][gear])*[10,7,5,3][gear]
  target(motor.frequency,hz+load*5,.095)
  target(filter.frequency,230+v*15+load*650,.14)
  target(throttle.gain,speed<0?0:.05+Math.min(.042,v*.002)+load*.039)
  if(speed<0)target(tires.gain,0)
}

function material(x,z) {
  if(z<=-300)return 'plank'
  if(z<=-286)return 'concrete'
  const a=block(x), b=block(z)
  const span=Math.max(Math.abs(x-a),Math.abs(z-b))
  if(span>22)return 'step'
  if(isDrive(a,b)&&Math.abs(x-windingCenter(z))<=driveHalfWidth)return 'brick'
  if(span>18||!parks.has(a+','+b))return 'concrete'
  if(a===30&&Math.abs(x-pathCenter(a,z-b))<2)return 'brick'
  return 'grass'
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

function road(p,ride,time) {
  const dx=p.x-last.x, dz=p.z-last.z, dt=time-last.time
  const moving=ride===last.ride&&dt>0&&dt<.3
  const acceleration=moving?(pace-last.speed)/dt:0
  const grade=moving?(p.y-last.y)/Math.max(.08,Math.hypot(dx,dz)):0
  load=unit(pace*.012+acceleration*.1+grade*2)
  const rough=surface==='brick'||surface==='grass'
  const braking=unit((-acceleration-7)/13)
  target(tires.gain,unit(pace/17)*(.14+(rough ? .075 : 0)+braking*.19))
  target(tires.hz,(rough?375:610)+pace*23+braking*1260)
  joints(p,ride.a,moving)
}

function traffic(p,yaw,ride,cars,now) {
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
    v.distance=d
    let blocked=false
    for(let n=5;n<d;n+=5){
      if(wall(p.x+x*n/d,p.z+z*n/d)){blocked=true;break}
    }
    const attenuation=unit((55-d)/24)/(1+(d/8)**1.7)
    target(v.gain,attenuation*(blocked ? .26 : 1))
    target(v.pan,.88*(x*rightX+z*rightZ)/d,.04)
    target(v.hz,blocked?350:1950-d*20)
    target(v.rpm,(40+v.id%7*2+speed*5)*(1+Math.max(-.13,Math.min(.13,closing/343))))
    target(v.tires.gain,.23*unit(speed/10))
  }
}

// Schedule the longer resonances directly on the audio thread. Each partial
// has its own decay, leaving the fundamental audible after the strike.
const bell=[[727,.044,1.75],[1079,.02,1.24],[1926,.011,.85],[2567,.018,.07]]
const horn=[[145,.045,2.4],[218,.024,2],[290,.012,1.7]]
function ring(partials,when,side,level,attack) {
  const position=pan(cabin,side)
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

function ambience(p,yaw,now) {
  const coast=unit((-p.z-187)/115), hill=unit(p.y/51)
  const gust=.75+.16*Math.sin(now*.47)+.09*Math.cos(now*1.3)
  target(city.gain,(.14+(p.x>90 ? .05 : 0))*(1-.84*coast),.65)
  for(let i=0;i<2;i++){
    const swell=.63+.27*Math.sin(now*1.15+i*.76)+.1*Math.sin(now*2.57-i)
    target(wind[i].gain,(.035+.048*hill+.04*coast)*gust,.4)
    target(wind[i].hz,230+390*gust+i*50,.4)
    target(surf[i].gain,.117*coast**2*swell,.2)
    target(surf[i].hz,650+1100*swell,.3)
  }
  if(now>=nextBell&&Math.abs(p.x)<90&&p.z<155&&coast<.8){
    const side=-.7*Math.sin(yaw+Math.atan2(p.x,42))
    const amount=.93-.62*Math.abs(p.x)/90
    ring(bell,now,side,amount,.002)
    ring(bell,now+.34,side,amount*.73,.002)
    nextBell=now+18+Math.random()*22
  }
  if(now>=nextHorn&&coast>.55){
    ring(horn,now,-.74*Math.sin(yaw+.43),coast,.36)
    nextHorn=now+26+Math.random()*29
  }
}

export function mix({p,yaw,ride,cars,speed,time,focus,volume=1}) {
  level=focus&&!globalThis.document?.hidden?unit(volume):0
  if(!context)return
  if(!level||context.state!=='running'){
    target(master.gain,0,.012)
    last.ride=null
    return
  }
  const now=context.currentTime
  target(master.gain,level,.025)
  target(exterior.gain,ride ? .42 : 1,.17)
  target(cabin.frequency,ride?920:17000,.11)
  pace=Math.abs(speed)
  surface=material(p.x,p.z)
  if(ride)road(p,ride,time)
  else load=0
  engine(ride?pace:-1)
  traffic(p,yaw,ride,cars,now)
  ambience(p,yaw,now)
  last.x=p.x
  last.y=p.y
  last.z=p.z
  last.speed=pace
  last.time=time
  last.ride=ride
}
