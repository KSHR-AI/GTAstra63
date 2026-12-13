import './pulse.css'
import {createPursuit} from './pursuit.js'
import {serviceDesk} from './motorworks-panel.js'
import {motorworksWaypoint,validate as validateGarage,inBay} from './motorworks.js'
import {landmarks} from './navigation.js'
import './pursuit.css'
import {createPulse} from './pulse.js'
import {pulsePanel,pulseKey} from './pulse-panel.js'
import {nightFares,validate as validateFares} from './night-fares.js'
import './night-fares.css'
import {southView} from './south-ridge.js'
import {fieldScope,standAt,viewerPanel} from './lookout.js'
import {lens,presentAir} from './lens.js'
import {streetReflections} from './reflections.js'
import {createTour} from './tour.js'
import {atmosphere} from './sky'
import {cornerSpawn} from './corner-drive.js'
import {replay,stress,corner,replayView} from './replay'
import * as T from 'three'
import {world,height,ground,wall,clamp,parks,windingCenter} from './world'
import {person} from './person'
import {car,cullCars} from './car'
import {sound,mix,onAudioChange,audioSuspended} from './audio'
import {radioPanel} from './radio-panel.js'
import {measurePlay} from './play-measurement.js'
import {drive,recording,trafficSeed,createRecorder} from './recording.js'
import {registerOffline,refreshOffline,applyUpdate,BUILD_ID} from './offline.js'
import {snapshot,afterHoursSave,manualTrips,stageRestart,resumeRestart} from './saves.js'
import {createCity} from './city.js'
import {cityPanel} from './city-hud.js'
import {mouseCapture} from './mouse-capture.js'
import {pausePad} from './pause-pad.js'
import {activityKeys,activityGuide,liftAdvice,serviceAdvice} from './activities.js'
import {createController,setupSettings} from './settings.js'
import {createTraffic,clearance,restorePositions} from './traffic.js'
import {seedDistrict} from './district.js'
import {blocksTram,createCableLine,saveTram} from './cable-line.js'
import {cableRide} from './cable-ride.js'
import {createCableCar} from './cable-model.js'
import {driverCamera} from './driver-camera.js'
import {followCamera} from './follow-camera.js'
import {streetView,lookPitch,orientWalker} from './street-view.js'
import {pose,beginTransfer,stepTransfer,passage,createDoorCheck,sitInCar} from './driving.js'
import {occupiedEntry,stepOccupiedEntry} from './driver-exit.js'
import {hud} from './hud'
import {cityMap} from './atlas.js'
import {setupGraphics} from './graphics.js'
import {clipPanel} from './clip-panel.js'
import {createGpuProfile} from './gpu-profile.js'
import {createStartup,tenTrips} from './startup.js'
import {installCrowdRenderer} from './crowd-renderer.js'
import {createTraction,stoppedForExit} from './vehicle-motion.js'
import {tireTracks} from './tire-tracks.js'
import {tireSmoke} from './tire-smoke.js'
import {park,vehicleName} from './vehicle-directory.js'
import {advanceVehicle} from './vehicle-impact.js'
import {addDamage,copyDamage,panelContact} from './bodywork.js'
import {applyPanelDamage} from './panel-damage.js'
import {impactEffects} from './impact-effects.js'
import {installRoadDrivers,roadDriverId} from './road-drivers.js'
import {districtLight} from './district-light.js'
import {setupDaylight} from './daylight.js'
import {clockRate} from './city-time.js'
import {skyPanel} from './sky-panel.js'
import {headlights} from './headlights.js'
import {setupWeather} from './weather.js'
import {wetReflections} from './wet-reflection.js'
import {drizzle} from './drizzle.js'
import {createOnFoot,walkRadius,walkCarGap} from './on-foot.js'
import {footfalls} from './footfalls.js'
import {footWater} from './foot-water.js'
import {footShadows} from './foot-shadows.js'
import {syncCharacterWeather} from './character-surface.js'
import {photoMode} from './photo-mode.js'
import {photoShots} from './photo-shots.js'
import {portraitCamera} from './portrait-camera.js'
import {installUmbrellas} from './umbrellas.js'
import {gardenLawn} from './garden-lawn.js'
import {focusThroughLeaves} from './planting.js'
import {sunsetCoffee} from './cafe.js'
import {atCafe,cafeY} from './cafe-layout.js'
import {chinatown} from './chinatown.js'
import {hillDetails} from './hill-details.js'
import {paloma,auditoriumLayer} from './paloma.js'
import {screening,screeningPanel} from './screening.js'
import {atPaloma,canWatch,houseX,houseY,houseZ} from './paloma-layout.js'

