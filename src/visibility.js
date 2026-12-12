import {Box3,DynamicDrawUsage,Frustum,Matrix4,Vector3} from 'three'

// Project opaque building walls into four 90-degree strips around the eye.
// A column only counts if its entire angular width is inside one wall.
// Never test shadow casters or reflection probes against the eye's occluders.
export function wallOcclusion(){
 const width=512
 // Reuse face lists so motion doesn't allocate thousands of arrays per frame.
 const columns=Array.from({length:4*width},()=>({faces:[],count:0}))
 const faces=[]
 let count=0
 const walls=[]
 const eye=new Vector3()
 let wallCount=-1
 function project(offset,d,left,right,low,high){
  if(d<2 || left>=d || right<=-d)return
  // Inset the wall edges for floating-point error at grazing angles.
  left+=.04
  right-=.04
  const start=Math.max(0,Math.ceil((1+left/d)*width/2))
  const end=Math.min(width,Math.floor((1+right/d)*width/2))
  if(start>=end)return
  const face=faces[count++]??={}
  face.d=d
  face.low=low/d
  face.high=high/d
  face.end=offset+end
  for(let i=offset+start;i<face.end;i++){
   const column=columns[i]
   column.faces[column.count++]=face
  }
 }
 function update(position){
  // The walls are static. Panning in place only changes the frustum.
  if(walls.length===wallCount && eye.equals(position))return
  wallCount=walls.length
  eye.copy(position)
  count=0
  for(const column of columns)column.count=0
  for(const {min,max} of walls){
   const l=min.x-eye.x,r=max.x-eye.x,f=min.z-eye.z,b=max.z-eye.z
   const low=min.y-eye.y,high=max.y-eye.y
   if(f>0)project(0,f,l,r,low,high)
   else if(b<0)project(width,-b,l,r,low,high)
   if(l>0)project(2*width,l,f,b,low,high)
   else if(r<0)project(3*width,-r,f,b,low,high)
  }
 }
 function hidden({min,max}){
  const l=min.x-eye.x,r=max.x-eye.x,f=min.z-eye.z,b=max.z-eye.z
  const across=Math.abs(l+r)>Math.abs(f+b)
  const left=across?f:l,right=across?b:r
  const a=across?l:f,z=across?r:b
  const near=Math.max(a,-z),far=Math.max(z,-a)
  // Keep close objects and anything crossing the seam of two strips.
  if(near<=8 || left<=-near || right>=near)return false
  const offset=(across?2*width:0)+(a<0?width:0)
  const start=offset+Math.floor((1+left/(left<0?near:far))*width/2)
  const end=offset+Math.ceil((1+right/(right>0?near:far))*width/2)
  const low=min.y-eye.y,high=max.y-eye.y
  const lo=low/(low<0?near:far),hi=high/(high>0?near:far)
  // Jump across the full width of each covering wall. A single open
  // column, roofline or gap below a foundation keeps the entire batch.
  for(let i=start;i<end;){
   const column=columns[i]
   let next=i
   for(let j=0;j<column.count;j++){
    const face=column.faces[j]
    if(near>face.d && lo>face.low && hi<face.high){
     next=face.end
     break
    }
   }
   if(next===i)return false
   i=next
  }
  return end>start
 }
 return {walls,update,hidden}
}

// The renderer calls onBeforeRender before building the shadow map. Update
// the directional camera here so culling sees this frame's snapped light.
const views=new WeakMap()
export function staticView(scene){
 if(views.has(scene))return views.get(scene)
 const frustum=new Frustum(),projection=new Matrix4()
 const occlusion=wallOcclusion()
 const sun=scene.children.find(m=>m.isDirectionalLight && m.castShadow)
 const view={walls:occlusion.walls,shadow:null,
  intersectsBox:box=>frustum.intersectsBox(box) && !occlusion.hidden(box)}
 const previous=scene.onBeforeRender
 scene.onBeforeRender=function(renderer,scene,camera,...rest){
  previous.call(this,renderer,scene,camera,...rest)
  frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  occlusion.update(camera.position)
  if(sun){
   sun.shadow.updateMatrices(sun)
   view.shadow=sun.shadow.getFrustum()
  }
 }
 views.set(scene,view)
 return view
}

// The road has one material batch for the entire district. Keep that single
// draw, but update its triangle index only when a tile enters or leaves view.
// A tile's bounds include every corner of its triangles, including long rails.
export function tileIndices(geometry){
 const index=geometry.index,vertices=geometry.getAttribute('position')
 const point=new Vector3(), tiles=new Map()
 const tileSize=15
 for(let i=0;i<index.count;i+=3){
  point.fromBufferAttribute(vertices,index.getX(i))
  const key=Math.floor(point.x/tileSize)+','+Math.floor(point.z/tileSize)
  if(!tiles.has(key))tiles.set(key,{indices:[],box:new Box3(),offset:-1})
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
  let count=0,start=Infinity,end=0
  for(const tile of groups){
   if(!frustum.intersectsBox(tile.box)){
    tile.offset=-1
    continue
   }
   if(tile.offset!==count){
    index.array.set(tile.indices,count)
    tile.offset=count
    start=Math.min(start,count)
    end=count+tile.indices.length
   }
   count+=tile.indices.length
  }
  geometry.setDrawRange(0,count)
  if(end>start){
   // The next camera can update a geometry before Three uploads it. Keep
   // pending changes even if that camera draws a shorter prefix.
   const pending=index.updateRanges[0]
   if(pending){
    start=Math.min(start,pending.start)
    end=Math.max(end,pending.start+pending.count)
   }
   index.clearUpdateRanges()
   index.addUpdateRange(start,end-start)
   index.needsUpdate=true
  }
 }
}

export function cullStreets(scene,geometries){
 const update=[]
 for(const geometry of geometries){
  if(geometry.index.count>5000)update.push(tileIndices(geometry))
 }
 const view=staticView(scene)
 const previous=scene.onBeforeRender
 scene.onBeforeRender=function(renderer,scene,camera,...rest){
  previous.call(this,renderer,scene,camera,...rest)
  for(const cull of update)cull(view)
 }
}
