import * as T from 'three'
import {installInversion} from './hyde-inversion.js'
import {car} from './car.js'
import {pose} from './driving.js'
import {radioBus} from './audio.js'

function texture(size,draw){
  const canvas=document.createElement('canvas')
  canvas.width=size;canvas.height=size
  draw(canvas.getContext('2d'),size)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return map
}

function shield(id){
  return texture(256,ctx=>{
    ctx.fillStyle='#e9f6ea'
    ctx.fillRect(0,0,256,256)
    ctx.fillStyle='#14c5cb'
    ctx.fillRect(0,0,256,32)
    ctx.fillStyle='#122345'
    ctx.fillRect(0,192,256,64)
    ctx.textAlign='center'
    ctx.font='900 italic 85px Arial'
    ctx.fillText('POLICE',128,155,236)
    ctx.fillStyle='#ffd288'
    ctx.font='bold 48px monospace'
    ctx.fillText('TIDE  0'+(id+1),128,240)
  })
}

let glow
function patrol(scene,id,weather){
  const obj=car(0x102449,1,201+id,weather)
  const decal=new T.MeshBasicMaterial({map:shield(id)})
  const lights=[]
  function box(x,y,z,w,h,d,material){
    const part=new T.Mesh(new T.BoxGeometry(w,h,d),material)
    part.position.set(x,y,z)
    obj.add(part)
    return part
  }
  box(0,1.419,.22,1.28,.066,.26,new T.MeshPhongMaterial({color:0x172133}))
  glow??=texture(64,ctx=>{
    const g=ctx.createRadialGradient(32,32,0,32,32,32)
    g.addColorStop(0,'white');g.addColorStop(.19,'#ffffff80');g.addColorStop(1,'#ffffff00')
    ctx.fillStyle=g;ctx.fillRect(0,0,64,64)
  })
  for(const sign of [-1,1]){
    const side=new T.Mesh(new T.PlaneGeometry(1.48,.36),decal)
    side.position.set(.97*sign,.626,-.018)
    side.rotation.y=sign*Math.PI/2
    obj.add(side)
    const color=sign<0?0x22dcff:0xffac39
    const lens=new T.MeshBasicMaterial({color})
    const bar=box(.33*sign,1.513,.22,.59,.123,.226,lens)
    const flare=new T.Sprite(new T.SpriteMaterial({map:glow,color,blending:T.AdditiveBlending,depthWrite:false}))
    flare.position.copy(bar.position)
    flare.scale.setScalar(2.1)
    obj.add(flare)
    lights.push({lens,flare,sign,color})
  }
  const materials=new Map()
  obj.traverse(child=>{
    const m=child.material
    if(m&&!m.isShaderMaterial)materials.set(m,{opacity:m.opacity,transparent:m.transparent})
  })
  installInversion(scene,obj)
  scene.add(obj)
  let lastFade=1
  return {obj,update(unit,time,reduced,active,fade){
    pose(unit)
    obj.userData.drive(1/60,unit.velocity,unit.next?Math.sin(unit.next.a-unit.lane.a)*.6:0,0)
    if(fade!==lastFade){
      for(const [m,original] of materials){
        m.transparent=fade<1||original.transparent
        m.opacity=original.opacity*fade
      }
      lastFade=fade
    }
    for(const {lens,flare,sign,color} of lights){
      const pulse=!active?0:reduced?.72:.58+.42*sign*Math.sin(time*9+id*2)
      lens.color.setHex(color).multiplyScalar(.18+1.8*pulse)
      flare.visible=active
      flare.material.opacity=.83*pulse*fade
    }
  }}
}

