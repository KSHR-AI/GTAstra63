import * as T from 'three'
import {height} from './street-surface.js'
import {applyPanelDamage} from './panel-damage.js'
import {vehicleName} from './vehicle-directory.js'
import {stoppedForExit} from './vehicle-motion.js'
import {motorworks,handling,inBay,lacquers,rims} from './motorworks.js'
import {shop} from './motorworks-shop.js'
import './motorworks.css'

// Standalone play has a tab-local allowance. Integration supplies city, and
// restores its garage slot alongside the base vehicle positions and damage.
function allowance(){
  let checkpoint
  return {cash:120,
    save(save,garage){
      if(save)checkpoint={at:save.savedAt,data:garage.snapshot(),cash:this.cash}
    },
    load(save,garage){
      const match=checkpoint?.at===save?.savedAt?checkpoint:null
      garage.restore(match?.data??null)
      this.cash=match?.cash??120
    },
    read:()=>null,
    commit(slot,next,{cost=0}={}){
      if(cost>this.cash)return false
      this.cash-=cost
      return true
    }
  }
}

function markers(scene,cars,garage){
  const canvas=document.createElement('canvas')
  canvas.width=384
  canvas.height=96
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#ffb956'
  ctx.fillRect(0,0,384,76)
  ctx.beginPath()
  ctx.moveTo(171,76);ctx.lineTo(213,76);ctx.lineTo(192,96);ctx.fill()
  ctx.fillStyle='#132728'
  ctx.font='900 45px Arial'
  ctx.fillText('!   UNOWNED',24,55)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const material=new T.SpriteMaterial({map,depthWrite:false,toneMapped:false})
  const signs=cars.filter(garage.designated).map(car=>{
    const sprite=new T.Sprite(material)
    scene.add(sprite)
    return {car,sprite}
  })
  return (p,recent,show)=>{
    for(const {car,sprite} of signs){
      const d=p.distanceTo(car.p)
      sprite.visible=show&&d<36&&garage.available(car,recent)
      if(!sprite.visible)continue
      const size=Math.min(4.8,1.46+d*.096)
      sprite.scale.set(size,size/4,1)
      sprite.position.copy(car.p)
      sprite.position.y+=2.05+size/8
    }
  }
}

