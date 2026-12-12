import {BufferAttribute,Matrix4,MeshDepthMaterial,Skeleton,SkinnedMesh,Sphere,Vector3} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// The compact outfits attach one rigid mesh to each joint. Keep vertices
// in those local coordinates. One full weight per vertex is sufficient.
function rigidGeometry(parts){
  const geometry=mergeGeometries(parts)
  const length=geometry.attributes.position.count*4
  const indices=new Uint8Array(length),weights=new Uint8Array(length)
  let offset=0
  for(let joint=0;joint<parts.length;joint++){
    const end=offset+parts[joint].attributes.position.count*4
    for(;offset<end;offset+=4){
      indices[offset]=joint
      weights[offset]=255
    }
  }
  geometry.setAttribute('skinIndex',new BufferAttribute(indices,4))
  geometry.setAttribute('skinWeight',new BufferAttribute(weights,4,true))
  return geometry
}

// Both colour and depth can fetch just one joint. The chest and head have
// non-uniform scale, so lighting needs the same inverse transpose as the
// separate meshes, including when the actor looks sideways while turning.
function rigidShader(shader){
  shader.vertexShader=shader.vertexShader
    .replace('#include <skinbase_vertex>',
      'mat4 jointTransform = bindMatrixInverse * getBoneMatrix(skinIndex.x);')
    .replace('#include <skinnormal_vertex>',
      'objectNormal = transpose(inverse(mat3(jointTransform))) * objectNormal;')
    .replace('#include <skinning_vertex>',
      'transformed = (jointTransform * vec4(transformed, 1.)).xyz;')
}

function walker(root){
  const parts=[]
  root.traverse(node=>{
    if(node.isMesh && node.parent.name!=='emitter')parts.push(node)
  })
  return {root,parts,skin:null,active:false}
}

function toggle(actor,active){
  if(actor.active===active)return
  actor.active=active
  actor.skin.visible=active
  for(const mesh of actor.parts)mesh.visible=!active
}

function remove(actor){
  if(!actor.skin)return
  toggle(actor,false)
  actor.skin.removeFromParent()
  actor.skin.skeleton.dispose()
}

export function installCrowdRenderer(crowd){
  const actors=new Map(),outfits=new Map(),materials=new Map()
  const depth=new MeshDepthMaterial()
  depth.onBeforeCompile=rigidShader
  let frame=0

  function bind(actor){
    const {parts,root}=actor
    const {geometry,material}=parts[0]
    if(!outfits.has(geometry)){
      const sources=parts.map(m=>m.geometry)
      outfits.set(geometry,{sources,geometry:rigidGeometry(sources)})
    }
    if(!materials.has(material)){
      const fabric=material.clone()
      fabric.onBeforeCompile=rigidShader
      materials.set(material,fabric)
    }
    const outfit=outfits.get(geometry)
    const skin=new SkinnedMesh(outfit.geometry,materials.get(material))
    skin.name='Street walker'
    skin.customDepthMaterial=depth
    // Three reads matrixWorld from each joint. Reuse the existing animated
    // transforms directly, without updating or copying the simulation rig.
    skin.bind(new Skeleton(parts,parts.map(()=>new Matrix4())),new Matrix4())
    // Use the original per-part bounds in both camera and shadow frusta.
    // The sphere supplies a sort centre without scanning animated vertices.
    skin.intersectsFrustum=frustum=>parts.some(m=>m.intersectsFrustum(frustum))
    skin.boundingSphere=new Sphere(new Vector3(0,.9,0),1.6)
    skin.visible=false
    root.add(skin)
    actor.skin=skin
    actor.sources=outfit.sources
    actor.material=material
  }

  function select(actor){
    const {parts,active}=actor
    const first=parts[0]
    if(!first || first.receiveShadow || !first.material.visible)return toggle(actor,false)
    // setRange swaps geometry and enables hand morphs at the near LOD.
    // Keep mixed visibility or layer overrides on the original meshes too.
    for(let i=0;i<parts.length;i++){
      const part=parts[i]
      if(!part.parent.visible || (!active && !part.visible) || part.receiveShadow ||
          part.material!==first.material || part.morphTargetInfluences ||
          part.layers.mask!==first.layers.mask || part.castShadow!==first.castShadow ||
          part.frustumCulled!==first.frustumCulled)return toggle(actor,false)
    }
    if(!actor.skin)bind(actor)
    if(first.material!==actor.material || parts.some((m,i)=>m.geometry!==actor.sources[i]))
      return toggle(actor,false)
    actor.skin.layers.mask=first.layers.mask
    actor.skin.castShadow=first.castShadow
    actor.skin.frustumCulled=first.frustumCulled
    toggle(actor,true)
  }

  // The roster can grow when a driver gets out, then shrink on restore.
  // Only allocate skins once walkers become active at the compact LOD.
  function update(){
    frame++
    for(const {obj} of crowd){
      if(!obj.userData.setRange)continue
      let actor=actors.get(obj)
      if(!actor){
        if(!obj.visible)continue
        actor=walker(obj)
        actors.set(obj,actor)
      }
      actor.frame=frame
      if(obj.visible)select(actor)
    }
    for(const actor of actors.values())if(actor.frame!==frame){
      remove(actor)
      actors.delete(actor.root)
    }
  }
  update.dispose=()=>{
    for(const actor of actors.values())remove(actor)
    for(const outfit of outfits.values())outfit.geometry.dispose()
    for(const material of materials.values())material.dispose()
    depth.dispose()
    actors.clear()
    outfits.clear()
    materials.clear()
  }
  return update
}
