import {BufferAttribute,Matrix4,MeshDepthMaterial,Skeleton,SkinnedMesh,Sphere,Vector3} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Preserve joint indices across all three LODs, even when a face or
// hand gains morph targets and moves out of the rigid draw.
function rigidGeometry(parts,joints){
  const geometry=mergeGeometries(joints.map(i=>parts[i].geometry))
  const length=geometry.attributes.position.count*4
  const indices=new Uint8Array(length),weights=new Uint8Array(length)
  let offset=0
  for(const joint of joints){
    const end=offset+parts[joint].geometry.attributes.position.count*4
    for(;offset<end;offset+=4){
      indices[offset]=joint
      weights[offset]=255
    }
  }
  geometry.setAttribute('skinIndex',new BufferAttribute(indices,4))
  geometry.setAttribute('skinWeight',new BufferAttribute(weights,4,true))
  return geometry
}

// Three's clone() omits onBeforeCompile. Chain the original hooks so an
// outfit keeps the portrait surface tags, rain and district lighting.
function rigidMaterial(source){
  const material=source.clone()
  const key=source.customProgramCacheKey()+':rigid'
  material.customProgramCacheKey=()=>key
  material.onBeforeCompile=(shader,renderer)=>{
    source.onBeforeCompile(shader,renderer)
    rigidShader(shader)
  }
  return material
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

function walker(root,hero=false){
  const parts=[]
  root.traverse(node=>{
    if(node.isMesh && node.parent.name!=='emitter')parts.push(node)
  })
  return {root,hero,parts,skin:null,active:false}
}

function toggle(actor,active){
  if(actor.active===active)return
  actor.active=active
  actor.skin.visible=active
  for(const i of actor.outfit.joints)actor.parts[i].visible=!active
}

function remove(actor){
  if(!actor.skin)return
  toggle(actor,false)
  actor.skin.removeFromParent()
  actor.skin.skeleton.dispose()
}

export function installCrowdRenderer(crowd,player){
  const actors=new Map(),outfits=new Map(),materials=new Map()
  const hero=player?walker(player,true):null
  const depth=new MeshDepthMaterial()
  depth.onBeforeCompile=rigidShader
  let frame=0

  function bind(actor,outfit){
    const {parts,root}=actor
    if(!actor.skin){
      const skin=new SkinnedMesh(outfit.geometry,outfit.material)
      skin.name=actor.hero?'Player limbs':'Street walker'
      skin.customDepthMaterial=depth
      // Keep the same small joint palette as the actor crosses LODs.
      skin.bind(new Skeleton(parts,parts.map(()=>new Matrix4())),new Matrix4())
      skin.intersectsFrustum=frustum=>actor.outfit.joints.some(i=>parts[i].intersectsFrustum(frustum))
      skin.boundingSphere=new Sphere(new Vector3(0,.9,0),1.6)
      skin.visible=false
      root.add(skin)
      actor.skin=skin
    }
    actor.skin.geometry=outfit.geometry
    actor.skin.material=outfit.material
    actor.skin.receiveShadow=parts[0].receiveShadow
    actor.outfit=outfit
  }

  function select(actor,direct){
    const {parts}=actor
    const first=parts[0]
    if(!first || !first.material.visible || (first.receiveShadow && (!player || direct)))
      return toggle(actor,false)
    let outfit=outfits.get(first.geometry)
    if(actor.outfit!==outfit)toggle(actor,false)
    const source=first.material
    // Leave independent visibility and layer overrides on their original
    // draws. A held umbrella may adjust one hand after this selection.
    for(let i=0;i<parts.length;i++){
      const part=parts[i]
      if(!part.parent.visible || (!actor.active && !part.visible) ||
          part.receiveShadow!==first.receiveShadow ||
          (!part.morphTargetInfluences && part.material!==source) ||
          (outfit && part.geometry!==outfit.sources[i]) ||
          part.layers.mask!==first.layers.mask || part.castShadow!==first.castShadow ||
          part.frustumCulled!==first.frustumCulled)return toggle(actor,false)
    }
    if(!outfit){
      // The player's jacket has more vertices than all the limbs together.
      // Drawing it directly saves a texture fetch per vertex in both passes.
      const joints=[]
      for(const [i,part] of parts.entries()){
        if(part.morphTargetInfluences || (actor.hero && part.parent.name==='chest'))continue
        joints.push(i)
      }
      if(!joints.length)return
      if(!materials.has(source))materials.set(source,rigidMaterial(source))
      outfit={joints,sources:parts.map(p=>p.geometry),source,
        geometry:rigidGeometry(parts,joints),material:materials.get(source)}
      outfits.set(first.geometry,outfit)
    }
    if(source!==outfit.source)return toggle(actor,false)
    if(actor.outfit!==outfit)bind(actor,outfit)
    actor.skin.layers.mask=first.layers.mask
    actor.skin.castShadow=first.castShadow
    actor.skin.frustumCulled=first.frustumCulled
    toggle(actor,true)
  }

  // The roster can grow when a driver gets out, then shrink on restore.
  // Drivers and standalone users without a player keep compact-only skins.
  function update(directPlayer=false,directWalkers=directPlayer){
    frame++
    if(hero){
      if(directPlayer || !player.visible)toggle(hero,false)
      else select(hero,false)
    }
    for(const {obj} of crowd){
      if(!obj.userData.setRange)continue
      let actor=actors.get(obj)
      if(!actor){
        if(!obj.visible)continue
        actor=walker(obj)
        actors.set(obj,actor)
      }
      actor.frame=frame
      if(obj.visible)select(actor,directWalkers)
    }
    for(const actor of actors.values())if(actor.frame!==frame){
      remove(actor)
      actors.delete(actor.root)
    }
  }
  update.dispose=()=>{
    if(hero)remove(hero)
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
