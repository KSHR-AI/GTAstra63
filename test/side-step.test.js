import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {person} from '../src/person.js'
import {createOnFoot} from '../src/on-foot.js'
import {orientWalker} from '../src/street-view.js'

function rig(hz,grade=0){
  const actor=person(),p=actor.position
  const ground=(x,z)=>grade*(x-z)*Math.SQRT1_2
  p.y=.02
  actor.userData.ground=ground
  actor.userData.firstPerson=true
  const walker=createOnFoot(actor,ground,()=>false)
  const limbs=[-1,1].map(s=>({
    foot:actor.getObjectByName('foot'+s),fore:actor.getObjectByName('fore'+s)
  }))
  let frame=0
  function step(f,r,pace){
    const {x,z}=p
    const speed=walker.step(1/hz,{f,r,yaw:0,walk:pace==='walk',sprint:pace==='sprint'})
    orientWalker(actor,0,p.x-x,p.z-z,1/hz)
    actor.userData.animate(++frame/hz,speed,walker.airborne,false,ground(0,-1))
    return limbs.map(({foot,fore})=>{
      const sole=foot.localToWorld(new Vector3(0,-.086,-.054))
      const hand=fore.localToWorld(new Vector3(0,-.337,0))
      return {sole,hand,speed,gap:sole.y-ground(sole.x,sole.z)}
    })
  }
  return {walker,step}
}

test('side steps, diagonals and backpedalling keep each loaded sole planted through reversals and stops',()=>{
  for(const hz of [30,60,120])for(const grade of [-.3,0,.3])for(const pace of ['walk','run','sprint']){
    for(const [f,r] of [[0,1],[0,-1],[-1,0],[1,1],[-1,1]]){
      const {step}=rig(hz,grade)
      const contacts=[0,0]
      let previous,widest=0
      for(let i=1;i<=3*hz;i++){
        const dir=i<hz?1:i<2*hz?-1:0
        const pair=step(f*dir,r*dir,pace)
        const spread=pair[1].sole.x-pair[0].sole.x
        assert.ok(spread>.14)
        widest=Math.max(widest,spread)
        pair.forEach(({sole,speed,gap},index)=>{
          assert.ok(gap>=0)
          if(gap<.005 && previous?.[index].gap<.005){
            assert.ok(sole.distanceTo(previous[index].sole)<.005,
              `${pace} (${f},${r}) at ${hz} Hz, grade ${grade}, frame ${i}`)
            if(speed>.1)contacts[index]++
          }
        })
        previous=pair
      }
      if(r)assert.ok(widest>.55)
      assert.ok(contacts.every(n=>n>0))
      assert.ok(previous.every(foot=>foot.gap<.005))
    }
  }
})

test('the arms counter the legs during a backwards walk',()=>{
  const {step}=rig(60)
  const leads=new Set()
  for(let i=0;i<120;i++){
    const [left,right]=step(-1,0,'walk')
    const stride=left.sole.z-right.sole.z
    if(i<30 || Math.abs(stride)<.4)continue
    leads.add(Math.sign(stride))
    assert.ok(stride*(left.hand.z-right.hand.z)<0)
  }
  assert.equal(leads.size,2)
})

test('a sideways jump lands with one sole on the grade',()=>{
  for(const r of [-1,1]){
    const {walker,step}=rig(60,.25)
    for(let i=0;i<60;i++)step(0,r)
    walker.jump()
    let air=false
    for(let i=0;i<90;i++){
      const pair=step(0,r)
      air ||= pair.every(foot=>foot.gap>.45)
      if(walker.touchdown){
        assert.ok(pair.some(foot=>foot.gap<.004))
        break
      }
    }
    assert.ok(air && walker.touchdown)
  }
})

test('cached first-person travel cannot steer the ordinary stride',()=>{
  const actor=person(),reference=person()
  actor.userData.firstPerson=false
  actor.userData.travel={forward:-1,right:1}
  for(let i=1;i<=60;i++){
    for(const player of [actor,reference]){
      player.position.z=-i*.08
      player.userData.animate(i/60,4.8)
      player.updateMatrixWorld()
    }
    for(const joint of ['hips','foot1','foot-1','fore1','fore-1']){
      assert.ok(actor.getObjectByName(joint).matrixWorld.equals(reference.getObjectByName(joint).matrixWorld))
    }
  }
})
