import test from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {cafeKit} from '../src/cafe-kit.js'
import {jadeGate} from '../src/jade-gate.js'

const base=(x,z)=>-.11*x+.23*z
const kit=cafeKit()
jadeGate(kit,base)
const gate=kit.finish()
const {index,attributes:{position,normal}}=gate.children[0].geometry

test('the gate batches solid surfaces and keeps the through lane clear',()=>{
  assert.equal(gate.children.length,1)
  assert.ok(index.count/3<=32000)
  const p=new Vector3()
  for(let i=0;i<position.count;i++){
    assert.ok(Math.abs(p.fromBufferAttribute(normal,i).lengthSq()-1)<1e-5)
    p.fromBufferAttribute(position,i)
    assert.ok(Number.isFinite(p.lengthSq()))
    if(Math.abs(p.x)<8)assert.ok(p.y>=5.7)
  }
})

test('all four chamfered plinths meet the grade at each of their eight corners',()=>{
  for(const x of [-13.14,-8.95,8.95,13.14]){
    const corners=new Set()
    for(let i=0;i<position.count;i++){
      const a=position.getX(i),b=position.getZ(i)
      if(Math.abs(x-a)>.8)continue
      if(position.getY(i)<base(a,b))corners.add([a,b].join(','))
    }
    assert.equal(corners.size,8)
  }
})

test('the gold surrounds leave both inscription planes clear',()=>{
  for(const side of [-1,1]){
    for(const x of [-2.3,0,2.3])for(const y of [6.9,7.6,8.3]){
      const ray=new Raycaster(new Vector3(x,y,side*4),new Vector3(0,0,-side))
      const [hit]=ray.intersectObject(gate)
      assert.ok(Math.abs(hit.point.z-.986*side)<1e-5)
    }
  }
})
