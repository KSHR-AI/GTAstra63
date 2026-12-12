import * as T from 'three'

// Integrate the curved rib, so a leaflet follows its changing pitch even at
// the drooping end. Narrow the strip near its attachment and split each
// section in two along the rib to catch light on one side of the fold.
export function frondMesh() {
  const sections=8
  const g=new T.PlaneGeometry(1,1,2,sections)
  g.name='Date palm frond'
  const p=g.attributes.position
  let y=0,z=0
  for(let i=0;i<=sections;i++) {
    const t=i/sections
    const pitch=1.03-2.49*(t-.5/sections)
    if(i){
      y+=Math.sin(pitch)*6.04/sections
      z+=Math.cos(pitch)*6.04/sections
    }
    const width=.22+.55*Math.sin(Math.PI*t**.78)**.65
    const angle=1.03-2.49*t
    for(let k=-1;k<=1;k++){
      const fold=Math.abs(k)*width*.56
      p.setXYZ((sections-i)*3+1+k,.14*t*t+k*width,
        y-fold*Math.cos(angle),z+fold*Math.sin(angle))
    }
  }
  g.computeVertexNormals()
  return g
}

// Broader at the root flare and at the boots of the old fronds. Keep the
// crown and foot centred so even leaning instances meet their planting beds.
export function palmMesh() {
  const profile=[[0,.47],[.027,.39],[.11,.335],[.38,.305],[.73,.302],
    [.89,.34],[.935,.43],[.97,.55],[1,.37]]
  const g=new T.CylinderGeometry(1,1,1,11,profile.length-1,true)
  g.name='Date palm trunk'
  const {position:p,uv}=g.attributes
  for(let i=0;i<p.count;i++){
    const [t,r]=profile[profile.length-1-Math.floor(i/12)]
    const angle=uv.getX(i)*Math.PI*2
    const radius=r*(1+.039*Math.sin(angle*5+t*51)+.029*Math.cos(angle*3-t*67))
    p.setXYZ(i,radius*Math.sin(angle)+.12*Math.sin(Math.PI*t),t-.5,radius*Math.cos(angle))
    uv.setY(i,t)
  }
  g.computeVertexNormals()
  return g
}

// The broadleaf sprays curl around the ends of branches. Their normals
// vary over the whole surface to blend the light through adjacent sprays.
export function sprayMesh() {
  const g=new T.PlaneGeometry(2,2,2,2)
  g.name='Broadleaf spray'
  const p=g.attributes.position
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i)
    p.setXYZ(i,x*(1+y*.13),y+.12*x*y,.42*(1-x*x-y*y)+.15*x*y)
  }
  g.computeVertexNormals()
  return g
}