const wrap=(n,length)=>(n+length)%length
const plate=c=>c.obj.userData.plate
export function serviceDesk({scene,camera,cars,city,setDamage,state,pause,interact,canOpenDoor,draw}){
  const local=city?null:allowance()
  city??=local
  const garage=motorworks({cars,city,setDamage}),building=shop(scene)
  const mark=markers(scene,cars,garage)
  const fill=scene.children.find(obj=>obj.isHemisphereLight)
  const hint=document.createElement('div'),panel=document.createElement('dialog')
  hint.id='motorCue'
  hint.role='status'
  panel.id='motorDesk'
  panel.setAttribute('aria-label','Lombard Motorworks')
  panel.innerHTML=`<div class="motorBrand">LOMBARD <b>MOTORWORKS</b></div>
    <div class="motorTicket"><b></b><span></span></div><h2></h2>
    <div class="motorSpec"></div><div class="motorChoices"></div>
    <output role="status"></output><div class="motorKeys"></div>`
  document.body.append(hint,panel)
  const el=q=>panel.querySelector(q)
  let current,row,paint,rim,repair,previewRepair,reverse,dirty,message='',until=0
  const flash=text=>{message=text;until=state().time+3}
  function option(s){
    if(s.blocked)return
    if(s.ride){
      if(inBay(s.ride.p))return {car:s.ride,mode:stoppedForExit(s.speed)?'service':'brake'}
    }else if(s.near){
      if(s.near===garage.stored())return {car:s.near,mode:'retrieve'}
      if(garage.available(s.near,s.recent))return {car:s.near,mode:'claim'}
    }
  }
  function update(nearby){
    const s=state(nearby),{p,recent,ride,near,pad,label,time}=s
    // The chase boom normally rises with speed and the street grade.
    // As it crosses the shutter, tuck it under the lintel, retaining
    // the focus on the driver. The cockpit already clears the doorway.
    const eye=camera.position
    if(Math.abs(p.x+30)<4.4&&p.z<47&&p.z>34&&eye.z<56){
      const limit=height(-30,46)+3.45+Math.max(0,eye.z-46)*.24
      if(eye.y>limit){
        eye.y=limit
        camera.lookAt(p.x,p.y+1.22,p.z)
      }
    }
    building.visible=Math.abs(p.x+30)<110&&Math.abs(p.z-41)<110
    mark(p,recent,!ride&&!s.blocked&&!document.body.classList.contains('clean'))
    const key=pad?'←':label,action=option(s)
    let text=''
    if(!s.blocked){
      if(time<until)text=message
      else if(action?.mode==='claim')text='Unowned  ·  '+key+'  Take for keeps · pursuit risk'
      else if(action?.mode==='retrieve')text=key+'  Retrieve favorite  ·  '+plate(near)
      else if(action?.mode==='service')text=key+'  Motorworks  ·  Repair, finish & store'
      else if(action)text='Brake to stop for service'
      else if(Math.abs(p.x+30)<12&&p.z>46&&p.z<68)text='Motorworks  ·  Drive north between the gold lines'
      else if(!ride&&near===cars[0]){
        const estate=cars[cars.length===139?109:55]
        text=garage.available(estate,recent)&&p.distanceTo(estate.p)<36?
          'Your coupe  ·  Unowned estate 30 m down Hyde':'Your coupe  ·  BAY63'
      }
      else if(ride&&time<until+14)text=handling(ride)+'  ·  Motorworks on Lombard'
    }
    if(hint.textContent!==text)hint.textContent=text
    return action?.mode==='claim'
  }

  function transfer(kind,car){
    if(!canOpenDoor(car))return flash('No clear door · make room and try again')
    const action=interact()
    if(action?.car===car&&kind!=='retrieve')garage.begin(action,kind,state().recent)
  }
  function complete(action,time){
    const result=garage.complete(action,time)
    if(result===false)flash('Motorworks unavailable · no change recorded')
    if(result){
      const car=action.car
      flash(car===garage.stored()?'Secured  ·  '+plate(car):plate(car)+'  ·  '+handling(car))
    }
  }
  function present(){
    const {car,mode}=current
    const service=mode==='service',count=car.damage?.length||0
    const cost=garage.quote(car,paint,rim,repair)
    el('.motorTicket b').textContent=plate(car)
    el('.motorTicket span').textContent=service?'$'+city.cash+' available':'UNOWNED'
    el('h2').textContent=vehicleName(car)
    el('.motorSpec').textContent=handling(car)
    const choices=service?[
      ['Lacquer',lacquers[paint][0],lacquers[paint][1]],
      ['Wheels',rims[rim][0],rims[rim][1]],
      ['Bodywork',!count?'Pristine':repair?'Repair · $25':count+' impact'+(count===1?'':'s')],
      ['Inspect',reverse?'From bench':'From street'],
      ['Fit selection','$'+cost],
      ['Store & step out',garage.stored()?'Bay full':'Free']
    ]:[['Take for keeps','Pursuit risk'],['Leave it','']]
    const list=el('.motorChoices')
    list.replaceChildren()
    choices.forEach(([name,value,color],i)=>{
      const button=document.createElement('button')
      button.innerHTML='<span></span><b></b>'
      button.firstChild.textContent=name
      button.lastChild.textContent=value
      if(color)button.style.setProperty('--chip','#'+color.toString(16).padStart(6,'0'))
      if(service&&i<4)button.className='adjust'
      button.onclick=()=>{row=i;command('ok')}
      list.append(button)
    })
    el('output').textContent=service?'Preview only · lacquer $45 / wheels $20':
      'Taking this car alerts patrols. Use your usual enter control for a regular ride.'
    el('.motorKeys').textContent=state().pad?'D-pad  Select    A  Confirm    B  Back':'↑ ↓  Select    ← →  Try    Enter  Confirm    Esc  Back'
    focus()
  }
  function focus(){
    const list=el('.motorChoices')
    for(const button of list.children)button.classList.remove('chosen')
    list.children[row].classList.add('chosen')
    list.children[row].focus({preventScroll:true})
    list.children[row].scrollIntoView({block:'nearest'})
  }
  function open(){
    const next=option(state())
    if(!next||next.mode==='brake')return
    if(!canOpenDoor(next.car)&&next.mode!=='service')return flash('Door blocked · wait for space')
    if(next.mode==='retrieve')return transfer('retrieve',next.car)
    current=next
    row=0
    ;[paint,rim]=garage.finish(next.car)
    previewRepair=repair=reverse=false
    dirty=next.mode==='service'
    pause(true)
    document.body.classList.add('motorOpen')
    panel.showModal()
    present()
  }
  function preview(){
    const {car}=current
    garage.preview(car,paint,rim)
    if(previewRepair!==repair)applyPanelDamage(car.obj,repair?[]:car.damage)
    previewRepair=repair
    dirty=true
  }
  function close(){
    if(!current)return
    if(current.mode==='service'){
      ;[paint,rim]=garage.finish(current.car)
      repair=false
      preview()
    }
    current=null
    panel.close()
    document.body.classList.remove('motorOpen')
    pause(false)
  }
  panel.oncancel=e=>{e.preventDefault();close()}
  function command(code){
    if(!current)return
    if(code==='back')return close()
    const {car,mode}=current,ok=code==='ok'
    if(code==='up'||code==='down'){
      row=wrap(row+(code==='up'?-1:1),el('.motorChoices').children.length)
      return focus()
    }
    if(mode==='claim'){
      if(!ok)return
      close()
      if(!row)transfer('claim',car)
      return
    }
    const output=el('output')
    if(row===5&&ok){
      if(garage.stored())return output.textContent='Retrieve '+plate(garage.stored())+' first.'
      if(garage.quote(car,paint,rim,repair))return output.textContent='Fit your changes or cancel the preview first.'
      if(!canOpenDoor(car))return output.textContent='No clear door. Back out and reposition.'
      close()
      return transfer('store',car)
    }
    if(row===4&&ok){
      const cost=garage.quote(car,paint,rim,repair)
      if(!cost)return output.textContent='Try a new finish or choose a repair first.'
      if(!garage.purchase(car,paint,rim,repair))return output.textContent=cost>city.cash?'Need $'+(cost-city.cash)+' more.':'Service declined. Nothing charged.'
      repair=previewRepair=false
      present()
      output.textContent='Fitted to '+plate(car)+'  ·  Paid $'+cost
      return
    }
    if(row>3||!['ok','left','right'].includes(code))return
    const delta=code==='left'?-1:1
    if(row===0)paint=wrap(paint+delta,lacquers.length)
    if(row===1)rim=wrap(rim+delta,rims.length)
    if(row===2&&car.damage?.length)repair=!repair
    if(row===3)reverse=!reverse
    present()
    preview()
  }
  // Use the real chassis, lighting and panels. Frame the side with more
  // space by default and move the optical centre clear of the work order.
  function render(){
    if(!current||!dirty)return
    const {p}=current.car
    const side=(p.x<-30?1:-1)*(reverse?-1:1)
    const previous=camera.clone()
    const z=reverse?Math.max(34.2,p.z-4.3):p.z+4.3
    camera.position.set(T.MathUtils.clamp(p.x+side*3.82,-33.97,-26.03),p.y+2.25,z)
    camera.lookAt(p.x,p.y+.85,p.z)
    camera.fov=Math.max(42,2*Math.atan(2.3/camera.position.distanceTo(p))*180/Math.PI)
    camera.setViewOffset(innerWidth,innerHeight,-panel.offsetWidth*.55,0,innerWidth,innerHeight)
    const original=fill.intensity
    try{draw(()=>{fill.intensity=2.45})}finally{
      fill.intensity=original
      camera.copy(previous)
      dirty=false
    }
  }
  const keys={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',Escape:'back',Enter:'ok',Space:'ok'}
  return {garage,open,update,close,render,complete,get active(){return !!current},
    key:code=>command(keys[code]),
    pad:pad=>command(pad?.cancel||pad?.pause?'back':pad?.jump?'ok':['up','down','left','right'].find(k=>pad?.[k])),
    saved(save){local?.save(save,garage)},
    load(save){
      if(local)local.load(save,garage)
      else if(!garage.restore(city.read('garage')))garage.restore(null)
      until=0
    }}
}
