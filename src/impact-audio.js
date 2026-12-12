import {seeded} from './acoustics.js'

const rate=24000, tau=2*Math.PI
const unit=x=>Math.max(0,Math.min(1,x))

// Impulse response of a damped mode. A second strike can reinforce or
// interrupt the ringing from the first, even within a single panel fold.
function mode(hz,decay){
  const w=tau*hz/rate, r=Math.exp(-1/(rate*decay))
  const a=2*r*Math.cos(w), b=r*r, c=Math.sin(w)
  let y=0, previous=0
  return x=>{
    const next=a*y-b*previous+c*x
    previous=y
    y=next
    return next
  }
}

function render(context,{force=.55,scrape=0,pan=0,kind='car',variant=0,wet=0,inside=false},random){
  const load=unit(force), slide=unit(Math.abs(scrape)/18)
  const metal=kind==='car'||kind==='tram', heavy=kind==='tram'
  const pitch=(variant===2 ? .83 : variant===1 ? 1.16 : 1)*(.95+.1*random())
  const bend=unit((load-.15)/.85)*(metal ? 1 : .62)
  const drag=.08+.47*slide, crush=.045+.16*bend
  const duration=Math.max(crush+.25+.34*bend,slide ? drag+.21 : 0)
  const buffer=context.createBuffer(2,Math.ceil(rate*duration),rate)
  const left=buffer.getChannelData(0), right=buffer.getChannelData(1)

  // Use the output channels as temporary excitation tracks. A snap is
  // followed by a short burst of noise as the adjacent material gives way.
  function snap(at,level,length){
    const start=Math.round(at*rate), count=Math.round(length*rate)
    right[start]+=level
    for(let i=0;i<count;i++)left[start+i]+=level*(random()*2-1)*(1-i/count)**2
  }
  snap(0,1,.029+.032*load)
  snap(.012+.018*random(),.58,.041)
  for(let i=0;i<Math.floor(3+22*bend);i++){
    const t=random()**1.5
    snap(.005+t*crush,(.2+.62*random())*(1-.56*t),.007+.033*random())
  }
  // Loose trim clatters as the suspension rebounds.
  for(let i=0;i<Math.floor(17*bend);i++){
    const t=random()
    snap(crush+t*.37*bend,bend*(.13+.24*random())*(1-.75*t),.014)
  }

  const frame=mode((heavy ? 49 : 64)*pitch,.051+.032*load)
  const body=mode(113*pitch,.039), door=mode(187*pitch,.025)
  const panel=mode(343*pitch,.028), rim=mode(821*pitch,.016)
  const clang=mode(heavy ? 436 : 1373*pitch,heavy ? .126 : .033)
  const trim=mode(2513*pitch,.009)
  const contact=.11+.89*load, scrapeGain=slide*(.36+.38*load)
  const brightness=(metal ? 1 : kind==='wall' ? .67 : .41)*(1-.26*wet)
  const side=pan*(inside ? .52 : .81)
  const width=slide*Math.sign(scrape)*(inside ? .21 : .37)
  const cutoff=inside ? .28 : .73
  const delayL=inside ? 101 : 817, delayR=inside ? 157 : 1153
  let grit=0, pressure=0, phase=0, air=0
  for(let i=0;i<left.length;i++){
    const t=i/rate, noise=random()*2-1
    // Stick-slip friction. A few short catches excite both the sheet
    // metal and a strained, drifting squeak as the contact slides away.
    if(i%96===0)grit=random()**2
    pressure+=.026*(grit-pressure)
    const rub=scrapeGain*unit(t/.023)*unit((drag-t)/(.68*drag))*(.27+pressure)
    phase+=tau*pitch*(579+221*pressure-132*t)/rate
    const stress=rub+bend*unit((t-.04)/.11)*unit((crush+.19-t)/.21)*pressure
    const groan=stress ? stress*(Math.sin(phase)+.31*Math.sin(phase*2.07)) : 0
    const shock=contact*right[i]
    const texture=contact*left[i]+rub*noise
    // The rebounding trim excites high frequencies without striking
    // the entire frame again.
    const x=(t>crush ? .18 : 1)*shock+.038*texture
    const bass=.33*frame(x)+.28*body(x)+.19*door(x)
    const y=shock+.098*texture
    const mid=.23*panel(y)+.16*rim(y)+(heavy ? .087 : .099)*clang(y)+.14*trim(y)
    air+=cutoff*(brightness*(mid+.13*groan)+(.11+.17*brightness)*texture-air)
    const sound=(inside ? 1.1 : 1)*bass+air
    const drive=.86*sound/(1+.57*Math.abs(sound))
    // Move only the tail away from the impact point. Short asymmetric
    // reflections keep the low punch present in both ears.
    const position=side+width*unit(t/drag)*(1-Math.abs(side))
    const fade=Math.min(1,i/10,(duration-t)/.055)
    left[i]=fade*(Math.sqrt(.5-.5*position)*drive+(i>=delayL ? .18*right[i-delayL] : 0))
    right[i]=fade*(Math.sqrt(.5+.5*position)*drive+(i>=delayR ? .16*left[i-delayR] : 0))
  }
  return buffer
}

// One finite stereo source per impact, independent of the number of
// fragments. No work is scheduled by the vehicle or ambience update.
export function createImpactAudio(context,output){
  const random=seeded(6317), active=new Set()
  let last=-Infinity
  function play(hit={}){
    const now=context.currentTime
    if(now-last<.14)return
    last=now
    const source=context.createBufferSource()
    source.buffer=render(context,hit,random)
    source.connect(output)
    source.onended=()=>active.delete(source)
    active.add(source)
    source.start()
  }
  function silence(){
    for(const source of active)source.stop()
    active.clear()
    last=-Infinity
  }
  return {play,silence}
}
