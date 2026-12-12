import {seeded} from './acoustics.js'
import {createClothAudio} from './cloth-audio.js'
import {atCafe} from './cafe-layout.js'
import {atPaloma} from './paloma-layout.js'
import {block,parks} from './world.js'
import {driveHalfWidth,isDrive,pathCenter,windingCenter} from './street-surface.js'

// Rain and tires use the broad finish. A shoe can land on just the
// stone lip of a path, a rail head or the far side of the café threshold.
export function surfaceAt(x,z,shoe=false){
  if(z<=-300){
    const span=(-300-z)/4.95
    return Math.abs(span-Math.round(span))<.15?'plank':'timber'
  }
  if(z<=-286)return 'concrete'
  if(shoe && atCafe(x,z))return 'tile'
  if(shoe && atPaloma(x,z))return 'carpet'
  const a=block(x), b=block(z)
  const span=Math.max(Math.abs(x-a),Math.abs(z-b))
  if(span>22){
    if(shoe && z>=-282 && z<=280){
      const d=Math.abs(Math.abs(x)-3)
      if(d<=.062||Math.abs(d-.75)<=.08)return 'rail'
    }
    return 'asphalt'
  }
  if(isDrive(a,b)){
    const d=Math.abs(x-windingCenter(z))
    if(d<=driveHalfWidth)return 'brick'
    if(shoe && d<=driveHalfWidth+.18)return 'stone'
  }
  if(span>18||!parks.has(a+','+b))return 'concrete'
  if(a===30){
    const d=Math.abs(x-pathCenter(a,z-b))
    if(d<=2)return 'brick'
    if(shoe && d<=2.18)return 'stone'
  }
  return 'grass'
}

const rate=24000, tau=2*Math.PI
const unit=x=>Math.max(0,Math.min(1,x))

// Dominant modes in Hz, decay time in seconds, sharpness of the initial
// contact and number of small independent catches as the sole rolls down.
const finishes={
  asphalt:  {low:145,high:396, decay:.009,edge:.57,grains:19},
  concrete: {low:215,high:810, decay:.012,edge:.86,grains:6},
  brick:    {low:173,high:544, decay:.015,edge:.71,grains:14},
  stone:    {low:270,high:1098,decay:.013,edge:.96,grains:4},
  tile:     {low:313,high:1690,decay:.016,edge:1,  grains:1},
  carpet:   {low:113,high:252, decay:.006,edge:.14,grains:3},
  rail:     {low:468,high:1328,decay:.039,edge:.97,grains:2},
  grass:    {low:117,high:268, decay:.008,edge:.2, grains:38},
  plank:    {low:156,high:416, decay:.029,edge:.67,grains:5},
  timber:   {low:114,high:287, decay:.056,edge:.61,grains:6}
}

