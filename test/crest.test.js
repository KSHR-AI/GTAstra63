import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {height,ground,wall} from '../src/world.js'
import {cornerVine} from '../src/corner-vine.js'

test('the Unreal pilot and browser share the grade on both sides of the crest',()=>{
  const source=readFileSync(new URL('../unreal/AstraPilot/Source/AstraPilot/Hill.h',import.meta.url),'utf8')
  function series(name){
    const values=source.split(name+'[] = {')[1].split('}')[0].split(',').map(Number)
    assert.ok(values.every(Number.isFinite))
    return values
  }
  // A sample eight metres from a junction lies exactly on the straight
  // grade. Check both ends of each grade without reimplementing its curves.
  function grades(positions,elevations){
    assert.equal(positions.length,elevations.length)
    const samples=[]
    for(let i=1;i<positions.length;i++){
      const a=positions[i-1],b=positions[i],dy=elevations[i]-elevations[i-1]
      for(const p of [a+8,b-8])samples.push([p,elevations[i-1]+dy*(p-a)/(b-a)])
    }
    return samples
  }
  const rows=grades(series('Rows'),series('Elevations'))
  const columns=grades(series('Columns'),series('Ridge'))
  for(const [x,scale] of columns)for(const [z,h] of rows){
    assert.ok(Math.abs(height(x,z)-h*scale)<1e-8,`grade mismatch at ${x}, ${z}`)
  }
})

test('the corner vine stays rooted inside the lot and gives walkers overhead clearance',()=>{
  const {geometry}=cornerVine(height)
  const {position,normal,color}=geometry.attributes
  assert.ok(position.count/3<=11000)
  assert.ok(normal.array.every(Number.isFinite) && color.array.every(Number.isFinite))
  let rooted=false,overhang=false
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    const clearance=y-ground(x,z)
    if(wall(x,z)){
      if(clearance<0)rooted=true
    }else{
      assert.ok(clearance>2.1)
      overhang=true
    }
  }
  assert.ok(rooted && overhang)
})
