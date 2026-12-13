import {Euler,MathUtils,Vector3} from 'three'
import {blocksTram,cableStops,onRails,platformSide} from './cable-line.js'
import {ground,wall} from './world.js'
import {clearance} from './traffic.js'
import {cableLocal} from './cable-local.js'
import {takeGrip} from './cable-grip.js'

const {clamp,smoothstep,lerp}=MathUtils
const axle=1.9

// Sample the wheelsets twice, projecting their spacing onto the grade.
export function alignCoach(object,tram){
  const {x,z}=tram.p
  let pitch=0,front,back
  for(let i=0;i<2;i++){
    const radius=axle*Math.cos(pitch)
    front=ground(x,z-radius)
    back=ground(x,z+radius)
    pitch=Math.atan2(front-back,2*radius)
  }
  object.position.set(x,(front+back)*.5+.014,z)
  object.rotation.x=pitch
}

export function boardingStop(p){
  if(p.x< -9.9||p.x>1.6)return
  return cableStops.find(s=>Math.abs(s.z-p.z)<=4.6)
}

function streetPoint(tram,side,distance=1.72){
  const x=tram.p.x+side*distance,z=tram.p.z-2.52*side
  return new Vector3(x,ground(x,z)+.02,z)
}

function platform(object,side,p,eye=false){
  return p.set(side*(eye?.53:.59),eye?2.30:.66,-(eye?2.65:2.52)*side).applyQuaternion(object.quaternion).add(object.position)
}

