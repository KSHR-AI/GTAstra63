import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {jadeAddress} from '../src/jade-layout.js'
import {buildings} from '../src/buildings.js'
import {staticView} from '../src/visibility.js'

// Use the eastern blocks' actual plot spacing and two building uses.
function district(t){
  const original=globalThis.document
  t.after(()=>{
    if(original===undefined)delete globalThis.document
    else globalThis.document=original
  })
  const walls=new Set()
  const ctx={createLinearGradient:()=>({addColorStop(){}}),save(){},translate(){},rotate(){},
    beginPath(){},rect(){},clip(){},restore(){},fillText(){},putImageData(){},
    fillRect(x,y,w,h){if(x===0 && y===0 && w===512 && h===200)walls.add(this.fillStyle)},
    getImageData:()=>({data:new Uint8ClampedArray(0)})}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const sites=[]
  for(const i of [90,150,210,270])for(let j=-30;j<=270;j+=60){
    if(i===150 && j===90)continue
    const shop=i>=150 || j===90
    for(const s of [-1,1]){
      for(const dx of [-10.4,0,10.4])
        sites.push({x:i+dx,z:j+s*10.4,y:0,angle:s===1?0:Math.PI,downtown:true,shop})
      sites.push({x:i+s*10.4,z:j,y:0,angle:s*Math.PI/2,downtown:true,shop})
    }
  }
  const scene=new Scene()
  buildings(scene,sites)
  return {scene,sites,walls}
}

test('downtown keeps eight shared atlases and varied roof heights within its shell budget',t=>{
  const {scene,sites,walls}=district(t)
  const shells=scene.children.filter(m=>m.userData.streetReflection)
  assert.equal(shells.length,8)
  assert.equal(scene.children.length,16)
  assert.equal(new Set(scene.children.map(m=>m.material.map)).size,8)
  assert.ok(walls.size>=8)
  const heights=new Set()
  let triangles=0
  for(const shell of shells){
    const {width,height}=shell.material.map.image
    assert.deepEqual([width,height],[512,1024])
    assert.ok(shell.material.userData.nightReflection)
    heights.add(Math.round(shell.geometry.boundingBox.max.y))
    triangles+=shell.instanceMatrix.count*shell.geometry.index.count/3
  }
  assert.ok(heights.size>=7)
  assert.ok(Math.max(...heights)-Math.min(...heights)>21)
  const ordinary=sites.filter(({x,z})=>!jadeAddress(x,z))
  assert.equal(sites.length-ordinary.length,12)
  assert.ok(triangles/ordinary.length<850)
  const volumes=staticView(scene).walls
  assert.equal(volumes.length,ordinary.length)
  assert.ok(new Set(volumes.map(v=>Math.round(v.max.y*2))).size>28)
})

test('crown triangles stay inside the footprint and leave the room atlas untouched',t=>{
  const {scene}=district(t)
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  for(const shell of scene.children.filter(m=>m.userData.streetReflection)){
    const {index,attributes:{position,uv,normal}}=shell.geometry
    assert.ok(normal.array.every(Number.isFinite))
    for(let i=0;i<position.count;i++){
      assert.ok(Math.abs(position.getX(i))<5.13 && Math.abs(position.getZ(i))<5.56)
      const x=512*uv.getX(i),y=1024*(1-uv.getY(i))
      assert.ok(x>=0 && x<=512 && y>=0 && y<=1024)
      assert.ok(x<106 || y<407 || y>593)
    }
    for(let i=0;i<index.count;i+=3){
      a.fromBufferAttribute(position,index.getX(i))
      b.fromBufferAttribute(position,index.getX(i+1)).sub(a)
      c.fromBufferAttribute(position,index.getX(i+2)).sub(a)
      assert.ok(b.cross(c).lengthSq()>1e-14)
    }
  }
})
