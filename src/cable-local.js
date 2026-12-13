import {MathUtils,Vector3} from 'three'
import {person} from './person.js'
import {ground} from './world.js'
import {cableStops} from './cable-line.js'
import {mark} from './cable-grip.js'

const {smoothstep,lerp}=MathUtils

// Leave both player boarding paths alone. The open rear step on the
// right is opposite the rear handhold, behind the front handhold.
export function cableLocal(tram,coach,clear){
  const waiting=new Vector3(),foot=new Vector3(),hand=new Vector3()
  let rider,stop,boarding
  function reset(){
    rider?.removeFromParent()
    stop=boarding=null
  }
  function tick(time,player){
    const g=tram.grip
    if(!stop&&g&&!tram.stopped&&g.distance<45&&!g.red){
      const target=cableStops.find(s=>s.name===tram.next)
      const z=target.z+2.52-tram.direction*mark
      waiting.set(tram.p.x+2.05,ground(tram.p.x+2.05,z)+.02,z)
      if(!clear(waiting))return
      stop=target.name
      rider??=person(2)
      coach.parent.add(rider)
    }
    if(!stop)return
    if(!tram.riding&&(!boarding||player.distanceToSquared(tram.p)>46*46))return reset()
    if(!boarding){
      if(!clear(waiting)||Math.abs(tram.p.z-waiting.z)>55)return reset()
      rider.position.copy(waiting)
      rider.rotation.set(0,Math.PI/2+(g?.called ? .15 : .7)*tram.direction,0)
      rider.userData.rail=null
      rider.userData.animate(time,0)
      if(!g?.result?.success||tram.current!==stop)return
      boarding={time}
    }
    const age=time-boarding.time
    const step=smoothstep(age,.58,1.52)
    foot.set(.59,.66,2.52).applyQuaternion(coach.quaternion).add(coach.position)
    const p=rider.position
    p.lerpVectors(waiting,foot,.36*smoothstep(age,.08,.68)+.64*step)
    p.y=lerp(waiting.y,foot.y,.46*smoothstep(age,.58,1)+.54*smoothstep(age,1,1.52))
    rider.rotation.set(coach.rotation.x*step,Math.PI/2*(1-smoothstep(age,1.14,1.72)),0)
    rider.userData.rail=age<1.45?null:hand.set(.915,2.04,1.99)
      .applyQuaternion(coach.quaternion).add(coach.position)
    rider.userData.animate(time,age<1.52?1.35:0)
    if(g?.result&&age>=1.52)g.result.boarded=true
  }
  return {tick,reset}
}
