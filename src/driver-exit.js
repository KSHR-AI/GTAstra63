import {beginTransfer,passage,stepTransfer} from './driving.js'
import {clearance} from './traffic.js'
import {blocksTram} from './cable-line.js'
import {ground,wall} from './world.js'

// Leave room for the departing driver when there is only one usable door.
// Wait beside a fender, outside the swept area of the door and the final step.
function waitingPoint(car,player,route,cars,tram){
  const local=car.obj.worldToLocal(player.position.clone())
  const front=local.z<0
  for(const z of front?[-1.77,2.04]:[2.04,-1.77]){
    const p=car.obj.localToWorld(local.set(route.side*1.57,0,z))
    p.y=ground(p.x,p.z)+.02
    if(!wall(p.x,p.z,.34) && !blocksTram(tram,p,.34) &&
       !cars.some(c=>c!==car&&clearance(p,c)<1.24))return p
  }
  return null
}

// The compact seated rig is pooled across cars. Continue with the same
// outfit on a full walking rig, at the same seat, before returning the old
// rig to the pool. Keep both actions in the shared simulation clock.
export function occupiedEntry(car,player,route,cars,tram,addDriver,time){
  const opposite=route.outside.clone().negate().addScaledVector(car.p,2)
  const departure=passage(car,opposite,cars,clearance,tram)
  const shared=departure.side===route.side
  const wait=shared?waitingPoint(car,player,route,cars,tram):null
  if(shared&&!wait)return null
  const driver=addDriver()
  driver.seated=true
  driver.obj.userData.ground=ground
  driver.obj.userData.setRange(0)
  const exit=beginTransfer(car,driver.obj,departure,false)
  stepTransfer(exit,driver.obj,0,time)
  const staging=wait&&beginTransfer(car,player,{...route,atDoor:wait},true)
  // The driver needs a clear path across the console before the player sits.
  // At a shared door the player waits until the driver is clear of the sill.
  const delay=shared?Math.max(staging.walk,exit.duration):.36
  const entry=beginTransfer(car,player,route,true,wait??player.position)
  return {car,side:route.side,enter:true,atDoor:route.atDoor,elapsed:0,duration:delay+entry.duration,
    driver,exit,staging,delay,entry}
}

export function stepOccupiedEntry(action,player,dt,time,sound){
  const {driver,exit,staging,delay,car,entry}=action
  const waiting=Math.min(dt,Math.max(0,delay-action.elapsed))
  action.elapsed+=dt
  if(waiting){
    if(staging && staging.elapsed<staging.walk){
      stepTransfer(staging,player,Math.min(waiting,staging.walk-staging.elapsed),time)
    }else player.userData.animate(time,0)
  }
  if(driver.seated && stepTransfer(exit,driver.obj,dt,time)){
    driver.seated=false
    driver.departedAt=time
    driver.facing=driver.obj.rotation.y
    const side=driver.alongX?'z':'x'
    driver.exitSide=Math.sign(driver.p[side]-car.p[side])
    driver.panic=5
    sound('close')
  }
  if(waiting===dt)return false
  if(!entry.elapsed){
    entry.approach.copy(player.quaternion)
    sound('enter')
  }
  return stepTransfer(entry,player,dt-waiting,time)
}
