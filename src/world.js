import {cornerVine} from './corner-vine.js'
import * as T from 'three'
import {buildings} from './buildings.js'
import {cableMarkers} from './cable-stops.js'
import {props} from './props.js'
import {gulls} from './gulls.js'
import {seaLions} from './sea-lions.js'
import {shoreline} from './water-reflection.js'
import {bay} from './bay.js'
import {pier} from './pier.js'
import {overlook} from './overlook.js'
import {height,pathCenter,windingCenter,driveHalfWidth,isDrive,pavementRise,driveRise,promenadeRise,terraces} from './street-surface.js'
import {streetGeometry} from './street-mesh.js'
import {cullStreets} from './visibility.js'
import {streetMaterials} from './street-materials.js'
import {hitsObstacle,resetObstacles} from './obstacles.js'
import {cafeGround,cafeWall} from './cafe-layout.js'
export {height,pathCenter,windingCenter}

export const clamp=T.MathUtils.clamp
export const parks=new Set(['-30,-30','30,-30','-30,-90','30,-90','150,90','-150,150'])
export const block=v=>Math.floor(v/60)*60+30

export function ground(x,z){
  if(z<=-286)return promenadeRise(x,z)
  const a=block(x),b=block(z)
  const span=Math.max(Math.abs(x-a),Math.abs(z-b))
  let h=height(x,z)
  if(span<=22){
    if(isDrive(a,b) && Math.abs(x-windingCenter(z))<=driveHalfWidth)return h+driveRise(z,b)
    h+=pavementRise(x,z,a,b)
    if(a===30 && b===90)return cafeGround(x,z,h)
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

export function wall(x,z,r=0,heading=0,base=-Infinity){
  if(Math.abs(x)>294-r||z>294-r)return true
  // Zero-radius probes sample structural walls only. Cars stop at the
  // promenade before the benches and other fixtures on the boardwalk.
  if(z< -286 && r>1)return true
  if(r>0 && hitsObstacle(x,z,r,heading,base))return true
  if(z< -286){
    // The shore curb begins at -299.42. Walkers can reach its lamps
    // and pass between fixtures up to the timber rails on the pier.
    return z< -369+r || (z< -299.42+r && Math.abs(x)>7.3-r)
  }
  const a=block(x),b=block(z)
  if(Math.abs(a)===30 && (b===-30 || b===-90)){
    return terraces.some(w=>x>w.left-r && x<w.right+r && z>w.front-r && z<w.back+r)
  }
  // The seaward row faces onto the promenade, with an open pedestrian arcade behind it.
  if(b===-270 && z< -275.2-r)return false
  if(Math.abs(x-a)>=16+r||Math.abs(z-b)>=16+r)return false
  if(a===30 && b===90 && r<=1)return cafeWall(x,z,r)
  return !parks.has(a+','+b)
}

// A save made before props were solid may put an actor inside a post.
// Preserve every other saved pose, including its exact parking position.
export function freePosition(p,r,heading=0,occupied=()=>false){
  if(!hitsObstacle(p.x,p.z,r,heading))return p
  for(let distance=.125;distance<=8;distance+=.125){
    const steps=Math.max(16,Math.ceil(distance*16))
    for(let i=0;i<steps;i++){
      const angle=heading+i*2*Math.PI/steps
      const x=p.x+distance*Math.cos(angle), z=p.z+distance*Math.sin(angle)
      if(!wall(x,z,r,heading)&&!occupied(x,z))return {x,z}
    }
  }
  // A fully occupied neighbourhood is safer left intact than teleported.
  return p
}

export function world(scene){
  resetObstacles()
  bay(scene)
  const materials=streetMaterials(scene.userData.weather)
  pier(scene,materials.sidewalk)
  gulls(scene)
  seaLions(scene)
  scene.userData.reflectBay=shoreline(scene)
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
  scene.add(cornerVine(height))
  props(scene,height)
  cableMarkers(scene)
  overlook(scene)
}
