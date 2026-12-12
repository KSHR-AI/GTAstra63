import * as T from 'three'
import {height} from './street-surface.js'
import {staticView} from './visibility.js'
import {cafeX,cafeY,cafeZ,threshold,cafeGround,doorAngle} from './cafe-layout.js'
import {cafeKit} from './cafe-kit.js'
import {cafeFacade} from './cafe-facade.js'
import {cafeCounter} from './cafe-counter.js'
import {cafeEquipment} from './cafe-equipment.js'
import {cafeSeating} from './cafe-seating.js'
import {cafePrints} from './cafe-prints.js'
import {cafeBarista} from './cafe-barista.js'
import {night} from './daylight.js'
import {lightScatter} from './wharf-light.js'

const walnut=0x613423,brass=0xcf9344,trim=0x402625,cream=0xeddeb9

// Follow the exact street grade down both sides of the threshold.
function ramp({add,box}){
  const p=[],indices=[],colors=[],n=28
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const x=(i/n-.5)*3.16,z=j*threshold/n
    const ground=height(cafeX-z,cafeZ+x)+.15
    const y=cafeGround(cafeX-z,cafeZ+x,ground)-cafeY
    const a=p.length/3
    p.push(x,y+.003,z)
    const scalar=(i===3||i===25)?.61:1
    colors.push(scalar,scalar,scalar)
    if(i&&j)indices.push(a-n-2,a-1,a,a,a-n-1,a-n-2)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  add('wall',0xb9a48d,g)
  box('brass',brass,0,.004,.004,1.842,.008,.064)
}

function pendant({cyl,oval},bulbs,x,y,z,r){
  const metal=0x85562d
  cyl('brass',metal,x,3.68,z,.145,.101,.10)
  cyl('metal',trim,x,(3.69+y)*.5,z,.016,.016,3.69-y,8)
  cyl('brass',brass,x,y+.18,z,.038,.038,.12)
  cyl('brass',metal,x,y+.096,z,.063,r,.172,28)
  cyl('ceramic',0x18483e,x,y+.058,z,r*.55,r+.018,.10,28)
  cyl('brass',brass,x,y+.008,z,r+.021,r+.021,.022,28)
  cyl('glow',0xffdba7,x,y-.009,z,r,r*.95,.019,28)
  oval('glow',0xffdb9f,x,y-.016,z,r*1.2,.139,r*1.2)
  bulbs.push([x,y-.05,z,r*3.8,.63])
}

function room(kit){
  const {box}=kit
  const bulbs=[]
  box('tile',0xe4d3b6,0,-.048,-4.4,9.83,.096,8.8)
  box('wall',cream,0,3.789,-4.4,9.93,.078,8.8)
  box('wall',0x347164,0,1.54,-8.815,9.86,4.78,.23)
  for(const s of [-1,1]){
    box('wall',0xe8c597,4.9*s,1.47,-4.36,.16,4.56,8.72)
    box('wood',walnut,4.803*s,.615,-4.36,.036,1.23,8.72)
    for(let i=1;i<14;i++){
      box('wood',trim,s*4.764,.64,-i*.613,.059,1.21,.065)
    }
    for(const [y,m,h,w] of [[.077,trim,.154,.11],[1.14,trim,.094,.123],
      [1.2,brass,.022,.144],[1.236,walnut,.056,.186],[3.5,walnut,.113,.13],
      [3.564,brass,.014,.151],[3.65,trim,.161,.218],[3.713,cream,.077,.352]]){
      box(m===brass?'brass':'wood',m,4.82*s,y,-4.36,w*2,h,8.72)
    }
    for(const z of [-1.8,-3.42])pendant(kit,bulbs,3.61*s,2.49,z,.186)
    bulbs.push([s*1.02,2.088,.397,.81,1.14])
    for(const x of [1.53,3.72])bulbs.push([x*s,3.43,.153,.46,.67])
    for(const x of [1.27,3.36])bulbs.push([x*s,4.38,x>2?1.239:.784,.53,.54])
    // A run of recessed ceiling panels with pencil-thin gilt mouldings.
    for(let i=1;i<=2;i++)box('wall',cream,s*(i-.5)*2.58,3.696,-4.4,.136,.109,8.68)
  }
  for(const z of [-.3,-2.63,-4.76,-6.95,-8.46]){
    box('wall',cream,0,3.689,z,9.5,.128,.148)
    box('brass',brass,0,3.624,z,9.36,.012,.019)
  }
  for(const x of [-2.58,0,2.58])pendant(kit,bulbs,x,2.68,-5.22,.287)
  const glow=lightScatter(kit.root,bulbs.length,'Sunset Coffee • lamp halos')
  bulbs.forEach(([x,y,z,r,gain],i)=>{
    glow.positions.setXYZ(i,x,y,z)
    glow.lights.setXYZW(i,gain,.49*gain,.155*gain,r)
  })
  return glow.points
}

