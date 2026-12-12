import {hydeFrontages,hydeGround,hydePlots,isHydeFrontageBlock} from '../src/hyde-frontages.js'
import {Raycaster,Scene,Vector3} from 'three'
import {pavementRise} from '../src/street-surface.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { height, ground, wall, parks, windingCenter, pathCenter, block } from '../src/world.js'
import { streetGeometry } from '../src/street-mesh.js'
import { palomaGround } from '../src/paloma-layout.js'
import { cafeGround } from '../src/cafe-layout.js'

test('Russian Hill to the pier is continuous and downhill after the crest',()=>{
  let previous = Infinity
  for(let z=70;z>=-368;z-=.25){
    assert.ok(!wall(0,z,.4), 'on foot at '+z)
    assert.ok(height(0,z)<=previous, 'terrain at '+z)
    assert.ok(Math.abs(ground(0,z)-ground(0,z+.25))<.16)
    previous=height(0,z)
  }
  assert.equal(ground(0,-360),.15)
  assert.ok(height(0,70)>50)
})

test('a car can reach the promenade but cannot enter the boardwalk',()=>{
  for(let z=71;z>=-285;z--)
    assert.ok(!wall(1.1,z,2.2))
  for(let z=-287;z>=-370;z--)
    assert.ok(wall(0,z,2.2))
})

test('the Hyde crossing rises smoothly to meet the promenade between flared curbs',()=>{
  for(const x of [-3,-1.99,0,3]){
    assert.equal(ground(x,-286),0)
    assert.equal(ground(x,-287),.075)
    assert.equal(ground(x,-288),.15)
  }
  for(const x of [-4,4])assert.equal(ground(x,-286),.15)
})

test('the promenade runs along the shore and rails bound the pier',()=>{
  for(let x=-290;x<=290;x++)
    assert.ok(!wall(x,-290,.4))
  for(const x of [-7,7]) assert.ok(wall(x,-314,.4))
  assert.ok(wall(0,-370,.4))
  assert.ok(!wall(0,-368,.4))
})

test('park paths are accessible, houses and outer edges remain solid',()=>{
  assert.ok(!wall(-30,-30,.4))
  assert.ok(wall(-30,30,.4))
  assert.ok(wall(-300,0,.4))
  assert.ok(!wall(0,300,.4))
  assert.ok(wall(0,492,.4))
  assert.ok(wall(150,300,.4))
})

test('grade transitions stay smooth under both axles in both directions',()=>{
  for(const x of [1.1-.829,1.1+.829,-3.4]) {
    for(let z=-275;z<290;z+=.125) {
      const y=ground(x,z)
      const before=ground(x,z-1.38), after=ground(x,z+1.38)
      assert.ok(Math.abs((before+after)/2-y)<.017,'axle midpoint at '+z)
      const slopeChange=ground(x,z+.5)+ground(x,z-.5)-2*y
      assert.ok(Math.abs(slopeChange)<.004,'grade at '+z)
    }
  }
  assert.ok(height(0,30)-height(0,29)>.295)
  assert.ok(height(0,71)>height(0,69) && height(0,73)>height(0,76))
})

test('curb ramps meet the crosswalks on all sides and rise to the sidewalk',()=>{
  for(const sx of [-1,1]) for(const sz of [-1,1]) for(const across of [true,false]){
    for(let i=0;i<=20;i++){
      const run=i/10
      const x=sx*(across?8+run:10), z=60+sz*(across?10:8+run)
      assert.ok(!wall(x,z,.4))
      assert.ok(Math.abs(ground(x,z)-height(x,z)-run*.075)<1e-6)
    }
  }
})