const $=s=>document.querySelector(s),V=T.Vector3
const pack=$('#pack')
function displayPack(status){
 pack.hidden=status==='development'
 pack.querySelector('output').textContent=({
  installing:'Downloading…',checking:'Checking…',ready:'Ready for offline play',
  failed:'Offline copy unavailable',unsupported:'Online only'
 })[status]??''
}
registerOffline(displayPack)
// Let the browser paint between the expensive, synchronous generators.
// Hidden tabs can suspend animation frames, so never depend on one to boot.
function prepare(phase){
 $('#loading .phase span').textContent=phase
 if(document.hidden)return
 return new Promise(resolve=>{
  const fallback=setTimeout(resolve,80)
  requestAnimationFrame(()=>{
   clearTimeout(fallback)
   setTimeout(resolve,0)
  })
 })
}
await prepare('Building streets')
const canvas=document.createElement('canvas')
const context=canvas.getContext('webgl2',{antialias:true})
if(!context){
 $('#loading').classList.remove('splash')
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
const profile=recording&&(params.has('profile')||tenTrips(params))?createGpuProfile(renderer,scene,camera):null
const startup=recording?createStartup(params,{renderer,profile,live:!drive}):null
const graphicsButton=setupGraphics(scene,camera,renderer,params,replay||drive)
if(replay||drive)document.body.classList.add('clean')

const touring=params.has('tour')
const scripted=!!replay||drive||touring
const daylight=setupDaylight(params,scripted||recording)
const weather=setupWeather(scene,params,scripted||recording)
const skyControls=skyPanel(daylight,weather,params,scripted||recording)
syncCharacterWeather(weather)
const light=atmosphere(scene,canvas)
const freeRoam=!scripted&&!recording
world(scene,freeRoam)
if(freeRoam)landmarks.push(motorworksWaypoint)
await prepare('Fitting storefronts')
const showChinatown=chinatown(scene)
const showHill=hillDetails(scene,freeRoam)
scene.userData.updateLawn=gardenLawn(scene,height)
scene.userData.updateCafe=sunsetCoffee(scene)
const showPaloma=paloma(scene)
await prepare('Adding traffic')
const player=person(),cars=[],crowd=[],keys=new Set()
player.userData.ground=ground
scene.add(player)
const spawn=drive?null:params.get('view')
const views={
 overlook:[287,58,1.38,.075],west:[-287,117,-1.85,.12],ridge:[-1.6,286,Math.PI,.094],
 south:southView,
 cafe:[10.32,90,Math.PI/2,-.04],
 chinatown:[120,70,0,.034],lanterns:[121.6,39,-.087,.053],
 jade:[131.26,49.3,-.71,-.094],tea:[131.27,34.12,.64,-.084],
 parade:[124.42,40.7,.545,.076],
 paloma:[11.44,71.44,Math.PI*.75,-.04],theater:[houseX+1.9,houseZ+4.93,Math.PI/2,-.064],
 concessions:[houseX+2.21,houseZ+8.58,-1.21,.18],
 pier:[0,-350,1.06],cutter:[-5.65,-355.5,-1.72,.14],colony:[5.9,-356.2,1.29,.3],
 cinema:[11.85,54.6,2.84,-.035],bakery:[-2.3,-131.3,-1.34,-.01],books:[11.8,-241.9,2.78,-.03],
 market:[0,-300.8,Math.PI,.034],turns:[-30,3],garden:[30,-11],curb:[-4.69,36.9,Math.PI],cable:[-1.28,74.8],
 traffic:[-.9,134,1.4,.07],arcade:[14.75,47.87,1.831,.017],plaza:[120,60,2.36,-.046],
 roadster:[4.45,85.25,.76,.14],wagon:[-4.32,-281.7,-2.68,.132],
 wharf:[0,-282],bay:[30,-240],hyde:[0,60],downtown:[120,80]}
const [startX,startZ,startYaw=0,startPitch=.155]=corner
 ? [cornerSpawn.x,cornerSpawn.z,cornerSpawn.yaw,cornerSpawn.pitch]
 : Object.hasOwn(views,spawn)?views[spawn]:[-1.6,74]
player.position.set(startX,ground(startX,startZ)+.02,startZ)
player.visible=!replay
let transfer=null, doorBlockedUntil=0, brakeHintUntil=0, steering=0, lookDelay=0, recent=[]

let ride=null,yaw=startYaw,pitch=startPitch,speed=0,time=0,ammo=12,reload=0,aim=0,fire=0
player.rotation.y=-yaw
function addCar(x,z,a,variant,color,auto=0,ridge=false){
 const obj=car(color,variant,cars.length,weather)
 obj.position.set(x,0,z);scene.add(obj)
 const c={obj,p:obj.position,a,auto,variant,color,ridge}
 cars.push(c);pose(c)
}
seedDistrict({stress,touring,addCar,pedestrian,trafficSeed,south:!scripted,afterHours:true})
scene.userData.updateHeadlights=headlights(scene,cars,player,ground)
const updateCrowd=installCrowdRenderer(crowd,player)
const updateDrivers=installRoadDrivers(scene,cars)
const updateUmbrellas=installUmbrellas(scene,crowd)
const precipitation=drizzle(scene,cars)
const pavement=wetReflections(scene)
const slide=createTraction()
const tracks=tireTracks(scene,ground)
const smoke=tireSmoke(scene,ground)
const debris=impactEffects(scene,ground)
let lastImpact
function setDamage(c,marks){
 if(!marks.length&&!c.damage?.length)return
 c.damage=marks
 applyPanelDamage(c.obj,marks)
}
function strike(c,hit,side){
 const mark=panelContact(c,hit)
 const marks=addDamage(c.damage,mark)
 if(marks!==c.damage)setDamage(c,marks)
 if(!settings.reduced){
  const s=Math.sin(c.a),cos=Math.cos(c.a)
  c.obj.userData.kick((cos*hit.nx+s*hit.nz)*side*hit.force,(s*hit.nx-cos*hit.nz)*side*hit.force)
 }
 return mark.x
}
function collision(hit){
 slide.reset()
 session?.collision(hit.kind==='wall'||hit.kind==='prop'?'wall':'car')
 if(hit.force<.04)return
 // Suppress chatter from one sliding contact, but allow a second object
 // or a sudden increase in force to register during the same slide.
 const target=hit.kind==='car'?hit.other:hit.kind
 if(target===lastImpact?.target&&time-lastImpact.time<.28&&hit.force<lastImpact.force+.12&&
    hit.nx*lastImpact.nx+hit.nz*lastImpact.nz>.8)return
 lastImpact={time,target,force:hit.force,nx:hit.nx,nz:hit.nz}
 hit.pan=strike(ride,hit,1)
 if(hit.kind==='car'&&!hit.other.patrol&&hit.other!==desk?.garage.stored()){
  strike(hit.other,hit,-1)
  traffic.deflect(hit,time,ride)
 }
 Object.assign(hit,{color:ride.color,variant:ride.variant,inside,wet:weather.wet.value,reduced:settings.reduced})
 sound('crash',hit)
 debris.strike(hit)
}
function stepTires(dt){
 waterSteps.step(dt,weather.wet.value,settings.reduced)
 debris.step(dt,settings.reduced)
 const active=transfer?null:ride
 tracks.step(active,time,slide.gripLoss,weather.wet.value)
 smoke.step(active,time,slide.gripLoss,weather.wet.value,settings.reduced)
}
function pedestrian(x,z,dir,alongX=false,route=null,id=crowd.length%6+1){
 const obj=person(id)
 scene.add(obj);obj.position.set(x,0,z)
 const actor={obj,p:obj.position,dir,alongX,route,panic:0}
 crowd.push(actor)
 return actor
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const tram=createCableLine(), coach=createCableCar()
if(!touring)scene.add(coach.object)
const modules={}
const city=freeRoam?createCity({
 now:()=>Math.round(time*60),vehicleCount:cars.length,modules,
 onIncident:event=>pursuit.incident(event),
 feedback:(label,line)=>{local.feedback(label,line);sound('chime')}
}):null
const pursuit=city?createPursuit({scene,camera,cars,crowd,tram,weather,city}):null
const responders=pursuit?.units??[]
if(pursuit)modules.pursuit={snapshot:pursuit.snapshot,validate:pursuit.validate}
const canOpenDoor=createDoorCheck(cars,clearance,tram,responders)
const fares=city?nightFares(scene,cars,tram,city,undefined,responders):null
if(fares)modules.fares={validate:validateFares,snapshot:fares.snapshot,restore:fares.restore}
const traffic=createTraffic({cars,crowd,pose,seed:trafficSeed,tram,onIncident:city?.emit,responders})
const walker=createOnFoot(player,ground,p=>
 wall(p.x,p.z,walkRadius)||blocksTram(tram,p,walkRadius)||pursuit?.blocks(p)||cars.some(c=>clearance(p,c)<walkCarGap))
const soles=footfalls(player,ground)
const waterSteps=footWater(scene,ground,weather)
function resetWalk(){
 street.leave()
 player.userData.firstPerson=false
 walker.reset()
 soles.reset()
 player.userData.footfall=null
}
const walkers=crowd.map(({p,dir})=>({start:p.clone(),dir}))
// Leave the coach at the platform while the player is reading the controls
// on the direct boarding link. Replays and captures always run to schedule.
let awaitingPassenger=spawn==='cable'&&!recording&&!scripted
if(spawn==='cable'){
 traffic.rebuild({p:player.position,tramState:{stop:'Russian Hill',direction:-1}})
 tram.riding=false
 yaw=-2.37
 player.rotation.y=-yaw
 tram.dwell=8.5
}
let paused=false,lost=false,pad=null
let measurement
const pause=value=>{
 measurement?.interrupt()
 if(value)clips?.stop()
 if(value){
  local?.dismissArrival()
  skyControls.sync?.()
  showPerspective()
 }
 paused=value
 clearInput()
 last=performance.now()
}
const controller=createController()
const tracking=followCamera(camera)
const drivingView=driverCamera(camera,player,tracking,weather)
const street=streetView(scene,camera,player)
const cinema=screening(camera)
const program=screeningPanel(()=>cinema.cycle(),leaveCinema)
function leaveCinema(){
 if(!cinema.active)return
 cinema.end()
 program(false)
 keys.clear()
 tracking.reset()
}
const scope=fieldScope(camera)
const viewer=viewerPanel(canvas,leaveStand)
function leaveStand(){
 if(!scope.active)return
 scope.end()
 viewer.show(scope)
 keys.clear()
 tracking.reset()
}
const journey=cableRide(tram,coach,player,cars,crowd,camera,tracking,resetWalk,pursuit?.blocks,freeRoam)
journey.reset()
const initialView=params.get('camera')
let firstPerson=initialView==='first'&&!replay&&!touring
let inside=initialView==='driver'||firstPerson
const onFootView=()=>firstPerson&&!ride&&!transfer&&!tram.riding&&!scope.active&&!cinema.active
const state=()=>({cars,player,ride,yaw,pitch,time,recent,inside,firstPerson,sky:skyControls.snapshot(),
 city:city?.snapshot(),
 cable:tram.riding?{...saveTram(tram),side:journey.viewSide,exterior:!journey.inside,destination:journey.destination}:undefined
})
const initial=snapshot(state())
initial.player={x:-1.6,z:74}
initial.yaw=0
tracking.reset(!corner&&!Object.hasOwn(views,spawn))
await prepare('Preparing graphics')

function garageFits(data,positions){
 const garage=data.city?.modules.garage
 if(!garage)return true
 if(!validateGarage(garage)||garage.roster!==cars.length||
    garage.finishes.some(([id])=>data.cars[id].auto)||garage.claimed.some(id=>data.cars[id].auto))return false
 const id=garage.stored
 return id===null||id!==data.ride&&!data.cars[id].auto&&inBay((positions??restorePositions(data)).cars[id])
}
function manualSlot(){
 const slot=afterHoursSave(cars.length,initial)
 const {data}=slot
 if(data&&city&&(!city.canRestore(data.city,Math.round(data.time*60))||!garageFits(data))){
  return {raw:slot.raw,data:null,notice:'After Hours save unavailable for this city.'}
 }
 return slot
}
function restore(data,restartTrip=false){
 if(!data)return false
 const positions=restartTrip?data:restorePositions(data)
 if(!garageFits(data,positions))return false
 if(city&&!city.restore(data.city,Math.round(data.time*60)))return false
 local?.clear()
 pulse?.restore(city.read('pulse'),data.city?.last['pulse-burst'])
 awaitingPassenger=false
 leaveStand()
 leaveCinema()
 drivingView.detach()
 slide.reset()
 resetWalk()
 waterSteps.clear()
 tracks.clear()
 smoke.clear()
 debris.clear()
 lastImpact=undefined
 recent=data.recent?.slice()??[]
 firstPerson=data.firstPerson??(initialView==='first')
 inside=data.inside??(initialView==='driver'||firstPerson)
 atlas.reset()
 if(transfer)transfer.car.obj.userData.door(transfer.side,0)
 if(transfer?.exit)transfer.car.obj.userData.door(transfer.exit.side,0)
 transfer=null
 doorBlockedUntil=brakeHintUntil=0
 scene.add(player)
 player.visible=true
 player.rotation.set(0,-data.yaw,0)
 // Replay loops start at the exact seed positions. Saves may need migration.
 cars.forEach((c,i)=>{
  const {a,auto,velocity}=data.cars[i]
  const {x,z}=positions.cars[i]
  c.p.set(x,0,z)
  Object.assign(c,{a,auto,velocity:restartTrip?undefined:velocity})
  setDamage(c,copyDamage(data.cars[i].damage??[]))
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
 const {x,z}=ride?.p??positions.player
 player.position.set(x,ground(x,z)+.02,z)
 yaw=data.yaw;pitch=data.pitch;time=data.time
 if(data!==initial||restartTrip)skyControls.restore(data.sky)
 if(ride)sitInCar(player,ride,time)
 else player.userData.animate(time,0)
 pursuit?.restore(null)
 traffic.rebuild({p:player.position,ride,tramState:data.cable})
 const response=city?.read('pursuit')
 if(response){
  pursuit.restore(response)
  traffic.reindex()
 }
 journey.reset(data.cable)
 desk?.load()
 speed=steering=aim=fire=lookDelay=reload=0
 ammo=12
 tracking.reset(data===initial)
 return true
}
function workshop(){
 if(transfer||tram.riding)return
 const car=ride??nearest()
 if(!car?.damage?.length||car.auto)return
 return {label:vehicleName(car)+' · '+car.obj.userData.plate,repair(){
  setDamage(car,[])
  debris.clear()
 }}
}
function saveBlocker(){
 if(transfer||journey.crossing)return 'Finish boarding or getting out first.'
 if(fares?.busy)return 'Finish the fare or step out of the car first.'
}
const trips=manualTrips(manualSlot,restore,initial)
const menu=setupSettings({
 workshop,
 shortcuts:city?{KeyI:'After Hours guide',KeyJ:'Offer a lift',KeyU:'Motorworks / claim'}:{},
 enabled:!scripted&&!recording,graphics:graphicsButton,
 onPause:value=>{if(value)refreshOffline();pauseControls.transition(value);pause(value)},
 save:confirmation=>saveBlocker()??trips.save(state(),confirmation),
 load:trips.load,slot:manualSlot,reset:trips.reset
})
const {settings}=menu
const pauseControls=pausePad($('#settings'),menu)
window.addEventListener('blur',pauseControls.reset)
window.addEventListener('gamepaddisconnected',pauseControls.reset)
document.addEventListener('visibilitychange',pauseControls.reset)
function activityBlock(){
 if(transfer||journey.crossing)return 'Finish getting in or out first.'
 if(tram.riding)return 'Step off the cable car first.'
 if(walker.busy)return 'Wait until you are back on the ground.'
 if(scope.active||cinema.active)return 'Return to the street first.'
 if(pursuit.active)return 'Wait until the pursuit ends.'
 if(fares.busy)return 'Finish the ride or step out first.'
 if(pulse.state.active)return 'Stow Pulse first.'
}
function activityState(){
 return {p:ride?.p??player.position,cars,recent,ride,garage:desk.garage,fares,
  blocked:activityBlock(),dimming:daylight.mode==='night'}
}
function offerLift(){
 if(!fares)return
 const s=activityState()
 if(!s.blocked&&ride&&fares.status().offer){local.clear();return fares.press()}
 local.advise(()=>fares.status().offer?null:liftAdvice(activityState(),activityKeys(menu,pad)))
}
function serviceCar(){
 if(!desk)return
 local.clear()
 if(desk.open()===false)local.advise(()=>desk.available()?null:serviceAdvice(activityState(),activityKeys(menu,pad)))
}
const desk=city?serviceDesk({scene,camera,cars,city,setDamage,interact,canOpenDoor,
 state:(near=ride?null:nearest())=>({p:ride?.p??player.position,ride,recent,time,speed,pad,near,label:menu.label('KeyU'),
  blocked:activityBlock()}),
 pause(value){drivingView.portrait(value);pause(value)},
 draw(illuminate){light(camera,ride.p,time);illuminate();draw()}
}):null
if(desk)modules.garage={validate:validateGarage,snapshot:desk.garage.snapshot,
 damaged:id=>!!cars[id]?.damage?.length}
const local=city?cityPanel(city,menu,()=>time,()=>atlas.hours()):null
const pulse=city?createPulse({scene,player,camera,ground,wall,sound,onIncident:city.emit}):null
if(pulse)modules.pulse={snapshot:pulse.snapshot}
const showPulse=pulse?pulsePanel(menu):null
const pulseAvailable=()=>!!pulse&&!ride&&!transfer&&!tram.riding&&!journey.crossing&&!cinema.active&&!scope.active
function selectPulse(){
 if(!pulseAvailable()||held('Fire')||fire||reload)return
 aim=0
 pulse.toggle()
}
const radio=scripted?null:radioPanel(menu)
const clips=scripted||recording?null:clipPanel(canvas,menu,graphicsButton)
let launchPhoto=params.has('photo')&&!scripted&&!recording
const probe=new V()
function photoBlocked(x,z,y){
 probe.set(x,y,z)
 if(atCafe(x,z)&&y>cafeY+3.4)return true
 if(atPaloma(x,z)&&y>houseY+5.1)return true
 return wall(x,z,.18,0,y)||blocksTram(tram,probe,.18)||
   cars.some(car=>car!==(transfer?.car??ride)&&y<car.p.y+1.62&&clearance(probe,car)<1.14)
}
function subject(){
 const vehicle=transfer?.car??ride
 const anchor=(vehicle?.p??player.position).clone()
 anchor.y+=vehicle ? .76 : 1.48
 return {anchor,yaw:vehicle?.a??-player.rotation.y,vehicle:!!vehicle,shots:photoShots(player,vehicle,transfer?.side)}
}
const photos=scripted||recording?null:photoMode({
 camera,canvas,ground,blocked:photoBlocked,
 pause(value){
  drivingView.portrait(value)
  pauseControls.transition(value)
  pause(value)
 },
 draw(){
  if(lost||context.isContextLost())return false
  for(const {obj} of crowd)if(obj.visible)obj.userData.setRange?.(obj.position.distanceToSquared(camera.position))
  light(camera,ride?.p??player.position,time)
  draw()
 }
})
function openPhoto(){
 if(!photos||lost||menu.locked||cinema.active)return
 if(journey.crossing||tram.riding||scope.active){
  $('#notice').textContent='Step off the cable car or leave the binoculars to take a photo.'
  return
 }
 if($('#settings').open)menu.toggle()
 if(paused)return
 photos.open(subject())
}
$('#openPhoto').onclick=openPhoto
const atlas=cityMap({parks,pause,label:menu.label,enabled:!scripted&&!recording,city,fares,
 activities:usingPad=>activityGuide(activityState(),activityKeys(menu,usingPad),city),
 state:()=>({position:ride?.p??player.position,tram,inCar:!!ride,cars,ride,recent,yaw,pad,
  aboard:tram.riding&&(!journey.crossing||journey.crossing.enter),destination:journey.destination}),
 request:journey.request,
 shortcut:()=>menu.label('KeyM')
})
if(!scripted&&!recording){
 const resume=resumeRestart(cars.length,BUILD_ID,initial)
 if(resume)restore(resume)
 else if(!launchPhoto&&!Object.hasOwn(views,spawn)){
  const {data}=manualSlot()
  if(data)local.arrival(!data.city)
 }
 const notice=$('#notice')
 function confirm(yes){
  $('#updateReady').hidden=yes
  $('#updateConfirm').hidden=!yes
 }
 function availability(){
  $('#upgrade').hidden=!window.astraUpdateAvailable
  $('#pause').classList.toggle('update',!!window.astraUpdateAvailable)
 }
 availability()
 window.addEventListener('astra-update',availability)
 $('#settings').addEventListener('close',()=>confirm(false))
 $('#updateGame').onclick=()=>confirm(true)
 $('#later').onclick=()=>confirm(false)
 $('#restartGame').onclick=async()=>{
  const reason=saveBlocker()
  if(reason){notice.textContent=reason;return}
  if(!stageRestart(state(),BUILD_ID)){
   notice.textContent='Could not keep your position. Allow browser storage and try again.'
   return
  }
  notice.textContent='Checking the local copy…'
  menu.locked=true
  $('#settings').inert=true
  if(await applyUpdate())return
  resumeRestart(cars.length,BUILD_ID)
  menu.locked=false
  $('#settings').inert=false
  notice.textContent='The update could not finish. Your current game is still available.'
 }
}
const session=createRecorder({renderer,camera,scene,cars,player,build:BUILD_ID,settings,profile,startup,
 resetLoop:()=>restore(initial,true),
 capabilities:recording?{
  samples:context.getParameter(context.SAMPLES),
  maxTextureSize:context.getParameter(context.MAX_TEXTURE_SIZE),
  supportsFloatBuffer:!!context.getExtension('EXT_color_buffer_float'),
  light:daylight.mode
 }:undefined
})
function updateAudio(focus=document.hasFocus()&&!paused&&!lost&&!document.hidden){
 const ready=mix({p:ride?.p??player.position,yaw:scope.active?scope.yaw:yaw,ride,inside,cars,tram,boats:scene.userData.boats,
  incidents:traffic.incidents,firstPerson:street.active,flight:player.userData.flight,
  baristaTime:scene.userData.baristaTime,cinema,speed,time,focus,weather,slide,volume:settings.volume})
 pursuit?.present(ride?.p??player.position,time,ready,inside&&ride,settings.reduced)
 radio?.update(!!ride&&!transfer,ready,inside,!!pad)
}
if(!scripted){
 const refresh=()=>{if(!window.astraReport)updateAudio()}
 onAudioChange(refresh)
 window.addEventListener('focus',refresh)
}

function nearest(best=5.2){
 if(!ride&&(atCafe(player.position.x,player.position.z)||atPaloma(player.position.x,player.position.z)))return
 let result
 for(const c of cars){const d=dist(player.position,c.p);if(d<best){best=d;result=c}}
 return result
}
function interact(){
 if(tram.riding&&journey.toggleGrip())return faceCable()
 if(transfer||replay||tram.riding||walker.busy)return
 if(scope.active)return leaveStand()
 if(cinema.active)return leaveCinema()
 if(city&&!ride&&!journey.crossing&&city.payForward(player.position.x,player.position.z))return
 if(!ride&&canWatch(player.position.x,player.position.z)){
  sound('unlock')
  resetWalk()
  keys.clear()
  speed=aim=fire=0
  beam.visible=flash.visible=false
  pulse?.stop()
  mouse?.release()
  cinema.begin()
  program(true,pad,menu.label)
  return
 }
 const stand=!ride&&standAt(player.position)
 if(stand){
  resetWalk()
  pulse?.stop()
  mouse?.release()
  scope.begin(stand)
  keys.clear()
  speed=aim=0
  viewer.show(scope,pad,menu.label)
  return
 }
 const vehicle=ride||nearest()
 if(!vehicle)return
 if(ride&&!stoppedForExit(speed)){
  brakeHintUntil=time+2
  return
 }
 brakeHintUntil=0
 const parked=responders.length?cars.concat(responders):cars
 const route=passage(vehicle,ride?ride.p:player.position,parked,clearance,tram)
 if(!route){doorBlockedUntil=time+2;return}
 if(ride){
  scene.attach(player)
  transfer=beginTransfer(ride,player,route,false)
  recent=park(recent,cars.indexOf(ride))
  ride=null
  sound('exit')
 }else{
  const id=cars.indexOf(vehicle)
  if(vehicle.auto){
   const alongX=Math.abs(Math.sin(vehicle.a))>.7
   const direction=alongX?Math.sign(Math.sin(vehicle.a)):-Math.sign(Math.cos(vehicle.a))
   transfer=occupiedEntry(vehicle,player,route,parked,tram,
    ()=>pedestrian(vehicle.p.x,vehicle.p.z,direction,alongX,null,roadDriverId(id)),time)
   if(!transfer){doorBlockedUntil=time+2;return}
   sound('exit')
  }else{
   transfer=beginTransfer(vehicle,player,route,true)
   sound('enter')
  }
  ride=vehicle
  recent=recent.filter(v=>v!==id)
  ride.auto=ride.velocity=0
  yaw=ride.a;pitch=.19
 }
 // A preference change while paused must not swap camera paths halfway
 // through a step. The next entry or exit picks up the new preference.
 transfer.immersive=firstPerson&&inside&&!settings.reduced
 doorBlockedUntil=brakeHintUntil=0
 slide.reset()
 resetWalk()
 steering=speed=aim=0
 pulse?.stop()
 if(transfer.enter&&vehicle===desk?.garage.stored())desk.garage.begin(transfer,'retrieve',recent)
 return transfer
}
function refill(){
 if(!reload&&ammo<12){reload=1;sound('reload')}
}
const beam=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xffe874}))
const flash=new T.Mesh(new T.IcosahedronGeometry(.12),new T.MeshBasicMaterial({color:0xfff49c}))
scene.add(beam,flash)
function shoot(){
 if(ride||tram.riding||transfer||fire>0||reload)return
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
function keyCode(e){
 if(e.code)return e.code
 if(e.key===']')return 'BracketRight'
 if(e.key===' ')return 'Space'
 if(e.key==='Shift')return 'ShiftLeft'
 return /^[a-z]$/i.test(e.key)?'Key'+e.key.toUpperCase():e.key
}
function leap(){
 if(tram.grip)return tram.grip.ring(time)
 if(!ride&&!transfer&&!tram.riding)walker.jump()
}
function cableAction(){
 if(!ride&&!transfer&&!walker.busy)journey.interact(time)
}
function faceCable(){
 yaw=(journey.viewSide===1?0:Math.PI)-(journey.inside?0:.72)
 pitch=journey.inside?.17:.21
}
function changeCamera(){
 if(transfer)return
 if(cinema.active)cinema.cycle()
 else if(scope.active)scope.cycle()
 else if(ride)inside=!inside
 else if(tram.riding&&!journey.crossing){
  journey.switchCamera()
  // Default to the front window, or a three-quarter view of the open platform.
  faceCable()
 }
 else if(!tram.riding){
  firstPerson=!firstPerson
  inside=firstPerson
  pitch=lookPitch(pitch,firstPerson)
  tracking.reset()
 }
}
function showPerspective(){
 const panel=$('#perspective')
 panel.hidden=!!(transfer||tram.riding||cinema.active||scope.active)
 if(panel.hidden)return
 $('#perspectiveName').textContent=ride?'Driving view':'Walking view'
 const first=ride?inside:firstPerson
 $('#nearView').textContent=ride?'Driver':'First person'
 $('#farView').textContent=ride?'Chase':'Third person'
 $('#nearView').setAttribute('aria-pressed',String(first))
 $('#farView').setAttribute('aria-pressed',String(!first))
}
for(const button of [$('#nearView'),$('#farView')])button.onclick=()=>{
 if(button.getAttribute('aria-pressed')!=='true')changeCamera()
 showPerspective()
}
onkeydown=e=>{
 if(scripted||window.astraReport||e.metaKey||e.ctrlKey||e.altKey)return
 if(desk?.active){e.preventDefault();if(!e.repeat)desk.key(keyCode(e));return}
 if(photos?.active)return photos.key(e,menu.command(keyCode(e))==='KeyP')
 if(e.repeat){
  if(paused&&['Enter','Space'].includes(keyCode(e)))e.preventDefault()
  return
 }
 if(menu.assigning){e.preventDefault();menu.bind(keyCode(e));return}
 const command=menu.command(keyCode(e))
 const mapKey=command==='KeyM'
 if(atlas.current()){
  if(e.key==='Escape'||mapKey){e.preventDefault();atlas.toggle()}
  else if(command==='KeyI'&&local){e.preventDefault();atlas.hours()}
  else if(atlas.key(keyCode(e)))e.preventDefault()
  return
 }
 if(e.key==='Escape'){
  e.preventDefault()
  if(mouse?.release())return
  if(cinema.active&&!paused)leaveCinema()
  else if(scope.active&&!paused)leaveStand()
  else if(!menu.locked)menu.toggle()
  return
 }
 if(paused||lost||e.target.closest?.('button')&&keyCode(e)==='Space')return
 if(cinema.active&&!['KeyE','KeyC','KeyB','KeyG','KeyH'].includes(command)){
  if(command?.startsWith('Arrow')||command==='Space')e.preventDefault()
  return
 }
 if(mapKey){e.preventDefault();atlas.toggle();return}
 if(!command)return
 if(desk&&command==='KeyU'){e.preventDefault();return serviceCar()}
 if(command==='KeyN')return daylight.cycle?.()
 if(command==='KeyV')return weather.cycle?.()
 if(command==='KeyP'){e.preventDefault();return openPhoto()}
 if(command==='KeyB'){e.preventDefault();local?.dismissArrival();return clips?.toggle()}
 if(command==='KeyL'||command==='KeyK')return radio?.tune(command==='KeyK')
 if(command==='KeyI'&&local&&!scope.active)return atlas.hours()
 if(command.startsWith('Arrow')||command==='Space')e.preventDefault()
 session?.input(command,true)
 if(command==='KeyG')return graphicsButton.click()
 if(command==='KeyH')document.body.classList.toggle('clean')
 sound('unlock');keys.add(command)
 if(command==='KeyJ')return offerLift()
 if(command==='KeyE')return interact()
 if(scope.active){
  if(command==='Space')viewer.request()
  if(command==='KeyC')scope.cycle()
  return
 }
 if(command==='KeyC')changeCamera()
 if(command==='KeyT')cableAction()
 if(command==='Space')leap()
 if(pulse&&keyCode(e)===pulseKey(menu))return selectPulse()
 if(pulse?.state.active){
  if(command==='KeyR')return pulse.stop()
  if(command==='KeyF')return pulse.press()
 }
 if(command==='KeyR')refill()
 if(command==='KeyF')shoot()
}
onkeyup=e=>{
 if(scripted||paused)return
 const code=menu.command(keyCode(e))
 session?.input(code,false)
 keys.delete(code)
}
let looking=false
let padReady=false
const mouse=freeRoam?mouseCapture(canvas,
 ()=>!paused&&!lost&&!scope.active&&!cinema.active&&!window.astraReport&&
   !document.hidden&&!$('#loading'),
 ()=>{
  looking=false
  keys.delete('Aim')
  keys.delete('Fire')
  keys.delete('PulseDrag')
  pulse?.interrupt()
 },()=>sound('unlock')):null
function clearInput(){
 mouse?.release()
 pulse?.interrupt()
 fares?.interrupt()
 padReady=false
 looking=false
 if(!drive)keys.clear()
 session?.input('blur')
 updateAudio(false)
}
onblur=()=>{desk?.close();clearInput()}
let returning=false
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){desk?.close();clearInput()}
 returning=!document.hidden&&!scripted&&!paused&&settings.volume>0
 last=performance.now()
})
oncontextmenu=e=>{if(e.target===canvas)e.preventDefault()}
onmousedown=e=>{
 if(cinema.active||e.target!==canvas||window.astraReport||scripted||paused||lost||e.button===1)return
 sound('unlock')
 if(e.button===2&&onFootView()){looking=true;return}
 if(e.button===0&&pulse?.state.active){
  keys.add('PulseDrag')
  return pulse.press()
 }
 const code=e.button===0?'Fire':'Aim'
 session?.input(code,true)
 keys.add(code)
 if(!scope.active&&code==='Fire')shoot()
}
onmouseup=e=>{
 if(e.button===0&&keys.delete('PulseDrag'))return
 if(e.button===2)looking=false
 if(scripted||paused)return
 const code=e.button===0?'Fire':'Aim'
 session?.input(code,false)
 keys.delete(code)
}
canvas.addEventListener('wheel',e=>{
 if(e.ctrlKey||lost||paused||window.astraReport||scripted)return
 if(onFootView()||(ride&&inside&&!transfer)){
  // Normalize trackpad input to the same units as mouse motion. A
  // browser zoom gesture should still reach the surrounding page.
  e.preventDefault()
  const scale=e.deltaMode===0?1:14
  const limit=1/settings.sensitivity
  look(clamp(.75*e.deltaX*scale,-105*limit,105*limit),
   clamp(e.deltaY*scale,-107*limit,107*limit))
  return
 }
 if(!scope.active)return
 e.preventDefault()
 const amount=-clamp(e.deltaY*(e.deltaMode===0?.0018:.048),-.45,.45)
 scope.turn(amount)
 session?.zoom(amount)
},{passive:false})
function look(dx,dy){
 session?.look(dx,dy)
 if(scope.active)return scope.pan(dx*.003*settings.sensitivity,dy*.003*settings.sensitivity)
 lookDelay=1.2
 yaw+=dx*.004*settings.sensitivity
 pitch=lookPitch(pitch+dy*.003*settings.sensitivity,onFootView())
}
onmousemove=e=>{
 if(!cinema.active&&!scripted&&!paused&&!lost&&(looking||keys.has('PulseDrag')||keys.has('Aim')||keys.has('Fire')||mouse?.locked)){
  look(e.movementX,e.movementY)
 }
}
let finish,reviewLens
// Three installs fresh disposal listeners when a restored context first uses
// a target. Release the old pass and each reflection/shadow allocation on
// loss, while WebGL ignores deletes and Three can still detach its listeners.
canvas.addEventListener('webglcontextlost',e=>{
 e.preventDefault()
 lost=true
 finish?.release()
 finish=undefined
 desk?.close()
 clearInput()
 const notice=document.createElement('div')
 notice.id='loading'
 notice.textContent='Restoring graphics…'
 document.body.append(notice)
})
canvas.addEventListener('webglcontextrestored',()=>{
 lost=false;last=performance.now()
 photos?.refresh()
 $('#loading')?.remove()
})
const held=(...list)=>list.some(k=>keys.has(k))
const sprinting=()=>held('ShiftLeft','ShiftRight')||pad?.sprint
const walking=()=>held('KeyQ')||pad?.walk
const stepped=recording&&params.has('step')
function update(dt){
 if(stepped)cinema.advance(dt)
 daylight.step(dt,clockRate.value)
 weather.step(dt,time+dt,clockRate.value)
 session?.beforeStep(keys,interact,pad)
 if(pad?.use)interact()
 if(scope.active||cinema.active){
  if(pad?.camera)changeCamera()
  if(pad?.jump&&scope.active)viewer.request()
  if(pad?.cancel){
   if(cinema.active)leaveCinema()
   else leaveStand()
  }else if(cinema.active)cinema.follow()
  else{
   const horizontal=held('ArrowRight','KeyD','KeyX')-held('ArrowLeft','KeyA','KeyZ')+(pad?.rx||pad?.x||0)
   const vertical=held('ArrowDown','KeyS')-held('ArrowUp','KeyW')+(pad?.ry||pad?.y||0)
   scope.pan(horizontal*dt*settings.sensitivity,vertical*dt*settings.sensitivity)
   if(pad?.throttle)scope.turn(pad.throttle*dt)
   scope.follow(dt,settings.reduced)
  }
  if(scope.active||cinema.active){
   time+=dt
   stepTires(dt)
   player.userData.animate(time,0)
   traffic.update({dt,time,ride,transfer,p:player.position,camera,replay})
   journey.tick(dt,time,true)
   session?.afterStep({ride,transfer,speed,yaw,pitch,steering,tram,scope})
   return
  }
 }
 if(pad?.camera)changeCamera()
 if(pad?.right&&pulseAvailable()){
  if(padReady)selectPulse()
 }else{
  if(pad?.up||pad?.right)radio?.tune(pad.right)
  if(padReady&&pad?.pulse&&pulse?.state.active)pulse.press()
 }
 if(padReady&&pad?.down)offerLift()
 padReady=!!pad
 if(pad?.cable)cableAction()
 if(pad?.jump)leap()
 if(pad?.rx||pad?.ry){
  yaw+=pad.rx*dt*2.6*settings.sensitivity
  pitch=lookPitch(pitch+pad.ry*dt*1.7*settings.sensitivity,onFootView())
  lookDelay=1.2
 }
 time+=dt
 fire=Math.max(0,fire-dt);aim=Math.max(0,aim-dt)
 if(reload){reload=Math.max(0,reload-dt);if(!reload)ammo=12}
 if(held('Fire'))shoot()
 beam.visible=flash.visible=fire>.095
 if(pulse?.state.active&&!pulseAvailable())pulse.stop()
 const projecting=!!pulse?.state.active
 const aiming=!ride&&!tram.riding&&(projecting||aim>0||held('Aim'))
 const f=held('KeyW','ArrowUp')-held('KeyS','ArrowDown')||(ride?pad?.throttle:-(pad?.y??0))||0
 const r=held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')||pad?.x||0
 yaw+=dt*2.2*(held('KeyX')-held('KeyZ'))
 const p=ride?ride.p:player.position
 lookDelay=Math.max(0,lookDelay-dt)
 if(tram.riding){
  speed=Math.abs(tram.velocity)
 }else if(transfer){
  if(transfer.immersive){
   yaw=transfer.car.a
   pitch=ride ? .19 : .155
   lookDelay=0
  }
  const done=transfer.driver?stepOccupiedEntry(transfer,player,dt,time,sound):stepTransfer(transfer,player,dt,time)
  if(done){
   desk?.complete(transfer,time)
   transfer=null
   sound('close')
  }
 }else if(ride){
 const before=speed
 const handbrake=held('ShiftLeft','ShiftRight')||pad?.handbrake
 const motion=slide.step(ride,speed,steering,f,r,held('Space')||pad?.brake,handbrake,weather.wet.value,dt)
 const hit=advanceVehicle(ride,motion,dt,traffic.blocked)
 speed=motion.speed
 steering=motion.steering
 if(hit)collision(hit)
 // Hold the road ahead in view while the car rotates under the camera.
 const follow=ride.a-slide.slip*(inside ? .47 : .77)
 if(!lookDelay&&!held('Aim','Fire','KeyX','KeyZ'))yaw+=Math.atan2(Math.sin(follow-yaw),Math.cos(follow-yaw))*(1-Math.exp(-dt*6))
 if(inside){
  const offset=Math.atan2(Math.sin(yaw-ride.a),Math.cos(yaw-ride.a))
  yaw=ride.a+clamp(offset,-1.24,1.24)
  pitch=clamp(pitch,-.33,.59)
 }
 pose(ride)
 ride.obj.userData.drive(dt,speed,steering,clamp((speed-before)/dt,-24,14),slide)
 player.userData.animate(time,0,false,false,0,1)
 }else{
 const oldX=p.x,oldZ=p.z
 speed=walker.step(dt,{f,r,yaw,aiming,sprint:sprinting(),walk:walking()})
 player.userData.firstPerson=firstPerson
 if(firstPerson)orientWalker(player,yaw,p.x-oldX,p.z-oldZ,dt)
 if(walker.takeoff)sound('jump')
 const strideX=-Math.sin(player.rotation.y),strideZ=-Math.cos(player.rotation.y)
 const slope=ground(p.x+strideX,p.z+strideZ)-ground(p.x,p.z)
 player.userData.animate(time,speed,walker.airborne,aiming&&!projecting,slope)
 const contact=soles.sample(dt,speed,walker.touchdown,weather.wet.value,settings.reduced)
 player.userData.footfall=contact
 if(contact){
  if(firstPerson)contact.firstPerson=true
  sound(contact.landing?'land':'step',contact)
  waterSteps.strike(contact)
 }
 }
 stepTires(dt)
 const cabSide=journey.viewSide
 if(tram.grip)tram.grip.input=Math.abs(pad?.throttle)>.1?pad.throttle:f
 if(awaitingPassenger){
  awaitingPassenger=!ride&&!transfer&&!tram.riding&&Math.hypot(p.x-startX,p.z-startZ)<.5
  if(awaitingPassenger)tram.dwell=2.5
 }
 traffic.update({dt,time,ride,transfer:transfer??fares?.crossing,p,camera,replay})
 fares?.step(dt,time,p,ride,transfer||tram.riding||journey.crossing||pursuit.active,speed,slide,lastImpact,settings.reduced)
 const wasAboard=tram.riding
 const wasCrossing=journey.crossing
 journey.tick(dt,time,ride||transfer||walker.busy)
 if(tram.riding){
  if(!journey.crossing&&cabSide!==journey.viewSide)faceCable()
  if(wasCrossing?.enter&&!journey.crossing){
   yaw=journey.side===1?0:Math.PI
   pitch=.17
  }
  speed=Math.abs(tram.velocity)
  journey.follow(yaw,pitch,settings.reduced,time)
 }else{
 if(wasAboard){
  speed=0
  player.rotation.set(0,-yaw,0)
 }
 if(onFootView()){
  drivingView.detach()
  street.follow({dt,time,yaw,pitch,speed,reduced:settings.reduced})
 }else{
  if(street.active)street.leave()
  drivingView.follow({dt,tram,inside,steering,time,ride,transfer,yaw,pitch,speed,aiming,reduced:settings.reduced,
   spectrum:inside&&ride?.variant===3?radio?.spectrum(settings.reduced):null,
   turning:lookDelay>0||held('KeyX','KeyZ')})
 }
 }
 if(projecting){
  if(!pulseAvailable())pulse.stop()
  else pulse.step(time,yaw,settings.reduced)
 }
 showAim=aiming
 session?.afterStep({ride,transfer,speed,yaw,pitch,steering,tram,slide})
}
districtLight(scene)
cullCars(scene,camera,cars)
const reflect=streetReflections(renderer,scene,camera,cars)
const updateFootShadows=footShadows(scene,player,crowd,ground)
function presentFrame(){
 const focus=photos?.focus
 if(scene.userData.graphics.name==='max'||focus){
  finish??=lens(renderer)
  finish(scene,camera,0,focus)
 }else{
  finish?.release()
  finish=undefined
  presentAir(renderer,scene,camera)
 }
}
function drawFrame(){
 const framing=!!(photos?.active||reviewLens?.frame||desk?.active)
 const pedestrian=ride||transfer||tram.riding||replay||cinema.active?null:player.position
 showPaloma(camera,time,pedestrian,cinema,settings.reduced)
 // All seats face the screen. Keep simulating the city, but don't draw
 // exterior lights, shadows or reflections behind the auditorium walls.
 if(cinema.active){
  player.visible=false
  renderer.info.reset()
  const mask=camera.layers.mask
  camera.layers.set(auditoriumLayer)
  try{presentFrame()}finally{camera.layers.mask=mask}
  return
 }
 const atStreet=(street.active||!!transfer?.immersive)&&!framing
 if(!replay)player.visible=atStreet||!tracking.atEye||framing
 showChinatown(camera,time,settings.reduced)
 showHill(camera,time,settings.reduced)
 scene.userData.updateLawn(camera,time)
 scene.userData.updateCafe(camera,time,pedestrian)
 updateCrowd(!!(atStreet||framing||ride||transfer||tram.riding),framing)
 street.body(atStreet)
 updateDrivers(camera,time)
 updateUmbrellas(camera,time)
 precipitation(camera,time,{ride,inside:inside&&!transfer&&!framing,speed,reduced:settings.reduced})
 updateFootShadows(camera,!!(ride||tram.riding||transfer))
 renderer.info.reset()
 const car=ride||transfer?.car
 const clearView=!replay&&!tram.riding&&!scope.active&&!tracking.atEye&&!atStreet&&(!inside||!ride||framing)
 focusThroughLeaves(camera,clearView?(car?.p??player.position):null,!!car)
 scene.userData.updateLamps(camera,time)
 scene.userData.updateHeadlights(camera,time,ride)
 reflect(replay?null:car||nearest(14),car?.p??player.position)
 if(!framing)drivingView.reflect(renderer,scene,car)
 scene.userData.reflectBay(renderer,camera,framing)
 scene.userData.pavementFocus=replay?null:ride?.p??player.position
 pavement(renderer,camera,framing)
 presentFrame()
 if(scope.active)viewer.capture()
}
renderer.info.autoReset=false
const draw=profile?profile.wrap(drawFrame):drawFrame
const tick=1/60,accelerated=drive&&params.has('step')
let showAim=false,last=performance.now(),accumulator=accelerated?0:tick
let frame=playFrame
if(freeRoam&&!params.has('replay')&&params.get('measure')==='after-hours'){
 measurement=measurePlay({build:BUILD_ID,gl:context,graphics:scene.userData.graphics,button:graphicsButton,
  activities:{fares,pursuit,pulse,weather,daylight},playing:()=>!paused&&!lost,play:playFrame,
  detach(){frame=playFrame;measurement=null}})
 frame=measurement.frame
}
function playFrame(now){
 // The first foreground draw can block delivery of the audio state change.
 // Yield once if necessary. Never wait on a permission prompt or resume promise.
 if(returning){
  returning=false
  if(audioSuspended())return requestAnimationFrame(frame)
 }
 // Keep the projection and music together when the simulation caps a long frame.
 const elapsed=Math.max(0,(now-last)/1000)
 if(!stepped&&!paused&&!lost&&!document.hidden)cinema.advance(elapsed)
 const delta=Math.min(elapsed,.15)
 last=now
 if(!lost&&!document.hidden&&photos?.active){
  const input=pauseControls.read(document.hasFocus()?controller():null,true)
  if(input?.cancel||input?.pause)$('#photo-exit').click()
  else photos.paint()
 }else if(!lost&&!document.hidden){
  accumulator+=accelerated?(session.loopCount?5:1):delta
  while(accumulator+1e-8>=tick&&!session?.done){
   pad=scripted||!document.hasFocus()?null:controller()
   if(desk?.active){desk.pad(pad);accumulator=0;break}
   if(atlas.current()){
    atlas.pad(pad)
    accumulator=0
    break
   }
   const wasPaused=paused
   pad=pauseControls.read(pad)
   if(wasPaused||paused){accumulator=0;break}
   if(pad?.local&&local&&!paused&&!pad.pause&&!pad.map&&!cinema.active&&!scope.active)atlas.hours(true)
   else if(padReady&&pad?.left&&!paused&&!pad.pause&&!pad.map)serviceCar()
   if(pad?.map&&!paused&&!cinema.active)atlas.toggle(true)
   if(paused){accumulator=0;break}
   update(tick)
   if(pursuit?.pending){
    const count=responders.length
    pursuit.step({time,p:tram.riding?tram.p:ride?.p??player.position,ride,speed,reduced:settings.reduced,
      busy:transfer||tram.riding||journey.crossing||scope.active||cinema.active,
      crossing:fares.crossing?.landing})
    if(count!==responders.length)traffic.reindex()
   }
   accumulator-=tick
   // Draw the exact return before resetting actors, even on a slow frame.
   if(session?.atReturn)break
  }
  if(desk?.active)desk.render()
  else if(!paused){
   const p=ride?.p??player.position
   if(replay)replayView(now,camera,ground,{
    quality:scene.userData.graphics.name,width:context.drawingBufferWidth,height:context.drawingBufferHeight,
    build:BUILD_ID,gl:context,trafficSeed
   })
   else if(scope.active)viewer.update(scope)
   else if(!drive&&!cinema.active){
    atlas.keyLabel(!!pad)
    local?.update(!!pad)
    fares?.paint(camera,pad,menu.label('KeyJ'))
    const onFoot=!ride&&!transfer&&!walker.busy
    const near=onFoot&&!tram.riding?nearest():null
    const vehicle=ride||near
    const unowned=desk?.update(near)
    const doorsBlocked=!!vehicle&&!transfer&&(!ride||stoppedForExit(speed))&&!canOpenDoor(vehicle)
    // A failed exit must stop masking a usable door as soon as traffic moves.
    if(!doorsBlocked&&!near?.auto)doorBlockedUntil=0
    const brakeHint=time<brakeHintUntil
    const blockedHint=time<doorBlockedUntil||(doorsBlocked&&(!ride||brakeHint))
    const doorHint=blockedHint?'blocked':brakeHint?'brake':null
    const service=journey.status(time,onFoot)
    const route=atlas.tick(p,yaw,ride,time,{onFoot:onFoot&&!tram.riding,near,speed,pad,doorsBlocked,service})
    hud(p,yaw,ride,speed,ammo,reload,showAim,near,cars,parks,windingCenter,menu.label,!!pad,
     route,service,onFoot&&standAt(p),transfer,
     doorHint,
     slide.lock>0,onFoot&&walking()&&!sprinting(),onFoot&&canWatch(p.x,p.z),
     onFoot&&!tram.riding&&!journey.crossing&&local?.counter(p,!!pad),unowned,mouse?.hint)
   }
   showPulse?.(pulse.state,pulseAvailable(),!!pad,mouse?.locked)
   pulse?.paint(time,settings.reduced)
   scene.userData.seconds=time
   skyControls.hud?.()
   updateAudio()
   light(camera,replay?camera.position:p,time)
   draw()
   startup?.drawn()
   session?.frame(now)
   if(window.astraReport)updateAudio(false)
   $('#loading')?.remove()
   if(launchPhoto){launchPhoto=false;openPhoto()}
  }
 }
 if(!window.astraReport)requestAnimationFrame(frame)
}
if(touring){
 document.body.classList.add('clean')
 beam.visible=flash.visible=false
 const render=createTour({camera,scene,player,cars,crowd,ground,pose,light,renderer,reflect,updateDrivers,
  updateUmbrellas,updateFootShadows,precipitation,pavement})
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
 }else if(recording&&params.has('step')&&params.has('capture')){
 document.body.classList.add('clean')
 canvas.review=()=>session.trace.poses.at(-1)
 // Compare full stepped runs across graphics presets without timing the renderer.
 canvas.reviewTrace=()=>structuredClone(session.trace)
 canvas.reviewSky=skyControls.snapshot
 if(profile)canvas.renderProfile=profile.snapshot
 // Frame-accurate review of the real driving trial with no presentation timing.
 // Only advance forward, so input edges and every simulation tick are retained.
 document.getElementById('astra-progress')?.remove()
 canvas.renderFrame=(seconds,angle)=>{
  if(!Number.isFinite(seconds)||seconds<0||seconds>=session.seconds)throw RangeError('Invalid time')
  const target=Math.floor(seconds*60)+1
  if(target<session.trace.steps)throw RangeError('Reload to rewind')
  while(session.trace.steps<target&&!session.done)update(tick)
  if(!drive)updateAudio()
  scene.userData.seconds=time
  // Inspect a contact on the same tick as the normal view. Leave the
  // chase integrator, recorded pose and next simulation step untouched.
  try{
   if(angle){
    const {anchor,yaw,vehicle,shots}=subject()
    const shot=shots.find(s=>s.name===angle)
    if(!shot)throw RangeError('Available angles: '+shots.map(s=>s.name).join(', '))
    reviewLens??=portraitCamera(camera)
    reviewLens.start(anchor,vehicle?3.15:.45,ground,photoBlocked,yaw)
    reviewLens.frameShot(shot)
    drivingView.portrait(true)
   }
   light(camera,ride?.p??player.position,time)
   draw()
  }finally{
   if(reviewLens?.frame){
    reviewLens.end()
    drivingView.portrait(false)
   }
  }
  return session.trace.steps
 }
 canvas.renderFrame(0)
 $('#loading')?.remove()
}else{
 startup?.ready()
 requestAnimationFrame(frame)
}
