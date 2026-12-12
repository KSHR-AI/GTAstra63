import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { eyeCamera } from '../src/eye-camera.js'
import { createOnFoot, pace } from '../src/on-foot.js'

const dt=1/60
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} expected ${b}`)
function street(){
  const camera=new PerspectiveCamera(50,16/9,.06,2000), player=new Group()
  player.position.set(4,.02,-7)
  const view=eyeCamera(camera,player)
  let time=0
  function tick(options){
    view.follow({dt,time:time+=dt,yaw:0,pitch:.19,speed:0,...options})
  }
  return {camera,player,view,tick}
}

test('the eye tracks absolute look immediately, level and ahead of the collar at both pitch limits',()=>{
  const {camera,player,tick}=street()
  for(const [yaw,pitch] of [[0,.19],[3.12,1.38],[-3.4,-1.25],[Math.PI/2,0]]){
    tick({yaw,pitch})
    const s=Math.sin(yaw), c=Math.cos(yaw)
    const dir=camera.getWorldDirection(new Vector3())
    close(dir.x,s*Math.cos(pitch))
    close(dir.y,-Math.sin(pitch))
    close(dir.z,-c*Math.cos(pitch))
    close(camera.rotation.z,0)
    const offset=camera.position.clone().sub(player.position)
    close(offset.x*s-offset.z*c,pitch>1.36?.265:.13)
    // The entire near plane must stay inside the player's collision radius.
    camera.updateMatrixWorld()
    for(const x of [-1,1])for(const y of [-1,1]){
      const corner=new Vector3(x,y,-1).unproject(camera).sub(player.position)
      assert.ok(Math.hypot(corner.x,corner.z)<.4)
    }
    assert.ok(Math.abs(camera.position.y-1.62)<.003)
    assert.equal(camera.near,.06)
  }
})

test('a sprint on a steep grade follows the street while curb steps settle without overshoot',()=>{
  for(const sign of [-1,1]){
    const {player,camera,tick,view}=street()
    const p=player.position
    tick({reduced:true})
    for(let i=0;i<60;i++){
      p.z-=pace.sprint*dt
      p.y+=sign*.28*pace.sprint*dt
      tick({speed:pace.sprint,reduced:true})
      close(camera.position.y-p.y,1.6)
    }
    p.y+=sign*.15
    let remaining=.15
    for(let i=0;i<25;i++){
      tick({reduced:true})
      const error=sign*(p.y+1.6-camera.position.y)
      assert.ok(error>=0 && error<remaining)
      if(!i)assert.ok(error>.09)
      remaining=error
    }
    assert.ok(remaining<.001)
    p.y=32
    view.reset()
    tick({reduced:true})
    close(camera.position.y,33.6)
  }
})

test('only real foot contacts drive sway and compression, and reduced motion cancels both',()=>{
  const {player,camera,tick}=street()
  const run={speed:pace.run}
  for(const side of [-1,1]){
    player.userData.footfall={side}
    tick(run)
    player.userData.footfall=null
    let sway=0,dip=0
    for(let i=0;i<40;i++){
      tick(run)
      sway=Math.max(sway,side*(camera.position.x-player.position.x))
      dip=Math.max(dip,1.62-camera.position.y)
    }
    assert.ok(sway>.004 && sway<.01)
    assert.ok(dip>.006 && dip<.015)
    close(camera.position.y,1.62)
    close(camera.position.x,player.position.x)
  }
  player.userData.footfall={side:1}
  tick(run)
  tick({...run,reduced:true})
  close(camera.position.x,player.position.x)
  close(camera.position.y,1.62)
})

test('a standing jump carries the eye through the full arc with a short, optional landing dip',()=>{
  for(const reduced of [false,true]){
    const {player,camera,tick}=street()
    const walker=createOnFoot(player,()=>0,()=>false)
    tick({reduced})
    walker.jump()
    let peak=0,dip=0,deepest=0
    for(let i=0;i<72;i++){
      walker.step(dt,{f:0,r:0,yaw:0})
      tick({reduced})
      const flight=player.userData.flight
      if(walker.airborne){
        close(camera.position.y,1.62+flight.height)
        peak=Math.max(peak,flight.height)
      }else if(flight?.phase==='land'){
        if(1.62-camera.position.y>dip){
          dip=1.62-camera.position.y
          deepest=flight.elapsed
        }
        if(flight.progress>.9)assert.ok(Math.abs(camera.position.y-1.62)<.001)
      }
    }
    assert.ok(peak>.94)
    if(reduced)close(dip,0)
    else{
      assert.ok(dip>.045 && dip<.08)
      assert.ok(deepest>.04 && deepest<.11)
    }
    assert.ok(Math.abs(camera.position.y-1.62)<.003)
  }
})

test('speed widens the lens gradually and narrow screens retain extra framing in reduced motion',()=>{
  const {camera,tick}=street()
  tick()
  close(camera.fov,68)
  const idle=camera.projectionMatrix.elements[5]
  tick({speed:pace.sprint})
  assert.ok(camera.fov>68 && camera.fov<69)
  for(let i=0;i<90;i++)tick({speed:pace.sprint})
  assert.ok(camera.fov>71 && camera.fov<=72)
  assert.ok(camera.projectionMatrix.elements[5]<idle)
  tick({reduced:true,speed:pace.sprint})
  close(camera.fov,68)
  camera.aspect=.6
  tick({reduced:true})
  assert.ok(camera.fov>70 && camera.fov<76)
})
