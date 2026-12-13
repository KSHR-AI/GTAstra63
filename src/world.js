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
import {southBlock,southEnd,southWidth} from './south-ridge.js'
import {southScenery} from './south-scenery.js'
import {height,pathCenter,windingCenter,driveHalfWidth,isDrive,pavementRise,driveRise,promenadeRise,terraces} from './street-surface.js'
import {streetGeometry} from './street-mesh.js'
import {cullStreets} from './visibility.js'
import {streetMaterials} from './street-materials.js'
import {hitsObstacle,resetObstacles} from './obstacles.js'
import {cafeGround,cafeWall} from './cafe-layout.js'
import {hydeFrontages,hydePlots,hydeBarriers,hydeGround,isHydeFrontageBlock} from './hyde-frontages.js'
import {palomaGround,palomaWall} from './paloma-layout.js'
export {height,pathCenter,windingCenter}

export const clamp=T.MathUtils.clamp
export const parks=new Set(['-30,-30','30,-30','-30,-90','30,-90','150,90','-150,150'])
export const block=v=>Math.floor(v/60)*60+30

export function ground(x,z){
  if(serviceBay&&Math.abs(x+30)<=4.5&&z>=33.8&&z<46)return height(x,46)+.15
  if(z<=-286)return promenadeRise(x,z)
  if(z>308 && z<480 && Math.abs(x)>=128 && Math.abs(x)<=southWidth && Math.abs(z-60*Math.round(z/60))>8)return height(x,z)+.15*Math.min(1,(Math.abs(z-60*Math.round(z/60))-8)/2)
  if(z>=488 && Math.abs(x)<=southWidth)return height(x,z)+.15*Math.min(1,(z-488)/2)
  const a=block(x),b=block(z)
  const span=Math.max(Math.abs(x-a),Math.abs(z-b))
  const entry=isHydeFrontageBlock(a,b) ? hydeGround(x,z,b) : undefined
  if(entry!==undefined)return entry
  let h=height(x,z)
  if(span<=22){
    if(isDrive(a,b) && Math.abs(x-windingCenter(z))<=driveHalfWidth)return h+driveRise(z,b)
    h+=pavementRise(x,z,a,b)
    if(a===30 && b===90)return z<84.7?palomaGround(x,z,h):cafeGround(x,z,h)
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

function plane(hit,nx,nz){
  if(hit){hit.kind='wall';hit.nx=nx;hit.nz=nz}
  return true
}

function blockFace(hit,left,right,front,back){
  const depth=Math.min(left,right,front,back)
  if(hit?.depth !== undefined)hit.depth=depth
  return plane(hit,depth===left?-1:depth===right?1:0,
    depth===left||depth===right?0:depth===front?-1:1)
}

// Like the static obstacle grid, this flag belongs to the loaded district.
let serviceBay=false
export function resetDistrict(openBay=false){
  resetObstacles()
  serviceBay=openBay
}

export function wall(x,z,r=0,heading=0,base=-Infinity,hit){
  // Use the projected car width when running along a wall. A circular
  // footprint stops a parallel car more than a metre from the stone.
  const rx=r>1 ? .98+(r-.98)*Math.abs(Math.sin(heading)) : r
  const rz=r>1 ? .98+(r-.98)*Math.abs(Math.cos(heading)) : r
  if(Math.abs(x)>294-rx)return plane(hit,-Math.sign(x),0)
  if(z>294-rz && Math.abs(x)+rx>southWidth){
    if(z>=294)return plane(hit,-Math.sign(x),0)
    return plane(hit,0,-1)
  }
  if(z>southEnd-rz)return plane(hit,0,-1)
  // Zero-radius probes sample structural walls only. Cars stop at the
  // promenade before the benches and other fixtures on the boardwalk.
  if(z< -286 && r>1)return plane(hit,0,1)
  if(r>0 && hitsObstacle(x,z,r,heading,base,hit))return true
  if(z< -286){
    // The shore curb begins at -299.42. Walkers can reach its lamps
    // and pass between fixtures up to the timber rails on the pier.
    return z< -369+r || (z< -299.42+r && Math.abs(x)>7.3-r)
  }
  if(z>300){
    const bounds=southBlock(x,z)
    if(!bounds)return false
    const {left,right,front,back}=bounds
    if(x<=left-rx || x>=right+rx || z<=front-rz || z>=back+rz)return false
    return blockFace(hit,x-left+rx,right+rx-x,z-front+rz,back+rz-z)
  }
  const a=block(x),b=block(z)
  if(Math.abs(a)===30 && (b===-30 || b===-90)){
    for(const w of terraces){
      if(x>w.left-rx && x<w.right+rx && z>w.front-rz && z<w.back+rz)
        return blockFace(hit,x-w.left+rx,w.right+rx-x,z-w.front+rz,w.back+rz-z)
    }
    return false
  }
  if(isHydeFrontageBlock(a,b)){
    if(hydeBarriers(a,b,(left,right,front,back)=>x>left-rx&&x<right+rx&&z>front-rz&&z<back+rz&&
      blockFace(hit,x-left+rx,right+rx-x,z-front+rz,back+rz-z)))return true
    // The original shops occupy the end parcels at two diagonal corners.
    const shopZ=a<0 && b===-150 ? -139.6 : a>0 && b===-210 ? -220.4 : null
    if(shopZ!==null && Math.abs(x)>14-rx && Math.abs(x)<25+rx && Math.abs(z-shopZ)<5.6+rz)
      return blockFace(hit,x-(a<0?-25:14)+rx,(a<0?-14:25)+rx-x,
        z-shopZ+5.6+rz,shopZ+5.6+rz-z)
    // Keep the existing solid core behind the authored Hyde parcels.
    const inner=a<0 ? -46 : 24, outer=a<0 ? -24 : 46
    if(x>inner-rx && x<outer+rx && Math.abs(z-b)<16+rz)
      return blockFace(hit,x-inner+rx,outer+rx-x,z-b+16+rz,b+16+rz-z)
    return false
  }
  // The seaward row faces onto the promenade, with an open pedestrian arcade behind it.
  if(b===-270 && z< -275.2-rz)return false
  if(Math.abs(x-a)>=16+rx||Math.abs(z-b)>=16+rz)return false
  if(serviceBay && a===-30 && b===30){
    // The side returns extend right to the street face. Use the projected
    // chassis at both jambs and keep a solid rear wall behind the benches.
    if(z<34+rz)return blockFace(hit,x+46+rx,-14+rx-x,z-14+rz,34+rz-z)
    if(x<-34.35+rx)return blockFace(hit,x+46+rx,-34.35+rx-x,z-14+rz,46+rz-z)
    if(x>-25.65-rx)return blockFace(hit,x+25.65+rx,-14+rx-x,z-14+rz,46+rz-z)
    return false
  }
  if(a===30 && b===90 && r<=1)return z<84.7?palomaWall(x,z,r):cafeWall(x,z,r)
  if(parks.has(a+','+b))return false
  return blockFace(hit,x-a+16+rx,a+16+rx-x,z-(b===-270?-275.2:b-16)+rz,b+16+rz-z)
}

// An old save can now be inside a wall, prop or another actor. Check the
// starting point with the same rules as every candidate in the search.
export function freePosition(p,r,heading=0,occupied=()=>false){
  const clear=(x,z)=>!wall(x,z,r,heading)&&!occupied(x,z)
  if(clear(p.x,p.z))return p
  // A gap between two props can fit the centre without leaving a way out.
  const dx=Math.sin(heading)*.5,dz=-Math.cos(heading)*.5
  for(let distance=.125;distance<=24;distance+=.125){
    const steps=Math.max(16,4*Math.ceil(distance*8))
    for(let i=0;i<steps;i++){
      const angle=heading+i*2*Math.PI/steps
      const x=p.x+distance*Math.cos(angle), z=p.z+distance*Math.sin(angle)
      if(clear(x,z)&&(clear(x+dx,z+dz)||clear(x-dx,z-dz)||
         r<=1&&(clear(x+dz,z-dx)||clear(x-dz,z+dx))))return {x,z}
    }
  }
  // A fully occupied neighbourhood is safer left intact than teleported.
  return p
}

export function world(scene,openBay=false){
  resetDistrict(openBay)
  bay(scene)
  const materials=streetMaterials(scene.userData.weather)
  pier(scene,materials.sidewalk)
  gulls(scene)
  seaLions(scene)
  scene.userData.reflectBay=shoreline(scene)
  const streets=streetGeometry(parks)
  southScenery(scene,materials)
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
      const frontage=isHydeFrontageBlock(i,j) && Math.abs(x)===30-10.4
      const authored=frontage ? hydePlots(i,j)[z===j?1:z<j?0:2] : undefined
      plots.push({vacant:openBay&&x===-30&&z===40.4,x,z,authored,y:height(x,z)+.15,angle,downtown:i>=90&&j>=-30,shop:j===90||i===-90||i>=150||j===-270})
    }
  }
  buildings(scene,plots,height)
  hydeFrontages(scene)
  scene.add(cornerVine(height))
  props(scene,height)
  cableMarkers(scene)
  overlook(scene)
}
