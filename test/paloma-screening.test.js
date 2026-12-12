import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene,Vector3,Raycaster} from 'three'
import {paloma,auditoriumLayer} from '../src/paloma.js'
import {houseX,houseY,houseZ} from '../src/paloma-layout.js'
import {ground} from '../src/world.js'
import {screening} from '../src/screening.js'
import {surfaceAt} from '../src/foot-audio.js'
import {createCinemaAudio} from '../src/cinema-audio.js'

test('only generate the room on approach, then reuse it and its film on return',()=>{
  const scene=new Scene(),show=paloma(scene)
  const camera=new PerspectiveCamera(),cinema=screening(camera)
  const hall=()=>scene.getObjectByName('Paloma · auditorium')
  const draw=()=>show(camera,0,null,cinema,true)
  draw()
  assert.equal(hall(),undefined)
  camera.position.set(houseX+2,houseY+1.6,houseZ+4.93)
  draw()
  const first=hall()
  const film=first.getObjectByName('Last Ferry')
  assert.ok(film.layers.isEnabled(auditoriumLayer))
  assert.ok(film.layers.isEnabled(0))
  scene.updateMatrixWorld()
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.4)
  for(const [u,v] of [[1.8,2],[1.9,4.93],[1.8,7],[5,4.93],[7.3,2],[7.3,7.5]]){
    const x=houseX+u,z=houseZ+v
    ray.ray.origin.set(x,houseY+.25,z)
    const hit=ray.intersectObject(first)[0]
    assert.ok(Math.abs(hit.point.y-ground(x,z))<.003)
    assert.equal(surfaceAt(x,z,true),'carpet')
  }
  camera.position.x-=25
  draw()
  assert.equal(first.visible,false)
  camera.position.x+=25
  draw()
  assert.equal(hall(),first)
  assert.equal(first.visible,true)
})

test('all three cinema views keep the projected frame on screen after a resize',()=>{
  const camera=new PerspectiveCamera(60,16/9,.06,2000)
  const cinema=screening(camera)
  cinema.begin()
  const positions=new Set()
  for(let i=0;i<3;i++){
    for(const aspect of [16/9,16/10,4/3,9/16]){
      camera.aspect=aspect
      camera.updateProjectionMatrix()
      cinema.follow()
      camera.updateMatrixWorld()
      positions.add(camera.position.x)
      for(const y of [.8,3.9])for(const z of [1.52,8.34]){
        const v=new Vector3(houseX+9.30,houseY+y,houseZ+z).project(camera)
        assert.ok(Math.abs(v.x)<1&&Math.abs(v.y)<1&&v.z<1,JSON.stringify(v))
      }
    }
    cinema.cycle()
  }
  assert.equal(positions.size,3)
})

test('house lights and projection clock continue across camera changes, dim and relight',()=>{
  const cinema=screening()
  cinema.advance(16)
  cinema.begin()
  assert.equal(cinema.seconds,0)
  assert.equal(cinema.lightsDown,0)
  cinema.advance(.6)
  assert.ok(cinema.lightsDown>0&&cinema.lightsDown<1)
  cinema.cycle()
  cinema.advance(35.5)
  assert.ok(Math.abs(cinema.seconds-.1)<1e-6)
  assert.equal(cinema.lightsDown,1)
  cinema.end()
  cinema.advance(1)
  assert.equal(cinema.active,false)
  assert.equal(cinema.lightsDown,0)
  assert.ok(Math.abs(cinema.seconds-1.1)<1e-6)
})

test('the score follows the picture across decoding, the loop seam, restart, mute and return',async t=>{
  const doc=globalThis.document
  t.after(()=>{if(doc)globalThis.document=doc;else delete globalThis.document})
  const sources=[]
  let decodes=0
  globalThis.document={querySelector:()=>({content:{firstElementChild:{getAttribute:()=>'data:audio/mpeg;base64,AQ=='}}})}
  const context={
    currentTime:0,
    async decodeAudioData(){decodes++;return {duration:36}},
    createBufferSource(){
      const src={connect(node){this.node=node},start(t,offset){this.offset=offset},stop(){this.stopped=true}}
      sources.push(src)
      return src
    }
  }
  const audio=createCinemaAudio(context,{},{
    gain:()=>({gain:{}}),lowpass:level=>({level,frequency:{}}),target:(param,n)=>{param.value=n}
  })
  const p={x:houseX+2,z:houseZ+4.93},cinema=screening()
  assert.equal(audio({x:0,z:0},cinema),0)
  assert.equal(decodes,0)
  cinema.advance(35)
  assert.equal(audio(p,cinema),1)
  await new Promise(resolve=>setImmediate(resolve))
  cinema.advance(.55)
  audio(p,cinema)
  assert.equal(sources[0].offset,35.55)
  assert.equal(sources[0].loopEnd,36)
  cinema.advance(4)
  context.currentTime+=4
  audio(p,cinema)
  assert.equal(sources.length,1)
  cinema.begin()
  audio(p,cinema)
  assert.ok(sources[0].stopped)
  assert.equal(sources[1].offset,0)
  audio()
  assert.ok(sources[1].stopped)
  context.currentTime+=9
  audio(p,cinema)
  assert.equal(sources[2].offset,0)
  assert.equal(decodes,1)
  cinema.end()
  audio({x:0,z:0},cinema)
  assert.ok(sources[2].stopped)
})
