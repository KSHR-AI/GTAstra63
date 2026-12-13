import test from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {car} from '../src/car.js'
import {axle} from '../src/car-model.js'
import {seedDistrict} from '../src/district.js'
import {lacquers,motorworks,rims} from '../src/motorworks.js'
import {parkingSpots} from '../src/vehicle-directory.js'

function uniforms(material){
  const shader={uniforms:{},vertexShader:'',fragmentShader:''}
  material.onBeforeCompile(shader)
  return shader.uniforms
}

test('the passing Alta keeps its own finish through parking, Motorworks and a reload',()=>{
  const cars=[]
  seedDistrict({south:true,afterHours:true,pedestrian(){},addCar(x,z,a,variant,color,auto=0){
    const obj=car(color,variant,cars.length)
    cars.push({obj,p:obj.position.set(x,0,z),variant,color,auto})
  }})
  const [starter,,passing]=cars
  assert.equal(starter.obj.userData.plate,'BAY63')
  assert.equal(uniforms(starter.obj.userData.cabin.material).paint.value.getHex(),0xf0a222)
  assert.equal(passing.color,0xf2aa24)
  assert.ok(passing.auto)
  const {cabin,plate,reflectionMaterials}=passing.obj.userData
  const panels=[cabin,...passing.obj.levels.slice(1).map(l=>l.object)].map(m=>uniforms(m.material))
  const wheel=uniforms(reflectionMaterials[2])
  const initial=panels[0].paint.value.getHex()
  assert.equal(initial,0x096376)
  assert.equal(initial,uniforms(car(passing.color,0,2).userData.cabin.material).paint.value.getHex())
  passing.auto=0
  passing.p.set(-30,0,41)
  const garage=motorworks({cars,city:{cash:120,read:()=>null,commit:()=>true}})
  function check(color,rim){
    const place=parkingSpots(cars,[2],null).find(p=>p.id===2)
    assert.equal(place.plate,plate)
    assert.equal(place.color,color)
    for(const u of panels){
      assert.equal(u.paint.value.getHex(),color)
      assert.equal(u.sport.value,false)
    }
    assert.equal(wheel.wheelTint.value.getHex(),rim)
  }
  check(initial,0xffffff)
  for(let i=1;i<lacquers.length;i++){
    garage.preview(passing,i,0)
    for(const u of panels)assert.equal(u.paint.value.getHex(),lacquers[i][1])
  }
  garage.preview(passing,0,0)
  check(initial,0xffffff)
  assert.ok(garage.purchase(passing,2,3,false))
  const saved=garage.snapshot()
  check(lacquers[2][1],rims[3][1])
  assert.ok(garage.restore(null))
  assert.equal(passing.color,0xf2aa24)
  check(initial,0xffffff)
  assert.ok(garage.restore(saved))
  check(lacquers[2][1],rims[3][1])
})

test('Alta headlamps have crowned glass and the front wheel wells block a low sightline',()=>{
  for(const id of [0,2]){
    const {cabin}=car(0xf0a222,0,id).userData
    const hit=(p,d)=>new Raycaster(new Vector3(...p),new Vector3(...d)).intersectObject(cabin,false)[0]
    for(const s of [-1,1]){
      for(const x of [.504,.704]){
        const lens=y=>hit([s*x,y,-3],[0,0,1])
        const center=lens(.558),edge=lens(.625)
        for(const h of [center,edge]){
          assert.ok(h.face.normal.z<-.8)
          assert.ok(cabin.geometry.attributes.finish.getZ(h.face.a)>.6)
        }
        assert.ok(edge.point.z-center.point.z>.005)
      }
      for(const z of [-axle-.08,-axle,-axle+.08]){
        const lining=hit([s*1.5,.71,z],[-s,0,0])
        assert.ok(lining.point.x*s>.6 && lining.point.x*s<.7)
        assert.ok(lining.face.normal.x*s>.99)
      }
    }
  }
})
