import {atCounter} from './cafe-layout.js'
import {coffeeCost} from './city.js'

// Receipts never take focus away from a driving or boarding prompt.
// The longer guide shares the map's paused, scrollable destination list.
export function cityPanel(city,menu,now,open){
  const button=document.getElementById('local'),note=document.getElementById('cityNote')
  const key=button.querySelector('kbd'),balance=button.querySelector('b')
  const title=note.querySelector('b'),detail=note.querySelector('small')
  let until=0,cash,shortcut,advice,refreshAt,arriving=false
  button.onclick=()=>{button.blur();open()}
  function arrival(legacy){
    feedback(legacy?'Earlier trip available':'Saved trip available','Esc or Menu → Load save')
    until=now()+12
    arriving=true
  }
  function dismissArrival(){
    if(arriving)clear()
  }
  function clear(){
    arriving=false
    until=0
    advice=null
    note.hidden=true
  }
  function show(label,line,curbHint=false){
    note.classList.toggle('curbHint',curbHint)
    if(title.textContent!==label)title.textContent=label
    if(detail.textContent!==line)detail.textContent=line
    note.hidden=false
  }
  function feedback(label,line){
    arriving=false
    advice=null
    until=now()+4
    show(label,line)
  }
  function advise(read){
    arriving=false
    advice=read
    until=now()+4
    refreshAt=0
  }
  function update(pad){
    const code=pad?'R3':menu.label('KeyI')
    if(shortcut!==code){
      shortcut=code
      key.textContent=code
      button.hidden=false
    }
    if(cash!==city.cash){
      cash=city.cash
      balance.textContent='$'+cash
    }
    if(until&&now()>=until)clear()
    if(advice&&now()>=refreshAt){
      const message=advice()
      if(!message)return clear()
      show(...message)
      refreshAt=now()+.15
    }
  }
  function counter(p,pad){
    if(!atCounter(p.x,p.z)||city.coffee)return
    if(city.cash<coffeeCost)return 'A coffee for a neighbor costs $'+coffeeCost
    return '<kbd>'+(pad?'Y':menu.label('KeyE'))+'</kbd> Buy a neighbor coffee · $'+coffeeCost
  }
  return {advise,feedback,clear,update,counter,arrival,dismissArrival}
}
