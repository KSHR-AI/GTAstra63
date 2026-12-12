import {lens} from './lens.js'
import {createTour} from './tour.js'
import {atmosphere} from './sky'
import {replay,stress,replayView} from './replay'
import * as T from 'three'
import {world,height,ground,wall,clamp,parks,windingCenter} from './world'
import {person} from './person'
import {car} from './car'
import {sound,mix} from './audio'
import {drive,recording,trafficSeed,createRecorder} from './recording.js'
import {registerOffline,BUILD_ID} from './offline.js'
import {snapshot,loadSave,writeSave} from './saves.js'
import {createController,setupSettings} from './settings.js'
import {createTraffic,clearance,parkedZ} from './traffic.js'
import {pose,followGrade,beginTransfer,stepTransfer,passage,sitInCar} from './driving.js'
import {hud} from './hud'
import {setupGraphics} from './graphics.js'

const $=s=>document.querySelector(s),V=T.Vector3
const pack=$('#pack')
function displayPack(status){
 pack.hidden=status==='development'
 pack.querySelector('output').textContent=({
  installing:'Downloading…',ready:'Ready for offline play',failed:'Online only',unsupported:'Online only'
 })[status]??''
}
registerOffline().then(displayPack)
displayPack(window.astraOffline)
const canvas=document.createElement('canvas')
const context=canvas.getContext('webgl2',{antialias:true})
if(!context){
 $('#loading').textContent='Enable WebGL 2 and hardware acceleration to play Grand Theft Astra 6.3.'
 $('#loading').style.font='600 18px Arial'
 throw new Error('WebGL 2 unavailable')
}
const renderer=new T.WebGLRenderer({canvas,context})
document.body.append(renderer.domElement)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
const scene=new T.Scene(), camera=new T.PerspectiveCamera(60,1,.06,2000)
const params=new URLSearchParams(location.search)
const graphicsButton=setupGraphics(scene,camera,renderer,params,replay||drive)
if(replay||drive)document.body.classList.add('clean')

const light=atmosphere(scene)
world(scene)
const player=person(),cars=[],crowd=[],keys=new Set()
scene.add(player)
const touring=params.has('tour')
const scripted=!!replay||drive||touring
const spawn=drive?null:params.get('view')
const views={pier:[0,-350],market:[0,-293],turns:[-30,3],wharf:[0,-282],hyde:[0,60],downtown:[120,80]}
const [startX,startZ]=Object.hasOwn(views,spawn)?views[spawn]:[-1.6,74]
player.position.set(startX,ground(startX,startZ)+.02,startZ)
player.visible=!replay
let transfer=null, cameraRange=4.7, steering=0, lookDelay=0