test('both west garden drives take a coupe through four bends and level out at the crossings',()=>{
  for(const b of [-30,-90]){
    const peaks=[-15,-5,5,15].map(t=>windingCenter(b+t))
    assert.ok(peaks[0]>-28 && peaks[1]<-33 && peaks[2]>-27 && peaks[3]<-32)
    assert.ok(wall(-44,b+4.6,.2),'retaining wall')
    for(let k=-18;k<18;k+=.125) assert.ok(!wall(pathCenter(30,k),b+k,.4),'east path')
  }
  let lastHeading=0
  for(let j=0;j<=2400;j++) {
    const z=-j*.05, x=windingCenter(z)
    const heading=Math.atan((windingCenter(z+.025)-windingCenter(z-.025))/.05)
    const length=Math.hypot(windingCenter(z+.05)-x,.05)
    assert.ok(!wall(x,z,2.2),'coupe clearance at '+z)
    assert.ok(Math.abs(heading-lastHeading)/length<.39,'turn radius at '+z)
    assert.ok(Math.abs(ground(x,z)-ground(windingCenter(z+.05),z+.05))/length<.3,'grade at '+z)
    lastHeading=heading
    for(const side of [-1,1]) for(const end of [-2.3,2.3]){
      const px=x+side*Math.cos(heading)+end*Math.sin(heading)
      const pz=z-side*Math.sin(heading)+end*Math.cos(heading)
      assert.ok(Math.abs(px-windingCenter(pz))<4.25 && !wall(px,pz,.1))
    }
  }
})

test('rendered triangles agree with sampled ground on streets and sidewalks',()=>{
  const meshes=streetGeometry(parks)
  for(const kind of ['asphalt','sidewalk','brick','white','yellow','rail','cover','drain','tactile','gutter','patch']){
    const mesh=meshes.get(kind)
    const pos=mesh.attributes.position.array, index=mesh.index.array
    if(kind==='white'||kind==='yellow'){
      const {uv1,color,position}=mesh.attributes
      assert.equal(uv1.count,position.count)
      assert.equal(color.count,position.count)
      assert.ok(uv1.array.every(Number.isFinite))
      for(let i=0;i<uv1.count;i++) assert.ok(uv1.getX(i)>=0 && uv1.getX(i)<=1)
      if(kind==='white') assert.ok(color.array.some(value=>value<200))
    }
    let worst=0
    for(let i=0;i<index.length;i+=3){
      const a=3*index[i], b=3*index[i+1], c=3*index[i+2]
      const x=(pos[a]+pos[b]+pos[c])/3, z=(pos[a+2]+pos[b+2]+pos[c+2])/3
      const y=(pos[a+1]+pos[b+1]+pos[c+1])/3
      // The concrete continues under both shops. The café and Paloma layout
      // checks compare their exposed ramps and floors with the walking height.
      if(kind==='sidewalk' && (cafeGround(x,z,y)!==y || palomaGround(x,z,y)!==y))continue
      // Retaining walls and stair treads sit on top of the original paving.
      if(kind==='sidewalk' && isHydeFrontageBlock(block(x),block(z)) &&
        hydeGround(x,z,block(z))!==undefined)continue
      if(kind==='sidewalk' && parks.has(block(x)+','+block(z))){
        // Exclude the concrete substrate underneath the gardens.
        if(Math.max(Math.abs(x-block(x)),Math.abs(z-block(z)))<=18) continue
        if(Math.abs(x-windingCenter(z))<4.25) continue
      }
      worst=Math.max(worst,Math.abs(y-ground(x,z)))
    }
    const tolerance=kind==='asphalt'||kind==='brick' ? .007 : .018
    assert.ok(worst<tolerance,kind+' maximum centroid error '+worst+' m')
  }
})

test('Hyde frontage treads meet the walking surface and leave the through sidewalks clear',()=>{
  const scene=new Scene()
  hydeFrontages(scene)
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  let count=0
  for(const blockZ of [-210,-150])for(const side of [-1,1]){
    for(const lot of hydePlots(side*30,blockZ).filter(Boolean)){
      count++
      for(const {from,to,top} of lot.treads){
        const x=side*(from+to)/2, z=lot.door
        ray.ray.origin.set(x,top+3,z)
        const [hit]=ray.intersectObjects(scene.children)
        assert.ok(hit && Math.abs(hit.point.y-ground(x,z))<.00001)
        assert.ok(!wall(x,z,.4),'clear entry stairs')
      }
      const wing=lot.wings[0]
      assert.ok(wall(side*(wing.from+wing.to)/2,(wing.front+wing.back)/2,.4))
    }
    for(let z=blockZ-26;z<=blockZ+26;z+=.25){
      const x=side*11.4
      assert.ok(!wall(x,z,.4), 'clear through sidewalk')
      const curb=Math.abs(z-blockZ)<=22 ? pavementRise(x,z,block(x),blockZ) : 0
      assert.ok(Math.abs(ground(x,z)-height(x,z)-curb)<.00001)
    }
  }
  assert.equal(count,10)
})
