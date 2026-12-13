import './atlas.css'
import {atlasPad} from './atlas-pad.js'
import {atDestination,directions,driveLine,instruction,landmarks,platforms,sights,walkLine,waypoint} from './navigation.js'
import {parkingSpots} from './vehicle-directory.js'
import {bearing} from './activities.js'

const $=id=>document.getElementById(id)
const distance=m=>Math.round(m)+' m'
const number=i=>String(i+1).padStart(2,'0')
const line=points=>points.map(([x,z])=>x+','+z.toFixed(2)).join(' ')

// Coordinates in the viewBox are metres on the ground. Keep every visual
// feature on the same transform, including mouse picking on letterboxed tabs.
function background(parks){
  const dots=[],lots=[]
  for(let x=-270;x<=270;x+=60)for(let z=-270;z<=270;z+=60){
    const park=parks.has(x+','+z)
    lots.push(`<rect x="${x-24}" y="${z-24}" width="48" height="48" rx="3" fill="${park?'#476656':'#253441'}"/>`)
    if(!park){
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        if(i===0&&j===0&&!((x+z)%120))continue
        const w=9+(Math.abs(i*z+j*x+3*x)%7)*.51
        const h=9+(Math.abs(j*z+3*i*x)%11)*.31
        lots.push(`<rect x="${x+i*13-6}" y="${z+j*13-6}" width="${w}" height="${h}" rx=".8" fill="#314451"/>`)
      }
    }
  }
  for(let i=-240;i<=240;i+=60){
    dots.push('M'+i+' -282V300 M-300 '+i+'H300')
  }
  return `<defs>
    <pattern id="tide" width="36" height="14" patternUnits="userSpaceOnUse">
      <path d="M0 7 Q9 0 18 7 T36 7" fill="none" stroke="#508798" opacity=".18"/>
    </pattern>
    <pattern id="sheet" width="60" height="60" patternUnits="userSpaceOnUse">
      <path d="M0 0 H60 V60" fill="none" stroke="#81a7b8" opacity=".26"/>
    </pattern>
  </defs>
  <rect x="-900" y="-900" width="1800" height="1800" fill="url(#tide)"/>
  <path d="M-900 -246 L-412 -267 L-412 -295 L-321 -295 L-300 -300H300L362 -269H410V-242H900V880H-900Z" fill="#20333f"/>
  <rect x="-900" y="-900" width="1800" height="1800" fill="url(#sheet)"/>
  <path d="M-300 -300H-7V-370H7V-300H300V300H132V492H-132V300H-300Z" fill="#5b7382" stroke="#091a24" stroke-width="3"/>
  ${lots.join('')}
  ${[330,390,450].flatMap(z=>[-90,-30,30,90].map(x=>`<rect x="${x-22}" y="${z-22}" width="44" height="44" rx="2" fill="${x===30&&z===450?'#476656':'#314451'}"/>`)).join('')}
  <path d="M-120 300V480 M-60 300V480 M0 300V480 M60 300V480 M120 300V480 M-120 300H120 M-120 360H120 M-120 420H120 M-120 480H120" fill="none" stroke="#a4b4ba" stroke-width="1.1"/>
  <path d="${dots.join(' ')}" fill="none" stroke="#a4b4ba" stroke-width="1.1"/>
  <path d="M0 300V-290 M-300 60H300 M-300 -240H300" stroke="#c5c8bd" stroke-width="3.1"/>
  <polyline points="${line(driveLine)}" stroke="#cbb189" stroke-width="6" fill="none"/>
  <polyline points="${line(walkLine)}" stroke="#acc8a5" stroke-width="3" fill="none"/>
  <path d="M-286 -291H286 M0 -291V-364" stroke="#d7e3e8" stroke-width="2.5" stroke-dasharray="4 5"/>
  <text class="region" x="-128" y="-255">Fisherman’s Wharf</text>
  <text class="region" x="-178" y="32">Pacific Heights</text>
  <text class="region" x="192" y="-27">Financial District</text>
  <text class="region" x="-61" y="102">Russian Hill</text>
  <text class="region" x="44" y="214">Nob Hill</text>
  <text class="region" x="-110" y="472">Juniper Ridge</text>
  <text x="123" y="-338">SAN FRANCISCO BAY</text>
  <text x="24" y="-161" transform="rotate(-90 24 -161)">HYDE ST</text>
  <text x="169" y="65">LOMBARD ST</text>
  <text x="-238" y="-155" transform="rotate(-90 -238 -155)">VAN NESS AVE</text>
  <g transform="translate(-284,-356)"><path d="M0 -19L-10 12L0 6L10 12Z" fill="#edf4f6"/><text y="-25">N</text></g>
  <path d="M-298 307v6h100v-6" fill="none" stroke="#b1c6cc" stroke-width="2"/><text x="-165" y="317">100 m</text>`
}

