import {MathUtils} from 'three'

const {clamp,damp,degToRad,radToDeg}=MathUtils
export const stands = [
  {x:7,z:-356.75,title:'East rail',yaw:1.28,pitch:.31,zoom:1.2},
  {x:-7,z:-356.75,title:'West rail',yaw:-1.83,pitch:-.054,zoom:1.48},
  {x:7,z:-327.1,title:'East rail',yaw:.805,pitch:-.022,zoom:2.3},
  {x:-7,z:-327.1,title:'West rail',yaw:-.536,pitch:-.104,zoom:2.45}
]
export function standAt(p){
  if(p.z>-324)return null
  return stands.find(s=>Math.hypot(s.x-p.x,s.z-p.z)<=2.4)??null
}

// Measure zoom as a ratio of focal lengths. This keeps a pointer move
// consistent in screen space from a wide view to the tightest setting.
export function fieldScope(camera){
  let stand=null, azimuth, pitch, zoom, desired
  function begin(point){
    if(!point)return
    stand=point
    azimuth=point.yaw
    pitch=point.pitch
    desired=zoom=point.zoom
  }
  function pan(x,y){
    azimuth=clamp(azimuth+x/zoom,stand.x>0?.02:-Math.PI+.02,stand.x>0?Math.PI-.02:-.02)
    pitch=clamp(pitch+y/zoom,-.62,.98)
  }
  function turn(amount){desired=clamp(desired*Math.exp(amount),1,8)}
  function follow(dt,reduced){
    zoom=reduced?desired:damp(zoom,desired,17,dt)
    const edge=stand.x>0?1:-1
    camera.position.set(stand.x+edge*.86,1.91,stand.z)
    camera.rotation.set(-pitch,-azimuth,0,'YXZ')
    const fov=radToDeg(2*Math.atan(Math.tan(degToRad(25))/zoom))
    if(Math.abs(camera.fov-fov)>.0001){
      camera.fov=fov
      camera.updateProjectionMatrix()
    }
  }
  return {begin,pan,turn,follow,
    cycle(){desired=desired<2?2.75:desired<4?5.5:1},
    end(){stand=null},
    get active(){return !!stand},
    get title(){return stand?.title},
    get zoom(){return zoom},
    get yaw(){return azimuth},
    get bearing(){return (Math.round(radToDeg(azimuth))+360)%360}
  }
}

// Copy only the game's color buffer, immediately after rendering. Nothing
// leaves the page except the PNG explicitly requested by the player.
export function viewerPanel(canvas,leave){
  const find=id=>document.getElementById(id)
  const readout=find('bearing'),print=find('shutter'),feedback=find('printStatus')
  let pending=false,busy=false,clear
  function announce(message){
    feedback.textContent=message
    clearTimeout(clear)
    if(message)clear=setTimeout(()=>announce(''),2100)
  }
  function request(){
    if(!busy)pending=true
  }
  function capture(){
    if(!pending)return
    pending=false
    busy=print.disabled=true
    const finish=blob=>{
      busy=print.disabled=false
      if(!blob)return announce('Could not save the photo.')
      const link=document.createElement('a')
      link.download='Astra-Hyde-Pier-'+new Date().toISOString().replace(/[:.]/g,'-')+'.png'
      link.href=URL.createObjectURL(blob)
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
      announce('Photo taken')
    }
    try{canvas.toBlob(finish,'image/png')}catch{finish(null)}
  }
  print.onclick=request
  find('backFromView').onclick=leave
  function show(scope,pad,label){
    document.body.classList.toggle('viewing',scope.active)
    if(!scope.active){
      pending=false
      announce('')
      return
    }
    find('rail').textContent=scope.title
    find('viewPan').textContent=pad?'Right stick':'Drag'
    find('viewZoom').textContent=pad?'X':label('KeyC')+' / Scroll'
    find('viewPhoto').textContent=pad?'A':label('Space')
    find('viewLeave').textContent=pad?'Y':label('KeyE')
  }
  function update(scope){
    const text=String(scope.bearing).padStart(3,'0')+'°  ·  '+scope.zoom.toFixed(1)+'×'
    if(readout.textContent!==text)readout.textContent=text
  }
  return {request,capture,show,update}
}
