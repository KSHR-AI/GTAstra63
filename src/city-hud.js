import {atCounter} from './cafe-layout.js'
import {coffeeCost} from './city.js'
import {pulseKey} from './pulse-panel.js'

// A brief receipt shares the neighborhood button's space. It never takes
// input focus away from driving, waypoints or an active boarding prompt.
export function cityPanel(city,menu,now){
  const button=document.getElementById('local'),note=document.getElementById('cityNote')
  const key=button.querySelector('kbd'),balance=button.querySelector('b')
  const title=note.querySelector('b'),detail=note.querySelector('small')
  const guide=document.getElementById('activities')
  let open=false,until=0,place,cash,shortcut
  function show(label,line){
    title.textContent=label
    detail.textContent=line
    guide.hidden=!open
    note.hidden=false
    button.setAttribute('aria-expanded','true')
  }
  function clear(){
    open=false
    until=0
    note.hidden=true
    button.setAttribute('aria-expanded','false')
  }
  function toggle(){
    if(open)return clear()
    open=true
    place=null
  }
  button.onclick=()=>{button.blur();toggle()}
  function feedback(label,line){
    open=false
    until=now()+4
    show(label,line)
  }
  function update(p,pad){
    const code=pad?'R3':menu.label('KeyI')
    if(shortcut!==code){
      shortcut=code
      key.textContent=code
      button.hidden=false
      place=null
    }
    if(cash!==city.cash){
      cash=city.cash
      balance.textContent='$'+cash
    }
    if(!open){
      if(until&&now()>=until)clear()
      return
    }
    const name=city.district(p.x,p.z)
    if(place===name)return
    place=name
    const rep=city.reputation(p.x,p.z),tip=city.tip(p.x,p.z)
    const map=pad?'Select':menu.label('KeyM')
    const service=pad?'D-pad ←':menu.label('KeyU')
    const offer=pad?'D-pad ↓':menu.label('KeyJ')
    const pulse=pad?'D-pad →':pulseKey(menu)==='KeyO'?'O':']'
    const sky=pad?'Pause':menu.label('KeyN')
    guide.replaceChildren()
    for(const [key,line] of [
      [sky,'Night · Stop in the gold coupe on Hyde. '+offer+' offers Moth a ride.'],
      [service,'Claim the marked estate 30 m downhill for a chase. '+(pad?'Y':menu.label('KeyE'))+' just borrows it.'],
      [map,'Places → Lombard Motorworks. Stop in the bay and use '+service+' to customize or store.'],
      [pulse,'Equip Pulse on foot. Link a lantern with '+(pad?'RT':'F or click')+'.'],
      [pad?'Pause':menu.label('KeyV'),'Coast · Watch fog roll in at the pier.']
    ]){
      const row=document.createElement('em'),button=document.createElement('kbd')
      button.textContent=key
      row.append(button,line)
      guide.append(row)
    }
    show(name+' · Reputation '+(rep>0?'+':'')+rep,
      tip?'Neighbors add $'+tip+' to fares here.':
      name==='Russian Hill'&&!city.coffee?map+' → Sights → Sunset Coffee. Cover a neighbor’s coffee to earn local trust.':
      'Finish fares here to build trust. Local tips start at +5.')
  }
  function counter(p,pad){
    if(!atCounter(p.x,p.z)||city.coffee)return
    if(city.cash<coffeeCost)return 'A coffee for a neighbor costs $'+coffeeCost
    return '<kbd>'+(pad?'Y':menu.label('KeyE'))+'</kbd> Buy a neighbor coffee · $'+coffeeCost
  }
  clear()
  return {toggle,feedback,clear,update,counter}
}
