import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,PerspectiveCamera,Scene,Vector3} from 'three'
import {sunsetCoffee} from '../src/cafe.js'
import {cafeX,cafeY,cafeZ} from '../src/cafe-layout.js'
import {night} from '../src/daylight.js'
import {nightSource} from '../src/reflections.js'
import {staticView} from '../src/visibility.js'

const at=(x,y,z)=>new Vector3(cafeX+x,cafeY+y,cafeZ+z)
function camera(eye,target,fov=60){
  const camera=new PerspectiveCamera(fov,16/9,.06,2000)
  camera.position.copy(eye)
  camera.lookAt(target)
  camera.updateMatrixWorld()
  return camera
}
function shop(){
  const scene=new Scene(),update=sunsetCoffee(scene)
  const root=scene.getObjectByName('Sunset Coffee')
  const interior=root.getObjectByName('Sunset Coffee • interior')
  function render(view){
    scene.updateMatrixWorld()
    scene.onBeforeRender(null,scene,view)
    const visible=[]
    root.traverseVisible(node=>{if(node.isMesh)visible.push(node)})
    return visible
  }
  return {scene,root,interior,render,update}
}

test('the hidden room drops out of the sun pass while the street shell stays in reflections',t=>{
  const initial=night.value
  t.after(()=>{night.value=initial})
  night.value=1
  const {root,interior,render,update}=shop()
  const spawn=at(-16,2.1,-12)
  const ahead=camera(spawn,spawn.clone().add(new Vector3(0,0,-1)))
  const mirror=camera(spawn,at(0,1.6,0),33)
  update(ahead,1,null)
  const outside=render(ahead)
  const shell=nightSource(root,spawn)
  assert.ok(outside.includes(shell))
  assert.ok(outside.includes(root.getObjectByName('Sunset Coffee · pivot').children[0]))
  const casters=outside.filter(node=>node.castShadow)
  assert.equal(casters.length,2)
  assert.ok(casters.reduce((n,o)=>n+o.geometry.index.count/3,0)<25000)
  assert.ok(!outside.includes(root.getObjectByName('Barista contact shadows')))
  // Rendering another lens in the same frame must restore the room, even
  // before the main view renders again and updates the shadow map.
  const inside=render(mirror)
  assert.ok(interior.visible)
  assert.ok(inside.includes(root.getObjectByName('Sunset apron')))
  assert.ok(inside.includes(root.getObjectByName('Barista contact shadows')))
  assert.ok(inside.some(n=>n.castShadow && n.parent===interior))
  assert.equal(nightSource(root,spawn),shell)
  assert.equal(render(ahead).length,outside.length)
  assert.equal(interior.visible,false)
})

test('either display, the transom and a crossing near plane keep full indoor detail',()=>{
  const {scene,interior,render,update}=shop()
  const eyes=[
    camera(at(-1.8,1.42,-9),at(0,1.8,-4),25),
    camera(at(-1.8,1.42,9),at(0,1.8,4),25),
    camera(at(-1,3.2,0),at(0,3.3,0),13),
    camera(at(-.01,1.65,0),at(3,1.65,0),13),
    camera(at(4.4,1.64,0),at(0,1.41,0)),
    camera(at(.19,1.64,0),at(-4,1.41,0))
  ]
  for(const eye of eyes){
    update(eye,1,eye.position)
    render(eye)
    assert.ok(interior.visible)
  }
  const eye=camera(at(-20,1.6,0),at(0,1.6,0))
  render(eye)
  assert.ok(interior.visible)
  staticView(scene).walls.push(new Box3(at(-10,-2,-6),at(-9,5,6)))
  render(eye)
  assert.ok(!interior.visible)
})

test('offscreen service advances without solving the pose or updating the contact buffer',()=>{
  const {scene,root,render,update}=shop()
  const away=camera(at(-6,1.7,0),at(-10,1.6,0))
  const facing=camera(at(-6,1.7,0),at(0,1.6,0))
  const guest=at(4,0,0)
  const cup=root.getObjectByName('Sunset latte')
  const contact=root.getObjectByName('Barista contact shadows').geometry.attributes.position
  const start=cup.position.z,version=contact.version
  update(away,1,guest)
  render(away)
  update(away,3,guest)
  render(away)
  assert.equal(scene.userData.baristaTime,2)
  assert.equal(contact.version,version)
  render(facing)
  assert.ok(cup.position.z>start+.16)
  assert.ok(Math.abs(cup.matrixWorld.elements[12]-(cafeX-cup.position.z))<1e-6)
  assert.equal(contact.version,version+1)
  render(facing)
  assert.equal(contact.version,version+1)
  update(away,6,null)
  render(away)
  assert.equal(scene.userData.baristaTime,0)
  render(facing)
  assert.equal(cup.position.z,start)
})
