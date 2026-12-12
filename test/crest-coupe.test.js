import test from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {car} from '../src/car.js'

const {cabin,windowGlass}=car().userData
const glass=cabin.children.find(node=>node.material===windowGlass)
const rear=(x,y,part=cabin)=>new Raycaster(
  new Vector3(x,y,3),new Vector3(0,0,-1)
).intersectObject(part,false)[0]

test('the gold coupe exposes its curved backlight and traffic retains eight louvers',()=>{
  const traffic=car(0xffffff,0,12).userData
  const trafficGlass=traffic.cabin.children.find(node=>node.material===traffic.windowGlass)
  for(const x of [-.59,.32]){
    const blades=[]
    let clear=true
    for(let i=0;i<=220;i++){
      const y=.95+i*.002
      const pane=rear(x,y,glass)
      if(!pane || pane.point.z<.62)continue
      const hit=rear(x,y)
      assert.ok(!hit || hit.point.z<=pane.point.z || hit.point.z>=1.6)
      const louver=rear(x,y,traffic.cabin)
      const trafficPane=rear(x,y,trafficGlass)
      const covered=louver && trafficPane && louver.point.z>trafficPane.point.z && louver.point.z<1.6
      if(covered && clear){
        assert.ok(louver.point.z-trafficPane.point.z>.025)
        blades.push(louver.point)
      }
      clear=!covered
    }
    assert.equal(blades.length,8)
    for(let i=1;i<blades.length;i++){
      assert.ok(blades[i-1].z-blades[i].z>.06)
      assert.ok(blades[i].y-blades[i-1].y>.03)
    }
  }
})

test('rear stamping wraps past the lamps and leaves both raised emblems exposed',()=>{
  const {finish}=cabin.geometry.attributes
  const tag=hit=>finish.getZ(hit.face.a)
  const metal=hit=>finish.getY(hit.face.a)
  for(const s of [-1,1]){
    const lamps=[.359,.539,.719].map(x=>rear(s*x,.617))
    assert.deepEqual(lamps.map(tag),[-2,-2,-2])
    assert.ok(lamps[0].point.z-lamps[2].point.z>.015)
    const quarter=rear(s*.78,.846),lid=rear(s*.24,.846)
    assert.equal(tag(quarter),-1)
    assert.equal(tag(lid),-1)
    assert.ok(lid.point.z-quarter.point.z>.026)
    const lock=rear(s*.007,.852),wing=rear(s*.056,.858)
    for(const hit of [lock,wing]){
      assert.ok(metal(hit)>.7)
      assert.ok(hit.point.z>lid.point.z+.007)
      assert.ok(hit.face.normal.z>.5)
    }
  }
  assert.equal(tag(rear(0,.617)),-4)
})
