import {createTour} from './tour.js'
import {atmosphere} from './sky'
import {replay,stress,replayView} from './replay'
import * as T from 'three'
import {world,height,ground,wall,clamp,parks} from './world'
import {person} from './person'
import {car} from './car'
import {sound,engine} from './audio'
import {hud} from './hud'
import {setupGraphics} from './graphics.js'

const $=s=>document.querySelector(s),V=T.Vector3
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
const graphicsButton=setupGraphics(scene,camera,renderer,params,replay)
if(replay)document.body.classList.add('clean')

const light=atmosphere(scene)
world(scene)
const player=person(),cars=[],crowd=[],keys=new Set()
scene.add(player)
const touring=params.has('tour')
const spawn=params.get('view')
const views={pier:[0,-350],wharf:[0,-282],hyde:[0,60],downtown:[120,80]}
const [startX,startZ]=Object.hasOwn(views,spawn)?views[spawn]:[-1.6,74]
player.position.set(startX,ground(startX,startZ),startZ)
player.visible=!replay
let transfer=null, cameraRange=4.7, steering=0, lookDelay=0

let ride=null,yaw=spawn==="pier"?1.06:0,pitch=.155,speed=0,time=0,jump=0,vertical=0,ammo=12,reload=0,aim=0,fire=0,step=0
const colors=[0xf2aa24,0x356893,0xe9e9dd,0x8d3038,0x294642,0x19202e]
function addCar(x,z,a,variant,color,auto=0){
 const obj=car(color,variant)
 obj.position.set(x,0,z);scene.add(obj)
 const c={obj,p:obj.position,a,auto}
 cars.push(c);pose(c)
}
function pose({p,a,obj}){
 const dx=Math.sin(a),dz=-Math.cos(a)
 const slope=(x,z)=>(ground(p.x+x,p.z+z)-ground(p.x-x,p.z-z))/2
 p.y=ground(p.x,p.z)+.025
 obj.rotation.set(Math.atan(slope(dx,dz)),-a,Math.atan(slope(-dz,dx)),'YXZ')
}
addCar(1.1,71.7,0,0,0xf0a222)
for(let lane=0;lane<(stress?2:1);lane++)for(let i=0;i<9;i++){
 const x=i*60-240, offset=lane*38
 for(const s of [-1,1]){
 addCar(x+s*6.6,(i*73+240+offset)%480-210+s*5,s>0?0:Math.PI,i%2,colors[(i+2)%6])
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
// Approximate a vehicle by a line segment with rounded ends. Two adjacent
// lanes remain passable even when a vehicle is stopped in one lane.
function clearance(point,c){
 const x=point.x-c.p.x,z=point.z-c.p.z
 const s=Math.sin(c.a),k=Math.cos(c.a)
 return Math.hypot(x*k+z*s,Math.max(0,Math.abs(x*s-z*k)-1.25))
}
function blocked(next,vehicle){
 const dx=Math.sin(vehicle.a)*1.25,dz=-Math.cos(vehicle.a)*1.25
 for(const other of cars){
 if(other===vehicle||Math.abs(next.x-other.p.x)>5||Math.abs(next.z-other.p.z)>5)continue
 for(const side of [-1,0,1]){
 const gap=clearance({x:next.x+side*dx,z:next.z+side*dz},other)
 if(gap<1.96&&gap<clearance({x:vehicle.p.x+side*dx,z:vehicle.p.z+side*dz},other))return true
 }
 }
 return false
}
function nearest(){
 let best=5.2,result
 for(const c of cars){const d=dist(player.position,c.p);if(d<best){best=d;result=c}}
 return result
}
function interact(){
 if(transfer||replay)return
 if(ride){
 const {a,p}=ride
 let exit
 for(const side of [-2,2,3,-3]){
 const x=p.x+Math.cos(a)*side,z=p.z+Math.sin(a)*side
 const spot=new V(x,ground(x,z),z)
 if(!wall(x,z,.4)&&cars.every(c=>c===ride||dist(spot,c.p)>1.55)){exit=spot;break}
 }
 if(!exit)return
 transfer={start:exit,car:ride,elapsed:0,enter:false}
 player.position.copy(exit);ride=null;player.visible=true;speed=0;sound('exit')
 }else{
 ride=nearest()
 if(!ride)return
 if(ride.auto) {
 const x=ride.p.x-1.6*Math.cos(ride.a),z=ride.p.z-1.6*Math.sin(ride.a)
 pedestrian(x,z,z<0?1:-1)
 crowd.at(-1).panic=5
 }
 ride.auto=0;steering=0;speed=0
 transfer={start:player.position.clone(),car:ride,elapsed:0,enter:true}
 yaw=ride.a;pitch=.19;jump=vertical=aim=0;sound('enter')
 }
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
onkeydown=e=>{
 if(e.repeat||replay||touring)return
 if(e.target===graphicsButton&&keyCode(e)==='Space')return
 if(keyCode(e)==='KeyG'&&!e.metaKey&&!e.ctrlKey&&!e.altKey)return graphicsButton.click()
 if(keyCode(e)==="KeyH")document.body.classList.toggle("clean")
 sound('unlock');keys.add(keyCode(e))
 if(keyCode(e)==='KeyE')interact()
 if(keyCode(e)==='Space'&&!ride&&!jump){vertical=6;sound('jump')}
 if(keyCode(e)==='KeyR')refill()
 if(keyCode(e)==='KeyF')shoot()
}
onkeyup=e=>keys.delete(keyCode(e))
onblur=()=>{keys.clear();engine(-1)}
oncontextmenu=e=>e.preventDefault()
onmousedown=e=>{
 if(replay||touring)return
 sound('unlock')
 if(e.button===2)keys.add('Aim')
 if(e.button===0){keys.add('Fire');shoot()}
}
onmouseup=e=>keys.delete(e.button===0?'Fire':'Aim')
onmousemove=e=>{
 if(e.buttons||document.pointerLockElement){
 lookDelay=1.2;yaw+=e.movementX*.004;pitch=clamp(pitch+e.movementY*.003,-.65,.85)
 }
}
const held=(...list)=>list.some(k=>keys.has(k))
function update(dt){
 time+=dt
 fire=Math.max(0,fire-dt);aim=Math.max(0,aim-dt)
 if(reload){reload=Math.max(0,reload-dt);if(!reload)ammo=12}
 if(held('Fire'))shoot()
 beam.visible=flash.visible=fire>.095
 const aiming=!ride&&(aim>0||held('Aim'))
 const f=held('KeyW','ArrowUp')-held('KeyS','ArrowDown')
 const r=held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')
 yaw+=dt*2.2*(held('KeyX')-held('KeyZ'))
 const p=ride?ride.p:player.position
 lookDelay=Math.max(0,lookDelay-dt)
 if(transfer){
 const {car,start,enter}=transfer
 const u=clamp((transfer.elapsed+=dt)/.64,0,1)
 const blend=enter?u:1-u
 const seat=clamp((blend-.6)/.4,0,1)
 const side=Math.sign((start.x-car.p.x)*Math.cos(car.a)+(start.z-car.p.z)*Math.sin(car.a))||-1
 const door=car.p.clone().addScaledVector(new V(Math.cos(car.a),0,Math.sin(car.a)),side*1.31)
 player.position.copy(start).lerp(door,Math.min(1,blend/.6)).lerp(car.p,seat*.66)
 player.position.y+=seat*.13
 player.rotation.y=-car.a+side*1.45*(1-seat)
 player.userData.animate(time,seat?0:4,false,false,0,seat)
 if(u===1){player.visible=!enter;transfer=null}
 }else if(ride){
 const before=speed
 speed+=dt*f*(speed*f<0?26:12)
 speed=clamp(speed*Math.exp(-dt*(held('Space')?5:f?.21:1.3)),-12,39)
 steering+=(r-steering)*(1-Math.exp(-dt*9))
 ride.a+=dt*steering*clamp(speed/5,-1,1)*(2.1-Math.abs(speed)*.024)
 if(!lookDelay&&!held('Aim','Fire','KeyX','KeyZ'))yaw+=Math.atan2(Math.sin(ride.a-yaw),Math.cos(ride.a-yaw))*(1-Math.exp(-dt*6))
 const next=p.clone().addScaledVector(new V(Math.sin(ride.a),0,-Math.cos(ride.a)),speed*dt)
 if(wall(next.x,next.z,2.2)||blocked(next,ride)){
 if(Math.abs(speed)>4)sound('crash')
 speed*=-.32
 }else p.copy(next)
 pose(ride)
 ride.obj.userData.drive(dt,speed,steering,clamp((speed-before)/dt,-24,14))
 }else{
 const move=new V(r,0,-f).normalize().applyAxisAngle(new V(0,1,0),-yaw)
 speed=(r||f)?held('ShiftLeft','ShiftRight')?9:4.8:0
 if(aiming)player.rotation.y=-yaw
 else if(speed)player.rotation.y=Math.atan2(-move.x,-move.z)
 for(const axis of ['x','z']){
 const v=p[axis];p[axis]+=move[axis]*speed*dt
 if(wall(p.x,p.z,.4)||(!jump&&cars.some(c=>clearance(p,c)<1.28)))p[axis]=v
 }
 vertical-=17*dt;jump=Math.max(0,jump+vertical*dt)
 if(!jump)vertical=0
 p.y=ground(p.x,p.z)+jump+.02
 if(speed&&!jump&&time>step){sound('step');step=time+(speed>6?.18:.29)}
 const slope=height(p.x+move.x,p.z+move.z)-height(p.x,p.z)
 player.userData.animate(time,speed,jump>0,aiming,slope)
 }
 engine(ride&&document.hasFocus()?Math.abs(speed):-1)
 for(const c of cars){
 if(c===ride)continue
 if(!c.auto){
 if(dist(c.p,p)<30)c.obj.userData.drive(dt,0,0,0)
 continue
 }
 const next=c.p.clone().addScaledVector(new V(Math.sin(c.a),0,-Math.cos(c.a)),dt*c.auto)
 if(dist(next,p)<(ride?4:2.5)||blocked(next,c)){
 c.obj.userData.drive(dt,0,0,0);continue
 }
 c.obj.userData.drive(dt,c.auto,0,0)
 c.p.copy(next)
 if(Math.abs(c.p.x)>285)c.p.x*=-.995
 if(Math.abs(c.p.z)>285)c.p.z*=-.995
 pose(c)
 }
 for(const n of crowd){
 n.panic=Math.max(0,n.panic-dt)
 n.stun=Math.max(0,(n.stun||0)-dt)
 const pace=n.stun?0:n.panic?5:1.4
 n.obj.rotation.x=Math.min(1.53,n.stun*4)
 n.p.z+=n.dir*pace*dt
 if(Math.abs(n.p.z)>278)n.dir=-Math.sign(n.p.z)
 n.obj.visible=dist(n.p,replay?camera.position:p)<84
 if(n.obj.visible){
 n.p.y=ground(n.p.x,n.p.z)+.02;n.obj.rotation.y=n.dir>0?Math.PI:0
 n.obj.userData.animate(time+n.p.x,pace,false,false,height(n.p.x,n.p.z+n.dir)-height(n.p.x,n.p.z))
 }
 }
 const focus=p.clone();focus.y+=ride?1.25:1.16
 const right=new V(Math.cos(yaw),0,Math.sin(yaw))
 focus.addScaledVector(right,ride?0:aiming?.78:.62)
 const grade=height(p.x,p.z)-height(p.x+Math.sin(yaw),p.z-Math.cos(yaw))
 const angle=clamp(pitch+grade*(ride?.8:.4),-.65,.88)
 const back=new V(-Math.sin(yaw)*Math.cos(angle),Math.sin(angle),Math.cos(yaw)*Math.cos(angle))
 cameraRange+=((ride?7.7+Math.abs(speed)*.038:aiming?3.1:4.7)-cameraRange)*(1-Math.exp(-dt*8))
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
}
let showAim=false,last=performance.now()
function frame(now){
 let delta=clamp((now-last)/1000,.001,.12);last=now
 while(delta>0){const dt=Math.min(delta,.025);update(dt);delta-=dt}
 if(replay)replayView(now,camera,ground,{quality:scene.userData.graphics.name,width:canvas.width,height:canvas.height})
 else hud(ride?ride.p:player.position,yaw,ride,speed,ammo,reload,showAim,nearest(),cars,parks)
 light(camera,replay?camera.position:ride?ride.p:player.position,time)
 renderer.render(scene,camera)
 $('#loading')?.remove()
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
}else requestAnimationFrame(frame)
