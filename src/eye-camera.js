import { MathUtils } from 'three'
import { pace } from './on-foot.js'

const { clamp, damp, smoothstep } = MathUtils

export function eyeCamera(camera,player){
  let lastY, curb=0, rush=0, step=1, side=0, weight=0

  function reset(){
    lastY=undefined
    curb=rush=0
    step=1
  }

  function follow({dt,time,yaw,pitch,speed,reduced}){
    const {x,y,z}=player.position
    const {flight,footfall,curbLift=0}=player.userData
    const air=flight?.phase==='air'
    // Follow the pelvis through a mapped curb. Retain the height filter
    // on other steps and both ends of the jump in world space.
    if(lastY===undefined || air || curbLift)curb=0
    else{
      const rise=y-lastY, grade=.34*speed*dt
      curb=clamp((curb+rise-clamp(rise,-grade,grade))*Math.exp(-dt*15),-.12,.12)
    }
    lastY=air?undefined:y

    const run=smoothstep(speed,0,pace.sprint)
    rush=reduced?0:damp(rush,run,6,dt)
    let sway=0, lift=0
    if(reduced || flight)step=1
    else{
      lift=.0025*Math.sin(time*2.8)*(1-smoothstep(speed,0,pace.walk))
      // Each planted sole shifts weight once. A blocked stride or a
      // pause between steps leaves no free-running oscillation.
      if(footfall){
        side=footfall.side
        weight=run
        step=0
      }
      if(step<1){
        step=Math.min(1,step+dt/(.38-.22*weight))
        const load=Math.sin(Math.PI*step)**2
        sway=.007*side*load
        lift-=(.006+.007*weight)*load
      }
    }
    if(!reduced && flight?.phase==='land'){
      const t=flight.progress
      lift-=.16*clamp(flight.impact/6,.5,1.25)*Math.sin(Math.PI*t)*(1-t)**2
    }

    // Keep the eyes ahead of the collar even when looking straight down.
    // The player's root already includes 2 cm of ground clearance.
    const s=Math.sin(yaw), c=Math.cos(yaw)
    // Looking at our feet pivots the eyes forward about the base of the
    // neck. Leave clearance for the near plane inside the collision radius.
    const reach=.13+.135*smoothstep(pitch,.55,1.36)
    camera.position.set(x+reach*s+sway*c,y+1.6+curbLift-curb+lift,z-reach*c+sway*s)
    camera.rotation.set(-pitch,-yaw,0,'YXZ')
    const fov=68+9*(1-clamp(camera.aspect/(16/9),.45,1))+4*rush
    if(Math.abs(camera.fov-fov)>.001){
      camera.fov=fov
      camera.updateProjectionMatrix()
    }
  }
  return {follow,reset}
}
