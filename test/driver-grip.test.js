import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4,Scene,Vector3 } from 'three'
import { person } from '../src/person.js'
import {fingerCount,fingerRings,fingerSides,palmRings,palmSides} from '../src/hand-profile.js'
import { car } from '../src/car.js'
import { ground } from '../src/world.js'
import { clearance } from '../src/traffic.js'
import { pose,passage,beginTransfer,stepTransfer,sitInCar } from '../src/driving.js'

const sides=[-1,1]
function setup(variant,side,id=0){
  const obj=car(0x987654,variant),actor=person(id),scene=new Scene()
  const vehicle={obj,p:obj.position.set(1.1,0,32),a:0}
  scene.add(obj,actor)
  pose(vehicle)
  actor.userData.ground=ground
  actor.position.set(vehicle.p.x+side*2.3,0,vehicle.p.z)
  actor.position.y=ground(actor.position.x,actor.position.z)+.02
  const route=passage(vehicle,actor.position,[vehicle],clearance)
  assert.equal(route.side,side)
  return {vehicle,scene,actor,route,cabin:obj.userData.cabin}
}

const mesh=(node)=>node.children.find(child=>child.isMesh)
const local=(node,frame)=>new Matrix4().copy(frame.matrixWorld).invert().multiply(node.matrixWorld)

test('compact, near and portrait drivers keep their own hands and seat height through entry and exit',()=>{
  for(const range of [Infinity,100,0])for(const id of [1,6]){
    const {vehicle,scene,actor,route,cabin}=setup(1,-1,id)
    actor.userData.setRange(range)
    const fore=mesh(actor.getObjectByName('fore-1')),rest=fore.geometry
    const hip=actor.getObjectByName('hips')
    for(const enter of [true,false]){
      if(!enter)scene.attach(actor)
      const action=beginTransfer(vehicle,actor,route,enter)
      for(let i=0;i<=Math.ceil(action.duration*60);i++){
        const done=stepTransfer(action,actor,i===0?0:1/60,i/60)
        assert.equal(fore.geometry,rest)
        if((enter && done)||(!enter && !i)){
          const p=cabin.worldToLocal(hip.getWorldPosition(new Vector3()))
          assert.ok(p.distanceTo(vehicle.obj.userData.seat(-1))<1e-6)
        }
        if(done)break
      }
    }
  }
})

test('exterior and interior grips follow both door handles through each body style',()=>{
  for(const variant of [0,1,2])for(const side of sides){
    const {vehicle,scene,actor,route}=setup(variant,side)
    const fore=actor.getObjectByName('fore'+side),rest=mesh(fore).geometry
    for(const enter of [true,false]){
      if(!enter)scene.attach(actor)
      const action=beginTransfer(vehicle,actor,route,enter)
      const panel=action.contact.panel
      let pulls=0,closes=0
      for(let i=1;i<=Math.ceil(60*action.duration);i++){
        const done=stepTransfer(action,actor,1/60,i/60)
        const t=action.contact.progress
        const pull=t>.115&&t<.239
        const shut=t>.54&&Math.abs(panel.rotation.y)>.15
        if(pull||shut){
          scene.updateMatrixWorld()
          const matrix=local(fore,panel)
          const expected=pull?new Vector3(side*(variant===2?.1406:.122),variant===2?.783:.766,1.38):
            new Vector3(-side*.186,.746,.51)
          assert.ok(new Vector3(0,-.337,0).applyMatrix4(matrix).distanceTo(expected)<.002)
          const g=mesh(fore).geometry
          assert.notEqual(g,rest)
          const [[first],[last]]=g.userData.hand
          const p=new Vector3()
          for(let j=first;j<last;j++){
            p.fromBufferAttribute(g.attributes.position,j).applyMatrix4(matrix)
            if(j-first>=4*palmSides && j-first<palmRings*palmSides)continue // rings under the sleeve
            assert.ok(pull?side*p.x>.04:side*p.x<-.129)
          }
          if(pull)pulls++
          else closes++
        }
        if(done)break
      }
      assert.ok(pulls>=8 && closes>=20)
    }
    assert.equal(mesh(fore).geometry,rest)
  }
})

test('all fingers wrap the inclined cockpit rim and both heels rest on the carpet',()=>{
  const {vehicle,actor,cabin,scene}=setup(0,-1)
  const wheel=cabin.getObjectByName('Steering wheel')
  sitInCar(actor,vehicle,0)
  const point=new Vector3()
  for(const angle of [-2.5,-.69,0,.69,2.5]){
    wheel.rotation.z=angle
    actor.userData.animate(1,0,false,false,0,1)
    scene.updateMatrixWorld()
    for(const side of sides){
      const foot=actor.getObjectByName('foot'+side)
      const footMatrix=local(foot,cabin)
      const sole=mesh(foot).geometry.attributes.position
      let bottom=Infinity
      for(let i=0;i<sole.count;i++){
        point.fromBufferAttribute(sole,i).applyMatrix4(footMatrix)
        assert.ok(point.z>-.6915)
        bottom=Math.min(bottom,point.y)
      }
      assert.ok(bottom>=.2195&&bottom<.222)
      const fore=actor.getObjectByName('fore'+side),g=mesh(fore).geometry
      const matrix=local(fore,wheel)
      const [[start],[end]]=g.userData.hand
      const digits=start+palmRings*palmSides
      const sections=fingerRings*fingerSides
      for(let i=digits;i<digits+fingerCount*sections;i+=sections){
        let near=Infinity,front=-Infinity,back=Infinity
        for(let j=i;j<i+sections;j++){
          point.fromBufferAttribute(g.attributes.position,j).applyMatrix4(matrix)
          near=Math.min(near,Math.hypot(Math.hypot(point.x,point.y)-.167,point.z))
          front=Math.max(front,point.z)
          back=Math.min(back,point.z)
        }
        assert.ok(near>.02&&near<.025&&front>.01&&back<-.025)
      }
      let thumbGap=Infinity
      for(let i=digits+fingerCount*sections;i<end;i++){
        point.fromBufferAttribute(g.attributes.position,i).applyMatrix4(matrix)
        const tubeDistance=Math.hypot(Math.hypot(point.x,point.y)-.167,point.z)
        thumbGap=Math.min(thumbGap,tubeDistance-.0232)
      }
      assert.ok(thumbGap>=0 && thumbGap<.003)
    }
  }
})
