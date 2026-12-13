import {vehicleProfiles} from './vehicle-motion.js'

// Speeds are m/s. Each gear describes a shift point, firing frequency
// after the shift and its rise in Hz per m/s. Gear indices start at zero.
const coupe={
  cuts:[0,10,19,31], base:[41,79,87,93], slope:[10,7,5,3], hysteresis:1.5,
  shift:.105, release:.29, body:137, boost:3.5, cabin:920, outside:.42,
  // Alternate pulses differ slightly in strength. The main firing
  // frequency is the second harmonic of the longer cycle.
  partials:[0,.26,.87,.32,-.47,.18,.36,.11,-.26,.06,.13,-.095,.14,.04,.11,.05,-.09]
}
const commuter={
  cuts:[0,8.5,16,24,30], base:[31,87,94,100,108], slope:[15.8,10.1,7,5.5,4.5], hysteresis:1.35,
  body:178, boost:2.4, cabin:1280, outside:.49,
  grip:6.5, release:.21, shift:.1, response:.07,
  idle:.038, cutoff:350, brightness:730, intake:415, flutter:43,
  tireLevel:.122, tireHz:740, scrubHz:1340,
  partials:[0,.035,.62,.02,.87,.08,.27,.01,.16,.023,.12,.017,.035]
}
const estate={
  cuts:[0,7,14.5,22.5], base:[34,56,61,65], slope:[8.6,6,4.1,3.3], hysteresis:1.85,
  body:88, boost:4.6, cabin:760, outside:.36,
  grip:5, release:.38, shift:.19, response:.146,
  idle:.065, cutoff:174, brightness:460, intake:218, flutter:31,
  tireLevel:.17, tireHz:465, scrubHz:940,
  partials:[0,.48,.89,.31,.16,.12,.26,.09,.06,.02,.052,.012,.024]
}
const roadster={
  cuts:[0,11.5,19,26,34], base:[44,230,277,291,306], slope:[29.2,20,14.6,11.2,9], hysteresis:1.7,
  body:183, boost:4.1, cabin:13200, outside:.8,
  grip:8.4, release:.27, shift:.078, response:.044,
  tireLevel:.11, tireHz:675, scrubHz:1230,
  // One period spans two crank revolutions. Each bank fires three
  // times, with the combined exhaust strongest at orders 6, 12 and 18.
  partials:[0,.018,.16,.44,.08,.1,1,.076,.025,.19,.032,.05,-.47,
    .021,.017,.094,.028,.018,.32,.02,.013,-.061,.012,.015,.18,
    .011,.005,.035,.011,.008,-.095]
}
const profiles=[coupe,commuter,estate,roadster]
const unit=x=>Math.max(0,Math.min(1,x))

export function nextGear(variant,speed,gear=0){
  const {cuts,hysteresis}=profiles[variant]??coupe
  if(variant&&speed<0)return 0
  const v=Math.abs(speed)
  gear=Math.min(gear,cuts.length-1)
  while(gear+1<cuts.length&&v>=cuts[gear+1])gear++
  while(gear>0&&v<cuts[gear]-hysteresis)gear--
  return gear
}

function firingHz(profile,speed,gear,time,load){
  const {base,cuts,slope}=profile
  const v=Math.min(Math.abs(speed),54)
  const pitch=base[gear]+(v-cuts[gear])*slope[gear]
  const rumble=Math.sin(time*8.4)+.31*Math.sin(time*18.9)
  if(profile===roadster)return Math.min(390,pitch+load*5+rumble*1.1)
  return pitch+load*5+rumble*.65
}

// Convert combustion pulses to crank RPM for the cockpit tachometer.
export function engineRPM(variant,speed,gear=nextGear(variant,speed),time=0,load=0){
  const profile=profiles[variant]??coupe
  return firingHz(profile,speed,gear,time,load)*(profile===commuter?30:20)
}

