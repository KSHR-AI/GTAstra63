import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Scene,Vector3} from 'three'
import {hillLeaves} from '../src/hill-leaves.js'
import {ground} from '../src/world.js'
import {districtWeather} from '../src/weather.js'

function setup(){
  const scene=new Scene(),camera={position:new Vector3(-1,55,78)}
  const weather=scene.userData.weather=districtWeather('clear')
  const render=hillLeaves(scene)
  const update=(time,reduced=false)=>render(camera,time,reduced)
  update(0)
  const [leaves,shadows]=scene.children
  return {scene,camera,leaves,shadows,weather,update}
}

test('folded leaves sit on both sides of the curb without crossing drains or rails',()=>{
  const {camera,leaves,shadows,update}=setup()
  const matrix=new Matrix4(),point=new Vector3()
  const blade=leaves.geometry.attributes.position
  let sidewalk=false,road=false
  for(const z of [-15,35,80]){
    camera.position.set(0,ground(0,z)+2,z)
    update(0)
    for(let i=0;i<leaves.count;i++){
      leaves.getMatrixAt(i,matrix)
      let gap=Infinity
      for(let j=0;j<blade.count;j++){
        point.fromBufferAttribute(blade,j).applyMatrix4(matrix)
        const {x,y,z}=point
        gap=Math.min(gap,y-ground(x,z))
        assert.ok(y-ground(x,z)<.05)
        assert.ok(Math.abs(x)<2.14||Math.abs(x)>3.86)
        if(Math.abs(Math.abs(x)-7.77)<.2)
          assert.ok(Math.abs(z-(Math.floor(z/60)*60+30-Math.sign(x)*15))>.4)
        if(Math.abs(Math.abs(z-60)-7.77)<.2)
          assert.ok(Math.abs(x-(Math.floor(x/60)*60+30-Math.sign(z-60)*15))>.4)
        if(Math.abs(x)>8&&Math.abs(z-60)>8)sidewalk=true
        else road=true
      }
      assert.ok(gap>.001&&gap<.008)
      shadows.getMatrixAt(i,matrix)
      const {x,y,z}=point.setFromMatrixPosition(matrix)
      assert.ok(y>ground(x,z)&&y-ground(x,z)<gap)
    }
  }
  assert.ok(sidewalk&&road)
})

test('a gust lifts a single stray at the crest and its shadow softens below it',()=>{
  const {leaves,shadows,weather,update}=setup()
  const rest=leaves.instanceMatrix.array.slice()
  const strength=shadows.geometry.attributes.strength
  const matrix=new Matrix4(),point=new Vector3()
  update(2.43)
  let raised=0
  for(let i=0;i<leaves.count;i++){
    leaves.getMatrixAt(i,matrix)
    const {x,y,z}=point.setFromMatrixPosition(matrix)
    if(x===rest[16*i+12])continue
    raised++
    assert.ok(y-ground(x,z)>.08&&y-ground(x,z)<.22)
    assert.ok(strength.getX(i)<.24)
    shadows.getMatrixAt(i,matrix)
    assert.equal(x,matrix.elements[12])
    assert.equal(z,matrix.elements[14])
  }
  assert.equal(raised,1)
  update(3)
  const landed=leaves.instanceMatrix.array.slice()
  assert.notDeepEqual(landed,rest)
  weather.transition('rain',true)
  update(26)
  assert.deepEqual(leaves.instanceMatrix.array,landed)
  weather.transition('clear',true)
  update(54,true)
  assert.deepEqual(leaves.instanceMatrix.array,landed)
})

test('both tiers cull the two batches and restore the same arrangement on return',()=>{
  const {scene,camera,leaves,shadows,update}=setup()
  const count=leaves.count
  const expected=leaves.instanceMatrix.array.slice()
  assert.equal(scene.children.length,2)
  for(const mesh of [leaves,shadows]){
    assert.equal(mesh.castShadow,false)
    assert.ok(!mesh.material.map)
    assert.ok(mesh.geometry.index.count/3<=16)
  }
  const start=camera.position.clone()
  for(const name of ['air','max']){
    scene.userData.graphics={name}
    camera.position.copy(start)
    update(0)
    assert.ok(leaves.count>0)
    assert.equal(leaves.count,shadows.count)
    if(name==='air')assert.ok(leaves.count<count)
    else assert.deepEqual(leaves.instanceMatrix.array,expected)
    camera.position.set(0,5,-280)
    update(0)
    assert.ok(!leaves.visible&&!shadows.visible)
  }
})
