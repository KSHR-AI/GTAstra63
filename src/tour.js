import {sitInCar} from './driving.js'
import {lens} from "./lens.js"
// Six continuous camera moves, each four seconds long. No external footage.
// Sampling at a supplied time lets offline recording use the same scene as playback.
export function createTour({camera,scene,player,cars,crowd,ground,pose,light,renderer,reflect,updateDrivers,
 updateUmbrellas,updateFootShadows,precipitation,pavement}){
 const finish=lens(renderer)
 const coupe=cars[0]
 const start=cars.map(c=>c.p.clone())
 const walkers=crowd.map(n=>n.p.clone())
 let last=0
 function shot(fov,x,y,z,tx,ty,tz){
  camera.fov=fov
  camera.updateProjectionMatrix()
  camera.position.set(x,y,z)
  camera.lookAt(tx,ty,tz)
 }
 return function render(t){
  const dt=Math.max(0,Math.min(.1,t-last))
  last=t
  const cut=Math.floor(t/4),u=(t%4)/4
  scene.userData.seconds=t
  const driving=cut===2||cut===3
  if(driving)sitInCar(player,coupe,t)
  else if(player.parent!==scene){scene.add(player);player.quaternion.identity()}
  player.visible=cut===1||cut===4||driving
  const p=player.position
  for(let i=1;i<cars.length;i++){
   const c=cars[i]
   c.p.copy(start[i])
   c.p.x+=Math.sin(c.a)*c.auto*t
   c.p.z-=Math.cos(c.a)*c.auto*t
   c.obj.visible=Math.max(Math.abs(c.p.x),Math.abs(c.p.z))<282 &&
    !(c.auto&&Math.abs(start[i].x)<9 || (Math.abs(Math.sin(c.a))>.5 && Math.abs(c.p.z)<130 && Math.abs(start[i].x+Math.sin(c.a)*c.auto*12)<55))
   if(c.obj.visible){pose(c);c.obj.userData.drive(dt,c.auto,0,0)}
  }
  const motion=Math.max(0,t-8)
  const distance=motion<4?1.8*motion**2:28.8+14.4*(motion-4)+1.55*(motion-4)**2
  const v=motion<4?3.6*motion:14.4+3.1*(motion-4)
  coupe.p.set(1.1,0,71.7-distance)
  pose(coupe)
  coupe.obj.userData.drive(dt,v,0,motion?3.4:0)
  if(cut===0){
   // Crane down to the crest, leaving the bridge above the rooftops.
   shot(43,-12+u*18,82-18*u,112-44*u,0,56+u*3,-54)
  }else if(cut===1){
   const z=79.5-7.2*u
   p.set(-.94,ground(-.94,z)+.02,z)
   player.userData.animate(t,1.8,false,false,ground(-.94,z-1)-ground(-.94,z))
   shot(44,-2.9+2.25*u,p.y+1.35+.5*u,z+3.45+.95*u,.1,p.y+1.16,z-1.1)
  }else if(cut===2){
   const {x,y,z}=coupe.p
   const a=1.19-.93*u
   shot(39,x+5.9*Math.sin(a),y+.86+1.07*u,z+5.9*Math.cos(a),x,y+.88,z-.55)
  }else if(cut===3){
   const {x,y,z}=coupe.p
   // Smooth grade changes by looking along a longer segment of road.
   const grade=(ground(x,z+14)-ground(x,z-14))/28
   shot(47,x+1.5-2.6*u,y+2.78+grade*7,z+7.3,x,y+1.18-2*grade,z-2)
  }else if(cut===4){
   const z=-306-22*u
   p.set(-.6,.17,z)
   player.userData.animate(t,5.5,false,false)
   shot(50,-3.9+4.1*u,1.25+1.55*u,z+4.25,0,1.63,z-1)
  }else{
   shot(51,-13-u*6,2.6+u*12,-331-u*10,-161,42+u*9,-462)
  }
  for(const [i,n] of crowd.entries()){
   n.p.copy(walkers[i])
   n.p[n.alongX?'x':'z']+=n.dir*t*1.4
   n.obj.visible=Math.abs(n.p.z)<276&&n.p.distanceTo(camera.position)<100
   if(!n.obj.visible)continue
   n.p.y=ground(n.p.x,n.p.z)+.02
   n.obj.rotation.y=n.alongX?-n.dir*Math.PI/2:n.dir>0?Math.PI:0
   n.obj.userData.setRange?.(n.p.distanceToSquared(camera.position))
   n.obj.userData.animate(t+i,1.4,false,false)
  }
  updateDrivers(camera,t)
  scene.userData.updateLawn(camera,t)
  scene.userData.updateCafe(camera,t)
  light(camera,camera.position,t)
  updateUmbrellas(camera,t)
  updateFootShadows(camera,driving)
  precipitation(camera,t,{ride:driving?coupe:null,speed:v})
  scene.userData.updateLamps(camera,t)
  scene.userData.updateHeadlights(camera,t,driving?coupe:null)
  reflect(cut>=1&&cut<=3?coupe:null)
  scene.userData.reflectBay(renderer,camera)
  pavement(renderer,camera)
  finish(scene,camera,cut===3&&u>.01&&dt<.09?.18:0)
 }
}
