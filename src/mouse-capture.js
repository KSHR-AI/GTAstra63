// Keep the request in the trusted gesture. Pointer Lock may return a promise
// or signal its result solely through events, including after a menu opens.
export function mouseCapture(canvas,available,clearMouse,unlockAudio){
  const doc=canvas.ownerDocument
  const owns=()=>doc.pointerLockElement===canvas
  let wanted=false,failed=false

  function release(){
    if(!wanted&&!owns())return false
    wanted=false
    clearMouse()
    if(owns())doc.exitPointerLock()
    return true
  }
  function denied(){
    if(!wanted||owns())return
    wanted=false
    failed=true
  }
  doc.addEventListener('pointerlockerror',denied)
  doc.addEventListener('pointerlockchange',()=>{
    if(!owns())return release()
    if(!wanted||!available())return release()
    failed=false
  })
  canvas.addEventListener('pointerdown',event=>{
    if(!event.isTrusted||event.pointerType!=='mouse'||event.button!==0||
       event.ctrlKey||event.metaKey||event.altKey||doc.pointerLockElement||!available())return
    // Suppress the compatibility mousedown that would otherwise also act
    // in the game, even if the browser declines the request.
    event.preventDefault()
    if(wanted)return
    // Restore the frame focus and HUD blur that mousedown would provide.
    // Focusing the WebGL canvas itself delays repeated keys in WebKit.
    const view=doc.defaultView
    if(view!==view.top&&!doc.hasFocus())view.focus()
    if(doc.activeElement!==doc.body)doc.activeElement?.blur()
    if(canvas.requestPointerLock){
      wanted=true
      try{
        canvas.requestPointerLock()?.catch(denied)
      }catch{denied()}
    }
    unlockAudio()
  })
  return {
    release,
    get locked(){return wanted&&owns()},
    get hint(){return this.locked?'Esc':failed||!canvas.requestPointerLock?'RMB':'Click'}
  }
}