export function sunsetCoffee(scene){
  const kit=cafeKit()
  const door=cafeFacade(kit)
  ramp(kit)
  const glow=room(kit)
  const fittings=kit.child()
  fittings.root.name='Sunset Coffee • interior'
  cafeCounter(fittings)
  cafeEquipment(fittings)
  cafeSeating(fittings)
  cafePrints(fittings)
  const address=kit.finish()
  address.name='Sunset Coffee'
  address.position.set(cafeX,cafeY,cafeZ)
  address.rotation.y=-Math.PI/2
  scene.add(address)
  address.updateMatrixWorld()
  const staff=new T.Group()
  fittings.root.add(staff)
  const updateStaff=cafeBarista(staff)
  // The upper floor and back wall are opaque. A full-height box here
  // would occlude passers-by and moving cars seen through the shop glass.
  const view=staticView(scene)
  const bounds=(lo,hi)=>new T.Box3(new T.Vector3(...lo),new T.Vector3(...hi)).applyMatrix4(address.matrixWorld)
  view.walls.push(bounds([-4.9,3.75,-9.27],[4.9,11,0]),bounds([-4.82,-.72,-8.9],[4.82,3.75,-8.71]))
  // Everything inside is enclosed by the shell. From the sidewalk the
  // only sightline runs through the glass, transoms or doorway. Leave room
  // for a near plane crossing the threshold and for oblique window views.
  const openings=bounds([-4.84,-.08,-.25],[4.84,3.65,.25])
  const inside=bounds([-5,-.2,-9],[5,3.95,.28])
  const previous=scene.onBeforeRender
  scene.onBeforeRender=function(renderer,scene,camera,...rest){
    previous.call(this,renderer,scene,camera,...rest)
    const eye=camera.position
    const distanceSq=(eye.x-cafeX)**2+(eye.z-cafeZ)**2
    // Evaluate per render camera, including rear mirrors. Keep the shell,
    // pendant lights and door in both the shadow and reflection passes.
    fittings.root.visible=distanceSq<37**2 &&
      (inside.containsPoint(eye) || (eye.x<cafeX+.25 && view.intersectsBox(openings)))
    staff.visible=fittings.root.visible && distanceSq<23**2
    // Three already updated world matrices before this callback.
    if(staff.visible && updateStaff.pose())staff.updateMatrixWorld(true)
  }
  return (camera,t,walker)=>{
    const {x,z}=camera.position
    const distanceSq=(x-cafeX)**2+(z-cafeZ)**2
    glow.visible=night.value>.001 && distanceSq<92**2
    door.rotation.y=walker ? doorAngle(walker.x,walker.z):0
    const near=walker && walker.x>=17.1 && walker.x<19.3 && Math.abs(walker.z-cafeZ)<2.1
    updateStaff.advance(t,near)
    scene.userData.baristaTime=staff.userData.baristaTime
  }
}
