import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {car} from '../src/car.js'
import {createWindscreen} from '../src/windscreen.js'

test('the Cabrillo keeps an open cockpit and twin tapering fairings at every distance',()=>{
  const vehicle=car(0x12b4ac,3)
  const {cabin,windowGlass}=vehicle.userData
  for(const mesh of [cabin,...vehicle.levels.slice(1).map(level=>level.object)]){
    const height=(x,z)=>new T.Raycaster(new T.Vector3(x,2,z),new T.Vector3(0,-1,0))
      .intersectObject(mesh,false)[0].point.y
    for(const x of [-.4,.4]){
      assert.ok(height(x,.15)<.55)
      assert.ok(height(x,.84)>height(0,.84)+.18)
      assert.ok(height(x,.84)>height(x,1.73)+.12)
      const eye=new T.Vector3(x,1.16,.15)
      const [hit]=new T.Raycaster(eye,new T.Vector3(0,0,-1)).intersectObject(mesh)
      assert.ok(hit.point.z<-.36 && hit.point.z>-.50)
      if(mesh===cabin)assert.equal(hit.object.material,windowGlass)
      else assert.equal(hit.object.geometry.attributes.finish.getZ(hit.face.a),-9)
    }
  }
})

test('the roadster wipers stay on the curved pane through the full sweep',()=>{
  const parts=car(0x12b4ac,3).userData
  const weather={rain:{value:1},time:{value:0}}
  const {object,update}=createWindscreen(parts,weather)
  const pane=parts.cabin.children.find(m=>m.material===parts.windowGlass)
  const drops=object.getObjectByName('Rain beads').geometry.attributes.position
  assert.ok(drops.array.every(Number.isFinite))
  const arms=object.getObjectByName('Wiper arms').geometry.attributes.position
  const point=new T.Vector3(),ray=new T.Raycaster()
  for(const time of [0,.34,.725]){
    weather.time.value=time
    update()
    for(let i=0;i<arms.count;i+=7){
      point.fromBufferAttribute(arms,i)
      ray.set(point,new T.Vector3(0,0,-1))
      const [hit]=ray.intersectObject(pane)
      assert.ok(hit && hit.distance<.006)
    }
  }
})
