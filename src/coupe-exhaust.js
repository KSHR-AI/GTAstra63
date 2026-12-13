import {seeded} from './acoustics.js'

const firingRate=96

// A six-cylinder cycle at 1,920 rpm. Lay out 24 cycles so the cylinders
// can breathe a little differently on each stroke. Wrap the tails across
// the seam. One mono pressure signal for the whole session.
export function exhaustBuffer(context){
  const rate=24000, period=rate/firingRate
  const strokes=24*6
  const buffer=context.createBuffer(1,strokes*period,rate)
  const data=buffer.getChannelData(0), random=seeded(6319)
  const strength=[1,.67,.83,.89,.58,.77]
  const offset=[0,.13,-.058,.032,-.074,.097]
  // Precompute the envelope and the two damped pipe modes once.
  const envelope=new Float32Array(2*period), modes=new Float32Array(2*period)
  for(let j=0;j<envelope.length;j++){
    const t=j/period
    envelope[j]=(1-Math.exp(-85*t))*Math.exp(-7*t)
    modes[j]=1+.48*Math.sin(22*t)+.21*Math.sin(34*t)
  }
  for(let i=0;i<strokes;i++){
    const start=Math.round((i+offset[i%6]+.075*(random()-.5))*period)
    const force=strength[i%6]*(.34+.32*random())
    // A sharp positive pressure front, then the rarefaction returning
    // from the collector. Let the two banks take unequal paths.
    const delay=(i%2?36:55)+Math.floor(9*random())
    let flow=0
    for(let j=0;j<envelope.length;j++){
      flow+=.32*(random()-.5-flow)
      const pressure=force*envelope[j]*(modes[j]+flow*1.45)
      const k=(start+j+data.length)%data.length
      data[k]+=pressure
      data[(k+delay)%data.length]-=.77*pressure
      data[(k+161)%data.length]-=.23*pressure
    }
  }
  return buffer
}

export function createExhaust(context,bus,{gain,lowpass,target}){
  const volume=gain(bus), tone=lowpass(volume,640)
  const pipe=context.createBufferSource()
  pipe.buffer=exhaustBuffer(context)
  pipe.loop=true
  pipe.playbackRate.value=41/firingRate
  pipe.connect(tone)
  pipe.start()
  return (pitch,level=0,cutoff)=>{
    target(volume.gain,2*level,.027)
    if(pitch){
      target(pipe.playbackRate,pitch/firingRate,.049)
      target(tone.frequency,cutoff,.045)
    }
  }
}
