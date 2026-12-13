import { Euler, HalfFloatType, PerspectiveCamera, Quaternion, UnsignedByteType, WebGLRenderTarget } from 'three'

// A mirror is only a small part of the picture. Share the last sun shadow
// pass and limit how often we redraw this second, rear-facing perspective.
export function rearView(mirror) {
  const lens=new PerspectiveCamera(33,12/7,.075,140)
  const angle=new Quaternion().setFromEuler(new Euler(-.085,Math.PI-.24,0,'YXZ'))
  let target, sky, last=-Infinity
  function reset() { last=-Infinity }
  function render(renderer,scene,car) {
    const air=scene.userData.graphics.name==='air'
    const now=scene.userData.seconds
    if(now>=last&&now-last<(air?1/10:1/20)-.00001)return
    const scale=air?12:20
    if(!target) {
      sky=scene.getObjectByName('Marine sky')
      const type=renderer.extensions.has('EXT_color_buffer_float')?HalfFloatType:UnsignedByteType
      target=new WebGLRenderTarget(12*scale,7*scale,{type})
      target.texture.repeat.x=-1
      target.texture.offset.x=1
      mirror.material.map=target.texture
      mirror.material.toneMapped=true
      mirror.material.needsUpdate=true
      renderer.domElement.addEventListener('webglcontextlost',()=>target.dispose())
      renderer.domElement.addEventListener('webglcontextrestored',reset)
    }else target.setSize(12*scale,7*scale)
    mirror.getWorldPosition(lens.position)
    const {cabin}=car.userData
    cabin.getWorldQuaternion(lens.quaternion)
    // A rotating mirror deflects the reflected ray by twice its angle.
    const door=cabin.getObjectByName('Left door')
    if(door?.rotation.y)lens.quaternion.multiply(door.quaternion).multiply(door.quaternion)
    lens.quaternion.multiply(angle)
    const previous=renderer.getRenderTarget()
    const {autoUpdate,needsUpdate}=renderer.shadowMap
    const visible=car.visible
    const scaleBefore=sky?.scale.x
    try {
      car.visible=false
      // Fit the sky dome inside this short frustum without drawing the far city.
      sky?.scale.setScalar(.085)
      renderer.shadowMap.autoUpdate=renderer.shadowMap.needsUpdate=false
      renderer.setRenderTarget(target)
      renderer.render(scene,lens)
      last=now
    } finally {
      renderer.setRenderTarget(previous)
      renderer.shadowMap.autoUpdate=autoUpdate
      renderer.shadowMap.needsUpdate=needsUpdate
      car.visible=visible
      sky?.scale.setScalar(scaleBefore)
    }
  }
  return {render,reset}
}
