// The browser lock covers one synchronous check + read/write, never a dialog.
// A delayed grant must not act on a different pause or a later button press.
export function tripAccess(key,active){
  let current
  function cancel(){
    if(!current)return
    clearTimeout(current.timer)
    current=null
  }
  function run(expected,commit,fail){
    if(current)return
    if(!active())return fail('Return to this window and try again.')
    const request={start:performance.now()}
    current=request
    function reject(reason){
      if(current!==request)return
      cancel()
      fail(reason)
    }
    const unavailable=()=>reject('Storage unavailable. Try again.')
    const expired=()=>reject('Request expired. Try again.')
    function enter(guarded){
      if(current!==request)return
      if(!active()||performance.now()-request.start>2000)return expired()
      if(localStorage.getItem(key)!==expected)return reject('The saved trip changed. Review it before trying again.')
      cancel()
      commit(guarded)
    }
    try{
      const locks=navigator.locks
      // Older browsers still get the full-record check and storage events.
      if(!locks?.request)return enter(false)
      request.timer=setTimeout(expired,2000)
      locks.request(key,{ifAvailable:true},lock=>{
        if(lock)enter(true)
        else reject('Another tab is using the save. Try again.')
      }).catch(unavailable)
    }catch{unavailable()}
  }
  return {run,cancel,get busy(){return !!current}}
}
