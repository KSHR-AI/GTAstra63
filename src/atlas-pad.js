// A new controller can report every held button as a fresh edge. Wait for
// release of all map controls, independently of sticks and driving triggers.
export function atlasPad(navigate,device){
  let source,ready=false
  return pad=>{
    const next=pad?.mapDevice
    if(next!==source){
      source=next
      ready=false
      device(!!pad)
    }
    if(!pad)return
    if(!ready){
      ready=pad.mapReleased
      return
    }
    if(pad.jump||pad.cancel||pad.map||pad.pause||pad.local||pad.up||pad.down||pad.left||pad.right){
      navigate(pad)
    }
  }
}
