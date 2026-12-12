import {focusSettings} from './portrait-optics.js'
import {portraitCamera} from './portrait-camera.js'
import {photoPanel} from './photo-panel.js'

// Simulation stays paused. Coalesce input events into a single new frame,
// except when the shutter needs an intact back buffer immediately.
export function photoMode({camera,canvas,ground,blocked,pause,draw}){
  const lens=portraitCamera(camera)
  let dirty=false,depth=true,car=false,shots
  function adjust(action){
    return (...args)=>{
      if(!lens.frame)return
      const next=action(...args)
      panel.update(next)
      dirty=true
    }
  }
  const orbit=adjust(lens.orbit),move=adjust(lens.move),zoom=adjust(lens.zoom),reset=adjust(lens.reset)
  const cycle=adjust(()=>{
    const index=shots.findIndex(shot=>shot.name===lens.frame.shot)
    return lens.frameShot(shots[index+1])
  })
  function redraw(){
    if(!lens.frame || draw()===false)return false
    dirty=false
    return true
  }
  function close(){
    if(!lens.frame)return
    panel.hide()
    lens.end()
    dirty=false
    pause(false)
  }
  function setDepth(enabled){
    depth=enabled
    dirty=true
  }
  const panel=photoPanel(canvas,{close,reset,cycle,orbit,move,zoom,redraw,setDepth})
  function open({anchor,yaw,vehicle,shots:angles}){
    if(lens.frame)return
    car=vehicle
    shots=angles
    pause(true)
    panel.show(lens.start(anchor,vehicle?3.15:.45,ground,blocked,yaw))
    dirty=true
  }
  function key(event,exit){
    const {code,repeat}=event
    if(code==='Space'&&event.target.closest?.('button'))return
    const step=lens.frame.height*.085
    // A custom play binding may overlap a fixed framing key. Keep the
    // shutter and pan available in that case. Escape always exits.
    const framing=['KeyA','KeyD','KeyW','KeyS','KeyC','Space','ShiftLeft','ShiftRight']
    if(code==='Escape'||exit&&!framing.includes(code)){
      if(!repeat)close()
    }else switch(code){
      case 'ArrowLeft':orbit(-.13,0);break
      case 'ArrowRight':orbit(.13,0);break
      case 'ArrowUp':orbit(0,.08);break
      case 'ArrowDown':orbit(0,-.08);break
      case 'KeyA':move(-step,0);break
      case 'KeyD':move(step,0);break
      case 'KeyW':move(0,step);break
      case 'KeyS':move(0,-step);break
      case 'Equal':case 'NumpadAdd':zoom(1);break
      case 'Minus':case 'NumpadSubtract':zoom(-1);break
      case 'KeyC':if(!repeat)cycle();break
      case 'KeyR':if(!repeat)reset();break
      case 'Space':if(!repeat)panel.capture();break
      default:return
    }
    event.preventDefault()
  }
  const refresh=()=>orbit(0,0)
  window.addEventListener('resize',refresh)
  return {open,key,refresh,paint(){if(dirty)redraw()},
    get focus(){return depth&&lens.frame?focusSettings(camera,lens.frame,car):null},
    get active(){return !!lens.frame}}
}
