import {exposure} from './acoustics.js'
import {cableStops} from './cable-line.js'

const stopZ=new Map(cableStops.map(stop=>[stop.name,stop.z]))
const axles=[-1.9,1.9], wheelRadius=.27
// Uneven partials and a slowly beating pair model one cast bell.
const bell=[[732,.063,2.05],[735.2,.027,1.68],[1131,.03,1.24],[1859,.017,.86],[2650,.022,.11]]
const unit=x=>Math.max(0,Math.min(1,x))

// The car moves under the bell's decay. Route every layer through the
// same live position, then through the game's exterior and master buses.
export function createCableAudio(context,bus,{pan,gain,lowpass,noise,target,play,ring}) {
  let graph, strikes, previousZ, stopped, previousTime, clear, nextProbe
  let secondStrike=Infinity

  function build() {
    const position=pan(bus), range=gain(position), air=lowpass(range,14000)
    const body=context.createBiquadFilter()
    body.type='peaking'
    body.frequency.value=106
    body.connect(air)
    const deck=noise(body,128,'bandpass')
    const steel=noise(body,1100,'bandpass')
    // A continuously moving haul rope is faintly audible even at a stop.
    const grip=gain(body), rope=context.createOscillator()
    rope.setPeriodicWave(context.createPeriodicWave(new Float32Array(9),
      new Float32Array([0,.28,.71,.16,.055,.22,.096,.08,.026])))
    rope.frequency.value=47
    rope.connect(grip)
    rope.start()
    return {position,range,air,body,deck,steel,grip,rope}
  }

  function silence() {
    if(graph)target(graph.range.gain,0,.055)
    // A suspended context can retain the tail of a bell. Leave the old
    // strike bus closed when playback resumes and discard any second hit.
    if(strikes)target(strikes.gain,0,.009)
    strikes=null
    secondStrike=Infinity
    previousTime=undefined
  }

  return function update(tram,p,yaw,time) {
    if(!tram)return silence()
    const x=tram.p.x-p.x, z=tram.p.z-p.z
    const aboard=tram.riding
    const d=aboard?0:Math.hypot(x,z,tram.p.y-p.y)
    if(d>=105)return silence()
    graph??=build()
    const {position,range,air,body,deck,steel,grip,rope}=graph
    const dt=time-previousTime
    const continuous=dt>=0&&dt<=.5&&Math.abs(tram.p.z-previousZ)<3
    if(!continuous||time>=nextProbe){
      clear=exposure(p,tram.p.x,tram.p.z)
      nextProbe=time+.1
    }
    const side=(x*Math.cos(yaw)+z*Math.sin(yaw))/Math.max(3,d)
    const falloff=unit((105-d)/35)/(1+(d/16)**1.42)
    target(position.pan,aboard?0:.91*side,.044)
    target(range.gain,aboard?1.12:falloff*(.16+.84*clear))
    target(air.frequency,aboard?9200:310+clear*(13500-d*97))
    target(body.gain,aboard?8:1.6,.16)

    const speed=tram.stopped?0:Math.abs(tram.velocity)
    const roll=unit(speed/4.4)
    // Signed speed points along -Z. Only the approaching or receding
    // component shifts the pitch of the steel and rope from the street.
    const doppler=aboard||!speed?1:1+tram.velocity*z/(343*Math.max(3,d))
    const radiusPhase=tram.p.z/wheelRadius
    const wear=1+.09*Math.cos(radiusPhase)+.045*Math.sin(2*radiusPhase)
    const remaining=Math.abs(stopZ.get(tram.next)-tram.p.z)
    const braking=remaining<7||tram.grip?.braking?4*roll*(1-roll):0
    target(deck.gain,roll*wear*(aboard ? .36 : .21))
    target(deck.hz,81+roll*64)
    target(steel.gain,(roll*.12+braking*.125)*wear*(aboard ? .64 : 1))
    target(steel.hz,(490+roll*750+braking*1090)*doppler)
    target(grip.gain,(.005+.024*roll)*(aboard?1.3:1))
    target(rope.frequency,(47+.49*Math.sin(6.7*time)+roll*.82*Math.cos(radiusPhase))*doppler)

    if(!continuous)secondStrike=Infinity
    else if(dt>0){
      strikes??=gain(air,1)
      const now=context.currentTime
      if(tram.grip&&tram.grip.bellAt>=previousTime&&tram.grip.bellAt<time){
        ring(bell,now,0,1,.002,strikes)
        secondStrike=Infinity
      }
      if(!tram.stopped && tram.warningAt>previousTime && tram.warningAt<=time){
        ring(bell,now,0,1.22,.002,strikes)
        secondStrike=Infinity
      }else if(stopped&&!tram.stopped){
        play('grip',strikes,.92)
        if(!tram.grip){
          ring(bell,now,0,1,.002,strikes)
          secondStrike=time+.31
        }
      }else if(!stopped&&tram.stopped){
        play('grip',strikes,1.06,.82)
      }else if(!tram.grip&&!tram.stopped&&remaining<=11&&Math.abs(stopZ.get(tram.next)-previousZ)>11){
        ring(bell,now,0,.83,.002,strikes)
      }
      if(time>=secondStrike){
        ring(bell,now,0,.77,.002,strikes)
        secondStrike=Infinity
      }
      // Each axle meets a rail joint independently, in either direction.
      for(const offset of axles){
        if(speed&&Math.floor((tram.p.z+offset)/12)!==Math.floor((previousZ+offset)/12)){
          play('rail',body,offset<0?1.04:.97,(.28+.72*roll)*(aboard?1.35:.83))
        }
      }
    }
    stopped=tram.stopped
    previousZ=tram.p.z
    previousTime=time
  }
}
