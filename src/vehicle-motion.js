// Longitudinal speed is signed in metres per second, heading in radians.
// Sharing these equations keeps the input replays on the same drivetrain.
const roadster={accel:14,braking:30,limit:42,turn:1.16,response:12.5,coast:.86}
export const vehicleProfiles=[
  {accel:12,braking:26,limit:39,turn:1,response:9,coast:1.3},
  {accel:9.5,braking:22,limit:34,turn:1.05,response:9,coast:1.3},
  {accel:8.2,braking:20,limit:31,turn:.87,response:6.8,coast:.59},
  roadster
]
const unit=v=>Math.min(1,Math.max(0,v))
const signed=v=>Math.max(-1,Math.min(1,v))
const brakePressure=(speed,f,brake)=>brake?1:speed*f<0?unit(Math.abs(f)):0

function turnRate(steering,profile,speed){
  const yaw=steering*profile.turn*signed(speed/5)*(2.1-Math.abs(speed)*.024)
  if(profile!==roadster)return yaw
  // A progressive rack leaves room for small corrections at speed.
  return yaw*(.86+.14*steering*steering)*(1-.32*(speed/profile.limit)**2)
}

function roadsterMotion(ride,speed,steering,f,r,brake,dt){
  const {accel,braking,limit,response,coast}=roadster
  const v=Math.abs(speed),pedal=unit(Math.abs(f))
  const grade=9.81*Math.sin(ride.obj.rotation.x)*unit(v/4)
  const pressure=brakePressure(speed,f,brake)
  const rate=response+(r?0:8*v/limit)
  steering+=(signed(r)-steering)*(1-Math.exp(-dt*rate))
  if(pressure){
    // Brake to a stop before engaging the opposite gear on the next tick.
    const rolling=Math.max(0,v-dt*(braking*pressure+Math.sign(speed)*grade))
    speed=rolling?Math.sign(speed)*rolling:0
  }else{
    // Lateral acceleration is speed times yaw rate. Reserve some tire
    // grip for cornering and feed power back in as the wheel unwinds.
    const load=unit(Math.abs(speed*turnRate(steering,roadster,speed))/35)
    const drive=signed(f)*accel*(1-.16*load*load)
    speed+=dt*(drive-grade)
  }
  const resistance=coast+(.21-coast)*(pressure||pedal)
  speed=Math.max(-12,Math.min(limit,speed*Math.exp(-dt*resistance)))
  return {speed,steering,heading:ride.a+dt*turnRate(steering,roadster,speed)}
}

export function vehicleMotion(ride,speed,steering,f,r,brake,dt){
  const profile=vehicleProfiles[ride.variant]
  if(profile===roadster)return roadsterMotion(ride,speed,steering,f,r,brake,dt)
  const {accel,braking,limit,response,coast}=profile
  const wagon=ride.variant===2
  const opposing=speed*f<0
  speed+=dt*f*(opposing?braking:accel)
  if(wagon&&!brake&&!opposing){
    // Project gravity along the road. Ease it out near rest so the
    // automatic holds the wagon on a slope when the pedals are released.
    const rolling=Math.min(1,Math.abs(speed)/2)
    speed-=dt*9.81*Math.sin(ride.obj.rotation.x)*rolling
  }
  const resistance=brake?5:f?.21:coast
  speed=Math.max(-12,Math.min(limit,speed*Math.exp(-dt*resistance)))
  steering+=(r-steering)*(1-Math.exp(-dt*response))
  const yawRate=turnRate(steering,profile,speed)
  return {speed,steering,heading:ride.a+dt*yawRate}
}

// One state for the player, shared by the chassis, rear wheel patches and
// audio. A positive slip angle puts the nose to the right of travel.
export function createTraction(){
  const state={reset,step}
  function reset(){
    state.lock=state.slip=state.yawRate=state.gripLoss=0
    state.throttle=state.brake=0
  }
  function step(ride,speed,steering,throttle,turn,brake,handbrake,wet,dt){
    const motion=vehicleMotion(ride,speed,steering,throttle,turn,brake,dt)
    const profile=vehicleProfiles[ride.variant]
    // Engine and tire audio sample the latest pedals between physics ticks.
    state.brake=brakePressure(speed,throttle,brake)
    state.throttle=state.brake?0:unit(Math.abs(throttle))
    if(!handbrake && !state.lock && !state.slip){
      state.yawRate=turnRate(motion.steering,profile,motion.speed)
      motion.course=motion.heading
      return motion
    }

    // The lever acts on the rear axle. Keep rolling in the original
    // direction, even with reverse held, until the car comes to rest.
    const release=profile===roadster?7:5
    state.lock=unit(state.lock+dt*(handbrake?9:-release))
    if(handbrake && !(profile===roadster && brake)){
      const grade=9.81*Math.sin(ride.obj.rotation.x)*Math.sign(speed)
      const braking=8.7-2.55*wet-2.35*Math.max(0,Math.sign(speed)*throttle)
      let rolling=Math.max(0,Math.abs(speed)-dt*Math.max(2.5,braking+grade))
      if(brake)rolling*=Math.exp(-5*dt)
      motion.speed=Math.sign(speed)*rolling
    }
    const v=Math.abs(motion.speed)
    const moving=unit((v-1)/6)
    const loose=state.lock*moving
    // Steering rotates the chassis before the contact force can bring
    // velocity round to match. The longer estate carries more yaw inertia.
    const rate=turnRate(motion.steering,profile,motion.speed)
    const target=rate*(1+loose*.48)
    const spin=target+(state.yawRate-target)*Math.exp(-(profile.response+3)*dt)
    state.yawRate=rate+moving*(spin-rate)
    motion.heading=ride.a+dt*state.yawRate
    // At full grip the wheels carry the car round with its nose. With
    // the rear locked, integrate the remaining yaw as a slip angle and
    // bleed it off more slowly on wet pavement. Bound the available swing.
    const recovery=((profile===roadster?8.4:6.8)-2.1*wet)*(1-loose)+loose*(1.52-.49*wet)
    const angle=(state.slip+dt*loose*state.yawRate)*Math.exp(-recovery*dt)
    state.slip=Math.max(-.97*moving,Math.min(.97*moving,angle))
    if(!state.lock && Math.abs(state.slip)<.001)state.slip=0
    const scrub=Math.abs(Math.sin(state.slip))
    motion.speed*=Math.exp(-dt*.52*scrub*scrub)
    motion.course=motion.heading-state.slip
    state.gripLoss=unit((v-2)/9)*unit(.78*state.lock+scrub)
    return motion
  }
  reset()
  return state
}
