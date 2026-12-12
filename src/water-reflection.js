import {
  BoxGeometry, Color, InstancedMesh, MathUtils, Matrix4, MeshLambertMaterial,
  PerspectiveCamera, Plane, Vector3, Vector4, WebGLRenderTarget
} from 'three'

export const waterLevel = -1
const layer = 18
const down = new Vector3(0,-1,0)

// Reflect the eye and the camera axes across the tide line. The reflection
// is wider than the view so a crest near the edge still has a valid sample.
// An oblique near plane cuts the hulls and pier pilings at the waterline.
export function waterCamera(){
  const view=new PerspectiveCamera()
  view.name='Water reflection'
  view.layers.set(layer)
  const direction=new Vector3(), plane=new Plane(), corner=new Vector4(), clip=new Vector4()
  const matrix=new Matrix4()
  function sync(camera){
    view.position.copy(camera.position)
    view.position.y=2*waterLevel-view.position.y
    camera.getWorldDirection(direction)
    direction.y*=-1
    view.up.copy(down).applyQuaternion(camera.quaternion)
    view.up.y*=-1
    view.lookAt(direction.add(view.position))
    view.updateMatrixWorld()
    const projection=view.projectionMatrix.copy(camera.projectionMatrix)
    const p=projection.elements
    p[0]/=1.18
    p[5]/=1.18
    plane.setComponents(0,1,0,-waterLevel+.025).applyMatrix4(view.matrixWorldInverse)
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant)
    corner.set(Math.sign(clip.x),Math.sign(clip.y),1,1)
      .applyMatrix4(view.projectionMatrixInverse.copy(projection).invert())
    const span=clip.dot(corner)
    if(span<.001)return false
    clip.multiplyScalar(2/span)
    p[2]=clip.x
    p[6]=clip.y
    p[10]=clip.z+1
    p[14]=clip.w
    view.projectionMatrixInverse.copy(projection).invert()
    matrix.multiplyMatrices(projection,view.matrixWorldInverse)
    return true
  }
  return {view,matrix,sync}
}

// Called after the waterfront meshes are created, before adding the
// district. Keep the mirror layer free of the water and its foam decals.
export function shoreline(scene){
  const water=scene.getObjectByName('Bay water')
  const {waterImage,waterProjection,waterReflection}=water.material.uniforms
  const parts=[]
  for(const node of scene.children){
    if(node===water||node.name==='Hull reflections and wakes'||node.name==='Marine sky')continue
    if(node.userData.baySilhouette){
      parts.push(...node.userData.baySilhouette)
      delete node.userData.baySilhouette
      continue
    }
    node.traverse(part=>{
      if(!part.material?.transparent)part.layers.enable(layer)
    })
  }
  if(parts.length){
    const coast=new InstancedMesh(new BoxGeometry(),new MeshLambertMaterial(),parts.length)
    coast.name='Waterfront silhouette'
    parts.forEach(([matrix,color],index)=>{
      coast.setMatrixAt(index,matrix)
      coast.setColorAt(index,new Color(color))
    })
    coast.layers.set(layer)
    scene.add(coast)
  }
  const {view,matrix,sync}=waterCamera()
  const clear=new Color()
  let target, last=-Infinity
  function reset(){last=-Infinity}
  return function capture(renderer,camera,force=false){
    const {graphics,seconds:now}=scene.userData
    const strength=graphics?.name==='max' ? MathUtils.smoothstep(-camera.position.z,240,288) : 0
    waterReflection.value=strength
    if(!strength){
      reset()
      if(target&&graphics?.name!=='max'){
        target.dispose()
        waterImage.value=null
        target=null
      }
      return
    }
    // Reproject the previous frame between updates. No continuous GPU cost
    // while inland, and no second shadow or cubemap pass on the waterfront.
    // The photo camera can cross the whole pier without advancing time.
    if(!force&&now>=last && now-last<1/24-.00001)return
    if(!sync(camera)){
      waterReflection.value=0
      reset()
      return
    }
    const width=512, height=MathUtils.clamp(Math.round(width/camera.aspect),220,512)
    if(!target){
      target=new WebGLRenderTarget(width,height)
      target.texture.name='Bay reflection'
      waterImage.value=target.texture
      renderer.domElement.addEventListener('webglcontextrestored',reset)
      for(const mesh of scene.children)if(mesh.userData.bayReflection)mesh.layers.enable(layer)
    }else target.setSize(width,height)
    waterProjection.value.copy(matrix)
    const previous=renderer.getRenderTarget()
    const {autoUpdate,needsUpdate}=renderer.shadowMap
    const alpha=renderer.getClearAlpha()
    renderer.getClearColor(clear)
    try{
      renderer.shadowMap.autoUpdate=renderer.shadowMap.needsUpdate=false
      renderer.setClearColor(0,0)
      renderer.setRenderTarget(target)
      renderer.render(scene,view)
      last=now
    }finally{
      renderer.setRenderTarget(previous)
      renderer.setClearColor(clear,alpha)
      renderer.shadowMap.autoUpdate=autoUpdate
      renderer.shadowMap.needsUpdate=needsUpdate
    }
  }
}
