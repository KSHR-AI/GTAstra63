import assert from 'node:assert/strict'
import test from 'node:test'
import {Group,PerspectiveCamera,Vector3} from 'three'
import {photoShots} from '../src/photo-shots.js'
import {car} from '../src/car.js'
import {focusSettings} from '../src/portrait-optics.js'
import {portraitCamera} from '../src/portrait-camera.js'
import {blocksTram,createCableLine} from '../src/cable-line.js'
import {ground,wall} from '../src/world.js'

const flat=()=>0, open=()=>false
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} differs from ${b}`)
const cameraFor=(aspect=16/9)=>new PerspectiveCamera(60,aspect,.06,2000)

test('photo presets frame the posed head and the loaded axle on either grade',()=>{
  const player=new Group(),head=new Group()
  head.name='head'
  player.add(head)
  head.position.set(.09,1.53,-.17)
  const camera=cameraFor(), view=portraitCamera(camera)
  const center=shot=>{
    const frame=view.frameShot(shot)
    assert.equal(frame.shot,shot.name)
    const p=shot.point.clone().project(camera)
    close(p.x,0)
    close(p.y,0)
    close(frame.focus,camera.position.distanceTo(shot.point))
    close(focusSettings(camera,frame,true)[0],frame.focus)
    const offset=view.orbit(.12,.02)
    close(offset.focus,-shot.point.clone().applyMatrix4(camera.matrixWorldInverse).z)
  }
  const first=view.start(new Vector3(0,1.48,0),.45,flat,open)
  const portraits=photoShots(player)
  center(portraits[0])
  for(const shot of portraits.slice(1))assert.equal(view.frameShot(shot).shot,shot.name)
  assert.deepEqual(view.reset(),first)
  for(const a of [-2.8,.6,Math.PI/2]){
    const obj=car(0xf0a222,0,0)
    obj.position.set(-55,15,24)
    obj.rotation.set(a*.05,-a,.042,'YXZ')
    obj.userData.contact(.021,-.021,-.021,.021)
    obj.userData.cabin.add(player)
    player.position.set(-.4,-.55,0)
    const ride={obj,a}
    const anchor=obj.position.clone()
    anchor.y+=.76
    const wide=view.start(anchor,3.15,flat,open,a)
    const [wheel,driver,rear,rearWheel,front]=photoShots(player,ride)
    center(wheel)
    center(driver)
    assert.equal(view.frameShot(rear).shot,'Rear')
    center(rearWheel)
    assert.equal(rearWheel.name,'Rear wheel')
    const nose=view.frameShot(front)
    assert.equal(nose.shot,'Front')
    assert.ok(Math.abs(nose.yaw-a)<Math.PI/2 && Math.abs(nose.pitch)<.25)
    assert.ok(rearWheel.point.distanceTo(wheel.point)>2.5)
    for(const door of [-1,1]){
      const [shot]=photoShots(player,ride,door)
      const frame=view.frameShot(shot)
      assert.equal(frame.shot,'Door')
      assert.ok((frame.yaw-a)*door>Math.PI/2)
    }
    assert.deepEqual(view.reset(),wide)
  }
  view.end()
})

test('opening frames the eyes and hair from a front three-quarter angle in any heading',()=>{
  const anchor=new Vector3(2,1.48,-4)
  for(const aspect of [16/9,1,9/16]){
    const camera=cameraFor(aspect),view=portraitCamera(camera)
    for(const yaw of [-Math.PI,-1,0,1,Math.PI]){
      const frame=view.start(anchor,.45,flat,open,yaw)
      const forward=new Vector3(Math.sin(yaw),0,-Math.cos(yaw))
      const alignment=camera.position.clone().sub(anchor).normalize().dot(forward)
      assert.ok(alignment>.8 && alignment<.95)
      const eyes=anchor.clone().addScaledVector(forward,.115)
      eyes.y=1.685
      const crown=eyes.clone()
      crown.y=1.85
      eyes.project(camera)
      assert.ok(eyes.y>.2&&eyes.y<.6&&Math.abs(eyes.x)<.24)
      assert.ok(crown.project(camera).y<.95)
      close(frame.width/frame.height,aspect)
      assert.equal(frame.focalLength,Math.round(camera.getFocalLength()))
      view.orbit(2*Math.PI,0)
      close(camera.position.distanceTo(anchor),frame.distance)
    }
  }
  assert.deepEqual(anchor.toArray(),[2,1.48,-4])
})

test('pan is in screen metres, zoom is logarithmic and reset restores the original composition',()=>{
  const camera=cameraFor(),view=portraitCamera(camera)
  const anchor=new Vector3(0,1.48,0)
  const initial=view.start(anchor,.45,flat,open)
  const opening=camera.position.clone()
  const closer=view.zoom(2)
  close(closer.width,initial.width*Math.exp(-.28))
  close(view.zoom(-2).distance,initial.distance)
  const lateral=new Vector3(1,0,0).applyQuaternion(camera.quaternion)
  view.move(.15,.1)
  close(camera.position.distanceTo(opening.clone().addScaledVector(lateral,.15).add(new Vector3(0,.1,0))),0)
  const panned=view.move(40,-8)
  close(panned.right,1)
  close(panned.up,-1.25)
  const low=view.orbit(1,-20)
  assert.ok(camera.position.y>=.17999 && low.pitch>-Math.PI/2)
  close(view.zoom(80).distance,.45)
  view.orbit(0,30)
  view.zoom(-90)
  assert.ok(camera.position.y<=anchor.y+6.00001)
  assert.deepEqual(view.reset(),initial)
  close(camera.position.distanceTo(opening),0)
})

test('low views rise along the orbit when aimed up a steep street',()=>{
  const camera=cameraFor(),view=portraitCamera(camera)
  const hill=x=>.35*x
  const start=view.start(new Vector3(0,1.48,0),.45,hill,open)
  const low=view.orbit(start.yaw-Math.PI/2,-2)
  assert.equal(low.blocked,false)
  close(low.distance,start.distance)
  assert.ok(camera.position.y>=hill(camera.position.x)+.17999)
})

test('the camera respects actual city walls and the tram across orbit, zoom and pan',()=>{
  const tram=createCableLine()
  const camera=cameraFor(),view=portraitCamera(camera)
  const blocked=(x,z,y)=>wall(x,z,.18,0,y)||blocksTram(tram,{x,z},.18)
  for(const [x,z] of [[-1.6,32],[24,13.3]]){
    const point=new Vector3(x,ground(x,z)+1.48,z)
    view.start(point,.45,ground,blocked)
    let limited=false
    for(let i=0;i<32;i++){
      view.zoom(i%2?1:-2)
      view.move(i%2 ? .2 : -.2,i%2 ? .11 : -.11)
      const f=view.orbit(Math.PI/16,.005)
      limited||=f.blocked
      for(let j=1;j<=75;j++){
        const p=point.clone().lerp(camera.position,j/75)
        assert.ok(!blocked(p.x,p.z,p.y-.08))
      }
    }
    assert.ok(limited)
  }
})

test('the camera clears short fixtures, stops before thin barriers and stays outside the vehicle',()=>{
  const camera=cameraFor(),view=portraitCamera(camera)
  const anchor=new Vector3(0,.76,0)
  const barrier=(x,z,y)=>z< -4&&z> -4.35&&y<2
  view.start(anchor,3.15,flat,barrier)
  const limited=view.orbit(-.74,0)
  assert.ok(limited.blocked&&limited.distance>=3.15&&camera.position.z>=-4)
  const high=view.move(0,1.25)
  assert.ok(!high.blocked&&camera.position.z< -4.35)
  close(view.zoom(40).distance,3.15)
  const trapped=camera.position.clone()
  assert.ok(view.start(anchor,3.15,flat,()=>true).blocked)
  assert.deepEqual(camera.position,trapped)
})

test('ending a session restores the exact pose and projection without accumulating changes',()=>{
  const camera=cameraFor(),view=portraitCamera(camera)
  camera.position.set(1,2,3)
  camera.rotation.set(.14,2.73,-.02,'YXZ')
  camera.zoom=1.35
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const before=camera.clone()
  for(let i=0;i<5;i++){
    view.start(new Vector3(0,1.48,0),.45,flat,open)
    view.orbit(i,.4)
    view.zoom(i)
    view.start(new Vector3(10,.8,-5),3.15,flat,open)
    view.move(.2,.5)
    view.end()
    view.end()
    assert.deepEqual(camera.position,before.position)
    assert.deepEqual(camera.quaternion.toArray(),before.quaternion.toArray())
    assert.equal(camera.fov,before.fov)
    assert.equal(camera.zoom,before.zoom)
    assert.deepEqual(camera.projectionMatrix,before.projectionMatrix)
    assert.deepEqual(camera.matrixWorldInverse,before.matrixWorldInverse)
  }
})

test('depth of field follows the lens, widens for vehicles and caps blur at macro distances',()=>{
  const camera=cameraFor(),view=portraitCamera(camera)
  const start=view.start(new Vector3(0,1.48,0),.45,flat,open)
  const face=focusSettings(camera,start,false)
  const closeUp=focusSettings(camera,view.zoom(12),false)
  assert.ok(closeUp[0]<face[0]&&closeUp[2]>face[2]&&closeUp[2]<=.011)
  const car=focusSettings(camera,view.start(new Vector3(0,.76,0),3.15,flat,open),true)
  assert.ok(car[0]>face[0]&&car[1]>face[1])
  assert.ok(car.every(Number.isFinite))
})

test('a passing cable car leaves the Stride and Overhead shots wide enough for the whole runner',()=>{
  const player=new Group(),head=new Group(),camera=cameraFor(),view=portraitCamera(camera)
  head.name='head'
  player.add(head)
  const tram=createCableLine()
  const x=-1.6,z=tram.p.z
  player.position.set(x,0,z)
  view.start(new Vector3(x,1.48,z),.45,flat,(a,b)=>blocksTram(tram,{x:a,z:b},.18))
  const angles=photoShots(player)
  for(const name of ['Stride','Overhead']){
    const frame=view.frameShot(angles.find(shot=>shot.name===name))
    assert.equal(frame.shot,name)
    assert.ok(frame.height>2.7)
    for(const y of [0,1.91]){
      const p=new Vector3(x,y,z).project(camera)
      assert.ok(Math.abs(p.y)<1 && Math.abs(p.x)<1)
    }
    assert.ok(!blocksTram(tram,camera.position,.18))
  }
})
