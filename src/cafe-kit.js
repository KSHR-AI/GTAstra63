import * as T from 'three'
import {cafeMaterials,finishes} from './cafe-material.js'

// A new batch only for a transparent surface, a moving part or a distinct
// visibility range. Bake the local transform and surface properties once.
const cube=new T.BoxGeometry()
const sphere=new T.SphereGeometry(.5,10,6)
const cylinders=new Map()
function cylinder(top,base,sides){
  const key=[top,base,sides].join('/')
  if(!cylinders.has(key))cylinders.set(key,new T.CylinderGeometry(top,base,1,sides))
  return cylinders.get(key)
}

function stream(){
  return {positions:[],normals:[],colors:[],surface:[],indices:[]}
}
function mesh(data,material){
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(data.positions,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(data.normals,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(data.colors,3))
  geometry.setAttribute('finish',new T.Uint8BufferAttribute(data.surface,4,true))
  geometry.setIndex(data.indices)
  geometry.computeBoundingSphere()
  const object=new T.Mesh(geometry,material)
  object.castShadow=object.receiveShadow=!material.transparent
  object.name=material.name
  return object
}

export function cafeKit(materials=cafeMaterials()){
  const root=new T.Group()
  const children=[],opaque=stream(),glass=stream()
  const tint=new T.Color(),point=new T.Vector3(),normal=new T.Vector3()
  const rotation=new T.Euler(),quaternion=new T.Quaternion(),up=new T.Vector3(0,1,0)
  const model=new T.Matrix4(),normals=new T.Matrix3(),scale=new T.Vector3()

  function append(finish,color,g){
    const data=finish==='glass'?glass:opaque
    const surface=finishes[finish]
    if(!surface)throw Error('Unknown café finish '+finish)
    const first=data.positions.length/3
    const {position,normal:source,color:vertex}=g.attributes
    normals.getNormalMatrix(model)
    tint.set(color)
    for(let i=0;i<position.count;i++){
      point.fromBufferAttribute(position,i).applyMatrix4(model)
      normal.fromBufferAttribute(source,i).applyNormalMatrix(normals)
      data.positions.push(point.x,point.y,point.z)
      data.normals.push(normal.x,normal.y,normal.z)
      if(vertex)data.colors.push(tint.r*vertex.getX(i),tint.g*vertex.getY(i),tint.b*vertex.getZ(i))
      else data.colors.push(tint.r,tint.g,tint.b)
      data.surface.push(...surface)
    }
    if(g.index){
      for(const index of g.index.array)data.indices.push(first+index)
    }else{
      for(let i=0;i<position.count;i++)data.indices.push(first+i)
    }
  }
  function add(finish,color,g){
    model.identity()
    if(!g.attributes.normal)g.computeVertexNormals()
    append(finish,color,g)
  }
  function shape(finish,color,g,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    quaternion.setFromEuler(rotation.set(rx,ry,rz))
    model.compose(point.set(x,y,z),quaternion,scale.set(w,h,d))
    append(finish,color,g)
  }
  const box=(finish,color,...args)=>shape(finish,color,cube,...args)
  const oval=(finish,color,...args)=>shape(finish,color,sphere,...args)
  function cyl(finish,color,x,y,z,rt,rb,h,segments=16,...angles){
    const r=Math.max(rt,rb)
    if(r>0)shape(finish,color,cylinder(rt/r,rb/r,segments),x,y,z,r,h,r,...angles)
  }
  function tube(finish,color,radius,points,sides=6){
    const a=new T.Vector3(),b=new T.Vector3()
    const unit=cylinder(1,1,sides)
    for(let i=1;i<points.length;i++){
      a.fromArray(points[i-1])
      b.fromArray(points[i])
      const length=a.distanceTo(b)
      if(length<.00001)continue
      point.lerpVectors(a,b,.5)
      quaternion.setFromUnitVectors(up,b.sub(a).normalize())
      model.compose(point,quaternion,scale.set(radius,length,radius))
      append(finish,color,unit)
    }
  }
  function child(){
    const kit=cafeKit(materials)
    children.push(kit)
    root.add(kit.root)
    return kit
  }
  function finish(){
    for(const kit of children)kit.finish()
    if(opaque.positions.length)root.add(mesh(opaque,materials.solid))
    if(glass.positions.length)root.add(mesh(glass,materials.glass))
    return root
  }
  return {root,add,box,cyl,oval,tube,child,finish}
}
