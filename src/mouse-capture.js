// Keep the request in the trusted gesture. Pointer Lock may return a promise
// or signal its result solely through events, including after a menu opens.
export function mouseCapture(canvas,available,clearMouse,unlockAudio){
  const doc=canvas.ownerDocument
  const owns=()=>doc.pointerLockElement===canvas
  let wanted=false,failed=false
  canvas.tabIndex=-1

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
    // The prevented mousedown would normally focus the game, including
    // when a click enters the frame from an embedding page.
    canvas.focus({preventScroll:true})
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
