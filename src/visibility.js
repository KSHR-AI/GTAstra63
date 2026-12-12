import {Box3,DynamicDrawUsage,Frustum,Matrix4,Vector3} from 'three'

// The road has one material batch for the entire district. Keep that single
// draw, but update its triangle index only when a tile enters or leaves view.
// A tile's bounds include every corner of its triangles, including long rails.
export function tileIndices(geometry){
 const index=geometry.index,vertices=geometry.getAttribute('position')
 const point=new Vector3(), tiles=new Map()
 for(let i=0;i<index.count;i+=3){
  point.fromBufferAttribute(vertices,index.getX(i))
  const key=Math.floor(point.x/60)+Math.floor(point.z/60)*64
  if(!tiles.has(key))tiles.set(key,{indices:[],box:new Box3()})
  const tile=tiles.get(key)
  for(let j=0;j<3;j++){
   const id=index.getX(i+j)
   tile.indices.push(id)
   tile.box.expandByPoint(point.fromBufferAttribute(vertices,id))
  }
 }
 const groups=Array.from(tiles.values())
 for(const tile of groups){
  tile.indices=new index.array.constructor(tile.indices)
  tile.box.expandByScalar(.01)
 }
 index.setUsage(DynamicDrawUsage)
 return frustum=>{
  let changed=false
  for(const tile of groups){
   const visible=frustum.intersectsBox(tile.box)
   if(tile.visible!==visible){tile.visible=visible;changed=true}
  }
  if(!changed)return
  let count=0
  for(const tile of groups)if(tile.visible){
   index.array.set(tile.indices,count)
   count+=tile.indices.length
  }
  geometry.setDrawRange(0,count)
  if(count){
   index.clearUpdateRanges()
   index.addUpdateRange(0,count)
   index.needsUpdate=true
  }
 }
}

export function cullStreets(scene,geometries){
 const update=[]
 for(const geometry of geometries){
  if(geometry.index.count>5000)update.push(tileIndices(geometry))
 }
 const frustum=new Frustum(), projection=new Matrix4()
 const previous=scene.onBeforeRender
 scene.onBeforeRender=function(renderer,scene,camera,...rest){
  previous.call(this,renderer,scene,camera,...rest)
  frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  for(const cull of update)cull(frustum)
 }
}
