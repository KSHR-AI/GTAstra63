import {Float32BufferAttribute,LatheGeometry,Vector2,Vector3,Mesh,SphereGeometry,MeshStandardMaterial,MathUtils} from 'three'
import {ground,wall} from './world.js'
import {person} from './person.js'
import {installCrowdRenderer} from './crowd-renderer.js'
import {passage,beginTransfer,stepTransfer} from './driving.js'
import {clearance} from './traffic.js'
import {stoppedForExit} from './vehicle-motion.js'
import {directions,instruction} from './navigation.js'
import {night} from './daylight.js'
import {installInversion} from './hyde-inversion.js'
import {sound} from './audio.js'

const {clamp,smoothstep}=MathUtils
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const gardens={name:'Terrace gardens',x:5,z:-41}
const pier={name:'Hyde Street Pier',x:5,z:-278}
const coffee={name:'Sunset Coffee',x:5,z:94}

// Recreate transient whereabouts on reset. Only completed rides survive a host save.
function locals(){
  return [
    {name:'Moth',id:3,cap:0xffaf24,home:68.6,goal:gardens,
      first:'I cut sound at the Paloma. I’m taping the fog.',
      rough:'You again! Last time I mostly got glove box.',
      scenic:'Same driver! I kept that long take of the city.',
      smooth:'Hey, velvet wheels. I got the whole hill on tape.',
      jolt:'That’ll peak the tape. Easy on the next one?',
      detour:'Keep rolling. That’s a whole B-side.',
      thanks:'Hear that? The rails hum before the car comes.',
      again:'Got the rails. One more for the gulls?'},
    {name:'Crumb',id:2,cap:0x8cdbce,home:153,goal:coffee,
      first:'Sunset Coffee, please. I’m on sourdough till dawn.',
      rough:'Hey! Gently this time. The starter’s alive.',
      scenic:'Another scenic route? My dough’s got time.',
      smooth:'Oh good, you. Didn’t lose a bubble last time.',
      jolt:'Oof. That’s one way to punch it down.',
      detour:'Long way round? Fine by me. Slow rise.',
      thanks:'Come by at six. Follow the smell.'}
  ]
}

// The save slot contains no actor, active fare, timer, money or position.
const styles=['rough','smooth','scenic',null]
export function validate(data){
  return data===null||!!data&&Object.getPrototypeOf(data)===Object.prototype&&
    Object.keys(data).length===3&&data.v===1&&styles.includes(data.moth)&&styles.includes(data.crumb)
}

function makeActor(local,scene){
  const body=person(local.id)
  // Batch the rig before attaching the cap and recorder as separate materials.
  const batch=installCrowdRenderer([],body)
  function range(distance2){
    body.userData.setRange(distance2)
    batch()
  }
  body.userData.ground=ground
  const joint=name=>body.getObjectByName(name)
  const head=joint('head')
  // Roll the cuff above the brows, with a dark bound edge and a knitted rib.
  const rings=[[.108,.175],[.138,.166],[.148,.172],[.15,.179],[.15,.186],
    [.149,.189],[.149,.212],[.144,.219],[.137,.22],[.136,.25],
    [.126,.278],[.109,.301],[.081,.318],[.041,.329],[0,.333]]
  const geometry=new LatheGeometry(rings.map(r=>new Vector2(...r)),96)
  const points=geometry.attributes.position
  const colors=[]
  for(let i=0;i<points.count;i++){
    const row=i%rings.length
    const rib=Math.floor(i/rings.length)%2
    const tint=row<2?.26:row===4?.1:row===8?.36:rib?.72:1
    colors.push(tint,tint,tint)
    points.setY(i,points.getY(i)-points.getZ(i)*.105)
  }
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  const wool=new MeshStandardMaterial({color:local.cap,vertexColors:true,
    emissive:local.cap,emissiveIntensity:.085,roughness:1})
  const hat=new Mesh(geometry,wool)
  hat.scale.z=1.12
  head.add(hat)
  const arms=[-1,1].map(s=>({s,arm:joint('arm'+s),fore:joint('fore'+s)}))
  // Moth carries a little tape recorder, with a foam windscreen and tally light.
  if(local.id===3){
    const mic=new Mesh(new SphereGeometry(.063,12,8),new MeshStandardMaterial({color:0x403b45}))
    mic.position.set(.042,-.44,-.027)
    const lamp=new Mesh(new SphereGeometry(.014,8,5),
      new MeshStandardMaterial({emissive:0xff4a24,emissiveIntensity:2}))
    lamp.position.set(-.018,.016,-.057)
    mic.add(lamp)
    arms[0].fore.add(mic)
  }
  installInversion(scene,body)
  return {body,head,arms,range}
}

