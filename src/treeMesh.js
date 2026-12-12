import * as T from 'three'

// Integrate the rib along the arc. A new shoot grows almost vertically,
// with only its fine tip bending outwards. Older leaves have a broad arch
// and drooping ends. A twist exposes both sides of the folded leaflets.
export function frondMesh(shoot=false) {
  const sections=shoot?6:8
  const length=shoot?5.04:6.32
  const pitch=t=>shoot?1.42-1.55*t**1.45:1.21-2.94*t-.105*Math.sin(4.7*t)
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
    const width=(shoot ? .39 : .61)*Math.sin(Math.PI*t**.75)**.55+.064-.025*t
    const twist=.39*Math.sin(t*5.8-.73)
    const bend=pitch(t)
    for(let k=-1;k<=1;k++){
      const fold=(Math.abs(k)*(.19+.55*t)+k*twist)*width
      const sway=t*(.19*Math.sin(4.1*t)-.19*t)
      p.setXYZ((sections-i)*3+1+k,sway+k*width*(1+.17*k*Math.sin(t*8)),
        y-fold*Math.cos(bend),z+fold*Math.sin(bend))
    }
  }
  g.computeVertexNormals()
  return g
}

// Palm scars become larger towards the crown where the pruning stubs
// are freshest. A little spiral breaks the straight cylinder silhouette.
export function palmMesh() {
  const profile=[[0,.46],[.027,.395],[.11,.334],[.38,.302],[.71,.312],
    [.83,.323],[.89,.355],[.933,.49],[.956,.461],[.977,.542],[1,.352]]
  const sides=9
  const g=new T.CylinderGeometry(1,1,1,sides,profile.length-1,true)
  g.name='Date palm trunk'
  const {position:p,uv}=g.attributes
  for(let i=0;i<p.count;i++){
    const [t,r]=profile[profile.length-1-Math.floor(i/(sides+1))]
    const angle=uv.getX(i)*Math.PI*2+.4*Math.sin(t*4)
    // The stubs of old leaf bases break the outline under the crown.
    // Stagger the rings without twisting the texture seam apart.
    const stubs=t>.88&&t<1?Math.sin(4*angle+t*112):0
    const radius=r*(1+.051*Math.sin(angle*5+t*51)+.035*Math.cos(angle*3-t*67)+.12*stubs)
    p.setXYZ(i,radius*Math.sin(angle)+.18*Math.sin(Math.PI*t),t-.5+.008*stubs,
      radius*Math.cos(angle)-.104*Math.sin(2*Math.PI*t))
    uv.setY(i,t)
  }
  g.computeVertexNormals()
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
