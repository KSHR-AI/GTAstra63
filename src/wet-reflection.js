import {
  Frustum, HalfFloatType, InstancedMesh, LinearMipmapLinearFilter, MathUtils, Matrix4,
  PerspectiveCamera, Plane, Quaternion, Scene, Sphere, UnsignedByteType, Vector3, Vector4, WebGLRenderTarget
} from 'three'
import {height} from './street-surface.js'
import {night} from './daylight.js'
import {nightSource} from './reflections.js'

// Reflect both camera axes across the local tangent. Unlike a level water
// reflection, turning across a hill can put most of the slope in screen X.
function roadCamera(){
  const view=new PerspectiveCamera(),matrix=new Matrix4()
  view.name='Wet pavement'
  const surface=new Plane(),clip=new Vector4(),corner=new Vector4()
  const forward=new Vector3(),anchor=new Vector3(),normal=new Vector3()
  function sync(camera,focus){
    camera.getWorldDirection(forward)
    camera.getWorldPosition(view.position)
    // A detached replay camera has no corresponding player pose.
    if(focus && view.position.distanceToSquared(focus)<15*15)anchor.copy(focus)
    else anchor.copy(view.position).addScaledVector(forward,5)
    const {x,z}=anchor
    anchor.y=height(x,z)
    normal.set(height(x-2,z)-height(x+2,z),4,height(x,z-2)-height(x,z+2)).normalize()
    surface.setFromNormalAndCoplanarPoint(normal,anchor)
    const clearance=surface.distanceToPoint(view.position)
    if(clearance<.12 || clearance>26 || z< -309)return false

    view.position.addScaledVector(normal,-2*clearance)
    view.up.set(0,-1,0).transformDirection(camera.matrixWorld).reflect(normal)
    view.lookAt(forward.reflect(normal).add(view.position))
    view.updateMatrixWorld()
    const p=view.projectionMatrix.copy(camera.projectionMatrix).elements
    p[0]/=1.12
    p[5]/=1.12
    // An oblique near plane removes buried skirts and the bottoms of
    // foundations. Preserve slight wheel and shoe sink into the road.
    clip.set(normal.x,normal.y,normal.z,surface.constant+.035)
      .applyMatrix4(matrix.copy(view.matrixWorld).transpose())
    corner.set(Math.sign(clip.x),Math.sign(clip.y),1,1)
      .applyMatrix4(view.projectionMatrixInverse.copy(view.projectionMatrix).invert())
    const span=clip.dot(corner)
    if(span<.03)return false
    clip.multiplyScalar(2/span)
    p[2]=clip.x
    p[6]=clip.y
    p[10]=clip.z+1
    p[14]=clip.w
    view.projectionMatrixInverse.copy(view.projectionMatrix).invert()
    matrix.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse)
    return true
  }
  return {view,surface,matrix,sync}
}

