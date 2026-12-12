import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {footWater} from '../src/foot-water.js'
import {ground} from '../src/world.js'
import {districtWeather} from '../src/weather.js'
import {night} from '../src/daylight.js'
import {drainageMap} from '../src/wet-paving.js'

function setup(floor=()=>0,map){
  const scene=new Scene()
  const weather=scene.userData.weather=districtWeather('rain')
  if(map)weather.hollows={value:map}
  const water=footWater(scene,floor)
  const [marks,drops]=scene.children
  function strike({x=0,z=0,...options}={}){
    water.strike({x,y:floor(x,z),z,side:1,speed:1.62,impact:1,wet:1,a:0,...options})
  }
  return {scene,weather,marks,drops,...water,strike}
}
const close=(x,y)=>assert.ok(Math.abs(x-y)<2e-5,`${x} differs from ${y}`)

test('fog, sheltered floors, lawns and reduced motion leave both batches idle',()=>{
  let samples=0
  const {scene,marks,drops,strike,step}=setup(()=>{samples++;return 0})
  const idle=()=>assert.ok(scene.children.every(m=>!m.visible))
  idle()
  for(const args of [{wet:0},{wet:.36},{reduced:true},{x:16,z:90},{x:150,z:90}]){
    strike(args)
    const before=samples
    step(.01,1)
    assert.equal(samples,before)
    idle()
  }
  for(const args of [{x:30,z:-30},{x:-30,z:-30}]){
    strike(args)
    assert.ok(marks.visible&&drops.visible)
    step(.01,1,true)
    idle()
    assert.equal(drops.geometry.instanceCount+marks.geometry.drawRange.count,0)
  }
  strike()
  step(.01,.34)
  step(.01,1)
  idle()
})

test('the shoe frame follows the grade and clips to either side of a raised lip',()=>{
  const {strike,marks,clear}=setup(ground)
  const {position,uv}=marks.geometry.attributes
  for(const [x,z,axis,edge] of [[8.07,29,'getX',8],[7.92,29,'getX',8],
    [28,-8.01,'getZ',-8],[28,-7.89,'getZ',-8],[6,-286,'getZ',-286],[6,-285.8,'getZ',-286]]){
    clear()
    const a=.64,c=Math.cos(a),s=Math.sin(a)
    const side=x<8?-1:1
    strike({x,z,side,a})
    const center=axis==='getX'?x:z
    const {index,drawRange}=marks.geometry
    assert.ok(drawRange.count>0)
    for(const i of index.array.subarray(0,drawRange.count)){
      const u=position.getX(i),v=position.getZ(i)
      assert.ok((position[axis](i)-edge)*(center-edge)>=0)
      close(position.getY(i),ground(u,v)+.017)
      close(uv.getX(i),side*(c*(u-x)+s*(v-z)))
      close(uv.getY(i),s*(u-x)-c*(v-z))
    }
  }
})

test('shallow film, deep water, pace and hard landings produce distinct fans',()=>{
  const map=drainageMap()
  const {marks,drops,weather,strike,step,clear}=setup(undefined,map)
  const uniforms=marks.material.uniforms
  assert.equal(uniforms.hollows,weather.hollows)
  assert.equal(uniforms.streetProjection,weather.pavement.projection)
  assert.equal(uniforms.streetMirror,weather.pavement.image)
  assert.equal(uniforms.mirrorStrength,weather.pavement.strength)
  assert.equal(uniforms.night,night)
  assert.equal(drops.material.uniforms.night,night)
  const {motion}=drops.geometry.attributes
  function measure(args){
    clear()
    strike(args)
    const count=drops.geometry.instanceCount
    let highest=0
    for(let i=0;i<count;i++)highest=Math.max(highest,motion.getY(i))
    return {count,highest}
  }
  const film=measure({x:-1.6,z:74})
  const walk=measure({x:-1.6,z:72})
  const jog=measure({x:-1.6,z:72,speed:4.8,impact:2})
  const sprint=measure({x:-1.6,z:72,speed:9,impact:3})
  const land=measure({x:-1.6,z:72,speed:0,impact:7,landing:true})
  assert.ok(film.count>0&&film.count<walk.count)
  for(const [a,b] of [[walk,jog],[jog,sprint],[sprint,land]]){
    assert.ok(a.highest<b.highest)
    assert.ok(a.count<b.count)
  }
  step(.02,.62)
  assert.ok(uniforms.water.value>0&&uniforms.water.value<1)
})

test('outward beads follow gravity in world space, then the stationary print washes away',()=>{
  const {marks,drops,strike,step}=setup((x,z)=>.17*x-.24*z)
  strike({a:Math.PI/2,side:-1,speed:7,impact:3})
  const {origin,motion}=drops.geometry.attributes
  let left=0,right=0
  for(let i=0;i<drops.geometry.instanceCount;i++){
    assert.ok(origin.getZ(i)*motion.getZ(i)>0)
    if(motion.getZ(i)<0)left++
    else right++
  }
  assert.ok(left>right&&right>0)
  const x=origin.getX(0),y=origin.getY(0),z=origin.getZ(0)
  const vx=motion.getX(0),vy=motion.getY(0),vz=motion.getZ(0)
  const buffer=marks.geometry.attributes.position.data
  const version=buffer.version
  const t=.06
  step(t,1)
  close(origin.getX(0),x+t*vx)
  close(origin.getY(0),y+t*vy-4.905*t*t)
  close(origin.getZ(0),z+t*vz)
  close(motion.getY(0),vy-9.81*t)
  step(.54,1)
  assert.ok(marks.visible&&!drops.visible)
  assert.equal(buffer.version,version)
  step(2,1)
  assert.ok(!marks.visible&&!drops.visible)
})

test('fixed storage survives repeated landings and resets to the same seeded splash',()=>{
  const {scene,drops,marks,strike,clear}=setup()
  for(const mesh of scene.children)assert.ok(mesh.material.depthTest&&!mesh.material.depthWrite)
  const {origin}=drops.geometry.attributes
  const buffer=marks.geometry.attributes.position.data.array
  const landing={speed:6,impact:6,landing:true}
  strike(landing)
  const n=drops.geometry.instanceCount
  const first=origin.array.slice(0,n*4)
  for(let i=0;i<80;i++)strike({...landing,x:i/10})
  assert.equal(scene.children.length,2)
  assert.equal(marks.geometry.attributes.position.data.array,buffer)
  assert.equal(marks.geometry.drawRange.count,marks.geometry.index.count)
  assert.ok(drops.geometry.instanceCount<=origin.count&&origin.count<=160)
  clear()
  strike(landing)
  assert.equal(drops.geometry.instanceCount,n)
  assert.deepEqual(origin.array.slice(0,n*4),first)
})
