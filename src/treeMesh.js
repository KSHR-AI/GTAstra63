import * as T from 'three'

// Integrate the rib along the arc. A new shoot grows almost vertically,
// with only its fine tip bending outwards. Older leaves have a broad arch
// and drooping ends. A twist exposes both sides of the folded leaflets.
export function frondMesh(shoot=false) {
  const sections=8
  const length=shoot?5.04:6.32
  const pitch=t=>shoot?1.44-1.86*t**1.8:1.25-2.99*t-.1*Math.sin(4.7*t)
  const g=new T.PlaneGeometry(1,1,2,sections)
  g.name=shoot?'Palm spear':'Date palm frond'
  const p=g.attributes.position
  let y=0,z=0
  for(let i=0;i<=sections;i++){
    const t=i/sections
    if(i){
      const angle=pitch((i-.5)/sections)
      y+=Math.sin(angle)*length/sections
      z+=Math.cos(angle)*length/sections
    }
    // Long outer pinnae turn edge-on as the end unfurls. Keep enough
    // width for the last two fine points to separate against the sky.
    const width=(shoot ? .378 : .66)*Math.sin(Math.PI*t**.9)**.46+.062-.031*t
    const twist=shoot ? .56*Math.cos(5.5*t) : .37*Math.sin(6.15*t-.73)
    const bend=pitch(t)
    for(let k=-1;k<=1;k++){
      // Fresh shoots still close upwards around the rib. Mature fronds
      // flare, then fold downwards as the tips turn towards the ground.
      const curl=shoot ? -.58+.64*t : .23+.54*t
      const fold=(Math.abs(k)*curl+k*twist)*width
      const sway=t*(.18*Math.sin(4.1*t)-.17*t)*(shoot?-.68:1)
      p.setXYZ((sections-i)*3+1+k,sway+k*width*(1+.14*k*Math.sin(t*8)),
        y-fold*Math.cos(bend),z+fold*Math.sin(bend))
    }
  }
  g.computeVertexNormals()
  return g
}

// Palm scars become larger towards the crown where the pruning stubs
// are freshest. A little spiral breaks the straight cylinder silhouette.
export function palmMesh() {
  const profile=[[0,.48],[.027,.422],[.11,.336],[.38,.313],[.71,.332],
    [.8,.356],[.846,.39],[.876,.49],[.901,.411],[.918,.535],
    [.937,.474],[.957,.581],[.978,.548],[1,.352]]
  const sides=9
  const g=new T.CylinderGeometry(1,1,1,sides,profile.length-1,true)
  g.name='Date palm trunk'
  const {position:p,uv}=g.attributes
  for(let i=0;i<p.count;i++){
    const [t,r]=profile[profile.length-1-Math.floor(i/(sides+1))]
    const angle=uv.getX(i)*Math.PI*2+.26*Math.sin(t*4)
    // The stubs of old leaf bases break the outline under the crown.
    // Stagger the rings without twisting the texture seam apart.
    const stubs=t>.84&&t<1?Math.sin(4*angle+t*137):0
    const radius=r*(1+.032*Math.sin(angle*5+t*51)+.026*Math.cos(angle*3-t*67)+.15*stubs)
    p.setXYZ(i,radius*Math.sin(angle)+.18*Math.sin(Math.PI*t),t-.5+.008*stubs,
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
