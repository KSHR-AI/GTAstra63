import {createRadio} from './car-radio.js'
import {radioBus} from './audio.js'

export function radioPanel(menu){
  // The template is inert. The offline worker can cache the songs in the
  // background without holding up the first frame.
  const playlist=document.querySelector('#radioTracks').content
  const tracks=Array.from(playlist.children,node=>({name:node.title,src:node.getAttribute('src')}))
  const panel=document.querySelector('#stereo')
  const power=panel.querySelector('#tune'),skip=panel.querySelector('#skip')
  const title=panel.querySelector('output')
  const player=createRadio(tracks,radioBus,(label,on)=>{
    title.textContent=label
    power.setAttribute('aria-pressed',String(on))
    skip.hidden=!on
  })
  function tune(next){
    if(!panel.hidden)player.tune(next)
  }
  for(const button of [power,skip]){
    button.onclick=()=>{button.blur();tune(button===skip)}
  }
  let last=''
  return {tune,spectrum:player.spectrum,update(visible,active,inside,pad){
    if(panel.hidden===visible)panel.hidden=!visible
    if(visible){
      const a=pad?'↑':menu.label('KeyL'),b=pad?'→':menu.label('KeyK')
      if(last!==a+b){
        last=a+b
        power.querySelector('kbd').textContent=a
        skip.querySelector('kbd').textContent=b
      }
    }
    player.update(visible&&active,menu.settings.music*(inside?.7:.56))
  }}
}
