import * as T from 'three'
import {world,height,wall,clamp,parks} from './world'
import {person} from './person'
import {car} from './car'
import {sound,engine} from './audio'
import {hud} from './hud'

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
function resize(){
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.4,1700/innerWidth))
 renderer.setSize(innerWidth,innerHeight)
}
resize();onresize=resize
scene.fog=new T.Fog(0xffecda,150,1350)
scene.add(new T.HemisphereLight(0xfffaff,0xffddcf,1.65))
const sun=new T.DirectionalLight(0xffe1b8,2.15)
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-55,right:55,top:55,bottom:-55,near:1,far:240})
sun.shadow.mapSize.set(2048,2048)
sun.shadow.normalBias=.04;sun.shadow.bias=-.00015
scene.add(sun,sun.target)
const sky=new T.Mesh(new T.SphereGeometry(1500,32,24),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,
 vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 v;void main(){vec3 d=normalize(v);
 float s=pow(max(0.,dot(d,normalize(vec3(-.6,.37,-1.)))),8.);
 vec3 c=mix(vec3(1.,.913,.81),vec3(.18,.57,.91),pow(clamp(d.y*1.94,0.,1.),.59));
 gl_FragColor=vec4(c+s*vec3(.22,.115,.027),1.);}`
}))
scene.add(sky)
world(scene)
const player=person(),cars=[],crowd=[],keys=new Set()
scene.add(player)
player.position.set(-1.6,0,74)
let ride=null,yaw=0,pitch=.155,speed=0,time=0,jump=0,vertical=0,ammo=12,reload=0,aim=0,fire=0,step=0
const colors=[0xf2aa24,0x356893,0xe9e9dd,0x8d3038,0x294642,0x19202e]
function addCar(x,z,a,variant,color,auto=0){
 const obj=car(color,variant)
 obj.position.set(x,0,z);scene.add(obj)
 const c={obj,p:obj.position,a,auto}
 cars.push(c);pose(c)
}
function pose({p,a,obj}){
 p.y=height(p.x,p.z)+.045
 obj.rotation.set(Math.atan(height(p.x,p.z+1)-p.y+.045),-a,0,'XYZ')
}
addCar(1.1,71.7,-.035,0,0xf0a222)
for(let i=0;i<9;i++){
 const x=i*60-240
 for(const s of [-1,1]){
 addCar(x+s*6.6,(i*73+240)%480-210+s*5,s>0?0:Math.PI,i%2,colors[(i+2)%6])
 addCar(x+s*3.4,(i*127+325+s*84)%520-260,s>0?0:Math.PI,i%3,colors[i%6],6+i%4)
 addCar((i*151+275+s*94)%500-250,x+s*3.2,s*Math.PI/2,(i+1)%3,colors[(i+1)%6],7+i%3)
 for(let j=0;j<4;j++) pedestrian(x+s*10.7,j*125-160+i*9,s)
 }
}
function pedestrian(x,z,dir){
 const obj=person(crowd.length%6+1)
 scene.add(obj);obj.position.set(x,0,z)
 crowd.push({obj,p:obj.position,dir,panic:0})
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
function nearest(){
 let best=5.2,result
 for(const c of cars){const d=dist(player.position,c.p);if(d<best){best=d;result=c}}
 return result
}
function interact(){
 if(ride){
 const {a,p}=ride
 for(const side of [-2,2,3,-3]){
 const x=p.x+Math.cos(a)*side,z=p.z+Math.sin(a)*side
 if(!wall(x,z,.4)){player.position.set(x,height(x,z),z);break}
 }
 ride=null;player.visible=true;speed=0;sound('exit')
 }else{
 ride=nearest()
 if(!ride)return
 if(ride.auto) {pedestrian(ride.p.x-1.6,ride.p.z,1);crowd.at(-1).panic=5}
 ride.auto=0;player.visible=false;yaw=ride.a;pitch=.2;jump=vertical=aim=0;sound('enter')
 }
}
function refill(){
 if(!reload&&ammo<12){reload=1;sound('reload')}
}
const beam=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xffe874}))
const flash=new T.Mesh(new T.IcosahedronGeometry(.12),new T.MeshBasicMaterial({color:0xfff49c}))
scene.add(beam,flash)
function shoot(){
 if(ride||fire>0||reload)return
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
 if(e.repeat)return
 sound('unlock');keys.add(keyCode(e))
 if(e.code==='KeyE')interact()
 if(e.code==='Space'&&!ride&&!jump){vertical=6;sound('jump')}
 if(e.code==='KeyR')refill()
 if(e.code==='KeyF')shoot()
}
onkeyup=e=>keys.delete(keyCode(e))
onblur=()=>{keys.clear();engine(-1)}
oncontextmenu=e=>e.preventDefault()
onmousedown=e=>{
 sound('unlock')
 if(e.button===2)keys.add('Aim')
 if(e.button===0){keys.add('Fire');shoot()}
}
onmouseup=e=>keys.delete(e.button===0?'Fire':'Aim')
onmousemove=e=>{
 if(e.buttons||document.pointerLockElement){
 yaw+=e.movementX*.004;pitch=clamp(pitch+e.movementY*.003,-.65,.85)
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
 if(ride){
 speed+=dt*f*(speed*f<0?26:12)
 speed=clamp(speed*Math.exp(-dt*(held('Space')?5:f?.21:1.3)),-12,39)
 ride.a+=dt*r*clamp(speed/5,-1,1)*(2.1-Math.abs(speed)*.024)
 if(!held('Aim','Fire','KeyX','KeyZ'))yaw+=Math.atan2(Math.sin(ride.a-yaw),Math.cos(ride.a-yaw))*(1-Math.exp(-dt*6))
 const next=p.clone().addScaledVector(new V(Math.sin(ride.a),0,-Math.cos(ride.a)),speed*dt)
 if(wall(next.x,next.z,2.2)||cars.some(c=>c!==ride&&dist(next,c.p)<2.8&&dist(next,c.p)<dist(p,c.p))){
 if(Math.abs(speed)>4)sound('crash')
 speed*=-.32
 }else p.copy(next)
 pose(ride)
 }else{
 const move=new V(r,0,-f).normalize().applyAxisAngle(new V(0,1,0),-yaw)
 speed=(r||f)?held('ShiftLeft','ShiftRight')?9:4.8:0
 if(aiming)player.rotation.y=-yaw
 else if(speed)player.rotation.y=Math.atan2(-move.x,-move.z)
 for(const axis of ['x','z']){
 const v=p[axis];p[axis]+=move[axis]*speed*dt
 if(wall(p.x,p.z,.4)||(!jump&&cars.some(c=>dist(p,c.p)<1.45)))p[axis]=v
 }
 vertical-=17*dt;jump=Math.max(0,jump+vertical*dt)
 if(!jump)vertical=0
 p.y=height(p.x,p.z)+jump+.06
 if(speed&&!jump&&time>step){sound('step');step=time+1.4/speed}
 player.userData.animate(time,speed,jump>0,aiming)
 }
 engine(ride?Math.abs(speed):-1)
 for(const c of cars){
 if(!c.auto)continue
 const next=c.p.clone().addScaledVector(new V(Math.sin(c.a),0,-Math.cos(c.a)),dt*c.auto)
 if(dist(next,p)<(ride?4:2.5)||cars.some(o=>o!==c&&dist(next,o.p)<3.8&&dist(next,o.p)<dist(c.p,o.p)))continue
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
 n.obj.visible=dist(n.p,p)<84
 if(n.obj.visible){
 n.p.y=height(n.p.x,n.p.z)+.15;n.obj.rotation.y=n.dir>0?Math.PI:0
 n.obj.userData.animate(time+n.p.x,pace,false,false)
 }
 }
 const focus=p.clone();focus.y+=ride?1.25:1.16
 const right=new V(Math.cos(yaw),0,Math.sin(yaw))
 focus.addScaledVector(right,ride?0:aiming?.78:.62)
 const back=new V(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
 const distance=ride?8:aiming?3.1:4.7
 camera.position.copy(focus)
 for(let d=0;d<distance;d+=.2){
 const v=focus.clone().addScaledVector(back,d+.2)
 if(wall(v.x,v.z,.22))break
 camera.position.copy(v)
 }
 camera.position.y=Math.max(camera.position.y,height(camera.position.x,camera.position.z)+.45)
 camera.lookAt(focus)
 sky.position.copy(camera.position)
 sun.target.position.copy(p);sun.position.copy(p).add(new V(-48,76,32))
 showAim=aiming
}
let showAim=false,last=performance.now()
function frame(now){
 let delta=clamp((now-last)/1000,.001,.12);last=now
 while(delta>0){const dt=Math.min(delta,.025);update(dt);delta-=dt}
 hud(ride?ride.p:player.position,yaw,ride,speed,ammo,reload,showAim,nearest(),cars,parks)
 renderer.render(scene,camera)
 $('#loading')?.remove()
 requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
