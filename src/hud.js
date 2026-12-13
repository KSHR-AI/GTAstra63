import {gripHints,gripPrompt} from './grip-display.js'
import {southCrossings,southEnd,southWidth} from './south-ridge.js'
import {districtName} from './city.js'
import {roads,cross,walkLine} from './navigation.js'
import {stoppedForExit} from './vehicle-motion.js'
import {vehicleName} from './vehicle-directory.js'
const $=s=>document.querySelector(s)
const ctx=$('#map').getContext('2d')
let hintKey,previous,streetMap

function bakeMap(parks,windingCenter){
  const sheet=document.createElement('canvas')
  sheet.width=1600
  sheet.height=1840
  const c=sheet.getContext('2d')
  c.translate(800,800)
  c.scale(2,2)
  c.fillStyle='#406474';c.fillRect(-400,-400,800,920)
  c.fillStyle='#b8bdbd';c.fillRect(-300,-300,600,600);c.fillRect(-7,-370,14,70)
  for(let x=-270;x<=270;x+=60)for(let z=-270;z<=270;z+=60){
    const park=parks.has(x+','+z)
    c.fillStyle=park?'#516a59':'#303c45'
    c.fillRect(x-25,z-25,50,50)
    c.fillStyle=park?'#5d8060':'#3d4b56'
    c.fillRect(x-23,z-23,46,46)
    if(!park){
      c.fillStyle='#35404c'
      for(let i=-18;i<16;i+=13)for(let j=-18;j<16;j+=13)c.fillRect(x+i,z+j,11,11)
    }
  }
  c.fillStyle='#b8bdbd';c.fillRect(-southWidth,300,2*southWidth,southEnd-300)
  for(const x of [-90,-30,30,90])for(const z of [330,390,450]){
    c.fillStyle=x===30&&z===450?'#516a59':'#3d4b56'
    c.fillRect(x-22,z-22,44,44)
  }
  c.strokeStyle='#e9cf99';c.lineWidth=6
  c.beginPath();c.moveTo(-30,0)
  for(let z=0;z>=-120;z--)c.lineTo(windingCenter(z),z)
  c.stroke()
  c.strokeStyle='#b9d5bc';c.lineWidth=2
  c.beginPath()
  for(const [x,z] of walkLine)c.lineTo(x,z)
  c.stroke()
  c.strokeStyle='#ebe7dc';c.lineWidth=1.2
  for(let d=-240;d<=240;d+=60){
    c.beginPath();c.moveTo(-300,d);c.lineTo(300,d)
    c.moveTo(d,-300);c.lineTo(d,300);c.stroke()
  }
  return sheet
}

function drawMap(p,yaw,ride,cars,parks,windingCenter,route,tram){
  streetMap??=bakeMap(parks,windingCenter)
  const c=ctx
  c.resetTransform()
  c.fillStyle='#406474';c.fillRect(0,0,360,360)
  c.translate(180,180);c.rotate(-yaw)
  c.scale(ride?1.6:2.3,ride?1.6:2.3)
  c.translate(-p.x,-p.z)
  c.drawImage(streetMap,-400,-400,800,920)
  for(const car of cars){
    if(car===ride||Math.abs(car.p.x-p.x)>115||Math.abs(car.p.z-p.z)>115)continue
    c.save();c.translate(car.p.x,car.p.z);c.rotate(car.a)
    c.strokeStyle='#263241';c.lineWidth=.75
    c.fillStyle=car.auto?'#637383':'#ffc866'
    c.fillRect(-1,-2,2,4);c.strokeRect(-1,-2,2,4)
    c.restore()
  }
  if(route){
    c.lineJoin='round'
    for(const walk of [false,true]){
      c.beginPath()
      let previous
      for(const {from,to,walk:onFoot} of route.segments){
        if(walk!==onFoot)continue
        if(from!==previous)c.moveTo(from.x,from.z)
        c.lineTo(to.x,to.z)
        previous=to
      }
      c.strokeStyle='#362c18';c.lineWidth=ride?9:7;c.stroke()
      if(walk)c.setLineDash([4,3])
      c.strokeStyle='#ffca59';c.lineWidth=ride?5.5:4.5;c.stroke()
      c.setLineDash([])
    }
    c.beginPath()
    c.arc(route.goal.x,route.goal.z,7,0,7)
    c.fillStyle='#ffca59';c.fill()
    c.lineWidth=2;c.strokeStyle='#242c30';c.stroke()
  }
  if(!tram.riding){
    c.save()
    c.translate(tram.p.x,tram.p.z)
    c.rotate(yaw)
    const r=ride?8:6
    c.beginPath();c.arc(0,0,r,0,7);c.fillStyle='#a73424';c.fill()
    c.lineWidth=.85;c.strokeStyle='#ffdda2';c.stroke()
    c.fillStyle='white';c.font='bold '+1.36*r+'px Arial'
    c.textAlign='center';c.fillText('H',0,r*.49)
    c.restore()
  }
  c.resetTransform();c.translate(180,180)
  c.fillStyle='#ffffff';c.strokeStyle='#14212d';c.lineWidth=4;c.lineJoin='round'
  c.beginPath();c.moveTo(0,-22);c.lineTo(15,15);c.lineTo(0,9);c.lineTo(-15,15);c.closePath();c.stroke();c.fill()
  const x=-151*Math.sin(yaw),y=-151*Math.cos(yaw)
  c.fillStyle='#101a24';c.beginPath();c.arc(x,y,19,0,7);c.fill()
  c.fillStyle='white';c.font='bold 24px Arial';c.textAlign='center';c.fillText('N',x,y+8)
}
const put=(selector,value)=>{
  const target=$(selector)
  if(target.textContent!==String(value))target.textContent=value
}