function drawRoute(segments){
  let result=''
  for(const walk of [false,true]){
    let path='',last
    for(const {from,to,walk:foot} of segments){
      if(walk!==foot)continue
      if(last!==from)path+='M'+from.x+' '+from.z
      path+='L'+to.x+' '+to.z
      last=to
    }
    if(path){
      result+=`<path d="${path}" fill="none" stroke="#322b25" stroke-width="10" stroke-linejoin="round"/>
      <path d="${path}" fill="none" stroke="#ffd07c" stroke-width="6" stroke-linejoin="round" ${walk?'stroke-dasharray="5 5"':''}/>`
    }
  }
  return result
}

// Side profiles make the three silhouettes identifiable even when several
// cars share paint. The plate is the same registration as the rear bumper.
function vehicleButton(item,place,p,inCar){
  const label=document.createElement('span')
  label.textContent=place.name
  const details=document.createElement('small')
  details.textContent=place.plate+'  ·  '+distance(directions(place,inCar)(p).distance)
  label.append(details)
  const shape=document.createElementNS('http://www.w3.org/2000/svg','svg')
  shape.setAttribute('viewBox','0 0 100 38')
  shape.setAttribute('aria-hidden','true')
  shape.style.color='#'+place.color.toString(16).padStart(6,'0')
  const window=[
    'M33 16L44 7H62L77 16Z',
    'M29 16L41 6H66L78 16Z',
    'M27 16L38 4H88L92 16Z',
    'M31 16L45 6L34 16ZM61 16V10Q64 6 67 10V16'
  ][place.variant]
  const roof=[
    'M29 16L43 5H63L82 16',
    'M25 16L40 4H67L82 16',
    'M23 16L37 2H90L95 16',
    'M14 17L29 15L41 8L34 16H57L61 10L67 9L81 15L92 15'
  ][place.variant]
  shape.innerHTML=`<path d="${roof}H95L96 28H4L5 19Z" fill="currentColor" stroke="#f4f9fd" stroke-opacity=".6"/>
    <path d="${window}${place.variant===3?'':' M54 4V16'}" fill="#152836" stroke="#a4b8c5" stroke-width="1.6"/>
    <path d="M8 23H93" stroke="${place.variant===2?'#bd8959':'#fff8'}" stroke-width="${place.variant===2?5:1}"/>
    <path d="M6 21h6" stroke="#fff3b0" stroke-width="3"/>
    <path d="M90 20h5" stroke="#fa6c46" stroke-width="3"/>
    ${[22,76].map(x=>`<circle cx="${x}" cy="28" r="8" fill="#0c1219" stroke="#8598a9"/>
      <circle cx="${x}" cy="28" r="4" fill="#b0bec8"/>`).join('')}`
  item.append(label,shape)
}

