// Keep the service camera's normal composition at 1280×720. Widen the
// lens if the work order leaves less horizontal room for the bumpers.
export function previewFov(distance,width,height,panelWidth){
  const available=Math.max(1,width-panelWidth*1.1)
  const scale=Math.max(1,1.21*height/available)
  const half=Math.max(Math.tan(21*Math.PI/180),2.3/distance)
  return 2*Math.atan(half*scale)*180/Math.PI
}

// Graphics can reset the WebGL buffer without a window resize, even
// assigning the same dimensions. Coalesce changes into the next desk
// render. No polling layout or additional animation loop while paused.
export function previewFrame(canvas){
  const doc=canvas.ownerDocument,view=doc.defaultView
  let dirty=true
  const invalidate=()=>{dirty=true}
  const buffer=new view.MutationObserver(invalidate)
  buffer.observe(canvas,{attributeFilter:['width','height']})
  view.addEventListener('resize',invalidate)
  doc.addEventListener('fullscreenchange',invalidate)
  return {
    invalidate,
    consume(){
      const draw=dirty
      dirty=false
      return draw
    },
    close(){
      buffer.disconnect()
      view.removeEventListener('resize',invalidate)
      doc.removeEventListener('fullscreenchange',invalidate)
    }
  }
}