export function hud(p,yaw,ride,speed,ammo,reload,aim,near,cars,parks,windingCenter,label,pad,route,journey,stand,transfer,doorHint,handbrake,walking,watch,counter,unowned,lookKey='RMB'){
  const {tram,waiting,leaving,stop,obstruction,crossing,warning}=journey
  const aboard=tram.riding
  const service=pad?'RB':label('KeyT')
  const cue=leaving?'Cancel stop':tram.stopped?'Get off':'Request stop'
  const available=tram.stopped&&tram.current===stop?.name
  const move=pad?'L':'KeyW KeyA KeyS KeyD'.split(' ').map(label).join('')
  const action=pad?'Y':label('KeyE')
  const jump=pad?'A':label('Space')
  const look=pad?['R','Look']:[lookKey,lookKey==='Esc'?'Release':'Look']
  const hints=transfer?[]:tram.grip?gripHints(label,pad,action,jump,service,cue):aboard?
    [look,[pad?'X':label('KeyC'),'Camera'],[service,cue]]:ride?
    [[pad?'RT / LT':move,'Drive'],[jump,'Brake'],[pad?'B':label('ShiftLeft'),'Handbrake'],[action,'Exit']]:
    [[move,'Move'],[pad?'LB':label('KeyQ'),'Walk'],[pad?'B':label('ShiftLeft'),'Sprint'],[jump,'Jump'],look]
  if(aboard&&journey.shifts&&!crossing&&!tram.grip)hints.push([action,'Take grip'])
  if(!aboard&&!transfer)hints.push([pad?'X':label('KeyC'),'Camera'])
  const token=hints.flat().join()+(ride?.obj.userData.plate??'')
  if(token!==hintKey){
    hintKey=token
    $('#hints').innerHTML=hints.map(([key,name])=>'<span><kbd>'+key+'</kbd>'+name+'</span>').join('')
    $('#status svg').style.display=ride||aboard?'none':'block'
    $('#vehicle').hidden=!ride
    if(ride){
      put('#vehicle span',vehicleName(ride))
      put('#vehicle small',ride.obj.userData.plate)
    }
    put('#unit',ride||aboard?'MPH':'/ ∞')
  }
  $('#hints').classList.toggle('walking',!!walking&&!aboard&&!ride)
  $('#hints').classList.toggle('braking',!!handbrake)
  put('#ammo',ride||aboard?Math.round(Math.abs(speed)*2.237):reload?'···':ammo)
  $('#cross').style.display=aim?'block':'none'
  let prompt=ride||aboard||waiting?'':reload?'Reloading':near?'<kbd>'+action+'</kbd> '+(unowned?'Borrow ':'Take ')+vehicleName(near):''
  if(doorHint==='blocked'&&!aboard&&!waiting)prompt='No room to open the door'
  if(obstruction&&!prompt)prompt=obstruction
  if(stop&&!obstruction&&!aboard&&!waiting){
    const action='<kbd>'+service+'</kbd> '+(available?'Board cable car':'Wait for cable car')
    prompt=available?action:prompt+(prompt?'<i class="divider"></i>':'')+action
  }
  if(stand)prompt='<kbd>'+action+'</kbd> Use binoculars'
  if(doorHint==='brake'&&ride)prompt=stoppedForExit(speed)?
    '<kbd>'+action+'</kbd> Exit':'<kbd>'+jump+'</kbd> Brake to exit'
  if(transfer)prompt=transfer.staging&&transfer.driver.seated?'Waiting for the driver':''
  if(warning&&!transfer&&!ride&&(!stop||obstruction))prompt=warning
  if(watch)prompt='<kbd>'+action+'</kbd> Watch Last Ferry'
  if(!prompt&&counter)prompt=counter
  if(tram.grip&&!warning)prompt=gripPrompt(tram,journey.time,label,pad)
  const line=$('#line')
  line.hidden=!aboard&&!waiting
  if(!line.hidden){
    const status=waiting?'Waiting · '+service+' to cancel':crossing?(crossing.enter?'Boarding':'Getting off'):
      typeof leaving==='string'?'Destination · '+leaving:tram.stopped?'At stop':leaving?'Stop requested':'Next stop'
    put('#line small',status)
    put('#line b',waiting?.name||(tram.stopped?tram.current:tram.next))
  }
  if(previous!==prompt){$('#prompt').innerHTML=prompt;previous=prompt}
  put('#location',watch?'Paloma Cinema':districtName(p.x,p.z))
  const x=Math.round(p.x/60),z=Math.round(p.z/60)
  const alongX=Math.abs(p.z-z*60)<Math.abs(p.x-x*60)
  const bends=p.z>-120 && p.z<0 && Math.abs(p.x+30)<14
  const gardens=p.z>-120 && p.z<0 && Math.abs(p.x-30)<14
  put('#street',watch?'Now playing · Last Ferry':p.z<-286?'The waterfront':bends?'Lombard turns':gardens?'Terrace gardens':(alongX?(z>=5?southCrossings[z-5]?.[1]:cross[z+4]):roads[x+4])||'San Francisco')
  drawMap(p,yaw,ride,cars,parks,windingCenter,route,tram)
}
