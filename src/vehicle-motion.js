// Longitudinal speed is signed in metres per second, heading in radians.
// Sharing these equations keeps the input replays on the same drivetrain.
export const vehicleProfiles=[
  {accel:12,braking:26,limit:39,turn:1,response:9,coast:1.3},
  {accel:9.5,braking:22,limit:34,turn:1.05,response:9,coast:1.3},
  {accel:8.2,braking:20,limit:31,turn:.87,response:6.8,coast:.59}
]

export function vehicleMotion(ride,speed,steering,f,r,brake,dt){
  const {accel,braking,limit,turn,response,coast}=vehicleProfiles[ride.variant]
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
  const yawRate=steering*turn*Math.max(-1,Math.min(1,speed/5))*(2.1-Math.abs(speed)*.024)
  return {speed,steering,heading:ride.a+dt*yawRate}
}