let ride=null,yaw=spawn==="pier"?1.06:spawn==="market"?Math.PI:0,pitch=.155,speed=0,time=0,jump=0,vertical=0,ammo=12,reload=0,aim=0,fire=0,step=0
player.rotation.y=-yaw
const colors=[0xf2aa24,0x356893,0xe9e9dd,0x8d3038,0x294642,0x19202e]
function addCar(x,z,a,variant,color,auto=0){
 const obj=car(color,variant)
 obj.position.set(x,0,z);scene.add(obj)
 const c={obj,p:obj.position,a,auto,variant}
 cars.push(c);pose(c)
}
addCar(1.1,71.7,0,0,0xf0a222)
for(let lane=0;lane<(stress?2:1);lane++)for(let i=0;i<9;i++){
 const x=i*60-240, offset=lane*38
 for(const s of [-1,1]){
 addCar(x+s*6.6,parkedZ((i*73+240+offset)%480-210+s*5),s>0?0:Math.PI,i%2,colors[(i+2)%6])
 addCar(x+s*3.4,(i*127+325+offset+s*84)%520-260,s>0?0:Math.PI,i%3,colors[i%6],6+i%4)
 addCar((i*151+275+offset+s*94)%500-250,x+s*3.2,s*Math.PI/2,(i+1)%3,colors[(i+1)%6],7+i%3)
 for(let j=0;j<4;j++) pedestrian(x+s*10.7,j*125-160+offset+i*9,s)
 }
}
function pedestrian(x,z,dir){
 const obj=person(crowd.length%6+1)
 scene.add(obj);obj.position.set(x,0,z)
 crowd.push({obj,p:obj.position,dir,panic:0})
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const traffic=createTraffic({cars,crowd,pose,seed:trafficSeed})
const walkers=crowd.map(({p,dir})=>({start:p.clone(),dir}))
const state=()=>({cars,player,ride,yaw,pitch,time})
const initial=snapshot(state())
initial.player={x:-1.6,z:74}
initial.yaw=0
let paused=false,lost=false,pad=null
const controller=createController()
let grade=followGrade(player.position,yaw,false)

function restore(data){
 if(!data)return false
 if(transfer)transfer.car.obj.userData.door(transfer.side,0)
 transfer=null
 scene.add(player)
 player.visible=true
 player.rotation.set(0,-data.yaw,0)
 const {x,z}=data.player
 player.position.set(x,ground(x,z)+.02,z)
 cars.forEach((c,i)=>{
  const {x,z,a,auto,velocity}=data.cars[i]
  c.p.set(x,0,z)
  Object.assign(c,{a,auto,velocity})
  pose(c)
  c.obj.userData.drive(1,0,0,0)
 })
 for(const n of crowd.splice(walkers.length))scene.remove(n.obj)
 crowd.forEach((n,i)=>{
  n.p.copy(walkers[i].start)
  n.dir=walkers[i].dir
  n.panic=n.stun=0
 })
 ride=cars[data.ride]??null
 yaw=data.yaw;pitch=data.pitch;time=data.time
 if(ride)sitInCar(player,ride,time)
 traffic.rebuild()
 speed=steering=jump=vertical=aim=step=fire=lookDelay=reload=0
 ammo=12
 cameraRange=ride?7.7:4.7
 grade=followGrade(ride?.p??player.position,yaw,!!ride)
 return true
}
const menu=setupSettings({
 enabled:!scripted&&!recording,graphics:graphicsButton,
 onPause(value){paused=value;clearInput();last=performance.now()},
 save:()=>transfer?'Finish entering or exiting the car first.':writeSave(state()),
 load:()=>restore(loadSave(cars.length)),hasSave:()=>!!loadSave(cars.length),
 reset:()=>restore(initial)
})
const {settings}=menu
const session=createRecorder({renderer,camera,scene,cars,player,build:BUILD_ID,settings,
 capabilities:recording?{
  samples:context.getParameter(context.SAMPLES),
  maxTextureSize:context.getParameter(context.MAX_TEXTURE_SIZE),
  supportsFloatBuffer:!!context.getExtension('EXT_color_buffer_float'),
  light:scene.userData.noon?'noon':'afternoon'
 }:undefined
})
function updateAudio(focus=document.hasFocus()&&!paused&&!lost&&!document.hidden){
 mix({p:ride?.p??player.position,yaw,ride,cars,speed,time,focus,volume:settings.volume})
}

function nearest(){
 let best=5.2,result
 for(const c of cars){const d=dist(player.position,c.p);if(d<best){best=d;result=c}}
 return result
}
function interact(){
 if(transfer||replay)return
 const vehicle=ride||nearest()
 if(!vehicle)return
 const route=passage(vehicle,ride?ride.p:player.position,cars,clearance)
 if(!route)return
 if(ride){
  scene.attach(player)
  transfer=beginTransfer(ride,player,route,false)
  ride=null
  sound('exit')
 }else{
  ride=vehicle
  if(ride.auto){
   pedestrian(route.outside.x,route.outside.z,ride.p.z<0?1:-1)
   crowd.at(-1).panic=5
  }
  ride.auto=ride.velocity=0
  transfer=beginTransfer(ride,player,route,true)
  yaw=ride.a;pitch=.19
  sound('enter')
 }
 steering=speed=jump=vertical=aim=0
}
function refill(){
 if(!reload&&ammo<12){reload=1;sound('reload')}
}
const beam=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xffe874}))
const flash=new T.Mesh(new T.IcosahedronGeometry(.12),new T.MeshBasicMaterial({color:0xfff49c}))
scene.add(beam,flash)
function shoot(){
 if(ride||transfer||fire>0||reload)return
 if(!ammo){refill();return}
 ammo--;fire=.21;aim=1.4;sound('shoot')
 player.rotation.y=-yaw;player.userData.animate(time,0,false,true)
 const start=player.userData.muzzle.getWorldPosition(new V())
 const dir=camera.getWorldDirection(new V()),end=new V()
 const ray=new T.Ray(camera.position,dir)
 for(let d=camera.position.distanceTo(player.position)-.6;d<110;d+=.24){
 ray.at(d,end)
 if(wall(end.x,end.z)||end.y<height(end.x,end.z))break
 const hit=cars.find(c=>dist(end,c.p)<1.3&&Math.abs(end.y-c.p.y-.75)<.8)
 if(hit){hit.auto=0;break}
 const npc=crowd.find(n=>n.obj.visible&&dist(end,n.p)<.52&&end.y>n.p.y&&end.y<n.p.y+1.9)
 if(npc){npc.stun=3;break}
 }
 for(const n of crowd)if(dist(n.p,player.position)<32||dist(n.p,end)<18)n.panic=4
 flash.position.copy(end);beam.geometry.setFromPoints([start,end]);beam.geometry.computeBoundingSphere()
 pitch=clamp(pitch-.025,-.65,.85)
}
const keyCode=e=>e.code||(/^[a-z]$/i.test(e.key)?'Key'+e.key.toUpperCase():e.key==='Shift'?'ShiftLeft':e.key)
function leap(){
 if(!ride&&!transfer&&!jump){vertical=6;sound('jump')}
}
onkeydown=e=>{
 if(e.repeat||scripted||window.astraReport||e.metaKey||e.ctrlKey||e.altKey)return
 if(menu.assigning){e.preventDefault();menu.bind(keyCode(e));return}
 if(e.key==='Escape'){e.preventDefault();menu.toggle();return}
 if(paused||lost||e.target.closest?.('button')&&keyCode(e)==='Space')return
 const command=menu.command(keyCode(e))
 if(!command)return
 if(command.startsWith('Arrow')||command==='Space')e.preventDefault()
 session?.input(command,true)
 if(command==='KeyG')return graphicsButton.click()
 if(command==='KeyH')document.body.classList.toggle('clean')
 sound('unlock');keys.add(command)
 if(command==='KeyE')interact()
 if(command==='Space')leap()
 if(command==='KeyR')refill()
 if(command==='KeyF')shoot()
}
onkeyup=e=>{
 if(scripted||paused)return
 const code=menu.command(keyCode(e))
 session?.input(code,false)
 keys.delete(code)
}
function clearInput(){
 if(!drive)keys.clear()
 session?.input('blur')
 updateAudio(false)
}
onblur=clearInput
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInput();last=performance.now()})
oncontextmenu=e=>{if(e.target===canvas)e.preventDefault()}
onmousedown=e=>{
 if(e.target!==canvas||window.astraReport||scripted||paused||lost||e.button===1)return
 sound('unlock')
 const code=e.button===0?'Fire':'Aim'
 session?.input(code,true)
 keys.add(code)
 if(code==='Fire')shoot()
}
onmouseup=e=>{
 if(scripted||paused)return
 const code=e.button===0?'Fire':'Aim'
 session?.input(code,false)
 keys.delete(code)
}
onmousemove=e=>{
 if(!scripted&&!paused&&!lost&&(keys.has('Aim')||keys.has('Fire')||document.pointerLockElement)){
  session?.look(e.movementX,e.movementY)
  lookDelay=1.2;yaw+=e.movementX*.004*settings.sensitivity
  pitch=clamp(pitch+e.movementY*.003*settings.sensitivity,-.65,.85)
 }
}
canvas.addEventListener('webglcontextlost',e=>{
 e.preventDefault()
 lost=true
 clearInput()
 const notice=document.createElement('div')
 notice.id='loading'
 notice.textContent='Restoring graphics…'
 document.body.append(notice)
})
canvas.addEventListener('webglcontextrestored',()=>{
 lost=false;last=performance.now()
 $('#loading')?.remove()
})
// Coupe, commuter and wagon share the same controls with different weight and grip.
const profiles=[
 {accel:12,braking:26,limit:39,turn:1},
 {accel:9.5,braking:22,limit:34,turn:1.05},
 {accel:8.2,braking:20,limit:31,turn:.87}
]
const held=(...list)=>list.some(k=>keys.has(k))
function update(dt){
 session?.beforeStep(keys,interact,pad)
 if(pad?.use)interact()
 if(pad?.jump)leap()
 if(pad?.rx||pad?.ry){
  yaw+=pad.rx*dt*2.6*settings.sensitivity
  pitch=clamp(pitch+pad.ry*dt*1.7*settings.sensitivity,-.65,.85)
  lookDelay=1.2
 }
 time+=dt
 fire=Math.max(0,fire-dt);aim=Math.max(0,aim-dt)
 if(reload){reload=Math.max(0,reload-dt);if(!reload)ammo=12}
 if(held('Fire'))shoot()
 beam.visible=flash.visible=fire>.095
 const aiming=!ride&&(aim>0||held('Aim'))
 const f=held('KeyW','ArrowUp')-held('KeyS','ArrowDown')||(ride?pad?.throttle:-(pad?.y??0))||0
 const r=held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')||pad?.x||0
 yaw+=dt*2.2*(held('KeyX')-held('KeyZ'))
 const p=ride?ride.p:player.position
 lookDelay=Math.max(0,lookDelay-dt)
 if(transfer){
 if(stepTransfer(transfer,player,dt,time)){
  transfer=null
  sound('close')
 }
 }else if(ride){
 const before=speed
 const handling=profiles[ride.variant]
 speed+=dt*f*(speed*f<0?handling.braking:handling.accel)
 speed=clamp(speed*Math.exp(-dt*(held('Space')||pad?.brake?5:f?.21:1.3)),-12,handling.limit)
 steering+=(r-steering)*(1-Math.exp(-dt*9))
 ride.a+=dt*steering*handling.turn*clamp(speed/5,-1,1)*(2.1-Math.abs(speed)*.024)
 if(!lookDelay&&!held('Aim','Fire','KeyX','KeyZ'))yaw+=Math.atan2(Math.sin(ride.a-yaw),Math.cos(ride.a-yaw))*(1-Math.exp(-dt*6))
 const next=p.clone().addScaledVector(new V(Math.sin(ride.a),0,-Math.cos(ride.a)),speed*dt)
 const barrier=wall(next.x,next.z,2.2)
 if(barrier||traffic.blocked(next,ride)){
 session?.collision(barrier?'wall':'car')
 if(Math.abs(speed)>4)sound('crash')
 speed*=-.32
 }else p.copy(next)
 pose(ride)
 ride.obj.userData.drive(dt,speed,steering,clamp((speed-before)/dt,-24,14))
 }else{
 const move=new V(r,0,-f).normalize().applyAxisAngle(new V(0,1,0),-yaw)
 speed=Math.min(1,Math.hypot(r,f))*(held('ShiftLeft','ShiftRight')||pad?.sprint?9:4.8)
 if(aiming)player.rotation.y=-yaw
 else if(speed)player.rotation.y=Math.atan2(-move.x,-move.z)
 for(const axis of ['x','z']){
 const v=p[axis];p[axis]+=move[axis]*speed*dt
 if(wall(p.x,p.z,.4)||(!jump&&cars.some(c=>clearance(p,c)<1.28)))p[axis]=v
 }
 const airborne=jump>0
 vertical-=17*dt;jump=Math.max(0,jump+vertical*dt)
 if(!jump){vertical=0;if(airborne)sound('land')}
 p.y=ground(p.x,p.z)+jump+.02
 if(speed&&!jump&&time>step){sound('step');step=time+(speed>6?.18:.29)}
 const strideX=-Math.sin(player.rotation.y),strideZ=-Math.cos(player.rotation.y)
 const slope=ground(p.x+strideX,p.z+strideZ)-ground(p.x,p.z)
 player.userData.animate(time,speed,jump>0,aiming,slope)
 }
 traffic.update({dt,time,ride,transfer,p,camera,replay})
 const focus=p.clone();focus.y+=ride?1.25:1.16
 const right=new V(Math.cos(yaw),0,Math.sin(yaw))
 focus.addScaledVector(right,ride?0:aiming?.78:.62)
 const target=followGrade(p,yaw,!!ride)*(settings.reduced?.35:1)
 grade+=(target-grade)*(1-Math.exp(-dt*6))
 const angle=clamp(pitch+grade*(ride?.8:.4),-.65,.88)
 const back=new V(-Math.sin(yaw)*Math.cos(angle),Math.sin(angle),Math.cos(yaw)*Math.cos(angle))
 cameraRange+=((ride?7.7+(settings.reduced?0:Math.abs(speed)*.038):aiming?3.1:4.7)-cameraRange)*(1-Math.exp(-dt*8))
 const distance=cameraRange
 camera.position.copy(focus)
 for(let d=0;d<distance;d+=.2){
 const v=focus.clone().addScaledVector(back,d+.2)
 if(v.z>-285&&wall(v.x,v.z,.22))break
 camera.position.copy(v)
 }
 camera.position.y=Math.max(camera.position.y,height(camera.position.x,camera.position.z)+.45)
 if(camera.position.distanceTo(focus)<.45)camera.position.copy(focus).addScaledVector(back,.45)
 camera.lookAt(focus)

 showAim=aiming
 session?.afterStep({ride,transfer,speed,yaw,pitch,steering})
}
let finish
// A small soft shadow fills the gap left by the finite sun shadow map at
// the soles. Fade it out during a jump or when the player is in the cabin.
const soles=['foot-1','foot1'].map(name=>{
 const joint=player.getObjectByName(name)
 const mesh=new T.Mesh(new T.PlaneGeometry(.45,.62),new T.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{opacity:{value:0}},
  vertexShader:`varying vec2 v; void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 v; uniform float opacity;void main(){gl_FragColor=vec4(.015,.012,.012,opacity*(1.-smoothstep(.1,.5,length(v))));}`
 }))
 mesh.visible=false
 scene.add(mesh)
 return {joint,mesh}
})
function footShadows(){
 for(const {joint,mesh} of soles){
  mesh.visible=!ride&&!transfer&&player.visible&&jump<.5
  if(!mesh.visible)continue
  const p=joint.localToWorld(mesh.position.set(0,-.086,-.054))
  const h=ground(p.x,p.z)
  mesh.material.uniforms.opacity.value=.64*(1-clamp((p.y-h)*2,0,1))
  p.y=h+.018
  mesh.rotation.set(-Math.PI/2-Math.atan((ground(p.x,p.z+.22)-ground(p.x,p.z-.22))/.44),
    -Math.atan((ground(p.x+.15,p.z)-ground(p.x-.15,p.z))/.3),player.rotation.y,'XYZ')
 }
}
function draw(){
 footShadows()
 renderer.info.reset()
 if(scene.userData.graphics.name==='max'){
  finish??=lens(renderer)
  finish(scene,camera,0)
 }else{
  finish?.release()
  finish=undefined
  renderer.render(scene,camera)
 }
}
renderer.info.autoReset=false
const tick=1/60,accelerated=drive&&params.has('step')
let showAim=false,last=performance.now(),accumulator=accelerated?0:tick
function frame(now){
 const delta=clamp((now-last)/1000,0,.15)
 last=now
 if(!lost&&!document.hidden){
  accumulator+=accelerated?1:delta
  while(accumulator+1e-8>=tick&&!session?.done){
   pad=scripted||!document.hasFocus()?null:controller()
   if(pad?.pause)menu.toggle()
   if(paused){accumulator=0;break}
   update(tick)
   accumulator-=tick
  }
  if(!paused){
   const p=ride?.p??player.position
   if(replay)replayView(now,camera,ground,{quality:scene.userData.graphics.name,width:canvas.width,height:canvas.height})
   else if(!drive)hud(p,yaw,ride,speed,ammo,reload,showAim,transfer?null:nearest(),cars,parks,windingCenter,menu.label,!!pad)
   scene.userData.seconds=time
   updateAudio()
   light(camera,replay?camera.position:p,time)
   draw()
   session?.frame(now)
   if(window.astraReport)updateAudio(false)
   $('#loading')?.remove()
  }
 }
 if(!window.astraReport)requestAnimationFrame(frame)
}
if(touring){
 document.body.classList.add('clean')
 beam.visible=flash.visible=false
 const render=createTour({camera,scene,player,cars,crowd,ground,pose,light,renderer})
 const start=performance.now()
 function tourFrame(now){
  render(Math.max(0,now-start)/1000%24)
  $('#loading')?.remove()
  requestAnimationFrame(tourFrame)
 }
 if(params.has('step')){
  canvas.renderFrame=t=>render(clamp(t,0,23.99999))
  canvas.renderFrame(0)
  $('#loading')?.remove()
 }else requestAnimationFrame(tourFrame)
 }else if(accelerated&&params.has('capture')){
 // Frame-accurate review of the real driving trial with no presentation timing.
 // Only advance forward, so input edges and every simulation tick are retained.
 document.getElementById('astra-progress')?.remove()
 canvas.renderFrame=seconds=>{
  if(!Number.isFinite(seconds)||seconds<0||seconds>=60)throw RangeError('Invalid time')
  const target=Math.floor(seconds*60)+1
  if(target<session.trace.steps)throw RangeError('Reload to rewind')
  while(session.trace.steps<target&&!session.done)update(tick)
  scene.userData.seconds=time
  light(camera,ride?.p??player.position,time)
  draw()
  return session.trace.steps
 }
 canvas.renderFrame(0)
 $('#loading')?.remove()
}else requestAnimationFrame(frame)