// The player stays in world coordinates while the vehicle moves. This
// keeps positioning, saves, the minimap and the positional mixer in sync.
export function cableRide(tram,model,player,cars,crowd,camera,tracking,onBoard,blocked,shifts=false){
  const object=model.object, head=player.getObjectByName('head')
  const coat=player.getObjectByName('chest').children.find(c=>c.isMesh)
  const hand=new Vector3()
  const foot=new Vector3(), focus=new Vector3(),look=new Euler(0,0,0,'YXZ')
  let waiting,leaving=false,crossing,side=1,inside=true,warning='',expires=0
  const local=shifts?cableLocal(tram,object,clear):null
  function reset(saved){
    local?.reset()
    tram.grip=null
    waiting=crossing=null
    leaving=saved?.destination||false
    head.visible=coat.visible=true
    player.userData.rail=null
    warning=''
    inside=saved?.exterior!==true
    side=saved?.side===-1?-1:1
    alignCoach(object,tram)
    if(tram.riding)platform(object,side,player.position)
  }
  function hint(reason,time){
    warning=reason
    expires=time+2
  }
  function clear(p){
    return !wall(p.x,p.z,.4)&&!blocksTram(tram,p)&&!blocked?.(p)&&
      !cars.some(c=>Math.abs(c.p.z-p.z)<4&&clearance(p,c)<1.38)&&
      !crowd.some(n=>Math.hypot(n.p.x-p.x,n.p.z-p.z)<.75)
  }
  // Preview the very same path used on T, including passing obstructions.
  function boardingBlock(edge){
    const end=player.position
    if(!clear(edge)||!clear(end))return 'Platform obstructed'
    const dist=edge.distanceTo(end),probe=new Vector3()
    for(let d=.2;d<dist;d+=.3){
      if(!clear(probe.lerpVectors(end,edge,d/dist)))return 'Move closer to the steps'
    }
  }
  function start(enter,time){
    if(enter)side=platformSide(player.position)
    const edge=streetPoint(tram,side)
    const end=enter?player.position.clone():streetPoint(tram,side,2.26)
    if(enter){
      const reason=boardingBlock(edge)
      if(reason)return hint(reason,time)
    }else{
      if(!clear(edge))return hint('Platform obstructed',time)
      if(!clear(end))end.copy(edge)
    }
    const dist=edge.distanceTo(end)
    // Both an immediate boarding and a queued arrival leave the street
    // camera before the first exterior frame on the running board.
    if(enter)onBoard?.()
    else tram.grip=null
    tram.riding=true
    leaving=false
    inside=true
    waiting=null
    warning=''
    const approach=dist/2.9
    crossing={enter,edge,end,elapsed:0,approach,duration:approach+.82}
    tram.dwell=Math.max(tram.dwell,crossing.duration+.45)
    tracking.reset()
  }
  function interact(time){
    if(crossing)return
    if(tram.riding){
      if(leaving)leaving=false
      else if(tram.stopped)start(false,time)
      else leaving=true
      return
    }
    if(waiting){waiting=null;return}
    const stop=boardingStop(player.position)
    if(!stop)return
    if(onRails(player.position)){
      hint('Step beside the tracks',time)
      return
    }
    if(tram.stopped&&tram.current===stop.name)start(true,time)
    else waiting=stop
  }

  function tick(dt,time,unavailable){
    alignCoach(object,tram)
    model.update(tram.velocity,time,tram.stopped)
    local?.tick(time,player.position)
    if(waiting){
      if(unavailable||boardingStop(player.position)!==waiting)waiting=null
      else if(onRails(player.position)){
        waiting=null
        hint('Step beside the tracks',time)
      }
      else if(tram.stopped&&tram.current===waiting.name){
        waiting=null
        start(true,time)
      }
    }
    if(!tram.riding)return
    if(leaving&&tram.stopped&&!crossing&&(leaving===true||tram.current===leaving)){
      leaving=false
      start(false,time)
    }
    platform(object,side,foot)
    let speed=0
    if(crossing){
      const move=crossing
      move.elapsed=Math.min(move.elapsed+dt,move.duration)
      const local=move.enter?move.elapsed:move.duration-move.elapsed
      if(local<move.approach){
        const f=local/move.approach
        foot.lerpVectors(move.end,move.edge,f)
        foot.y=ground(foot.x,foot.z)+.02
        const from=move.enter?move.end:move.edge, to=move.enter?move.edge:move.end
        player.rotation.set(0,Math.atan2(from.x-to.x,from.z-to.z),0)
        speed=2.9
      }else{
        const t=clamp((local-move.approach)/.82,0,1)
        const y=lerp(move.edge.y,foot.y,.46*smoothstep(t,0,.45)+.54*smoothstep(t,.46,1))
        foot.lerp(move.edge,1-smoothstep(t,0,1))
        foot.y=y+.045*Math.abs(Math.sin(t*2*Math.PI))
        player.rotation.set(0,side*(move.enter?1:-1)*Math.PI/2,0)
        speed=1.6
      }
      if(move.elapsed>=move.duration){
        crossing=null
        if(!move.enter){
          tram.riding=false
          player.position.copy(move.end)
          head.visible=coat.visible=true
          player.userData.rail=null
          tracking.reset()
          player.userData.animate(time,0)
          return
        }
      }
    }
    if(!crossing)player.rotation.set(object.rotation.x,side===1?0:Math.PI,0)
    // Keep the street foot solver from pulling the passenger down to the rails.
    player.userData.rail=crossing?null:hand.set(.859*side,2.085,-2.943*side)
      .applyQuaternion(object.quaternion).add(object.position)
    const floor=player.userData.ground
    player.userData.ground=null
    player.position.copy(foot)
    player.userData.animate(time,speed)
    player.userData.ground=floor
  }

  const viewSide=()=>tram.grip?-tram.direction:side
  function follow(yaw,pitch,reduced,time){
    const first=inside&&!crossing
    head.visible=coat.visible=!first||viewSide()!==side
    if(first){
      platform(object,viewSide(),camera.position,true)
      const move=reduced?0:Math.abs(tram.velocity)/4.4
      camera.position.y+=move*.008*Math.sin(time*7)
      camera.quaternion.copy(object.quaternion)
      look.set(-clamp(pitch-.08,-.44,.42),-yaw,0)
      camera.rotateY(look.y)
      camera.rotateX(look.x)
    }else{
      // Keep the full boarding step in view, including the running board.
      focus.copy(object.position)
      focus.y+=1.25
      const azimuth=crossing?(side===1?-1.14:2.0):yaw
      const angle=crossing?.15:clamp(pitch+.1,.04,.86)
      const distance=crossing?7.1:10
      camera.position.set(-Math.sin(azimuth)*Math.cos(angle),Math.sin(angle),Math.cos(azimuth)*Math.cos(angle))
        .multiplyScalar(distance).add(focus)
      camera.position.y=Math.max(camera.position.y,ground(camera.position.x,camera.position.z)+1.1)
      camera.lookAt(focus)
    }
    const fov=first?76:53
    if(camera.fov!==fov){
      camera.fov=fov
      camera.updateProjectionMatrix()
    }
  }
  function status(time,eligible){
    const p=player.position
    const stop=eligible&&!tram.riding&&boardingStop(p)
    let obstruction
    if(stop){
      if(onRails(p))obstruction='Step beside the tracks'
      else if(tram.stopped&&tram.current===stop.name)obstruction=boardingBlock(streetPoint(tram,platformSide(p)))
    }
    return {tram,time,shifts,waiting,leaving,stop,obstruction,crossing,warning:time<expires?warning:'',inside}
  }
  return {tick,follow,interact,status,reset,
    request(stop){
      if(tram.riding&&(!crossing||crossing.enter)&&cableStops.some(s=>s.name===stop))leaving=stop
    },
    toggleGrip(){
      if(!shifts||!tram.riding||crossing)return false
      tram.grip=tram.grip?null:takeGrip(tram)
      return true
    },
    get viewSide(){return viewSide()},
    get destination(){return leaving===true?tram.next:leaving||undefined},
    get crossing(){return crossing},
    get side(){return side},
    get inside(){return inside},
    switchCamera(){if(tram.riding&&!crossing)inside=!inside}}
}
