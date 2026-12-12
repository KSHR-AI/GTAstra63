import test from 'node:test'
import assert from 'node:assert/strict'
import { ShaderLib } from 'three'
import { car } from '../src/car.js'
import { axle, radius } from '../src/car-model.js'
import { applyPanelDamage } from '../src/panel-damage.js'

function meshes(obj) {
  const result=[]
  obj.traverse(node=>{if(node.isMesh)result.push(node)})
  return result
}

test('the bumper folds into the struck end and lifts a crease in the deck on all three models',()=>{
  for(const variant of [0,1,2]){
    const obj=car(undefined,variant)
    const shared=car(undefined,variant)
    const {cabin}=obj.userData
    const body=shared.userData.cabin.geometry
    const stock=body.attributes.position.array.slice()
    for(const sign of [-1,1]){
      applyPanelDamage(obj,[{x:-.43,z:sign*2.24,force:1}])
      const {factoryPanel:rest,position:p,color,finish}=cabin.geometry.attributes
      let lift=0,crush=0,wear=0
      for(let i=0;i<p.count;i++){
        const x=rest.getX(i),y=rest.getY(i),z=sign*rest.getZ(i)
        if(z<1.22 || y>1.03 || x>.66) {
          assert.equal(p.getZ(i),rest.getZ(i))
          assert.equal(p.getY(i),y)
          assert.equal(color.getW(i),0)
        }
        if(Math.abs(x)>.70 && finish.getZ(i)===-1) {
          assert.ok(Math.hypot(Math.abs(p.getZ(i))-axle,p.getY(i)-radius)>radius)
        }
        if(z>2.17 && y<.5)crush=Math.max(crush,z-sign*p.getZ(i))
        if(finish.getZ(i)===-1 && y>.7)lift=Math.max(lift,p.getY(i)-y)
        wear=Math.max(wear,color.getW(i))
      }
      assert.ok(crush>.25 && crush<.45)
      assert.ok(lift>(sign<0 ? .075 : .026))
      assert.ok(wear>.87)
      assert.deepEqual(body.attributes.position.array,stock)
      for(const level of [1,2]){
        const near=obj.levels[level].object,far=shared.levels[level].object
        assert.notEqual(near.geometry,far.geometry)
        assert.ok(near.geometry.boundingSphere.radius<3)
        assert.equal(near.geometry.attributes.color.itemSize,3)
      }
    }
    applyPanelDamage(obj,[])
  }
})

test('a door dent stays on its hinge, clear of the window, seats and moving wheels',()=>{
  const obj=car()
  const {drive,cabin,door}=obj.userData
  const left=cabin.getObjectByName('Left door')
  const right=cabin.getObjectByName('Right door')
  door(-1,.74)
  drive(.1,9,.6,3)
  const yaw=left.rotation.y,roll=cabin.rotation.z
  const stationary=meshes(obj).filter(m=>m.material.transparent || m.isInstancedMesh ||
    m===right || m.name==='Steering wheel')
  const geometry=stationary.map(m=>m.geometry)
  const mark={x:-.96,z:0,force:.42}
  const depth=()=>{
    const {position,factoryPanel}=left.geometry.attributes
    let deepest=0
    for(let i=0;i<position.count;i++){
      const delta=position.getX(i)-factoryPanel.getX(i)
      assert.ok(delta>=0 && delta<.13)
      if(position.getY(i)>.86)assert.equal(delta,0)
      deepest=Math.max(deepest,delta)
    }
    return deepest
  }
  applyPanelDamage(obj,[mark])
  const light=depth()
  assert.ok(light>.033)
  applyPanelDamage(obj,[{...mark,force:1}])
  assert.ok(depth()>light*2)
  assert.equal(left.rotation.y,yaw)
  assert.equal(cabin.rotation.z,roll)
  stationary.forEach((m,i)=>assert.equal(m.geometry,geometry[i]))
  door(-1,0)
  assert.equal(Math.abs(left.rotation.y),0)
})

test('replaying a history rebuilds from stock, repair releases only the private geometry',()=>{
  const obj=car(),parts=meshes(obj)
  const stock=parts.map(m=>m.geometry)
  const paint=parts.map(m=>m.material)
  const marks=[{x:.3,z:2.24,force:.75},{x:.95,z:-.21,force:.64}]
  let deleted=0
  function track(){
    const changed=parts.filter((m,i)=>m.geometry!==stock[i])
    for(const mesh of changed)mesh.geometry.addEventListener('dispose',()=>deleted++)
    return changed.length
  }
  const fail=()=>assert.fail('shared mesh disposed')
  for(const g of stock)g.addEventListener('dispose',fail)
  applyPanelDamage(obj,marks)
  const n=track()
  assert.equal(n,4)
  const fresh=parts.map(m=>m.geometry.attributes.position.array)
  applyPanelDamage(obj,marks.slice(0,1))
  assert.equal(deleted,n)
  applyPanelDamage(obj,JSON.parse(JSON.stringify(marks)))
  parts.forEach((m,i)=>assert.deepEqual(m.geometry.attributes.position.array,fresh[i]))
  track()
  applyPanelDamage(obj,[])
  applyPanelDamage(obj,[])
  assert.equal(deleted,n*2)
  for(const g of stock)g.removeEventListener('dispose',fail)
  parts.forEach((m,i)=>{
    assert.equal(m.geometry,stock[i])
    assert.equal(m.material,paint[i])
  })
})

test('wear only activates on damaged paint while lamps and plates use factory coordinates',()=>{
  const obj=car(0x995544,2,59)
  const {cabin,lamps}=obj.userData
  assert.equal(cabin.geometry.attributes.color.itemSize,3)
  applyPanelDamage(obj,[{x:0,z:2.24,force:.84}])
  assert.equal(cabin.geometry.attributes.color.itemSize,4)
  const shader={...ShaderLib.standard,uniforms:{}}
  cabin.material.onBeforeCompile(shader)
  assert.match(shader.vertexShader,/#ifdef USE_COLOR_ALPHA\s+vPanel = factoryPanel;/)
  assert.match(shader.fragmentShader,/float scar = vColor.a;/)
  assert.match(shader.fragmentShader,/diffuseColor.a = opacity;/)
  assert.equal(shader.uniforms.brake,lamps.brake)
  assert.ok(shader.uniforms.registration.value.every(Boolean))
})