// One spatial two-tone voice follows the nearest car. A low syncopated
// pulse enters as more units arrive. Both use the existing master and mute.
function voices(){
  const bus=radioBus()
  if(!bus)return
  const ctx=bus.context
  const pan=ctx.createStereoPanner()
  pan.connect(bus)
  function voice(type,destination){
    const source=ctx.createOscillator(),level=ctx.createGain()
    level.gain.value=0
    source.type=type
    source.connect(level).connect(destination)
    source.start()
    return {source,set(hz,gain){
      source.frequency.setTargetAtTime(hz,ctx.currentTime,.065)
      level.gain.setTargetAtTime(gain,ctx.currentTime,.04)
    }}
  }
  const beacon=voice('triangle',pan),bass=voice('sine',bus)
  return {update(time,d,bearing,level,inside){
    pan.pan.setTargetAtTime(Math.sin(bearing)*.91,ctx.currentTime,.05)
    const wave=Math.sin(time*(4+level*1.25))
    beacon.set(558+118*wave,(inside?.048:.081)*Math.max(0,1-d/96)**2)
    const beat=time*4
    bass.set([73.4,110,98,73.4][Math.floor(beat/2)%4],
      (level-1)*.026*Math.exp(-5*(beat%1))*(d<66?1:.45))
  },stop(){
    for(const v of [beacon,bass]){
      v.set(120,0)
      v.source.stop(ctx.currentTime+.16)
    }
  }}
}

function panel(){
  const root=document.createElement('aside')
  root.id='patrolStatus'
  root.innerHTML=`<svg viewBox="-22 -22 44 44" aria-hidden="true">
    <circle r="19" fill="none" stroke="currentColor" stroke-opacity=".36"/>
    <path d="M-12 0H-7L-4 -6L0 8L4 -6L7 0H12" fill="none" stroke="currentColor" stroke-width="2"/>
    <path id="tidePointer" d="M0 -22L5 -14L0 -16L-5 -14Z" fill="currentColor"/>
    </svg><div><b role="status"></b><span></span></div><output aria-live="off"></output><u></u>`
  document.body.append(root)
  const [pointer,title,detail,range,bar]=['#tidePointer','b','span','output','u'].map(s=>root.querySelector(s))
  const set=(node,value)=>{if(node.textContent!==value)node.textContent=value}
  return ({level,caught,lock,lost,age,nearest,d,bearing,remaining,reduced})=>{
    root.hidden=!remaining&&!level
    if(root.hidden)return
    const ending=!level
    const closing=lock>0&&!lost
    root.style.color=ending||lost>30?'#81eee4':closing?'#ffac83':'#ffcf72'
    set(title,ending?(caught?'Caught · released':'Signal clear'):['','Local patrol','District pursuit','Citywide pursuit'][level])
    set(detail,ending?'Free roam · '+Math.ceil(remaining/60)+'s grace':
      closing?'Keep moving · catch in '+Math.ceil((330-lock)/60)+'s':
      lost>30?'Out of range · clear in '+Math.ceil((480-lost)/60)+'s':
      'Break contact for 8s')
    set(range,level&&nearest?Math.round(d)+' m':'')
    pointer.style.display=level&&nearest?'':'none'
    pointer.setAttribute('transform','rotate('+Math.round(bearing*180/Math.PI)+')')
    bar.style.width=100*(ending?remaining/480:closing?lock/330:lost>30?lost/480:1-age/3300)+'%'
    bar.hidden=reduced
  }
}

export function createDispatchView(scene,camera,weather){
  const pool=[]
  const forward=new T.Vector3()
  let show,synth
  function update(unit,time,reduced,active,fade){
    const model=pool[unit.id]??=patrol(scene,unit.id,weather)
    unit.obj=model.obj
    unit.obj.visible=true
    unit.obj.position.copy(unit.p)
    unit.p=unit.obj.position
    model.update(unit,time,reduced,active,fade)
  }
  function outOfView(p){
    camera.getWorldDirection(forward)
    const x=p.x-camera.position.x,z=p.z-camera.position.z
    const margin=.75/Math.hypot(1,Math.tan(camera.fov*Math.PI/360)*camera.aspect)
    return x*forward.x+z*forward.z<margin*Math.hypot(x,z)-3
  }
  function present(state,p,time,ready,inside,reduced){
    const {nearest,level,d}=state
    camera.getWorldDirection(forward)
    const bearing=nearest?Math.atan2(nearest.p.x-p.x,p.z-nearest.p.z)-Math.atan2(forward.x,-forward.z):0
    if(level||state.remaining||show){
      show??=panel()
      show({...state,bearing,reduced})
    }
    if(!ready||!nearest||!level){
      synth?.stop()
      synth=null
    }else{
      synth??=voices()
      synth?.update(time,d,bearing,level,inside)
    }
  }
  return {update,outOfView,present}
}
