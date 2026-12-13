import {Vector3, Ray, MathUtils} from 'three'
import {pulseArt} from './pulse-art.js'

// A round lives only as long as the projector is equipped. All timings use
// the city's fixed simulation clock. No callbacks into traffic or bystanders.
export function createPulse({scene,player,camera,ground,wall,sound,onIncident,draw=pulseArt}){
  const p=player.position, ray=new Ray(), probe=new Vector3()
  const base=new Vector3(), side=new Vector3(), forward=new Vector3()
  const target=new Vector3(), end=new Vector3(), delta=new Vector3()
  const state={target,end,active:false}
  let art,queued=false,lastBurst=-Infinity,round=0
  function stop(){
    state.active=false
    queued=false
    art?.hide()
  }
  function toggle(){
    if(state.active)return stop()
    art??=draw(scene,player,camera)
    Object.assign(state,{active:true,score:0,chain:0,cells:3,cool:0,wait:0,age:0,
      live:false,locked:false,hit:false,shock:false,effect:0,blocked:false,gain:0})
    round=0
  }
  function press(){
    if(state.active&&!state.cool&&!state.wait)queued=true
  }
  // Keep a world-space anchor for the entire pass. Turning doesn't move
  // the rival. Check both the projection path and the street grade.
  function clear(a,b){
    const steps=Math.ceil(a.distanceTo(b)/.24)
    for(let i=1;i<=steps;i++){
      probe.lerpVectors(a,b,i/steps)
      if(wall(probe.x,probe.z)||probe.y<ground(probe.x,probe.z)+.04)return false
    }
    return true
  }
  function spawn(yaw){
    forward.set(Math.sin(yaw),0,-Math.cos(yaw))
    side.set(-forward.z,0,forward.x)
    const eye=delta.copy(p)
    eye.y+=1.42
    for(const distance of [8.5,6,4]){
      base.copy(eye).addScaledVector(forward,distance)
      const shift=side.dot(probe.subVectors(camera.position,p))
      base.addScaledVector(side,MathUtils.clamp(shift,0,.78))
      const floor=ground(base.x,base.z)
      base.y=MathUtils.clamp(ray.at(camera.position.distanceTo(base),probe).y,floor+1.32,floor+3.3)
      if(clear(eye,base)){
        state.live=true
        state.age=0
        state.duration=Math.max(156,288-state.chain*20)
        round++
        return true
      }
    }
    return false
  }
  function move(reduced){
    const t=state.age/60
    const wave=Math.sin(t*(1.55+state.chain*.13)+(round>1?1.1:0))*(round%2?1:-1)
    const span=round===1?.72:1.8
    target.copy(base).addScaledVector(side,wave*span*(reduced?.7:1))
    target.addScaledVector(forward,-1.5*state.age/state.duration)
    target.y+=.26*Math.sin(t*3)*(reduced?.45:1)
    target.y=Math.max(ground(target.x,target.z)+1.1,target.y)
    if(wall(target.x,target.z))target.copy(base)
    delta.subVectors(target,p)
    if(delta.lengthSq()>18**2||delta.lengthSq()<2**2)return false
    const inFront=delta.dot(ray.direction)>0
    const eye=delta.copy(p)
    eye.y+=1.42
    state.locked=inFront&&ray.distanceSqToPoint(target)<.94**2&&clear(eye,target)&&clear(ray.origin,target)
    probe.copy(target).applyMatrix4(camera.matrixWorldInverse)
    state.turn=!inFront||Math.abs(probe.x)>Math.abs(probe.y)
      ? probe.x<0?'←':'→'
      : probe.y<0?'↓':'↑'
    return true
  }
  function release(tick){
    state.cells--
    state.cool=state.cells?24:78
    state.hit=state.locked
    state.shock=false
    state.effect=1
    sound('pulse')
    if(state.hit){
      end.copy(target)
      state.chain=Math.min(6,state.chain+1)
      state.gain=100*state.chain
      state.score+=state.gain
      state.live=false
      state.wait=34
      sound('pulseBloom')
    }else{
      // A miss dissolves in the air. Only the rival can receive a pulse.
      for(let d=camera.position.distanceTo(p)+.4;d<16;d+=.24){
        ray.at(d,end)
        if(wall(end.x,end.z)||end.y<ground(end.x,end.z)+.12)break
      }
    }
    // Continuous play is one demonstration. Re-equipping cannot reset
    // the quiet interval, even when the city declines the event.
    const onset=tick-lastBurst>=180
    lastBurst=tick
    if(onset)onIncident?.({kind:'pulse-burst',x:p.x,z:p.z,tick,intensity:.45})
  }
  function step(time,yaw,reduced){
    if(!state.active)return
    ray.origin.copy(camera.position)
    camera.getWorldDirection(ray.direction)
    state.effect=Math.max(0,state.effect-1/24)
    state.locked=false
    if(state.cool)state.cool--
    if(!state.cool&&state.shock)state.shock=false
    if(!state.cool&&!state.cells){
      state.cells=3
      sound('pulseReady')
    }
    if(state.wait)state.wait--
    if(!state.live&&!state.wait){
      state.blocked=!spawn(yaw)
      if(state.blocked)state.wait=15
    }
    if(state.live){
      if(!move(reduced)){
        state.live=false
        state.wait=12
      }else if(queued&&state.locked)release(Math.round(time*60))
      else if(++state.age>=state.duration){
        // The rival steals the chain and briefly drains the projector.
        end.copy(target)
        state.live=state.hit=false
        state.shock=true
        state.chain=state.cells=0
        state.cool=state.wait=84
        state.effect=1
        sound('pulseDrain')
      }else if(queued)release(Math.round(time*60))
    }
    queued=false
    art.pose(state,time,reduced)
  }
  return {state,toggle,stop,press,step,
    interrupt(){queued=false},
    // A continuous demonstration has one city onset but many releases.
    // Keep only the release clock, never the lantern, score or pending input.
    snapshot(){return Number.isFinite(lastBurst)?{v:1,release:lastBurst}:null},
    restore(data,onset){stop();lastBurst=data?.release??onset??-Infinity},
    paint(time,reduced){if(state.active)art.paint(state,time,reduced)}
  }
}
