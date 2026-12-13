import {
  Box3, BoxGeometry, Color, DynamicDrawUsage, Frustum, InstancedMesh, MathUtils, Matrix4, MeshLambertMaterial,
  LinearMipmapLinearFilter, PerspectiveCamera, Plane, Vector3, Vector4, WebGLRenderTarget
} from 'three'
import {staticView,tileIndices} from './visibility.js'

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

// A tower's floor bands and most window rows occupy consecutive slots.
// Keep these runs intact, including the colour paired with each transform.
// The bounds include rotated bridge trusses and long pieces of the seawall.
function coastalRuns(mesh){
  const runs=[],matrix=new Matrix4(),bounds=new Box3()
  mesh.updateWorldMatrix(true,false)
  mesh.geometry.computeBoundingBox()
  // Three may otherwise cache the bounding sphere of just the first view.
  mesh.computeBoundingSphere()
  let run
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix)
    matrix.premultiply(mesh.matrixWorld)
    const e=matrix.elements
    const cell=Math.floor(e[12]/40)+64*Math.floor(e[14]/40)+4096*Math.floor(e[13]/32)
    if(run?.cell!==cell){
      run={cell,box:new Box3(),start:i,count:0}
      runs.push(run)
    }
    run.box.union(bounds.copy(mesh.geometry.boundingBox).applyMatrix4(matrix))
    run.count++
  }
  const streams=[mesh.instanceMatrix,mesh.instanceColor]
  for(const attr of streams)attr.setUsage(DynamicDrawUsage)
  for(const run of runs){
    run.box.expandByScalar(.01)
    run.data=streams.map(attr=>attr.array.slice(run.start*attr.itemSize,(run.start+run.count)*attr.itemSize))
  }
  return view=>{
    let count=0,changed=false
    for(const run of runs){
      const visible=view.intersectsBox(run.box)
      if(visible!==run.visible){
        run.visible=visible
        changed=true
      }
      if(!visible)continue
      if(changed)for(let i=0;i<streams.length;i++){
        const attr=streams[i]
        attr.array.set(run.data[i],count*attr.itemSize)
      }
      count+=run.count
    }
    mesh.count=count
    mesh.visible=count>0
    if(!changed || !count)return
    for(const attr of streams){
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,count*attr.itemSize)
      attr.needsUpdate=true
    }
  }
}

// Both the normal camera and the reflected camera submit the headlands
// and bridge. Reevaluate them before each render, but leave the detailed
// city buffer alone when only its reflection silhouette is requested.
function cullBay(scene){
  const land=scene.getObjectByName('Bay headlands')
  if(!land)return
  const ridges=tileIndices(land.geometry)
  const buildings=[]
  for(const name of ['Suspension bridge','Bayside buildings','Waterfront silhouette']){
    const mesh=scene.getObjectByName(name)
    if(mesh)buildings.push({mesh,cull:coastalRuns(mesh)})
  }
  const view=staticView(scene),mirror=new Frustum(),projection=new Matrix4()
  const previous=scene.onBeforeRender
  scene.onBeforeRender=function(renderer,world,camera,...rest){
    previous.call(this,renderer,world,camera,...rest)
    // Reflected rays begin below the bay. Scene wall occlusion there
    // would incorrectly remove buildings above the oblique waterline.
    const active=camera.name==='Water reflection'
      ? mirror.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      : view
    ridges(active)
    land.visible=land.geometry.drawRange.count>0
    for(const {mesh,cull} of buildings)if(mesh.layers.test(camera.layers))cull(active)
  }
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
  cullBay(scene)
  const {view,matrix,sync}=waterCamera()
  const clear=new Color()
  let target, last=-Infinity
  function release(){target?.dispose()}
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
      // A ripple can fold several reflected texels into one output pixel.
      // Build the mip chain only when refreshing this small Max capture.
      target=new WebGLRenderTarget(width,height,{
        generateMipmaps:true,minFilter:LinearMipmapLinearFilter
      })
      target.texture.name='Bay reflection'
      waterImage.value=target.texture
      renderer.domElement.addEventListener('webglcontextlost',release)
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