// Revoice the one driver oscillator when a car changes. No oscillators or
// sampled loops per parked car. All cars use the same output chain.
export function createVehicleAudio(context,output,{gain,lowpass,noise,engineTone,pan,target,createExhaust}){
  const waves=profiles.map(({partials})=>context.createPeriodicWave(
    new Float32Array(partials.length),new Float32Array(partials)))
  const body=context.createBiquadFilter()
  body.type='peaking'
  body.frequency.value=coupe.body
  body.gain.value=coupe.boost
  body.connect(output)
  const throttle=gain(body), filter=lowpass(throttle,230)
  const motor=engineTone(filter,waves[0])
  const intake=noise(body,370,'bandpass'), tires=noise(body,570)
  const exhaust=createExhaust?.(context,body,{gain,lowpass,target})
  let boarding=false, startPending=false, crankAt=-Infinity
  let variant=0, gear=0, load=0, scrub, squeal
  let shiftAt=-Infinity, liftAt=-Infinity, upshift=false
  const mix={}
  const previous={ride:null,x:0,y:0,z:0,time:0,speed:0,heading:0}

  function releaseTires(){
    if(!squeal)return
    target(squeal.ring.gain,0,.042)
    target(squeal.hiss.gain,0,.064)
  }

  function slideTires(slide,v,time,rough,inside,wet){
    // Turning alone still uses the regular rolling and cornering sounds.
    const loss=unit(((slide?.gripLoss??0)-.06)/.94)
    const lock=unit(slide?.lock??0)
    const speed=unit((v-1.8)/11)
    if(!speed||(!loss&&!lock))return releaseTires()
    // Estimate sideways tread speed at the rear axle. A locked wheel
    // also drags along the road, even before the tail steps sideways.
    const slip=Math.sin(slide.slip??0), yaw=slide.yawRate??0
    const sideways=unit((v*Math.abs(slip)+1.38*Math.abs(yaw))/10)
    const drag=.42*lock+loss*(.18+.4*sideways)
    // Two bands of the shared noise field give a fluttering tire resonance
    // and a wider, less tonal edge. Allocate once on the first slide.
    if(!squeal){
      const position=pan(body)
      squeal={position,ring:noise(position,840,'bandpass',42),hiss:noise(position,1700,'bandpass',8)}
    }
    const {position,ring,hiss}=squeal
    const flutter=23*Math.sin(31*time)+16*Math.sin(47*time)+9*Math.sin(73*time)
    const pitch=660+185*speed+201*sideways+68*lock+flutter
    const amount=drag*speed*(rough ? .4:1)
    // The rear swings left when the nose points right of travel.
    target(position.pan,-.32*Math.tanh(slip*2+yaw*.25)*(inside ? .5:1),.055)
    target(ring.hz,pitch*(1-.14*wet),.021)
    target(hiss.hz,pitch*(1.87+.6*wet),.038)
    target(ring.gain,amount*(1-.74*wet)*(inside ? .54:1),.022)
    target(hiss.gain,amount*(.22+.08*wet)*(inside ? .25:1),.032)
  }

  function select(id){
    if(variant===id)return
    exhaust?.()
    variant=id
    motor.setPeriodicWave(waves[id])
    target(body.frequency,profiles[id].body)
    target(body.gain,profiles[id].boost)
    if(scrub)target(scrub.gain,0)
    gear=load=0
  }

  function enter(){
    boarding=true
  }

  function closeDoor(){
    if(boarding)startPending=true
    boarding=false
  }

  function silence(onFoot=false){
    // Focus loss during entry must not start the motor on return.
    if(onFoot)boarding=false
    startPending=false
    crankAt=-Infinity
    exhaust?.()
    previous.ride=null
    gear=load=0
    target(throttle.gain,0)
    target(intake.gain,0)
    target(tires.gain,0)
    if(scrub)target(scrub.gain,0)
    releaseTires()
  }

  // Preserve the original coupe response for direct engine() calls too.
  function engine(speed,time){
    if(speed<0)return silence()
    select(0)
    exhaust?.()
    gear=nextGear(0,speed,gear)
    const v=Math.min(speed,54)
    target(motor.frequency,firingHz(coupe,v,gear,time,load)/2,.095)
    target(filter.frequency,230+v*15+load*650,.14)
    target(throttle.gain,.05+Math.min(.042,v*.002)+load*.039)
    target(intake.hz,260+v*9+load*470,.09)
    target(intake.gain,.018+load*.134)
  }

  function driveCoupe(v,time,inside,rough,braking,overrun,dip,blip){
    const tail=overrun*(1-load)*(.56+.27*Math.sin(time*43)+.17*Math.sin(time*71))
    // Key the starter from actual door closure. The walk to a parked
    // car has variable length, and immediate pedal input takes priority.
    if(startPending){
      crankAt=time
      startPending=false
    }
    if(v||load){
      boarding=false
      crankAt=-Infinity
    }
    const age=time-crankAt
    const flare=age<.24?0:Math.exp((.24-age)/.32)
    const crank=age>=0&&age<.24 ? .68+.32*Math.cos(73*age):0
    const run=boarding||age<.24?0:1
    const rev=unit(v/34)
    const pitch=crank?16+3*Math.sin(age*45):firingHz(coupe,v,gear,time,load)+blip*13+flare*38
    // At governed road speed the pedal can stay pinned indefinitely.
    // Let the engine breathe as the governor trims and restores fuel.
    const governed=unit(v-vehicleProfiles[0].limit+1)
    const trim=governed ? governed*(.22+.08*Math.sin(time*14)+.04*Math.sin(time*23)):0
    // Shift energy from the regular shaft tone to separate exhaust pulses under load.
    const pull=load*(1-.87*dip)*(1-trim)
    const shaft=(.05+Math.min(.042,v*.002)+load*.039)*(1-.29*unit((load-.3)/.7))
    const breath=.009+pull*(.035+.05*rev+.022*governed)+tail*.025+blip*.028+flare*.053+crank*.023
    const pressure=.037+.011*rev+pull*.086+blip*.059+tail*.093+flare*.075
    const cutoff=640+pitch*2.45+pull*(900+370*governed)+tail*440+flare*730+blip*300
    target(motor.frequency,crank?137+age*116+9*Math.sin(age*48):pitch/2,.049)
    target(filter.frequency,(195+v*11+pull*605+blip*260+crank*940)*(inside ? .73:1),.057)
    target(throttle.gain,crank*.026+run*shaft*(1-.68*dip)*(1-.6*trim*load),.034)
    target(intake.hz,260+pitch*1.96+pull*423+crank*510+blip*180,.048)
    target(intake.gain,boarding?0:breath*(inside ? .68:1),.034)
    exhaust?.(pitch,(crank*.071+run*pressure)*(1-.58*dip)*(inside ? .71:1),
      cutoff*(inside ? .46:1))
    target(tires.gain,unit(v/18)*(.097+(rough ? .075:0)+braking*.045)*(inside ? .66:1))
    target(tires.hz,((rough?375:630)+v*25+braking*80)*(inside ? .72:1))
  }

  function drive(ride,p,speed,time,rough,inside,slide,wet=0){
    const id=ride.variant===1||ride.variant===2||ride.variant===3?ride.variant:0
    const dt=time-previous.time, v=Math.abs(speed)
    const profile=profiles[id]
    const open=profile===roadster
    slideTires(slide,v,time,rough,inside&&!open,unit(wet))
    // On high refresh displays several renders may share one physics tick.
    // Keep the latest throttle, shift and scrub envelopes until time advances.
    const repeated=dt===0&&previous.ride===ride&&variant===id
    if(repeated&&(open||previous.inside===inside)){
      mix.continuous=false
      return mix
    }
    const continuous=previous.ride===ride&&variant===id&&dt>0&&dt<.3
    const acceleration=continuous?(v-previous.speed)/dt:0
    const grade=continuous?(p.y-previous.y)/Math.max(.08,Math.hypot(p.x-previous.x,p.z-previous.z)):0
    select(id)
    const {accel,coast,limit}=vehicleProfiles[id]
    const pedalDriven=open||profile===coupe
    // Account for grade when reconstructing pedal demand from motion.
    // With live controls a hill or the speed cap can mask an open pedal.
    const rolling=pedalDriven?unit(v/4):profile===estate?unit(v/2):0
    const force=acceleration+9.81*grade/Math.hypot(1,grade)*rolling
    const inferred=(force+coast*v)/(accel+(coast-.21)*v)
    const fallback=profile===coupe&&!continuous ? v*.012 : speed>=limit?1:inferred
    const pedal=pedalDriven?unit(slide?.throttle??fallback):0
    const next=nextGear(id,speed,continuous||repeated?gear:0)
    if(!continuous&&!repeated){
      liftAt=shiftAt=-Infinity
      crankAt=-Infinity
    }else{
      if(next!==gear){
        shiftAt=time
        upshift=next>gear
      }
      if(load>.42&&v>4&&(pedalDriven?pedal<.2:force< -2))liftAt=time
    }
    gear=next
    const braking=pedalDriven&&slide?.brake!=null?unit(slide.brake):unit((-force-coast*v-2)/14)
    const overrun=Math.exp((liftAt-time)/profile.release)*unit(v/8)
    const shift=Math.exp((shiftAt-time)/profile.shift)
    const dip=upshift?shift:0, blip=upshift?0:shift
    if(profile===coupe){
      load=pedal
      driveCoupe(v,time,inside,rough,braking,overrun,dip,blip)
    }else{
      const delta=(ride.a??0)-previous.heading
      const lateral=continuous?v*Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))/dt:0
      const slip=unit((lateral-profile.grip)/12)
      if(open){
        load=pedal
        const pitch=firingHz(profile,speed,gear,time,load)
        const revs=unit((pitch-44)/346)
        // Throttle opens the upper harmonics. On lift, short uneven
        // exhaust pulses die away as the induction roar subsides.
        const tail=overrun*(1-load)*(.52+.31*Math.sin(time*48)+.17*Math.sin(time*73))
        target(motor.frequency,Math.min(390,pitch+blip*16)/6,profile.response)
        target(filter.frequency,310+revs*910+load*(610+1430*revs)+tail*780+blip*630,.055)
        target(throttle.gain,(.054+.022*revs+load*.066+blip*.034+tail*.047)*(1-.7*dip),.027)
        target(intake.hz,360+pitch*1.8+load*660+blip*320,.045)
        target(intake.gain,(.009+load*(.049+.092*revs)+blip*.082+tail*.08)*(1-.8*dip),.036)
      }else{
        load=unit((force+.21*v)/accel+grade*(profile===estate ? .25 : 1.8))
        const pitch=firingHz(profile,speed,gear,time,load)+blip*8
        target(motor.frequency,pitch/2,profile.response)
        target(filter.frequency,(profile.cutoff+v*12+load*profile.brightness)*(inside ? .78:1),.1)
        const pulse=overrun*(.55+.45*Math.sin(time*profile.flutter))
        target(throttle.gain,(profile.idle+load*.051+v*.001+blip*.017+pulse*.02)*(1-.52*dip),.045)
        target(intake.hz,profile.intake+v*10+load*455+overrun*198,.08)
        target(intake.gain,(.012+.112*load+.09*pulse)*(1-.62*dip),.06)
      }
      target(tires.gain,unit(v/15)*(profile.tireLevel+(rough ? .082:0)+braking*.11))
      target(tires.hz,(rough?341:profile.tireHz)+v*22)
      scrub??=noise(body,1300,'bandpass',4)
      target(scrub.hz,profile.scrubHz+slip*380+v*11)
      target(scrub.gain,unit(v/9)*unit(slip+.76*braking)*(rough ? .11:.29),.055)
    }
    if(profile!==coupe)boarding=startPending=false
    previous.ride=ride
    previous.inside=inside
    previous.x=p.x
    previous.y=p.y
    previous.z=p.z
    previous.heading=ride.a??0
    previous.speed=v
    previous.time=time
    const sealed=profile!==coupe&&inside&&!open
    target(body.gain,profile.boost+(sealed?1.8:0))
    mix.exterior=profile===coupe&&!inside ? .63:profile.outside*(sealed ? .76:1)
    mix.cabin=profile.cabin*(sealed ? .77:1)
    mix.continuous=continuous
    return mix
  }

  return {drive,engine,enter,closeDoor,silence,waves}
}
