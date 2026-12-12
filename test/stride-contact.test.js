import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { person } from '../src/person.js'
import { createOnFoot } from '../src/on-foot.js'

const sole=foot=>foot.localToWorld(new Vector3(0,-.086,-.05))

test('the running swing clears the street with a lower arc than the sprint',()=>{
  for(const grade of [-.24,0,.24]){
    const peaks=[4.8,9].map(speed=>{
      const player=person(), ground=(x,z)=>-grade*z
      const feet=[-1,1].map(side=>player.getObjectByName('foot'+side))
      player.userData.ground=ground
      let peak=0
      for(let i=0;i<120;i++){
        player.position.z=-i*speed/60
        player.position.y=ground(0,player.position.z)+.02
        player.userData.animate(i/60,speed,false,false,grade)
        if(i<30)continue
        for(const foot of feet){
          const point=sole(foot)
          peak=Math.max(peak,point.y-ground(point.x,point.z))
        }
      }
      return peak
    })
    assert.ok(peaks[0]>.15 && peaks[0]<.26)
    assert.ok(peaks[1]>peaks[0]+.07 && peaks[1]<.37)
  }
})

test('the lead shoe holds through push-off at different rates, speeds and grades',()=>{
  for(const grade of [-.3,0,.3])for(const hz of [30,60,120])for(const speed of [1.8,4.8,9]){
    const player=person()
    const ground=(x,z)=>.09*x-grade*z
    player.userData.ground=ground
    const foot=player.getObjectByName('foot1')
    player.position.y=.02
    player.userData.animate(0,0,false,false,grade)
    const contact=sole(foot)
    // At sprint speed the first contact ends after about 45 cm of travel.
    for(let i=1;i*speed/hz<.445;i++){
      player.position.z=-i*speed/hz
      player.position.y=ground(0,player.position.z)+.02
      player.userData.animate(i/hz,speed,false,false,grade)
      assert.ok(sole(foot).distanceTo(contact)<.001)
    }
  }
})

test('both feet can lead at a stop, then support the next departure',()=>{
  for(const speed of [1.8,4.8,9])for(const count of [15,30]){
    const player=person()
    const feet=[-1,1].map(side=>player.getObjectByName('foot'+side))
    const lead=()=>feet[0].getWorldPosition(new Vector3()).z<feet[1].getWorldPosition(new Vector3()).z?0:1
    for(let i=0;i<=count;i++){
      player.position.z-=speed/60
      player.userData.animate(i/60,speed)
    }
    const front=lead()
    for(let i=1;i<=32;i++)player.userData.animate((count+i)/60)
    assert.equal(lead(),front)
    for(const foot of feet)assert.ok(Math.abs(sole(foot).y)<.001)
    const contact=sole(feet[front])
    for(let i=1;i<=5;i++){
      player.position.z-=.08
      player.userData.animate((count+32+i)/60,4.8)
      assert.ok(sole(feet[front]).distanceTo(contact)<.001)
    }
  }
})

test('a slow analogue push-off retains support until the actual swing',()=>{
  const player=person()
  player.userData.animate(.1)
  const foot=player.getObjectByName('foot1')
  const contact=sole(foot)
  for(let i=1;i<=72;i++){
    player.position.z-=.22/60
    player.userData.animate(.1+i/60,.22)
    assert.ok(sole(foot).distanceTo(contact)<.001)
  }
})

test('a planted sole stays put as the controller accelerates, turns and brakes',()=>{
  const cases={
    walk:{walk:true},run:{},sprint:{sprint:true},
    curve:{turn:2.2},shuffle:{turn:2.2,walk:true,input:.24}
  }
  for(const hz of [30,60,120])for(const grade of [-.3,0,.3]){
    for(const [mode,{walk,sprint,turn=0,input=1}] of Object.entries(cases)){
      const player=person(), ground=(x,z)=>-grade*z
      player.position.y=.02
      player.userData.ground=ground
      player.userData.animate(0,0,false,false,grade)
      const walker=createOnFoot(player,ground,()=>false)
      const feet=[-1,1].map(s=>{
        const foot=player.getObjectByName('foot'+s)
        return {foot,last:sole(foot),contacts:0}
      })
      for(let i=1;i<=2*hz;i++){
        const speed=walker.step(1/hz,{
          f:i<hz?input:0,r:0,yaw:turn*Math.min(1,i/hz),sprint,walk
        })
        player.userData.animate(i/hz,speed,false,false,grade*Math.cos(player.rotation.y))
        for(const shoe of feet){
          const point=sole(shoe.foot)
          const loaded=point.y-ground(point.x,point.z)<.005
          if(loaded && shoe.last){
            assert.ok(point.distanceTo(shoe.last)<.01,`${mode} at ${hz} Hz, grade ${grade}, frame ${i}`)
            if(speed>.1)shoe.contacts++
          }
          shoe.last=loaded?point:null
        }
      }
      for(const shoe of feet){
        assert.ok(shoe.contacts>hz*.08)
        assert.ok(shoe.last,'both shoes settled')
      }
    }
  }
})
