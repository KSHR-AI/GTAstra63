import {BufferGeometry,Color,Float32BufferAttribute,Mesh,MeshLambertMaterial,DoubleSide,Vector3} from 'three'

// A single bougainvillea rooted inside the raised garden at 825 Lombard.
// Train the trunk up the corner, then let the softer shoots arch over the
// top of the garden wall. The overhang clears pedestrians on both faces.
export function cornerVine(height){
  let seed=825
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const positions=[],colors=[]
  const leaf=new Color(),bark=new Color(0x574339)
  const root=new Vector3(-15.04,height(-15.04,45.67)+.14,45.67)
  const point=(x,y,z)=>new Vector3(x,y,z).add(root)
  function triangle(a,b,c,color,shade=1){
    positions.push(...a,...b,...c)
    for(const amount of [shade,1,1])colors.push(color.r*amount,color.g*amount,color.b*amount)
  }
  function shoot(start,end,r){
    const axis=end.clone().sub(start).normalize()
    const side=axis.clone().cross(new Vector3(0,0,1)).normalize().multiplyScalar(r)
    const up=side.clone().cross(axis)
    function at(center,t,k){
      return center.clone().addScaledVector(side,Math.sin(t)*k).addScaledVector(up,Math.cos(t)*k)
    }
    const sides=r>.045?6:3
    for(let i=0;i<sides;i++){
      const a=i*2*Math.PI/sides,b=(i+1)*2*Math.PI/sides
      const p=at(start,a,1),q=at(start,b,1),s=at(end,a,.77),t=at(end,b,.77)
      triangle(p,q,s,bark,.63)
      triangle(q,t,s,bark)
    }
  }
  function spray(origin,angle,bloom,tone){
    const count=bloom?3:5
    for(let i=0;i<count;i++){
      const theta=angle+2.4*i
      const length=(.115+.102*random())*(bloom?.89:1)
      const reach=Math.sin(theta)*length,depth=Math.cos(theta)*length
      const elbow=origin.clone().add(new Vector3(.59*reach,length*.47,.59*depth))
      const tip=origin.clone().add(new Vector3(reach,length*(bloom?.9:.04+random()*.35),depth))
      const left=elbow.clone().add(new Vector3(depth*.31,-.01,-reach*.31))
      const right=elbow.clone().add(new Vector3(-depth*.31,.01,reach*.31))
      leaf.set(bloom ? i===0?0xfb6683:0xd51559 : i%2?0x506428:0x3a5825)
        .multiplyScalar((.45+random()*.95)*tone)
      triangle(origin,left,tip,leaf,.28)
      triangle(origin,tip,right,leaf,.42)
    }
  }
  const trunk=[point(-.22,-.34,-.08),point(-.16,.71,.03),point(-.32,1.31,.09),point(.05,2.05,.03),point(.31,2.56,.01)]
  for(let i=1;i<trunk.length;i++)shoot(trunk[i-1],trunk[i],.112-i*.014)
  for(let i=0;i<22;i++){
    const along=i%3!==0, spread=random()
    const u=along?-2.77+3.98*spread:.98+random()*.27
    const v=along?.23+random()*.59:-2.25+2.66*spread
    const crown=point(u,3.12+random()*1.65,v)
    const joint=point(.28+.24*u,2.58+.38*random(),v*.6)
    shoot(trunk[4],joint,.041)
    shoot(joint,crown,.027)
    const color=random()
    for(let j=0;j<3;j++){
      const angle=i*4.23+j*2.1
      const out=Math.sin(angle)*(.25+random()*.38),side=Math.cos(angle)*.48
      const drop=.28+random()*.57
      let p=crown
      for(let k=1;k<=8;k++){
        const t=k/8
        const q=crown.clone().add(new Vector3(t*out,.41*Math.sin(t*Math.PI)-drop*t*t,t*side))
        shoot(p,q,.013)
        spray(q,angle+1.4*k,false,.58+.42*Math.sin(t*Math.PI))
        if(color+random()*.47>.47&&k>=2)spray(q,angle+k*.63,true,1+.38*random())
        p=q
      }
    }
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  const vine=new Mesh(geo,new MeshLambertMaterial({vertexColors:true,side:DoubleSide}))
  vine.name='Lombard bougainvillea'
  vine.receiveShadow=vine.castShadow=true
  return vine
}