export function cityMap({parks,state,pause,enabled,shortcut,request,label,city,fares,activities}){
  const layers=['places','cable','sights','cars']
  if(city)layers.push('hours')
  $('hoursLayer').hidden=!city
  const dialog=$('atlas'),svg=$('cityChart'),button=$('openAtlas'),list=$('destinations')
  const info=$('routeInfo'),guidance=$('guidance')
  let tab,transit,places,base,selected,index,active,guide,last,route,arrivedUntil=0
  const current=()=>dialog.open
  let usingPad=false,readPad
  function device(gamepad){
    if(usingPad===gamepad)return
    usingPad=gamepad
    if(!current())return
    // Update in place so focus, scroll, unconfirmed rows and street pins survive.
    $('hoursLayer').querySelector('kbd').textContent=usingPad?'R3':label('KeyI')
    if(tab==='hours'){
      const guide=activities(usingPad)
      $('activityTips').querySelector('span').textContent=guide.pulse
      guide.entries.forEach(({detail},i)=>list.children[i].querySelector('small').textContent=detail)
    }
    select(selected,index)
    if(list.contains(document.activeElement))document.activeElement.scrollIntoView({block:'nearest'})
  }
  function resetPad(){
    if(current())readPad(null)
  }
  window.addEventListener('blur',resetPad)
  window.addEventListener('gamepaddisconnected',resetPad)
  document.addEventListener('visibilitychange',resetPad)
  dialog.addEventListener('keydown',()=>device(false))
  dialog.addEventListener('click',()=>device(false))
  function select(place,i){
    index=i
    selected=place
    const {position:p,yaw,inCar,tram,aboard}=state()
    const stop=platforms.includes(place)
    const preview=place&&!(aboard&&stop)?directions(place,inCar)(p):null
    const drive=preview?.segments.reduce((sum,s)=>s.walk?sum:sum+s.meters,0)
    let text='Click a street or choose a place.'
    if(preview){
      const onFoot=preview.distance-drive
      text=onFoot>1&&drive>1&&inCar?distance(drive)+' drive · '+distance(onFoot)+' walk':
        distance(preview.distance)+(inCar&&drive>1?' by road':' on foot')
    }
    if(transit&&!place)text=aboard?'Choose a stop to get off.':'Press '+(usingPad?'RB':label('KeyT'))+' at a stop to board.'
    if(stop&&aboard){
      const ahead=(place.z-tram.p.z)*tram.direction
      text=tram.stopped&&place.name===tram.current?'At this stop':
        ahead>=0?'On the way to '+(tram.direction===1?'Union':'Wharf'):'After the turn at '+(tram.direction===1?'Union':'Wharf')
    }
    const location=transit?(tram.stopped?'At '+tram.current:'Next · '+tram.next):$('street').textContent
    info.querySelector('b').textContent=place?.name||location||'Your location'
    info.querySelector('span').textContent=text
    if(city){
      const local=$('placeRep')
      local.hidden=!place
      if(place)local.textContent=city.district(place.x,place.z)+' · Reputation '+city.reputation(place.x,place.z)
    }
    const trip=fares?.busy&&fares.status()
    $('ridePlan').hidden=!trip
    if(trip)$('ridePlan').textContent=trip.rider+' → '+trip.goal+
      (active?' · Next · '+active.name:'')+(place?' · Preview':'')
    const action=trip?'Set after ride':stop&&aboard?'Get off here':'Set waypoint'
    $('setRoute').textContent=usingPad&&place?'A · '+action:action
    $('closeAtlas').querySelector('kbd').textContent=usingPad?'B':'Esc'
    $('setRoute').disabled=!place
    $('clearRoute').hidden=!active
    let overlay=transit?'<path d="M-3 '+platforms[0].z+' V'+platforms.at(-1).z+'" stroke="#f2876b" stroke-width="8" fill="none"/>':''
    if(preview)overlay+=drawRoute(preview.segments)
    else if(fares?.route)overlay+=drawRoute(fares.route.segments)
    const placed=[p]
    places.forEach(({x,z,name},j)=>{
      list.children[j].setAttribute('aria-pressed',String(i===j))
      // Put the badge next to the arrow at the starting location. Lead
      // back to the correct intersection when several pins share a corner.
      const blocked=(x,z)=>placed.some(q=>Math.hypot(q.x-x,q.z-z)<33)
      if(blocked(x,z)){
        for(const [dx,dz] of [[39,0],[-39,0],[0,39],[0,-39],[39,-39],[-39,39]]){
          if(blocked(x+dx,z+dz)||Math.abs(x+dx)>309||z+dz>287||z+dz<-378)continue
          overlay+=`<path d="M${x} ${z} l${dx} ${dz}" stroke="#d9f2fe" stroke-width="2"/>`
          x+=dx
          z+=dz
          break
        }
      }
      placed.push({x,z})
      overlay+=`<g class="site ${j===i?'selected':''}" data-place="${j}" transform="translate(${x} ${z})">
        <title>${name.replaceAll('&','&amp;')}</title><circle r="${j===i?18:15}"/><text y="5">${number(j)}</text>
      </g>`
    })
    if(transit){
      const {x,z}=tram.p
      const offset=placed.some(q=>Math.hypot(x-47-q.x,z-q.z)<35)?-86:-47
      overlay+='<g class="vehicle" transform="translate('+x+' '+z+')" pointer-events="none">'+
        '<path d="M0 0 h'+offset+'" stroke="#f2876b" stroke-width="3"/>'+
        '<circle cx="'+offset+'" r="17" fill="#872f20" stroke="#ffdfa1" stroke-width="2"/>'+
        '<text x="'+offset+'" y="6">H</text></g>'
    }
    if(place&&i===-1){
      overlay+=`<circle cx="${place.x}" cy="${place.z}" r="10" stroke="#121f28" stroke-width="3" fill="#ffd07c"/>`
    }
    overlay+=`<g pointer-events="none" transform="translate(${p.x} ${p.z}) rotate(${yaw*180/Math.PI})">
      <circle r="21" fill="#62defb" opacity=".22"/>
      <path d="M0 -15 L-10 11 L0 6 L10 11Z" stroke="#122030" stroke-width="2.25" fill="#62defb"/>
    </g>`
    svg.querySelector('#mapFeatures').innerHTML=overlay
  }
  function show(hours=false,fromPad=false){
    if(!enabled||current())return
    pause(true)
    readPad=atlasPad(input=>{device(true);pad(input)},device)
    readPad(state().pad)
    usingPad=fromPad
    if(!base){
      base=background(parks)
      svg.innerHTML=base+'<g id="mapFeatures"></g>'
    }
    layer(hours?'hours':fares?.busy?'places':state().aboard||platforms.includes(active)?'cable':
      active?.pickup||active?.claim?'hours':sights.includes(active)?'sights':
      active?.plate?'cars':'places')
    dialog.showModal()
    if(tab==='hours')list.children[index]?.focus()
    else if(index>=0)list.children[index]?.scrollIntoView({block:'nearest'})
  }
  function layer(name){
    const enteringGuide=current()&&name==='hours'&&tab!==name
    tab=name
    transit=tab==='cable'
    for(const id of layers)$(id+'Layer').setAttribute('aria-pressed',String(tab===id))
    list.setAttribute('aria-label',transit?'Hyde line stops':tab==='hours'?'After Hours':$(tab+'Layer').textContent)
    const {cars,recent,ride,destination,position,inCar}=state()
    const vehicles=tab==='cars'
    const guide=tab==='hours'?activities(usingPad):null
    const tips=$('activityTips')
    tips.hidden=!guide
    dialog.classList.toggle('hours',!!guide)
    $('hoursLayer').querySelector('kbd').textContent=usingPad?'R3':label('KeyI')
    if(guide){
      tips.querySelector('b').textContent=guide.area
      tips.querySelector('span').textContent=guide.pulse
    }
    list.classList.toggle('cars',vehicles)
    list.classList.toggle('sights',tab==='sights')
    places=guide?guide.entries.map(e=>e.place):transit?platforms:tab==='sights'?sights:vehicles?parkingSpots(cars,recent,ride):landmarks.slice()
    const parked=cars[recent[0]]?.p
    if(parked&&tab==='places')places.push({name:'Last car',x:parked.x,z:parked.z,id:recent[0],walk:true})
    list.replaceChildren()
    list.scrollTop=0
    for(const [i,place] of places.entries()){
      const item=document.createElement('button')
      const badge=document.createElement('b')
      badge.textContent=number(i)
      item.append(badge)
      if(vehicles)vehicleButton(item,place,position,inCar)
      else if(guide||place.detail){
        const label=document.createElement('span'),detail=document.createElement('small')
        label.textContent=place.name
        if(guide){
          const where=document.createElement('em')
          where.textContent=bearing(position,place)
          label.append(where)
        }
        detail.textContent=guide?guide.entries[i].detail:place.detail
        label.append(detail)
        item.append(label)
      }else item.append(place.name)
      item.onclick=()=>select(place,i)
      list.append(item)
    }
    let choice=null
    if(guide)choice=places.find(p=>p.pickup&&p.pickup===active?.pickup||
      p.claim&&p.id===active?.id)??places[0]
    else if(!fares?.busy){
      if(transit)choice=platforms.find(p=>p.name===destination||!destination&&p===active)
      else if(vehicles)choice=places.find(p=>p.id===active?.id)
      else if(places.includes(active)||tab==='places'&&!active?.plate&&!active?.pickup&&
        !active?.claim&&!platforms.includes(active)&&!sights.includes(active))choice=active
    }
    select(choice,places.findIndex(place=>place.x===choice?.x&&place.z===choice?.z))
    if(enteringGuide)list.children[index]?.focus()
  }
  function hide(){
    dialog.close()
    button.blur()
    pause(false)
  }
  function reset(){
    active=route=last=null
    arrivedUntil=0
    guidance.hidden=true
  }
  function follow(place){
    if(state().aboard&&platforms.includes(place)){
      request(place.name)
      hide()
      return
    }
    reset()
    active=place
    hide()
  }
  function hours(fromPad=false){
    if(!current())show(true,fromPad)
    else if(tab==='hours')hide()
    else layer('hours')
  }
  function key(code){
    if(tab!=='hours')return false
    if(code==='ArrowDown'||code==='ArrowUp')pad({up:code==='ArrowUp',down:code==='ArrowDown'})
    else if(code==='Enter'&&selected&&document.activeElement===list.children[index])follow(selected)
    else return false
    return true
  }
  function pad(p){
    if(p.pause||p.map||p.cancel)hide()
    else if(p.local&&city)hours()
    else if(p.left||p.right)layer(layers[(layers.indexOf(tab)+(p.left?-1:1)+layers.length)%layers.length])
    else if(p.jump&&selected)follow(selected)
    else if(p.up||p.down){
      const i=(index<0?(p.up?places.length-1:0):index+(p.up?-1:1)+places.length)%places.length
      select(places[i],i)
      list.children[i].focus()
    }
  }
  function tick(p,yaw,ride,time,{onFoot,near,speed,pad,doorsBlocked,service}){
    // Suspend the personal pin, including arrival timers, through both
    // door animations. Only an explicit map selection changes the queue.
    if(fares?.busy){
      guidance.hidden=true
      last=null
      arrivedUntil=0
      if(active?.pickup&&active.pickup===fares.status().rider&&fares.route)reset()
      return fares.route
    }
    if(ride && active?.id!==undefined && state().cars[active.id]===ride)reset()
    if(!active){
      if(!guidance.hidden&&time>=arrivedUntil)guidance.hidden=true
      return
    }
    if(!last||last.car!==!!ride)guide=directions(active,!!ride)
    // Update short walking legs before the player can overshoot a jamb.
    const interval=route?.segments[0]?.cue ? .1 : .85
    if(!last||last.car!==!!ride||Math.hypot(p.x-last.x,p.z-last.z)>interval){
      const previous=last?.car===!!ride?last:null
      last={x:p.x,z:p.z,car:!!ride}
      route=guide(last,previous)
    }
    const nearId=active.id!==undefined&&near?state().cars.indexOf(near):undefined
    const blocked=doorsBlocked&&(!!ride||(nearId!==undefined&&active.id===nearId))
    const pickup=active.pickup
    const close=pickup&&Math.hypot(active.x-p.x,active.z-p.z)<11
    const arrived=!pickup&&atDestination(route,p,onFoot,nearId,blocked,service)
    const {symbol,text,meters,angle,control,detail}=instruction(route,ride?.a??yaw,speed,blocked)
    const key=control&&(pad?(control==='Space'?'A':'Y'):label(control))
    function showText(selector,value){
      const el=guidance.querySelector(selector)
      if(el.textContent!==value)el.textContent=value
    }
    const pointing=!arrived&&!close&&angle!==undefined
    const arrow=guidance.querySelector('b')
    arrow.classList.toggle('pointing',pointing)
    arrow.classList.toggle('control',!!key&&!arrived)
    if(pointing){
      const rotation=Math.round(angle*180/Math.PI)+'deg'
      if(arrow.style.getPropertyValue('--turn')!==rotation)arrow.style.setProperty('--turn',rotation)
    }
    const f=close&&fares.status()
    guidance.classList.toggle('curbHint',!!f&&f.rider===pickup&&f.alongside)
    if(close){
      const here=f.rider===pickup
      showText('b',here&&f.offer?'✓':'•')
      showText('span',active.name)
      showText('small',!f.night?'Return at night':!ride?'Bring a car':here&&f.offer?
        (pad?'D-pad ↓':label('KeyJ'))+' · Offer lift':here&&f.alongside?f.hint:here?'Stop beside the rider':'Wait for a clear curb')
      guidance.hidden=false
      return route
    }
    showText('b',arrived?'✓':pointing?'':key||symbol)
    showText('span',arrived?active.plate||active.name:text)
    const remaining=pointing&&meters<1?'< 1 m':distance(meters)
    showText('small',arrived?'Arrived':detail??(pointing||key?remaining+' · '+active.name:remaining))
    guidance.hidden=false
    // Keep checking while the toast is visible. A walker can overshoot
    // the boarding area or lose a clear door to passing traffic.
    if(arrived && (active.id!==undefined||active.stop&&!service.tram.riding)){
      if(!arrivedUntil)arrivedUntil=time+3
      if(time>=arrivedUntil)reset()
      return
    }
    if(arrived){
      active=route=null
      arrivedUntil=time+3
    }else arrivedUntil=0
    return route
  }
  button.disabled=!enabled
  button.onmousedown=e=>e.preventDefault()
  button.onclick=()=>show()
  for(const id of layers)$(id+'Layer').onclick=()=>layer(id)
  $('closeAtlas').onclick=hide
  $('setRoute').onclick=()=>follow(selected)
  $('clearRoute').onclick=()=>follow(null)
  dialog.oncancel=e=>{e.preventDefault();hide()}
  svg.onclick=e=>{
    const marker=e.target.closest('.site')
    if(marker){
      const i=Number(marker.dataset.place)
      return select(places[i],i)
    }
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse())
    select(waypoint(p),-1)
  }
  function keyLabel(gamepad){
    const key=gamepad?'Select':shortcut()
    if($('mapKey').textContent===key)return
    $('mapKey').textContent=key
    $('mapKey').hidden=!key||!enabled
    button.title=key?'City map ('+key+')':'City map'
    button.setAttribute('aria-keyshortcuts',shortcut())
  }
  $('mapKey').hidden=!enabled
  const toggle=(fromPad=false)=>current()?hide():show(false,fromPad)
  return {toggle,current,pad:p=>readPad(p),tick,keyLabel,reset,key,hours}
}
