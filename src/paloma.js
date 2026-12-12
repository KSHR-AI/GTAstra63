import * as T from 'three'
import {cafeKit} from './cafe-kit.js'
import {height} from './street-surface.js'
import {houseX,houseY,houseZ,rampLength,atPaloma,palomaDoor,palomaGround} from './paloma-layout.js'
import {palomaHall} from './paloma-hall.js'
import {palomaProjection} from './paloma-projection.js'
import {palomaStage} from './paloma-stage.js'
import {palomaAudience} from './paloma-audience.js'
import {palomaSeats} from './paloma-seats.js'
import {palomaCandy} from './paloma-candy.js'
import {palomaDoors} from './paloma-doors.js'
import {palomaMaterials} from './paloma-surface.js'
import {lastFerry} from './last-ferry.js'

export const auditoriumLayer=17

function threshold(kit){
  const points=[],indices=[],n=24
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const s=(i/n-.5)*2.82,d=rampLength*j/n
    const x=1-(d+s)*Math.SQRT1_2,z=1+(s-d)*Math.SQRT1_2
    const y=palomaGround(x+houseX,z+houseZ,height(x+houseX,z+houseZ)+.15)-houseY
    const k=points.length/3
    points.push(x,y+.003,z)
    if(i&&j)indices.push(k-n-2,k,k-n-1,k-n-2,k-1,k)
  }
  const mesh=new T.BufferGeometry()
  mesh.setAttribute('position',new T.Float32BufferAttribute(points,3))
  mesh.setIndex(indices)
  kit.add('wall',0xcab696,mesh)
  kit.box('brass',0xb99655,1,.004,1,2.61,.008,.083,0,Math.PI/4)
}

// Carry the warm prints and blue-hour cuts onto the plaster and velvet.
// Use the timed palette to avoid reading a canvas back from the GPU.
function screenLight(color,t){
  const {smoothstep}=T.MathUtils
  const blue=smoothstep(t,19.8,20.3)-smoothstep(t,33,35)
  const warm=smoothstep(t,11.8,12.2)-smoothstep(t,19.8,20.3)
  const iris=smoothstep(Math.abs(t-34),0,1.43)
  color.setRGB(.38+.10*warm-.27*blue,.17+.083*warm+.041*blue,.09+.046*warm+.26*blue)
  color.multiplyScalar(.08+.92*iris)
}

function auditorium(materials){
  const kit=cafeKit(materials)
  // Cut off the front corner to follow the exterior bevel.
  const floor=new T.BufferGeometry()
  floor.setAttribute('position',new T.Float32BufferAttribute([
    0,0,2, 0,0,9.86, 9.86,0,9.86, 9.86,0,0, 2,0,0
  ],3))
  floor.setIndex([0,1,2,0,2,3,0,3,4])
  kit.add('tile',0xffffff,floor)
  palomaHall(kit)
  palomaStage(kit)
  palomaSeats(kit)
  palomaCandy(kit)
  const root=kit.finish()
  root.name='Paloma · auditorium'
  root.traverse(o=>{o.castShadow=o.receiveShadow=false})
  const projection=palomaProjection(root,materials.spill,materials.lightsDown)
  const audience=palomaAudience(root,materials.spill,materials.lightsDown)
  const film=lastFerry()
  const map=new T.CanvasTexture(film.canvas)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=false
  map.minFilter=T.LinearFilter
  const surface=new T.MeshBasicMaterial({map,fog:false})
  surface.color.setScalar(1.38)
  const screen=new T.Mesh(new T.PlaneGeometry(6.82,3.1),surface)
  screen.name='Last Ferry'
  screen.position.set(9.30,2.35,4.93)
  screen.rotation.y=-Math.PI/2
  root.add(screen)
  root.traverse(part=>part.layers.enable(auditoriumLayer))
  let frame=-1
  function show(time,t,reduced){
    projection(time,reduced)
    audience(time)
    const next=Math.floor(t*18)
    if(frame===next)return
    frame=next
    film.draw(next/18)
    map.needsUpdate=true
    screenLight(materials.spill,t)
  }
  return {root,show}
}

export function paloma(scene){
  const materials=palomaMaterials()
  const kit=cafeKit(materials)
  threshold(kit)
  const doors=palomaDoors(kit)
  const root=kit.finish()
  root.name='Paloma Cinema'
  root.position.set(houseX,houseY,houseZ)
  scene.add(root)
  let hall
  return (camera,time,p,cinema,reduced)=>{
    const {x,z}=camera.position
    const range=(x-houseX-1)**2+(z-houseZ-1)**2
    root.visible=range<64**2
    if(!root.visible)return
    materials.lightsDown.value=cinema.lightsDown
    const open=p?palomaDoor(p.x,p.z):0
    materials.entry.value=open
    doors(open)
    // Leave the projection, animated patrons and their geometry unloaded
    // during street drives. The interior is only visible through the doors.
    const visible=atPaloma(x,z)||range<9**2||open>0
    if(visible&&!hall){
      hall=auditorium(materials)
      root.add(hall.root)
    }
    if(hall){
      hall.root.visible=visible
      if(visible)hall.show(time,cinema.seconds,reduced)
    }
  }
}
