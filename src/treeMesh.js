import * as T from 'three'

// Integrate the rib along the arc. A new shoot grows almost vertically,
// with only its fine tip bending outwards. Older leaves have a broad arch
// and drooping ends. A twist exposes both sides of the folded leaflets.
export function frondMesh(shoot=false) {
  const sections=shoot?6:7
  const length=shoot?5.15:6.42
  const pitch=t=>shoot?1.42-1.97*t**2.1:1.05-2.79*t**1.15
  const g=new T.BufferGeometry()
  g.name=shoot?'Palm spear':'Date palm frond'
  const vertices=[],uv=[],indices=[],rib=[]
  let y=0,z=0
  function blade(i,side,lift,extent) {
    const {x,y,z,width,angle}=rib[i]
    const h=lift*width
    vertices.push(x+side*width*extent,y+h*Math.cos(angle),z-h*Math.sin(angle))
    uv.push((1+side)/2,i/sections)
  }
  for(let i=0;i<=sections;i++){
    const t=i/sections
    if(i){
      const angle=pitch((i-.5)/sections)
      y+=Math.sin(angle)*length/sections
      z+=Math.cos(angle)*length/sections
    }
    const x=t*(.23*Math.sin(4.1*t)-.18*t)*(shoot?-.74:1)
    const width=(shoot ? .46 : .705)*Math.sin(Math.PI*t**.91)**.52+.065-.038*t
    const twist=shoot ? .45*Math.cos(5.5*t) : .38*Math.sin(6.15*t-.73)
    const curl=shoot ? -.45+.87*t : .33+.72*t
    rib.push({x,y,z,width,angle:pitch(t),twist,curl})
  }
  for(let i=sections;i>=0;i--){
    const t=i/sections,{twist,curl}=rib[i]
    for(let k=-1;k<=1;k++) {
      blade(i,k,-Math.abs(k)*curl-k*twist,1+.15*k*Math.sin(t*8))
      if(i<sections&&k<1){
        const j=(sections-i)*3+1+k
        indices.push(j,j-3,j+1,j+1,j-3,j-2)
      }
    }
  }
  // A second rank of pinnae grows up and out of the arch. Split the
  // normals at the rib so the sun can catch this rank independently.
  // Taper both ends into the rib, where the split is hidden by the stalk.
  function fan(first,side,count){
    const start=vertices.length/3
    for(let k=0;k<=count;k++){
      const j=vertices.length/3
      // Sample just outside the painted midrib to avoid a second vein.
      blade(first+k,.04*side,0,0)
      if(k&&k<count)blade(first+k,side,.95-.17*k,.64)
      if(k===1)indices.push(start,j,j+1)
      else if(k===count)indices.push(j-2,j,j-1)
      else if(k>1)indices.push(j-2,j,j-1,j-1,j,j+1)
    }
  }
  fan(1,shoot?-1:1,3)
  if(!shoot)fan(3,-1,2)
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// Palm scars become larger towards the crown where the pruning stubs
// are freshest. A little spiral breaks the straight cylinder silhouette.
export function palmMesh() {
  const profile=[[0,.48],[.027,.422],[.11,.352],[.21,.366],[.38,.328],
    [.52,.355],[.71,.341],[.79,.389],[.822,.37],[.846,.44],[.876,.51],
    [.901,.407],[.918,.572],[.937,.462],[.957,.61],[.978,.548],[1,.352]]
  const sides=9
  const g=new T.CylinderGeometry(1,1,1,sides,profile.length-1,true)
  g.name='Date palm trunk'
  const {position:p,uv}=g.attributes
  for(let i=0;i<p.count;i++){
    const [t,r]=profile[profile.length-1-Math.floor(i/(sides+1))]
    const angle=uv.getX(i)*Math.PI*2+.26*Math.sin(t*4)
    // The stubs of old leaf bases break the outline under the crown.
    // Stagger the rings without twisting the texture seam apart.
    const wear=.054*Math.sin(angle*5+t*51)+.035*Math.cos(angle*3-t*67)
    const stubs=t>.79&&t<1?Math.sin(4*angle+t*137):0
    const radius=r*(1+wear+.19*stubs)
    p.setXYZ(i,radius*Math.sin(angle)+.18*Math.sin(Math.PI*t),t-.5+.009*stubs,
      radius*Math.cos(angle)-.104*Math.sin(2*Math.PI*t))
    uv.setY(i,t)
  }
  g.computeVertexNormals()
  // The UV seam splits a single column of the trunk into two vertices.
  // Give them a common normal, including the irregular pruning cuts.
  const n=g.attributes.normal,left=new T.Vector3(),right=new T.Vector3()
  for(let i=0;i<p.count;i+=sides+1){
    left.fromBufferAttribute(n,i).add(right.fromBufferAttribute(n,i+sides)).normalize()
    n.setXYZ(i,left.x,left.y,left.z)
    n.setXYZ(i+sides,left.x,left.y,left.z)
  }
  return g
}

// The broadleaf sprays curl around the ends of branches. Offset the top
// fork and let the trailing lower tips hang beyond the crown.
export function sprayMesh() {
  const g=new T.PlaneGeometry(2,2,2,2)
  g.name='Broadleaf spray'
  const p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i)
    p.setXYZ(i,x*(1+y*.1)+.17*y,y*(1-.14*x)-.14*x*x,
      .57*(1-x*x-y*y)+.32*x*y-.14*x)
  }
  g.computeVertexNormals()
  return g
}