function render(context,kind,landing,{speed,impact,side,wet,firstPerson},random){
  const {low,high,decay,edge,grains}=finishes[kind]
  const wood=kind==='plank'||kind==='timber', grass=kind==='grass'
  const run=unit(speed/9), load=unit(impact/3), fall=landing?unit(impact/9):0
  const film=kind==='tile'||kind==='carpet' ? 0 : unit(wet)*(grass ? .27 : wood ? .69 : 1)
  const roll=landing ? .021+.013*random() : .078-.057*run+.014*(random()-.5)
  const level=(.54+.34*run+.41*load+.59*fall)*(.93+.14*random())
  const duration=.23+Math.max(0,decay-.02)*3+.06*fall
  const buffer=context.createBuffer(2,Math.ceil(rate*duration),rate)
  // Accumulate body and surface separately for a narrow, centered thump
  // with the small high-frequency details closer to the planting shoe.
  const body=buffer.getChannelData(0), tread=buffer.getChannelData(1)

  // A short, uneven push on a damped resonator. The recurrence keeps
  // the ringing phase continuous through the individual tread contacts.
  function knock(track,at,hz,life,gain){
    const w=tau*hz/rate, r=Math.exp(-1/(life*rate))
    const a=2*r*Math.cos(w), b=r*r, c=Math.sin(w)*gain
    const start=Math.round(at*rate), n=Math.min(track.length-start,Math.ceil(6*life*rate))
    const push=Math.ceil(rate*Math.min(.009,1.4/hz))
    const scatter=1.54/Math.sqrt(push)
    let v=0,prev=0
    for(let i=0;i<n;i++){
      const force=i===0?1:i<push?(random()-.5)*scatter:0
      const y=a*v-b*prev+c*force
      track[start+i]+=y
      prev=v
      v=y
    }
  }
  // Short bands of friction. Long soft-edged brushes overlap individual
  // grains, which vary independently in position, brightness and length.
  function brush(at,length,hz,gain,attack=.0005){
    const start=Math.round(at*rate), n=Math.round(length*rate)
    const a=1-Math.exp(-tau*hz/rate), b=a*.23
    let fast=0,slow=0,band=0
    for(let i=0;i<n && start+i<tread.length;i++){
      const x=2*random()-1
      fast+=a*(x-fast)
      slow+=b*(x-slow)
      band+=a*(fast-slow-band)
      tread[start+i]+=gain*band*Math.min(1,i/(rate*attack))*(1-i/n)**2
    }
  }

  const shoe=(.92+.14*random()+.018*side)*(1-.12*fall)
  const floor=.95+.10*random()
  const bite=edge*(.73+.33*load)*(1-.31*film)
  const weight=kind==='carpet' ? .46 : grass ? .69 : 1
  knock(body,.001,92*shoe,.016,.055*weight)
  knock(body,.004,181*shoe,.009,.022*weight)
  knock(body,roll,124*shoe,.013,(.035-.013*run)*weight)
  if(landing){
    // The knees take the load a little after the first contact.
    knock(body,.016,61*shoe,.036,.078*fall)
    knock(body,.042,108*shoe,.021,.036*fall)
  }
  knock(tread,0,low*floor,decay,(wood ? .056 : .039)*Math.sqrt(edge))
  knock(tread,.001,high*floor,.57*decay,.026*bite)
  knock(tread,roll,high*floor,.43*decay,.014*bite)
  if(wood)knock(tread,roll,low*2.76*floor,.022,.023)
  if(kind==='rail')knock(tread,.002,2416,.057,.008)
  brush(0,.038,950+3900*edge,.123*bite)
  brush(.003,.077,710,.134*weight,.003)
  brush(roll,.046,1300+1850*edge,.083*bite)
  brush(roll*.69,.095,grass?3550:1520,(grass ? .071 : .047)*(1-.51*film),.015)
  for(let j=0;j<grains;j++){
    const t=random()
    const at=.002+t*(grass ? .157 : roll+.055)
    const gain=(.023+.067*random())*(1-.4*t)*(1-.56*film)
    brush(at,(.003+.018*random())*(grass?1.87:1),850+random()*4050,gain,grass ? .002 : .0003)
  }
  if(film){
    // The thin film slaps first. As it gets deeper, droplets scatter
    // beyond toe contact and trapped air bubbles ring out at different pitches.
    brush(.002,.055,3410,.11*film)
    brush(roll,.094,5150,.066*film,.004)
    const spray=film*film*(.55+.32*run+.31*load)
    for(let j=0;j<22*spray;j++){
      const t=random()**2
      const at=.007+t*(.17+.04*fall)
      const gain=(.42+.47*random())*(1-.53*t)*spray
      brush(at,.004+.022*random(),2400+4300*random(),.091*gain)
      knock(tread,at,750+random()**2*3900,.002+.004*random(),.021*gain)
    }
  }

  const pan=side*(landing ? .075 : firstPerson ? .23 : .18)
  // Close reflections from the café walls, with shorter and quieter
  // returns through the gaps under the pier.
  const room=kind==='tile' ? .29 : wood ? .135 : 0
  const delayL=wood?163:397, delayR=wood?237:541
  for(let i=0;i<body.length;i++){
    // A little extra low end through the planted leg at head height.
    const a=body[i]*(firstPerson ? 1.13 : 1), b=tread[i]
    const fade=level*Math.min(1,i/12,(body.length-i)/480)
    const l=fade*(a*(1-pan*.42)+b*(1-pan))
    const r=fade*(a*(1+pan*.42)+b*(1+pan))
    body[i]=l/(1+1.6*Math.abs(l))+(room && i>=delayL?room*tread[i-delayL]:0)
    tread[i]=r/(1+1.6*Math.abs(r))+(room && i>=delayR?room*body[i-delayR]:0)
  }
  return buffer
}

export function createFootAudio(context,output){
  const active=new Set(), random=seeded(49203)
  const cloth=createClothAudio(context,output)
  let last=-Infinity, foot=1
  function play(event,hit={},surface='asphalt',pace=0){
    const now=context.currentTime, landing=event==='land'
    if(now-last<.04)return
    last=now
    const {x,z,speed=pace,impact=landing?6:1.45,side=-foot,wet=0,firstPerson}=hit
    foot=side
    const kind=Number.isFinite(x)&&Number.isFinite(z)?surfaceAt(x,z,true):surface
    const source=context.createBufferSource()
    source.buffer=render(context,kind,landing,{speed,impact,side,wet,firstPerson},random)
    source.connect(output)
    active.add(source)
    source.onended=()=>active.delete(source)
    source.start()
    if(firstPerson)cloth.play(event,speed,side,impact)
  }
  function silence(){
    cloth.silence()
    for(const source of active)source.stop()
    active.clear()
    last=-Infinity
  }
  return {play,silence,update:cloth.update}
}
