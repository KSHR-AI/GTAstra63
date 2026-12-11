// All samples are synthesized locally. No AudioContext exists before a gesture.
let context, output, motor, throttle, filter
const samples = new Map()
const lastPlayed = new Map()

// Each layer describes duration, gain, initial/final frequency and noise mix.
// The starting offset allows secondary sounds to follow an impact.
const layers = {
  shoot: [[.11,.37,125,47,.35], [.057,.23,1700,640,1], [.24,.09,640,160,1,.045]],
  enter: [[.08,.11,940,310,.72], [.18,.25,94,46,.2,.108], [.08,.13,320,210,.76,.116]],
  exit: [[.07,.12,920,520,.73], [.11,.18,167,80,.3,.054]],
  crash: [[.3,.36,136,41,.53], [.18,.23,920,205,1], [.31,.12,2100,570,1,.052]],
  jump: [[.14,.07,280,680,1], [.065,.076,96,55,.31]],
  reload: [[.071,.14,1380,650,.6], [.12,.13,670,450,.75,.19], [.08,.14,460,180,.69,.29]],
  step: [[.086,.08,98,54,.28], [.09,.048,1210,820,1,.018]],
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

function start() {
  context = new AudioContext()
  output = context.createDynamicsCompressor()
  output.threshold.value=-12
  output.connect(context.destination)
  motor = context.createOscillator()
  motor.setPeriodicWave(context.createPeriodicWave(
    new Float32Array(9), new Float32Array([0,.91,.26,.17,.34,.1,.14,.04,.09])
  ))
  motor.frequency.value=41
  filter = context.createBiquadFilter()
  filter.type='lowpass'
  filter.frequency.value=230
  throttle = context.createGain()
  throttle.gain.value=0
  motor.connect(filter).connect(throttle).connect(output)
  motor.start()
}

export function sound(event) {
  if(event==='unlock'){
    if(!globalThis.AudioContext) return
    if(!context) start()
    if(context.state==='suspended') context.resume().catch(()=>{})
    return
  }
  if(!context || !Object.hasOwn(layers,event)) return
  const now=context.currentTime
  if(now-lastPlayed.get(event)<(event==='crash'?.3:.04)) return
  lastPlayed.set(event,now)
  const source=context.createBufferSource()
  source.buffer=sample(event)
  source.playbackRate.value=.92+Math.random()*.16
  source.connect(output)
  source.start(now)
}

export function engine(speed) {
  if(!context) return
  const now=context.currentTime
  const v=Math.max(0,Math.min(speed,54))
  // Step down the pitch at each upshift and let the motor coast into idle.
  const gear=v<10?0:v<19?1:v<31?2:3
  const hz=[41,79,87,93][gear]+(v-[0,10,19,31][gear])*[10,7,5,3][gear]
  motor.frequency.setTargetAtTime(hz,now,.095)
  filter.frequency.setTargetAtTime(230+v*18,now,.14)
  throttle.gain.setTargetAtTime(speed<0?0:.055+Math.min(.072,v*.004),now,.078)
}
