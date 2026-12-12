import {Box3,BoxGeometry,BufferGeometry,CylinderGeometry,Float32BufferAttribute,
  IcosahedronGeometry,Mesh,MeshBasicMaterial,Vector3} from 'three'

// The visible Juniper mesh drops off-camera chunks. Build a separate,
// static depth stream so a building behind the eye can still shade Hyde.
// Keep the light bake independent of the camera's wall-occlusion list.
export function juniperShadows(view){
  const positions=[]
  const cube=new BoxGeometry()
  // PCF draws the backs of these faces. The horizontal roof tops
  // always face the sun, so their slots can cover the low planting.
  cube.setIndex(Array.from(cube.index.array).filter(i=>cube.attributes.normal.getY(i)!==1))
  const trunk=new CylinderGeometry(.12,.26,3.6,4)
  const crown=new IcosahedronGeometry(1,0)
  function add(geometry,x,y,z,w,h,d){
    const {index,attributes:{position}}=geometry
    const count=index?.count??position.count
    for(let i=0;i<count;i++){
      const k=index?index.getX(i):i
      positions.push(x+w*position.getX(k),y+h*position.getY(k),z+d*position.getZ(k))
    }
  }
  function wall(x,z,y,w,d,h){
    view.lightWalls.push(new Box3(
      new Vector3(x-w/2,y-3,z-d/2),new Vector3(x+w/2,y+h,z+d/2)))
  }
  function building(x,z,y,w,d,h){
    wall(x,z,y,w,d,h)
    add(cube,x,y+(h-3)/2,z,w,h+3,d)
  }
  function foliage(x,y,z,width,rise,depth){
    add(crown,x,y,z,width,rise,depth)
  }
  function tree(x,z,y,scale,narrow,spread,lean){
    add(trunk,x,y+1.8*scale,z,scale,scale,scale)
    const width=(spread+(narrow?.94:1.45))*scale
    const rise=(narrow?1.95:1.38)*scale
    const depth=(spread+1.18)*scale
    foliage(x,y+3.18*scale,z,width,rise,depth)
    foliage(x+lean*scale,y+(narrow?4.96:4.29)*scale,z,width*.84,rise*.87,depth*.82)
  }
  function finish(scene){
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
    geometry.computeBoundingBox()
    const mesh=new Mesh(geometry,new MeshBasicMaterial())
    mesh.name='Juniper shadow casters'
    mesh.castShadow=true
    mesh.intersectsFrustum=frustum=>frustum===view.shadow && frustum.intersectsBox(geometry.boundingBox)
    scene.add(mesh)
  }
  return {building,tree,foliage,wall,finish}
}
