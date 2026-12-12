import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { cableStops } from './cable-line.js'
import { record } from './obstacles.js'
import { height, pavementRise } from './street-surface.js'
import { enamelMaterial } from './street-lamps.js'

const x = -8.65, yaw = -.6, radius = .147
const plateY = 2.27, discY = 2.777, discRadius = .278, width = 1.036, heightOfPlate = .41
const iron = 0x1b3534, brass = 0xbe9450, enamel = 0x722221

// The post extends below the pavement to cover the slope at the foot.
function standard() {
  const parts = []
  function part(g, y, color) {
    g.translate(0,y,0)
    const rgb = new T.Color(color)
    const colors = new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3),3)
    for(let i=0;i<colors.count;i++)colors.setXYZ(i,rgb.r,rgb.g,rgb.b)
    g.setAttribute('color',colors)
    parts.push(g)
  }
  function collar(y,top,bottom,h,color=iron){
    part(new T.CylinderGeometry(top,bottom,h,12),y,color)
  }
  collar(.03,radius,radius,.16)
  collar(.145,.093,.14,.07)
  collar(.35,.071,.092,.36)
  collar(.554,.052,.09,.07)
  collar(1.36,.044,.05,1.64)
  for(const y of [.18,.53,1.92,2.015])collar(y,.076,.076,.028,brass)
  collar(1.97,.059,.059,.066,enamel)
  part(new T.BoxGeometry(width+.028,heightOfPlate+.028,.088),plateY,iron)
  part(new T.BoxGeometry(width+.012,heightOfPlate+.012,.096),plateY,brass)
  part(new T.CylinderGeometry(discRadius+.016,discRadius+.016,.085,36).rotateX(Math.PI/2),discY,iron)
  part(new T.CylinderGeometry(discRadius+.009,discRadius+.009,.096,36).rotateX(Math.PI/2),discY,brass)
  return mergeGeometries(parts)
}

// The roundel is shared. Each stop has a separate name plate in the same atlas.
function panels(){
  const canvas=document.createElement('canvas')
  const w=canvas.width=512, h=canvas.height=512+cableStops.length*208
  const c=canvas.getContext('2d',{willReadFrequently:true})
  const cream='#ffedc7', gold='#d5ac61', red='#981f22', ink='#102f30'
  function circle(u,v,r,color){
    c.fillStyle=color
    c.beginPath()
    c.arc(u,v,r,0,2*Math.PI)
    c.fill()
  }
  c.textAlign='center'
  c.fillStyle=red
  c.fillRect(0,0,w,512)
  circle(256,256,244,cream)
  circle(256,256,225,red)
  circle(256,256,211,gold)
  circle(256,256,205,red)
  c.font='bold 339px Georgia, serif'
  c.fillStyle='#621719'
  c.fillText('H',260,376)
  c.fillStyle=cream
  c.fillText('H',256,368)
  for(const side of [-1,1]){
    circle(256+side*163,256,11,gold)
    circle(256,256+side*158,10,gold)
    for(const d of [-1,1])circle(256+41*d,256+side*158,5,gold)
  }
  cableStops.forEach(({name},i)=>{
    c.setTransform(1,0,0,1,0,512+i*208)
    c.fillStyle=ink
    c.fillRect(0,0,w,208)
    c.fillStyle=cream
    c.fillRect(8,8,496,192)
    c.fillStyle=red
    c.fillRect(15,15,482,55)
    c.fillStyle=cream
    c.font='bold 39px Arial, sans-serif'
    c.fillText('CABLE CAR',256,57,336)
    c.fillStyle=ink
    c.font='bold 83px Arial, sans-serif'
    c.fillText(name,256,158,443)
    for(const u of [30,482]){
      circle(u,42,7,gold)
      circle(u,181,6,'#746543')
    }
  })
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

export function cableMarkers(scene){
  const map=panels()
  const posts=new T.InstancedMesh(standard(),new T.MeshLambertMaterial({vertexColors:true}),cableStops.length)
  posts.castShadow=posts.receiveShadow=true
  posts.name='Hyde stop posts'
  const matrix=new T.Matrix4(), faces=[]
  cableStops.forEach(({z},i)=>{
    const y=height(x,z)+pavementRise(x,z,-30,Math.floor(z/60)*60+30)
    record(x,z,radius)
    matrix.makeRotationY(yaw).setPosition(x,y,z)
    posts.setMatrixAt(i,matrix)
    // Give each direction its own outward-facing UVs so names read correctly
    // from both approaches. Cant the blades toward the street.
    for(const angle of [yaw,yaw+Math.PI]){
      const add=(geometry,dy,start,size)=>{
        const uv=geometry.attributes.uv
        for(let j=0;j<uv.count;j++){
          uv.setXY(j,(2+508*uv.getX(j))/512,1-(start+2+(size-4)*(1-uv.getY(j)))/map.image.height)
        }
        geometry.translate(0,dy,.049).rotateY(angle).translate(x,y,z)
        faces.push(geometry)
      }
      add(new T.CircleGeometry(discRadius,36),discY,0,512)
      add(new T.PlaneGeometry(width,heightOfPlate),plateY,512+i*208,208)
    }
  })
  // Keep the enamel in front of its brass backing at long sightlines, where
  // the depth buffer can no longer resolve the millimetre of separation.
  const panelsGeometry=mergeGeometries(faces)
  const signs=new T.Mesh(panelsGeometry,enamelMaterial(panelsGeometry,map))
  Object.assign(signs.material,{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
  signs.name='Hyde cable car signs'
  scene.add(posts,signs)
}