function wave(actor,p,time,reduced){
  const {body,arms,head}=actor
  body.rotation.set(0,Math.atan2(body.position.x-p.x,body.position.z-p.z),0)
  body.userData.animate(time)
  const {arm,fore}=arms[1]
  const beat=reduced?0:Math.sin(time*5)
  arm.rotation.set(.25,0,2.36+.14*beat)
  fore.rotation.set(.34,0,.65+.32*beat)
  head.rotation.x=.08+.04*beat
}

function lap(actor,weight,look){
  for(const {s,arm,fore} of actor.arms){
    arm.rotation.x+=(.18-arm.rotation.x)*weight
    arm.rotation.y*=1-weight
    arm.rotation.z+=(s*.13-arm.rotation.z)*weight
    fore.rotation.set(1.21*weight+fore.rotation.x*(1-weight),0,-s*.48*weight)
  }
  actor.head.rotation.y+=look*.62*weight
}

// Use the car's own hinge, grip, sill and suspension. Both seat lookups
// resolve to the right cushion so the shared transfer never crosses left.
function crossing(car,body,route,enter){
  const action=beginTransfer(car,body,route,enter)
  const {door,seat,cabin}=car.obj.userData
  action.car={a:car.a,obj:{userData:{door,cabin,seat:()=>seat(1)}}}
  action.walk=Math.max(action.walk,action.dist/2.05)
  action.duration=action.walk+1.35
  return action
}

function sidewalk(z,cars){
  for(const dz of [0,-1,1,-2,2,-3,3]){
    for(const x of [8.5,9.75,10.6,11.35]){
      const point=new Vector3(x,ground(x,z+dz)+.02,z+dz)
      if(!wall(x,point.z,.44)&&!cars.some(c=>clearance(point,c)<1.36))return point
    }
  }
}

// A stopped car must face the east pavement with a clear passenger door.
// Check the whole walk, including gaps between parked cars, before opening.
function path(car,curb,cars,tram){
  const route=passage(car,curb,cars,clearance,tram)
  if(route?.side!==1)return
  const sample=new Vector3()
  const count=Math.ceil(distance(route.atDoor,curb)/.28)
  const nearby=cars.filter(c=>c!==car&&distance(car.p,c.p)<17)
  for(let i=0;i<=count;i++){
    sample.lerpVectors(route.atDoor,curb,i/count)
    if(wall(sample.x,sample.z,.41)||clearance(sample,car)<1.23||
      nearby.some(c=>clearance(sample,c)<1.36))return
  }
  route.outside=curb
  return route
}

function cuePanel(){
  const box=document.createElement('aside')
  box.id='nightFare'
  box.innerHTML='<div class="hail"></div><div class="voice"><b></b><span></span></div>'
  const [pin,line]=box.children
  const [name,words]=line.children
  const point=new Vector3()
  function put(el,value){if(el.textContent!==value)el.textContent=value}
  document.body.append(box)
  box.hidden=true
  return (local,camera,target,title,quote)=>{
    if(box.hidden!==!local)box.hidden=!local
    if(!local)return
    line.hidden=!quote
    if(quote){
      put(name,local.name)
      put(words,quote)
    }
    pin.hidden=!title
    if(!title)return
    point.copy(target)
    point.y+=2.36
    point.project(camera)
    const behind=point.z>1
    const x=behind?Math.sign(-point.x):point.x
    const y=behind?0:point.y
    pin.style.left=clamp((1+x)*innerWidth/2,117,innerWidth-117)+'px'
    pin.style.top=clamp((1-y)*innerHeight/2,Math.abs(x)>.45?165:85,innerHeight*.64)+'px'
    put(pin,(x<-.86?'‹  ':'')+title+(x>.86?'  ›':''))
  }
}

