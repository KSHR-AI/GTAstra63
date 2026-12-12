import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Raycaster,Vector3} from 'three'
import {cafeKit} from '../src/cafe-kit.js'
import {cafeCounter} from '../src/cafe-counter.js'
import {finishes} from '../src/cafe-material.js'

function counter(){
  const kit=cafeKit()
  cafeCounter(kit)
  return kit.finish()
}

test('Sunset Coffee has level marble for the machine and service, with a clear staff area',()=>{
  const bar=counter()
  const box=new Box3().setFromObject(bar)
  assert.ok(box.min.x>=-3.851 && box.max.x<=3.851)
  assert.ok(box.min.z>=-8.7 && box.max.z<=-4.929)
  assert.ok(box.min.y>=0 && box.max.y<3.75)
  const down=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  for(const x of [-3.3,-2.12,-.95,-.56,0,.59,3.61]){
    for(const z of [-5.1,-5.44,-5.82]){
      down.ray.origin.set(x,3.75,z)
      const [top]=down.intersectObject(bar)
      assert.ok(Math.abs(top.point.y-1.05)<1e-5)
      const packed=top.object.geometry.attributes.finish
      assert.equal(packed.array[4*top.face.a+2],finishes.marble[2])
    }
    down.ray.origin.set(x,3.75,-6.37)
    const hits=down.intersectObject(bar)
    if(x===3.61)assert.ok(Math.abs(hits[0].point.y-1.05)<1e-5)
    else assert.equal(hits.length,0)
  }
  // Both levels of both trays must be visible through just the rolled pane.
  for(const x of [1.15,2.339])for(const y of [1.224,1.511]){
    const ray=new Raycaster(new Vector3(x,y,-4.8),new Vector3(0,0,-1),0,.6)
    const [front,pastry]=ray.intersectObject(bar)
    assert.equal(front.object.material.transparent,true)
    assert.ok(front.face.normal.z>.99)
    assert.equal(pastry.object.material.transparent,false)
    assert.equal(pastry.object.geometry.attributes.finish.array[4*pastry.face.a],finishes.matte[0])
  }
})

test('menu and price cards share one atlas and fit the counter triangle budget',t=>{
  // Collect the real signwriter's text and UV geometry without a browser.
  const words=[]
  const context=new Proxy({
    measureText:value=>({width:value.length*24}),
    fillText:value=>words.push(value)
  },{get:(obj,name)=>obj[name]??(()=>{})})
  const original=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>context})}
  t.after(()=>{
    if(original)globalThis.document=original
    else delete globalThis.document
  })
  const bar=counter()
  assert.equal(bar.children.length,3)
  const art=bar.children.find(mesh=>mesh.material.map)
  assert.equal(art.material.map,art.material.emissiveMap)
  for(const name of ['Butter croissant','Morning bun','Chocolate slice','Berry tart']){
    assert.equal(words.filter(word=>word===name).length,2)
    const index=words.indexOf(name)
    assert.ok(words.includes('$'+words[index+1]))
  }
  let triangles=0
  for(const mesh of bar.children){
    const {attributes,index}=mesh.geometry
    triangles+=index.count/3
    for(const attr of Object.values(attributes))assert.ok(attr.array.every(Number.isFinite))
    const a=new Vector3(),b=new Vector3(),c=new Vector3()
    for(let i=0;i<index.count;i+=3){
      a.fromBufferAttribute(attributes.position,index.getX(i))
      b.fromBufferAttribute(attributes.position,index.getX(i+1))
      c.fromBufferAttribute(attributes.position,index.getX(i+2))
      assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-20)
    }
  }
  assert.ok(triangles<30000)
})
