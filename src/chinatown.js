import {Box3,Group,Matrix4,Mesh,Vector3} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {cafeKit} from './cafe-kit.js'
import {staticView} from './visibility.js'
import {taylor,gateY,gateZ,gateBase,jadeLots} from './jade-layout.js'
import {jadeFinish} from './jade-finish.js'
import {jadeHouse} from './jade-houses.js'
import {jadeStore} from './jade-stores.js'
import {jadeDisplays} from './jade-displays.js'
import {jadeType} from './jade-type.js'
import {jadeGate} from './jade-gate.js'
import {jadeLions} from './jade-lions.js'
import {jadeLanterns} from './jade-lanterns.js'

// A block face shares one draw per surface. Keep the opposite side separate
// so a camera on the sidewalk can drop the entire row behind the player.
function bake(scene,parts,project){
  const surfaces=new Map(),bounds=new Box3(),meshes=[]
  for(const {group,transform} of parts){
    for(const {geometry,material} of group.children){
      if(!surfaces.has(material))surfaces.set(material,[])
      surfaces.get(material).push(geometry.applyMatrix4(transform))
    }
  }
  for(const [material,items] of surfaces){
    const geometry=items.length===1?items[0]:mergeGeometries(items)
    geometry.computeBoundingBox()
    bounds.union(geometry.boundingBox)
    const mesh=new Mesh(geometry,material)
    mesh.name=material.name
    mesh.receiveShadow=!material.transparent
    mesh.castShadow=mesh.receiveShadow && !material.userData.nightReflection
    mesh.userData.nightReflection=!!material.userData.nightReflection
    mesh.userData.wetReflection=project && !material.transparent
    meshes.push(mesh)
    scene.add(mesh)
  }
  return {meshes,bounds}
}

export function chinatown(scene){
  const materials=jadeFinish(scene),view=staticView(scene)
  const shops=jadeLots.map(()=>new Group()),plaque=new Group()
  jadeType(shops,plaque,jadeLots,scene.userData.weather)
  const rows=[]
  function build(make){
    const kit=cafeKit(materials)
    make(kit)
    return kit.finish()
  }
  const arch=new Matrix4().makeTranslation(taylor,gateY,gateZ)
  rows.push({
    shell:bake(scene,[{group:build(kit=>jadeGate(kit,gateBase)),transform:arch},
      {group:plaque,transform:arch}],true),
    detail:bake(scene,[{group:build(kit=>jadeLions(kit,gateBase)),transform:arch}],false)
  })
  for(let i=0;i<jadeLots.length;i+=3){
    const addresses=jadeLots.slice(i,i+3).map(lot=>{
      const transform=new Matrix4().makeRotationY(-lot.side*Math.PI/2).setPosition(lot.x,lot.y,lot.center)
      // Keep occluders behind the recessed display windows.
      view.walls.push(new Box3(new Vector3(-5.1,-3.6,-10),
        new Vector3(5.1,4.96+3.38*lot.levels,-1.6)).applyMatrix4(transform))
      return {lot,transform}
    })
    function facade(detail){
      const parts=[]
      for(const {lot,transform} of addresses){
        const group=build(kit=>{
          jadeHouse(kit,lot,detail)
          jadeStore(kit,lot,detail)
          if(detail)jadeDisplays(kit,lot)
        })
        parts.push({group,transform})
        if(!detail)parts.push({group:shops[lot.id],transform})
      }
      return bake(scene,parts,!detail)
    }
    // Finish the display cases during loading. Crossing a distance threshold
    // at driving speed should only toggle visibility, never rebuild a block.
    rows.push({shell:facade(false),detail:facade(true)})
  }
  const lanterns=jadeLanterns(scene)
  const previous=scene.onBeforeRender
  scene.onBeforeRender=function(renderer,scene,camera,...rest){
    previous.call(this,renderer,scene,camera,...rest)
    for(const {shell,detail} of rows){
      const eye=view.intersectsBox(shell.bounds)
      const lit=view.shadow?.intersectsBox(shell.bounds)
      for(const mesh of shell.meshes)mesh.visible=eye || !!(lit && mesh.castShadow)
      const close=detail.bounds.distanceToPoint(camera.position)<(scene.userData.graphics?.name==='air'?34:52)
      for(const mesh of detail.meshes)mesh.visible=close && (eye || !!(lit && mesh.castShadow))
    }
  }
  return (camera,time,reduced)=>{
    lanterns(camera,time,reduced)
    for(const row of rows){
      const distance=row.shell.bounds.distanceToPoint(camera.position)
      // The wet camera renders before the main frustum is evaluated.
      for(const mesh of row.shell.meshes)mesh.visible=distance<80
    }
  }
}
