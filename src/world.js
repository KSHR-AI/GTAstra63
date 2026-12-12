import * as T from 'three'
import {buildings} from './buildings.js'
import {props} from './props.js'
import {bay} from './bay.js'
import {pier} from './pier.js'
import {height,pathCenter,windingCenter,driveHalfWidth,isDrive,pavementRise,driveRise,terraces} from './street-surface.js'
import {streetGeometry} from './street-mesh.js'
import {cullStreets} from './visibility.js'
import {streetMaterials} from './street-materials.js'
export {height,pathCenter,windingCenter}

export const clamp=T.MathUtils.clamp
export const parks=new Set(['-30,-30','30,-30','-30,-90','30,-90','150,90','-150,150'])
export const block=v=>Math.floor(v/60)*60+30

export function ground(x,z){
  if(z<=-286)return .15
  const a=block(x),b=block(z)
  const span=Math.max(Math.abs(x-a),Math.abs(z-b))
  let h=height(x,z)
  if(span<=22){
    if(isDrive(a,b) && Math.abs(x-windingCenter(z))<=driveHalfWidth)return h+driveRise(z,b)
    h+=pavementRise(x,z,a,b)
  }
  if(span<=18 && parks.has(a+','+b)){
    h+=.01
    if(a===30){
      const distance=Math.abs(x-pathCenter(a,z-b))
      if(distance<=2.18)h+=distance<=2 ? .036 : .039
    }
  }
  return h
}

export function wall(x,z,r=0){
  if(Math.abs(x)>294-r||z>294-r)return true
  if(z< -286){
    if(r>1)return true
    return z< -369+r || (z< -297.5+r && Math.abs(x)>6.1-r)
  }
  const a=block(x),b=block(z)
  if(Math.abs(a)===30 && (b===-30 || b===-90)){
    return terraces.some(w=>x>w.left-r && x<w.right+r && z>w.front-r && z<w.back+r)
  }
  // The seaward row faces onto the promenade, with an open pedestrian arcade behind it.
  if(b===-270 && z< -275.2-r)return false
  return Math.abs(x-a)<16+r&&Math.abs(z-b)<16+r&&!parks.has(a+','+b)
}

export function world(scene){
  bay(scene)
  const materials=streetMaterials()
  pier(scene,materials.sidewalk)
  const streets=streetGeometry(parks)
  cullStreets(scene,streets.values())
  for(const [kind,geometry] of streets){
    const mesh=new T.Mesh(geometry,materials[kind])
    mesh.receiveShadow=true
    mesh.name=kind
    scene.add(mesh)
  }
  const plots=[]
  for(let i=-270;i<=270;i+=60)for(let j=-270;j<=270;j+=60){
    if(parks.has(i+','+j))continue
    for(const side of [-1,1]){
      if(j>-270||side===1){
        for(const dx of [-10.4,0,10.4])plot(i+dx,j+side*10.4,side===1?0:Math.PI)
      }
      plot(i+side*10.4,j,side*Math.PI/2)
    }
    function plot(x,z,angle){
      plots.push({x,z,y:height(x,z)+.15,angle,downtown:i>=90&&j>=-30,shop:j===90||i===-90||i>=150||j===-270})
    }
  }
  buildings(scene,plots,height)
  props(scene,height)
}
