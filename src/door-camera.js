import { Euler, MathUtils, Quaternion, Vector3 } from 'three'

const {clamp,lerp,smoothstep}=MathUtils
const near=(angle,reference)=>reference+Math.atan2(Math.sin(angle-reference),Math.cos(angle-reference))

// The player supplies the actual step, pivot and slide over the console.
// Keep the eyes off the animated skeleton so planted feet, hand IK and
// shoulder twists don't shake the horizon or turn the view over a shoulder.
export function doorCamera(camera,player){
  const start=new Vector3(), street=new Vector3(), eye=new Vector3()
  const from=new Euler(0,0,0,'YXZ'), look=new Euler(0,0,0,'YXZ')
  const cabinRotation=new Quaternion(), offset=new Quaternion()
  let current, lens, waitingYaw, turnTime

  function reset(){current=null}

  function follow(transfer){
    const action=transfer.entry??transfer
    const {car,enter,side,walk}=action
    const {cabin}=car.obj.userData
    // Negative time includes both the walk and any wait for a driver.
    const elapsed=transfer.elapsed
    const approach=(transfer.delay??0)+walk
    const t=(enter ? elapsed-approach : action.duration-elapsed-walk)/(action.duration-walk)
    const position=camera.position
    if(transfer!==current){
      current=transfer
      lens=camera.fov
      start.copy(position)
      from.setFromQuaternion(camera.quaternion)
      waitingYaw=side*1.04
      if(enter){
        const route=transfer.staging??action
        start.sub(route.segments[0]?.a??route.atDoor)
        if(transfer.staging){
          // Watch the departing driver from the fender, even if the only
          // free waiting point lies ahead of the car.
          cabin.worldToLocal(eye.copy(route.atDoor))
          waitingYaw=Math.atan2(eye.x-side*.45,eye.z-.32)
        }
      }
      // Unwrap once. Re-selecting the shortest turn as the target moves
      // can reverse it half way through an approach from the opposite side.
      from.y=near(from.y,-car.a+(enter?waitingYaw:0))
      // When looking away, take the extra time to turn even on a short
      // approach. A glance at the latch can finish during the door swing.
      const arc=Math.hypot(from.y+car.a-waitingYaw,from.x+.74)
      turnTime=enter?Math.max(clamp(approach+.14,.4,.66),.225*arc):.36
    }

    const reach=smoothstep(t,-.23,.115)
    const pivot=smoothstep(t,.14,.39)
    const duck=smoothstep(t,.32,.62)
    const sit=smoothstep(t,.6,.91)
    const align=smoothstep(t,-.19,.12)
    const across=side>0?smoothstep(t,.713,.968):0
    player.getWorldPosition(street)
    cabin.worldToLocal(eye.copy(street))
    eye.x-=side*.111*(1-pivot)
    eye.y+=1.6-.167*reach-.283*duck+.05*sit
    eye.z-=.056+.102*pivot-.128*sit
    if(side>0){
      // Lead the hips slightly as the passenger slides into the driver's seat.
      eye.x+=.8*((action.contact.cross??0)-across)
      eye.y+=.025*Math.sin(Math.PI*across)
    }
    cabin.localToWorld(eye)

    const settle=smoothstep(elapsed,0,.19)
    if(enter)position.lerpVectors(street.add(start),eye,align*settle)
    else{
      street.x+=.13*Math.sin(car.a)
      street.y+=1.6
      street.z-=.13*Math.cos(car.a)
      position.lerpVectors(street,eye,align).lerp(start,1-settle)
    }

    const ready=smoothstep(t,-.44,.02)
    const glance=side*(1.04-.62*smoothstep(t,.123,.288)-.42*smoothstep(t,.428,.74))
    const yaw=enter ? lerp(waitingYaw,glance,ready)+.23*Math.sin(Math.PI*across)
      : side*(.66*(1-smoothstep(t,.12,.39))-.46*duck*(1-smoothstep(t,.68,1)))
    const pitch=.16+(enter ? .68 : .53)*reach-.379*smoothstep(t,.164,.45)
      -(enter ? .301 : .151)*smoothstep(t,.5,.915)
    cabin.getWorldQuaternion(cabinRotation)
    look.setFromQuaternion(cabinRotation.multiply(offset.setFromEuler(look.set(-pitch,yaw,0))))
    const turn=smoothstep(elapsed,0,turnTime)
    const toward=enter?1:smoothstep(t,-.2,.13)
    const heading=lerp(-car.a,near(look.y,-car.a),toward)
    camera.rotation.set(lerp(from.x,lerp(-.155,look.x,toward),turn),
      lerp(from.y,heading,turn),lerp(from.z,look.z*duck,turn),'YXZ')

    const outside=68+9*(1-clamp(camera.aspect/(16/9),.45,1))
    const fov=enter?lerp(lens,73,smoothstep(t,-.12,.78)*settle):lerp(outside,lens,smoothstep(t,-.16,.76))
    if(fov!==camera.fov){
      camera.fov=fov
      camera.updateProjectionMatrix()
    }
  }
  return {follow,reset}
}
