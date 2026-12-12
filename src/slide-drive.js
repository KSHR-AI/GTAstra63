// Reproduce the same key edges used for the daylight and rainy Chestnut
// recordings. Steps count completed 60 Hz updates, starting at zero.
export const startTurn=344, releaseTurn=388, stopTurn=450

export function createSlideDrive(){
  return (step,keys,interact)=>{
    keys.clear()
    if(step===1){
      keys.add('KeyE')
      interact()
    }
    if(step>=162 && step<stopTurn)keys.add('KeyW')
    if(step>=startTurn && step<releaseTurn){
      keys.add('KeyD')
      keys.add('ShiftLeft')
    }
    if(step>=stopTurn)keys.add('Space')
  }
}

// Read the full-rate samples, not display frames. Allow a little sideslip
// on recovery, but require both wheels to stay released all the way out.
export function measureSlide(poses){
  let step=startTurn,peak=0,recovered=null
  for(const p of poses){
    if(p.step<startTurn || p.step>stopTurn)continue
    const s=p.vehicle?.slide
    if(p.step!==step++ || p.mode!=='drive' || !s ||
      ![s.lock,s.slip,s.yawRate,s.gripLoss].every(Number.isFinite) ||
      s.lock<0 || s.lock>1 || Math.abs(s.slip)>Math.PI/2 ||
      s.gripLoss<0 || s.gripLoss>1)return null
    peak=Math.max(peak,Math.abs(s.slip))
    if(p.step>releaseTurn){
      if(s.lock || Math.abs(s.slip)>.05)recovered=null
      else recovered??=p.step
    }
  }
  if(step!==stopTurn+1)return null
  return {
    peakSlipDeg:Math.round(peak*1800/Math.PI)/10,
    recoveryMs:recovered===null?null:Math.round((recovered-releaseTurn)*1000/60)
  }
}
