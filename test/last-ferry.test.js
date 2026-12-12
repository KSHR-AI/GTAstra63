import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lastFerry} from '../src/last-ferry.js'

test('Last Ferry can start on any frame and reuses the same artwork across loops',t=>{
  const {document,Path2D}=globalThis
  t.after(()=>{
    if(document)globalThis.document=document
    else delete globalThis.document
    if(Path2D)globalThis.Path2D=Path2D
    else delete globalThis.Path2D
  })
  let sheets=0
  const placements=[]
  const context=new Proxy({
    createLinearGradient:()=>({addColorStop(){}}),
    createRadialGradient:()=>({addColorStop(){}}),
    translate:(x,y)=>placements.push([x,y]),
    drawImage:(image,...coords)=>placements.push([image.id,...coords]),
    ellipse:(x,y,rx,ry)=>assert.ok(rx>=0&&ry>=0),
    arc:(x,y,r)=>assert.ok(r>=0)
  },{get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({id:++sheets,getContext:()=>context})}
  globalThis.Path2D=class {}
  const {canvas,draw}=lastFerry()
  const count=sheets
  assert.deepEqual([canvas.width,canvas.height],[1056,480])
  function frame(time){
    placements.length=0
    draw(time)
    return placements.slice()
  }
  const title=frame(0)
  assert.ok(title.length>0)
  for(const time of [4,12,16,20,26,28,32,34,35.5]){
    const snapshot=frame(time)
    assert.notDeepEqual(snapshot,title)
    frame(0)
    assert.deepEqual(frame(time+36),snapshot)
  }
  assert.deepEqual(frame(36),title)
  assert.equal(sheets,count)
})