export function nightFares(scene,cars,tram,city=null,draw=cuePanel(),responders=[]){
  const vehicles=()=>responders.length?cars.concat(responders):cars
  const actors=new Map()
  let roster=locals(),local,actor,car,action,curb,guide,history
  let state='waiting',request=false,reduced=false,line='',until=0,elapsed=0
  let hint='',target,caption,shown,offer,alongside,route

  function speak(text,time,duration=5){
    line=text
    until=time+duration
  }
  function release(){
    offer=alongside=false
    if(action&&car)car.obj.userData.door(1,0)
    if(actor)actor.body.removeFromParent()
    car=action=local=actor=guide=history=route=null
    state='waiting'
    request=false
    line=''
    elapsed=0
  }
  function snapshot(){
    return {v:1,moth:roster[0].last??null,crumb:roster[1].last??null}
  }
  function restore(data=null){
    if(!validate(data))return false
    release()
    roster=locals()
    roster[0].last=data?.moth
    roster[1].last=data?.crumb
    shown=false
    draw()
    return true
  }
  function finish(time){
    // Stepping clear of the sill ends the ride. Walking away is independent
    // of the driver's next move. Only the host can award money or tips.
    const style=history.rough?'rough':history.scenic?'scenic':'smooth'
    const riderId=local.name.toLowerCase()
    const next={...snapshot(),[riderId]:style}
    const amount=(local.goal===pier?26:local.goal===gardens?15:10)+(style==='smooth'?3:0)
    const event={kind:'fare-complete',x:car.p.x,z:car.p.z,tick:Math.round(time*60),
      vehicleId:cars.indexOf(car),intensity:1,amount,riderId,pickupTick:history.pickupTick}
    state='walking'
    if(!city||city.commit('fares',next,{event}))local.last=style
    history=guide=car=route=null
  }
  function arrive(time){
    const more=local.goal===gardens
    local.goal=more?pier:local.id===3?gardens:coffee
    local.curb=curb
    local.rest=!more
    action=null
    state='listening'
    elapsed=0
    speak(more?local.thanks:local.id===3?'That’s the one. Gulls in stereo.':local.thanks,time)
  }
  function wait(p,time,ride,speed){
    if(night.value<.45){
      if(local)release()
      return
    }
    for(const rider of roster){
      if(rider.rest&&distance(p,rider.curb)>54){
        rider.rest=false
        rider.curb=null
      }
    }
    if(local&&distance(p,curb)>42)release()
    if(!local){
      local=roster.find(r=>!r.rest&&distance(p,r.curb??{x:10,z:r.home})<38)
      if(!local)return
      curb=local.curb??sidewalk(local.home,cars)
      if(!curb){local=null;return}
      if(!actors.has(local.id))actors.set(local.id,makeActor(local,scene))
      actor=actors.get(local.id)
      scene.add(actor.body)
    }
    if(cars.some(c=>clearance(curb,c)<1.28)){
      const next=sidewalk(curb.z,cars)
      if(!next){release();return}
      local.curb=curb=next
    }
    actor.body.position.copy(curb)
    actor.range(curb.distanceToSquared(p))
    wave(actor,p,time,reduced)
    shown=true
    target=curb
    hint=local.name+'  ·  '+local.goal.name
    if(!ride){
      if(distance(p,curb)<16)hint=local.name+'  ·  Needs a lift'
      return
    }
    if(distance(p,curb)>13)return
    alongside=true
    hint='Stop alongside  ·  '+local.name
    if(!stoppedForExit(speed))return
    const route=door(ride)
    if(!route)return
    offer=true
    hint='Give '+local.name+' a lift'
    if(!request)return
    car=ride
    state='boarding'
    action=crossing(car,actor.body,route,true)
    const rep=city?.reputation?.(p.x,p.z)??0
    const hello=rep>=30?'You’re the one the cable crew swears by.'
      :rep<=-30?'I’ve heard about you up on Hyde. Go easy.':local.first
    speak(local.last?local[local.last]:hello,time,action.duration+3)
    sound('enter')
  }
  function door(ride){
    if(Math.cos(ride.a)<.82){
      hint='Face north on Hyde'
      return
    }
    if(ride.p.x<.85||ride.p.x>7.35){
      hint=ride.p.x<.85?'Move right of the tracks':'Move left into the lane'
      return
    }
    const junction=60*Math.round(ride.p.z/60)
    if(Math.abs(ride.p.z-junction)<11){
      hint=curb.z>junction?'Back up from the junction':'Clear the junction'
      return
    }
    if(Math.abs(ride.p.z-curb.z)>9){
      hint='Pull alongside the curb'
      return
    }
    // Don't flash a boarding offer in the short gap between two moving
    // drivers. Keep checking the full path during the transfer as well.
    if(cars.some(c=>{
      if(!c.auto||c.p.x<ride.p.x||c.p.x>curb.x+1.36)return false
      const dz=c.p.z-ride.p.z,velocity=(c.velocity??c.auto)*Math.cos(c.a)
      return Math.abs(velocity)>.5&&Math.abs(dz)<3.6+Math.max(0,velocity*Math.sign(dz))
    })){
      hint='Wait for traffic  ·  '+local.name
      return
    }
    const route=path(ride,curb,vehicles(),tram)
    if(!route)hint='Door blocked  ·  Roll a little'
    return route
  }
  function sit(time){
    const body=actor.body
    const {cabin,seat}=car.obj.userData
    if(body.parent!==cabin)cabin.add(body)
    body.position.copy(seat(1))
    body.position.y-=.48*body.scale.y
    body.quaternion.identity()
    body.userData.animate(time,0,false,false,0,1)
    lap(actor,1,smoothstep(until-time,0,.65))
  }
  function transfer(dt,time,speed,observer){
    const enter=state==='boarding'
    const body=actor.body
    if(state==='walking'){
      const p=body.position
      const d=distance(p,curb)
      const next=p.clone().lerp(curb,Math.min(1,dt*1.95/d))
      if(vehicles().some(c=>clearance(next,c)<1.27&&clearance(next,c)<clearance(p,c))){
        // A newly parked car can seal the route indefinitely. Retire only
        // after the player has left the block, preserving the settled fare.
        if(distance(p,observer)>45){release();return}
        body.userData.animate(time)
        return
      }
      body.rotation.set(0,Math.atan2(p.x-curb.x,p.z-curb.z),0)
      p.copy(next)
      p.y=ground(p.x,p.z)+.02
      body.userData.animate(time,1.95)
      if(d<.06)arrive(time)
      return
    }
    if(!stoppedForExit(speed)||!path(car,curb,vehicles(),tram)){
      car.obj.userData.door(1,0)
      action=null
      if(enter){
        scene.add(body)
        body.position.copy(curb)
        state='waiting'
        car=null
        speak('I’ll wait for a clear door.',time,3)
      }else{
        state='riding'
        sit(time)
        speak('A bit more room on my side?',time,3)
      }
      return
    }
    actor.range(body.position.distanceToSquared(car.p))
    const done=stepTransfer(action,body,dt,time)
    const progress=action.contact.progress
    if(progress>.86)lap(actor,smoothstep(progress,.86,1),0)
    if(!enter&&action.elapsed>=action.duration-action.walk){
      sound('close')
      finish(time)
      return
    }
    if(!done)return
    sound('close')
    state='riding'
    action=null
    guide=directions({...local.goal,x:0},true)
    history={pickupTick:Math.round(time*60),meters:0,direct:distance(car.p,local.goal),rough:false,scenic:false}
    sit(time)
  }
  function rideAlong(dt,time,speed,slide,impact){
    const v=Math.abs(speed)
    history.meters+=v*dt
    if(!history.rough&&(slide.lock>.5&&v>7||Math.abs(slide.yawRate)*v>19||
      impact?.time===time&&impact.force>.15)){
      history.rough=true
      speak(local.jolt,time)
    }else if(!history.scenic&&!history.rough&&history.meters>history.direct+42){
      history.scenic=true
      speak(local.detour,time)
    }
    sit(time)
    const goal=local.goal
    target={...goal,y:ground(goal.x,goal.z)}
    const meters=distance(car.p,goal)
    // Share the same Hyde shortcut with the radar, even across junctions.
    route=Math.abs(car.p.x)<8?{goal,segments:[{from:car.p,to:goal,walk:false}]}:guide(car.p)
    if(meters>12){
      // Stay with Hyde across junctions. Nearest-edge snapping here
      // otherwise briefly sends a straight-ahead driver round the corner.
      if(Math.abs(car.p.x)<8){
        const dz=car.p.z-goal.z
        const ahead=dz*Math.cos(car.a)>0
        hint=(ahead?'↑  '+goal.name:'↶  Turn around')+'  ·  '+Math.round(Math.abs(dz))+' m'
        return
      }
      route.goal=goal
      const cue=instruction(route,car.a,speed)
      if(cue.text!==goal.name){
        // Point out the next street when the driver takes a detour.
        const segment=route.segments.find(s=>s.name===cue.text)
        if(segment)target={...segment.from,y:ground(segment.from.x,segment.from.z)}
      }
      hint=cue.symbol+'  '+cue.text+'  ·  '+Math.round(cue.meters)+' m'
      return
    }
    alongside=true
    hint='Stop  ·  '+goal.name
    if(!stoppedForExit(speed))return
    // Try nearby pavement on either side of a pole or parked bumper.
    for(const z of [car.p.z-3.6,car.p.z+1,goal.z,goal.z+4,goal.z-4]){
      if(Math.abs(z-goal.z)>10)continue
      curb=sidewalk(z,cars)
      if(!curb){hint='Busy curb  ·  Roll a little';continue}
      const route=door(car)
      if(!route)continue
      scene.attach(actor.body)
      state='leaving'
      action=crossing(car,actor.body,route,false)
      sound('exit')
      return
    }
  }
  function step(dt,time,p,ride,busy,speed,slide,impact,motion=false){
    offer=alongside=false
    reduced=motion
    hint=''
    shown=false
    if(car&&(ride!==car||busy))release()
    if(state==='waiting'){
      if(!busy)wait(p,time,ride,speed)
    }else{
      shown=true
      if(state==='riding')rideAlong(dt,time,speed,slide,impact)
      else if(action)transfer(dt,time,speed,p)
      else{
        elapsed+=dt
        actor.body.userData.animate(time)
        actor.body.rotation.set(0,local.rest?-1.15:1.15,0)
        if(!local.rest){
          const raise=smoothstep(elapsed,0,.55)*(1-smoothstep(elapsed,3.4,4))
          actor.arms[0].arm.rotation.x+=raise*.85
          actor.arms[0].fore.rotation.x+=raise*1.55
          actor.head.rotation.y=reduced?0:.24*Math.sin(elapsed*2)
        }
        if(distance(p,curb)>32||night.value<.45)release()
        else if(!local.rest&&elapsed>=4){
          state='waiting'
          speak(local.again,time)
        }
      }
    }
    if(action)hint=''
    request=false
    caption=time<until?line:''
  }
  // Read-only street approaches. Use the actual sidewalk choice when a
  // rider moves around parked cars. Stay outside the junction excluded
  // by door(), including Moth's first stop just south of Lombard.
  function pickups(){
    const result=[]
    for(const rider of roster){
      if(rider.rest||rider===local&&(car||state==='walking'))continue
      const z=(rider===local?curb:rider.curb)?.z??rider.home
      const offset=z-60*Math.round(z/60)
      const stop=Math.abs(offset)<12?z-offset+(offset<0?-12:12):z
      result.push({name:rider.name+' · Hyde',pickup:rider.name,x:3.4,z:stop})
    }
    return result
  }
  function status(){
    return {night:night.value>=.45,rider:local?.name,state,offer:!!offer,alongside,hint,goal:local?.goal.name}
  }
  return {
    step,restore,snapshot,pickups,status,
    get busy(){return !!car},
    get route(){return route},
    interrupt(){request=false},
    press(){if(offer)request=true},
    paint(camera,pad,label='J'){
      if(shown&&hint)camera.updateMatrixWorld()
      const prompt=offer&&hint?(pad?'D-pad ↓':label)+'   '+hint:hint
      draw(shown&&local,camera,target,car&&prompt?local.name+'  ·  '+prompt:prompt,caption)
    },
    get crossing(){
      if(!action)return
      return {car,side:1,atDoor:car?action.atDoor:actor.body.position,landing:actor.body.position}
    }
  }
}
