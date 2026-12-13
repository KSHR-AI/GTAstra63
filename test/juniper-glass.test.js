import test from 'node:test'
import assert from 'node:assert/strict'
import {Color,Raycaster,Scene,Vector3} from 'three'
import {southScenery} from '../src/south-scenery.js'
import {height} from '../src/street-surface.js'
import {resetObstacles} from '../src/obstacles.js'

test('Juniper side windows expose glass ahead of the masonry on both sides of Hyde',t=>{
  const previous=globalThis.document
  t.after(()=>{
    resetObstacles()
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},strokeRect(){},fillText(){}})})}
  const scene=new Scene()
  southScenery(scene,{})
  const mesh=scene.getObjectByName('Juniper scenery'),geometry=mesh.geometry
  assert.equal(scene.children.filter(o=>o.name===mesh.name).length,1)
  assert.ok(!Array.isArray(mesh.material))
  assert.ok(geometry.index.count<=271416,'exceeded the original 90,472 triangles')

  // Look into the actual merged geometry. A pane behind an opaque strip
  // still has the right vertex colours but will lose this first-hit test.
  const ray=new Raycaster(new Vector3(),new Vector3(),0,3)
  const glass=new Set([0x304651,0x3e5966,0x425851])
  const color=new Color()
  // The first two buildings face the westward view from (-2, 450.68).
  for(const [x,z,floors] of [[-21.85,441.85,3],[-21.85,458.15,5],[21.85,381.85,3]]){
    const side=Math.sign(x)
    ray.ray.direction.set(side,0,0)
    for(let floor=0;floor<floors;floor++)for(const offset of [-1,0,1]){
      ray.ray.origin.set(side*13,height(x,z)+.15+1.73+floor*3.1,z+offset*4.032)
      const hit=ray.intersectObject(mesh,false)[0]
      assert.ok(hit&&glass.has(color.fromBufferAttribute(geometry.attributes.color,hit.face.a).getHex()),
        `occluded glazing at ${x}, ${z}, floor ${floor}, bay ${offset}`)
    }
  }
})
