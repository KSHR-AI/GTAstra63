import { Euler, MathUtils, Quaternion } from 'three'
import { rearView } from './rear-view.js'
import { createCockpit } from './cockpit.js'
import { createWindscreen } from './windscreen.js'
import { doorCamera } from './door-camera.js'

export function driverCamera(camera,player,chase,weather) {
  const head=player.getObjectByName('head')
  const door=doorCamera(camera,player)
  const turn=new Euler(0,0,0,'YXZ'), offset=new Quaternion()
  let cockpit, current, mirror, screen
  const panes=[]
  function releaseCabin() {
    if(!current)return
    screen?.object.removeFromParent()
    screen=null
    cockpit.object.removeFromParent()
    current.windowGlass.visible=true
    head.visible=true
    current=null
    chase.reset()
  }
  function detach(){
    door.reset()
    releaseCabin()
  }
  function prepare(ride,steering,speed,time,spectrum){
    const parts=ride.obj.userData
    if(current!==parts) {
      releaseCabin()
      current=parts
      cockpit??=createCockpit()
      mirror??=rearView(cockpit.object.getObjectByName('Driver mirror'))
      mirror.reset()
      parts.cabin.add(cockpit.object)
      // The driver's own glass has reflections designed for exterior views.
      parts.windowGlass.visible=false
    }
    if(weather?.rain.value>.001){
      if(!screen){
        screen=panes[ride.variant]??=createWindscreen(parts,weather)
        cockpit.object.add(screen.object)
      }
      screen.update()
    }else if(screen){
      screen.object.removeFromParent()
      screen=null
    }
    // The grade gauge reads the axle plane, without the cabin's spring motion.
    cockpit.update(speed,steering,ride.variant,time,ride.obj.rotation.x,spectrum)
    return parts
  }
  function follow({ride,transfer,yaw,pitch,steering,speed,time,inside,spectrum,...other}) {
    if(transfer?.immersive){
      // Keep the exterior glass until the door has swung open, then
      // expose the same cabin the driver will see from the seat.
      const action=transfer.entry??transfer
      if(action.contact.progress>.26)prepare(action.car,steering,speed,time,spectrum)
      else releaseCabin()
      head.visible=true
      return door.follow(transfer)
    }
    door.reset()
    if(!inside||!ride||transfer) {
      releaseCabin()
      return chase.follow({ride,transfer,yaw,pitch,speed,player,...other})
    }
    const parts=prepare(ride,steering,speed,time,spectrum)
    head.visible=false
    parts.cabin.localToWorld(camera.position.set(-.4,1.16,.15))
    const relative=Math.atan2(Math.sin(yaw-ride.a),Math.cos(yaw-ride.a))
    turn.set(-MathUtils.clamp(pitch-.03,-.36,.56),-MathUtils.clamp(relative,-1.24,1.24),0)
    parts.cabin.getWorldQuaternion(camera.quaternion).multiply(offset.setFromEuler(turn))
    if(camera.fov!==73) {
      camera.fov=73
      camera.updateProjectionMatrix()
    }
  }
  function reflect(renderer,scene,ride) {
    if(current&&ride)mirror.render(renderer,scene,ride.obj)
  }
  function portrait(active){
    if(!current)return
    current.windowGlass.visible=active
    head.visible=active
    cockpit.object.visible=!active
  }
  return {follow,detach,reflect,portrait}
}
