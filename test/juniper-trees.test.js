import assert from 'node:assert/strict'
import test from 'node:test'
import {Box3,Scene,Vector3} from 'three'
import {southScenery} from '../src/south-scenery.js'
import {height} from '../src/street-surface.js'
import {obstaclesNear,resetObstacles} from '../src/obstacles.js'

test('all 26 Juniper trees meet the slabs, clear walkers and overlap their own shadow crowns',t=>{
  const previous=globalThis.document
  t.after(()=>{
    resetObstacles()
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},strokeRect(){},fillText(){}})})}
  const scene=new Scene()
  southScenery(scene,{})
  const roots=obstaclesNear(0,390,180,[]).filter(o=>o.radius===.27)
  assert.equal(roots.length,26)
  const geometry=scene.getObjectByName('Juniper scenery').geometry
  const {position,uv,normal}=geometry.attributes
  const shadow=scene.getObjectByName('Juniper shadow casters').geometry.attributes.position
  const species=new Set(),p=new Vector3()
  for(const {x,z,radius,top} of roots){
    const base=height(x,z)+.15
    assert.equal(radius,.27)
    assert.ok(Math.abs(top-base-3.6*(z===435||z===470?1.13:1.04))<1e-6)
    const crown=new Box3(),wood=new Box3(),proxy=new Box3()
    let soil=0
    for(let i=0;i<position.count;i++){
      if(!uv.getX(i)||uv.getX(i)>=1/128)continue
      p.fromBufferAttribute(position,i)
      if(Math.abs(p.x-x)>4||Math.abs(p.z-z)>4)continue
      assert.equal(uv.array[2*i]%2,0,'tree row decoded as a terrace')
      assert.ok(Math.abs(new Vector3().fromBufferAttribute(normal,i).length()-1)<1e-5)
      if(uv.getY(i)<.75){
        crown.expandByPoint(p)
        species.add(Math.floor(uv.getY(i)/.375))
        assert.ok(p.y>height(p.x,p.z)+.15+1.9)
      }else if(uv.getX(i)<1/256)wood.expandByPoint(p)
      else{
        soil++
        assert.ok(Math.abs(p.y-height(p.x,p.z)-.166)<1e-4)
      }
    }
    assert.equal(soil,4)
    assert.ok(wood.min.y<base && wood.max.y>crown.min.y)
    // Window walls start over three metres away. Only the local tree's
    // depth vertices fall inside this square above the trunk base.
    for(let i=0;i<shadow.count;i++){
      p.fromBufferAttribute(shadow,i)
      if(Math.abs(p.x-x)<3 && Math.abs(p.z-z)<3 && p.y>base+1)proxy.expandByPoint(p)
    }
    assert.ok(proxy.intersectsBox(crown))
    assert.ok(Math.abs(proxy.max.y-crown.max.y)<.9)
    const centre=crown.getCenter(new Vector3()).sub(proxy.getCenter(new Vector3()))
    assert.ok(Math.hypot(centre.x,centre.z)<1)
  }
  assert.equal(species.size,2)
})