// The main camera already packs nearby shells and foliage for Max's car
// probes. Compact just the pieces inside the reflected frustum into private
// instance buffers. Never overwrite the main or shadow camera's draw lists.
function neighborhood(world){
  const scene=new Scene(),frustum=new Frustum(),sphere=new Sphere(),matrix=new Matrix4()
  scene.userData=world.userData
  scene.matrixWorldAutoUpdate=false
  // Mesh.clone shares the material, including the live weather and clock.
  const sky=world.getObjectByName('Marine sky')?.clone(false)
  if(sky)scene.add(sky)
  const batches=[]
  for(const source of world.children){
    if(!source.isInstancedMesh || !(source.userData.streetReflection || source.userData.nightReflection))continue
    const mesh=new InstancedMesh(source.geometry,source.material,source.instanceMatrix.count)
    if(source.instanceColor)mesh.instanceColor=source.instanceColor.clone()
    if(!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere()
    mesh.frustumCulled=false
    mesh.receiveShadow=source.receiveShadow
    batches.push({source,mesh})
    scene.add(mesh)
  }
  // Borrow the current animated meshes without reparenting, copying skeletons,
  // or allowing Three to change the main camera's LOD choices.
  const fixed=scene.children.length
  function include(node){
    // A car's contact decal lies directly on the asphalt.
    if(node.isMesh && !(node.geometry.type==='PlaneGeometry' && node.material.transparent))
      scene.children.push(node)
  }
  function place({view,matrix:projection},camera){
    scene.children.length=fixed
    scene.environment=world.environment
    scene.environmentIntensity=world.environmentIntensity
    scene.fog=world.fog
    scene.background=world.fog?.color ?? null
    if(sky){
      sky.position.copy(view.position)
      sky.updateMatrixWorld()
    }
    frustum.setFromProjectionMatrix(projection)
    for(const {mesh,source} of batches){
      let count=0
      if(source.visible && (source.userData.streetReflection || night.value>0))for(let i=0;i<source.count;i++){
        source.getMatrixAt(i,matrix)
        const e=matrix.elements
        if((e[12]-view.position.x)**2+(e[14]-view.position.z)**2>75**2)continue
        sphere.copy(mesh.geometry.boundingSphere).applyMatrix4(matrix)
        if(!frustum.intersectsSphere(sphere))continue
        mesh.setMatrixAt(count,matrix)
        mesh.instanceColor?.copyAt(count,source.instanceColor,i)
        count++
      }
      mesh.visible=count>0
      mesh.count=count
      if(!count)continue
      for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
        if(!attr)continue
        attr.clearUpdateRanges()
        attr.addUpdateRange(0,count*attr.itemSize)
        attr.needsUpdate=true
      }
    }
    for(const node of world.children){
      if(!node.visible)continue
      // Umbrellas can appear after the first shower has already started.
      const source=node.isLight || node.userData.wetReflection ? node : nightSource(node,view.position)
      if(source){
        source.target?.updateMatrixWorld()
        source.updateMatrixWorld()
        scene.children.push(source)
      }else if(node.isLOD || node.userData.animate){
        sphere.set(node.position,node.isLOD?6:2.2)
        if(node.position.distanceToSquared(view.position)>48**2 || !frustum.intersectsSphere(sphere))continue
        node.updateMatrixWorld()
        if(node.isLOD && node.autoUpdate){
          // Both levels can be visible before the first render. The rear
          // mirror may also have just selected a different level.
          const level=node.getObjectForDistance(camera.position.distanceTo(node.position)/camera.zoom)
          if(!level)continue
          include(level)
          for(const child of level.children)child.traverseVisible(include)
        }else node.traverseVisible(include)
      }
    }
    return scene
  }
  place.dispose=()=>{
    for(const {mesh} of batches)mesh.dispose()
  }
  return place
}

export function wetReflections(scene){
  const {weather}=scene.userData
  const {image,projection,plane,strength}=weather.pavement
  const rig=roadCamera(),eye=new Vector3(),orientation=new Quaternion()
  let place,target,last=-Infinity,listening=false,exposure=0
  function reset(){
    strength.value=0
    image.value=null
    last=-Infinity
  }
  return function capture(renderer,camera,force=false){
    const {graphics,seconds:now=weather.time.value,pavementFocus}=scene.userData
    const weight=graphics?.name==='max'?MathUtils.smoothstep(weather.wet.value,.08,.36):0
    if(!weight){
      if(target){
        reset()
        target.dispose()
        target=null
        place.dispose()
        place=null
      }
      return
    }
    // Hold the matching projection and texture between refreshes. Hard cuts
    // and rewinds must show the new street on their very first frame.
    const cut=force || Math.abs(exposure-night.value)>.25 ||
      eye.distanceToSquared(camera.position)>16 || Math.abs(orientation.dot(camera.quaternion))<.994
    if(!cut && now>=last && now-last<1/24-.00001){
      strength.value=weight
      return
    }
    if(!rig.sync(camera,pavementFocus))return reset()
    place??=neighborhood(scene)
    if(!listening){
      renderer.domElement.addEventListener('webglcontextlost',()=>{
        target?.dispose()
        place?.dispose()
      })
      renderer.domElement.addEventListener('webglcontextrestored',reset)
      listening=true
    }
    if(!image.value || cut)scene.onBeforeRender(renderer,scene,camera)
    const width=640,height=MathUtils.clamp(Math.round(width/camera.aspect),240,640)
    if(!target){
      const type=renderer.extensions.has('EXT_color_buffer_float')?HalfFloatType:UnsignedByteType
      target=new WebGLRenderTarget(width,height,{type,generateMipmaps:true,minFilter:LinearMipmapLinearFilter})
      target.texture.name='Wet pavement'
    }else target.setSize(width,height)
    const previous=renderer.getRenderTarget()
    const {autoUpdate,needsUpdate}=renderer.shadowMap
    reset()
    try{
      const local=place(rig,camera)
      renderer.shadowMap.autoUpdate=renderer.shadowMap.needsUpdate=false
      renderer.setRenderTarget(target)
      renderer.render(local,rig.view)
      const {normal,constant}=rig.surface
      plane.value.set(normal.x,normal.y,normal.z,constant)
      projection.value.copy(rig.matrix)
      image.value=target.texture
      strength.value=weight
      eye.copy(camera.position)
      orientation.copy(camera.quaternion)
      exposure=night.value
      last=now
    }finally{
      renderer.setRenderTarget(previous)
      renderer.shadowMap.autoUpdate=autoUpdate
      renderer.shadowMap.needsUpdate=needsUpdate
    }
  }
}
