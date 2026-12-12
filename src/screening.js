import {MathUtils} from 'three'
import {houseX,houseY,houseZ} from './paloma-layout.js'

// The first two views use unoccupied aisle seats. The third looks over
// the whole room from beneath the projection port.
const views=[
  [3.025,1.32,3.84,43],
  [4.325,1.32,6.02,51],
  [.85,1.96,4.93,46]
]
export const reelSeconds=36

export function screening(camera){
  let seat=-1,elapsed=0,dimmer=0
  return {
    get active(){return seat>=0},
    get seconds(){return elapsed},
    get lightsDown(){return MathUtils.smoothstep(dimmer,0,1)},
    begin(){
      seat=0
      elapsed=0
    },
    cycle(){
      if(seat>=0)seat=(seat+1)%views.length
    },
    end(){seat=-1},
    advance(dt){
      elapsed=(elapsed+dt)%reelSeconds
      dimmer=MathUtils.clamp(dimmer+dt*(seat>=0?.78:-1.6),0,1)
    },
    follow(){
      if(seat<0)return
      const [x,y,z,angle]=views[seat]
      camera.position.set(houseX+x,houseY+y,houseZ+z)
      camera.lookAt(houseX+9.30,houseY+2.35,houseZ+4.93)
      // Keep both edges of the film in view on narrower laptop displays.
      const scale=Math.max(1,1.72/camera.aspect)
      const fov=2*MathUtils.radToDeg(Math.atan(Math.tan(MathUtils.degToRad(angle/2))*scale))
      if(camera.fov!==fov){
        camera.fov=fov
        camera.updateProjectionMatrix()
      }
    }
  }
}

export function screeningPanel(change,leave){
  const panel=document.querySelector('#program')
  const [switchSeat,stand]=panel.querySelectorAll('button')
  switchSeat.onclick=change
  stand.onclick=leave
  let timer
  function reveal(){
    panel.classList.remove('faded')
    clearTimeout(timer)
    timer=setTimeout(()=>panel.classList.add('faded'),4100)
  }
  return (active,pad,label)=>{
    document.body.classList.toggle('screening',active)
    if(active){
      switchSeat.querySelector('kbd').textContent=pad?'X':label('KeyC')
      stand.querySelector('kbd').textContent=pad?'Y':label('KeyE')
      window.addEventListener('pointermove',reveal)
      reveal()
    }else{
      window.removeEventListener('pointermove',reveal)
      clearTimeout(timer)
    }
  }
}
