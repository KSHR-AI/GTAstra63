// The shared controller clears its edge history on loss. While a work
// order or claim is open, require a neutral sample before trusting edges
// again. Brake and handbrake are the held levels of A and B.
export function deskPad(connected){
  let ready=connected
  return pad=>{
    if(!pad){
      ready=false
      return
    }
    const action=pad.cancel||pad.pause?'back':pad.jump?'ok':['up','down','left','right'].find(k=>pad[k])
    if(ready)return action
    ready=!action&&!pad.brake&&!pad.handbrake
  }
}
