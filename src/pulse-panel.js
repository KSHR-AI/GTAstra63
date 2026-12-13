export const pulseKey=menu=>menu.command('KeyO')==='KeyO'?'KeyO':'BracketRight'

export function pulsePanel(menu){
  const panel=document.createElement('div')
  panel.id='pulse'
  panel.innerHTML=`<div class="pulse-score"><strong>Pulse</strong><span></span><b></b></div>
    <div class="pulse-play"><div class="pulse-meter"></div><small></small></div>
    <div class="pulse-aim"><div></div><output></output></div>`
  document.body.append(panel)
  const score=panel.querySelector('b'),mode=panel.querySelector('span')
  const hint=panel.querySelector('small'),meter=panel.querySelector('.pulse-meter')
  const cue=panel.querySelector('output')
  function put(el,label){if(el.textContent!==label)el.textContent=label}
  let previous=''
  return (s,available,pad,locked)=>{
    const key=pad?'D-pad →':pulseKey(menu)==='KeyO'?'O':']'
    const token=available?s.active?'playing':key:'hidden'
    if(!s.active&&previous===token)return
    previous=token
    panel.hidden=!available
    const active=available&&s.active
    document.body.classList.toggle('pulsing',active)
    if(!available)return
    put(mode,active?'×'+s.chain:key+'   Equip')
    put(score,active?String(s.score).padStart(4,'0'):'')
    if(!active){
      panel.classList.remove('locked','empty')
      return
    }
    put(hint,pad?'RT  Pulse   ·   →  Stow':locked?'F / Click  Pulse   ·   R  Stow':'F  Pulse   ·   R  Stow')
    meter.style.setProperty('--fill',(s.cells?s.cells*100/3:100*(1-s.cool/(s.shock?84:78)))+'%')
    panel.classList.toggle('locked',s.locked&&!s.cool)
    panel.classList.toggle('empty',!s.cells)
    put(cue,s.blocked?'Face open street':s.shock?'Drained · Recharging':
      s.hit&&s.wait?'+'+s.gain:!s.cells?'Recharging':s.cool?'Coiling':
      s.locked?'Linked':s.live?s.turn+'  Align lantern':'')
  }
}
