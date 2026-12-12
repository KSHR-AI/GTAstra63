import test from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {person} from '../src/person.js'
import {surfaces} from '../src/character-surface.js'

const mesh=(actor,name)=>actor.getObjectByName(name).children.find(node=>node.isMesh)

test('the top of the neck stays inside the head above the jacket collar',()=>{
  const actor=person(),chest=mesh(actor,'chest'),head=mesh(actor,'head')
  const {surface,position}=chest.geometry.attributes
  const neck=[]
  for(let i=0;i<position.count;i++){
    if(surface.array[4*i+1]===Math.round(255*surfaces.skin[1])){
      neck.push(new Vector3().fromBufferAttribute(position,i))
    }
  }
  const top=Math.max(...neck.map(p=>p.y))
  const rim=neck.filter(p=>p.y===top)
  assert.ok(rim.length>2)
  // Probe the back edge and both corners of the neck from above and
  // behind, where an exposed cap reads as a shelf beneath the hair.
  for(const [speed,grade,seated] of [[0,0,0],[1.8,.18,0],[9,0,0],[0,0,1]]){
    actor.userData.animate(0,speed,false,false,grade,seated)
    actor.updateMatrixWorld(true)
    for(const side of [-1,0,1]){
      const view=new Vector3(side,.28,1).normalize()
      const edge=rim.reduce((a,b)=>view.dot(a)>view.dot(b)?a:b)
      const point=edge.clone().applyMatrix4(chest.matrixWorld)
      view.transformDirection(chest.matrixWorld)
      const ray=new Raycaster(point.addScaledVector(view,.5),view.negate(),0,.5)
      assert.ok(ray.intersectObject(head,false).length,`visible neck cap at speed ${speed}, side ${side}`)
    }
  }
})

test('the jacket, sleeves and satchel stay in five indexed joint meshes',()=>{
  const actor=person()
  let triangles=0
  for(const name of ['chest','arm-1','arm1','fore-1','fore1']){
    const joint=actor.getObjectByName(name)
    assert.equal(joint.children.filter(node=>node.isMesh).length,1)
    const {index,attributes}=mesh(actor,name).geometry
    const {color,normal,position}=attributes
    assert.equal(color.count,position.count)
    assert.ok(color.array.every(value=>Number.isFinite(value) && value>=0))
    const n=new Vector3()
    for(let i=0;i<position.count;i++)assert.ok(Math.abs(n.fromBufferAttribute(normal,i).length()-1)<1e-5)
    triangles+=index.count/3
  }
  assert.ok(triangles<=26500)
})

test('the open hood exposes its lining above the hanging cotton shell',()=>{
  const chest=mesh(person(),'chest')
  const {surface}=chest.geometry.attributes
  const back=new Vector3(0,0,-1)
  const ray=new Raycaster()
  chest.updateWorldMatrix(true,false)
  for(const x of [-.06,-.03,0,.03,.06]){
    function sample(y,finish){
      ray.set(new Vector3(x,y,1),back)
      ray.ray.applyMatrix4(chest.matrixWorld)
      const [hit]=ray.intersectObject(chest,false)
      assert.ok(hit)
      assert.equal(surface.getY(hit.face.a),Math.round(255*finish[1])/255)
      return chest.worldToLocal(hit.point).z
    }
    const lining=sample(.56,surfaces.twill)
    const shell=sample(.47,surfaces.cotton)
    assert.ok(shell>lining+.015)
  }
})
