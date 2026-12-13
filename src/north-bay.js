import * as T from 'three'

// Low, west-facing point east of the bridge anchorage. The island runs
// obliquely between the far sailboats and the first headland. Append it to
// the existing terrain and building batches, with a separate random stream.
export function alcatraz(vertex,indices,first,box,light){
  let seed=493
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const {smoothstep}=T.MathUtils
  const stone=new T.Color(0x756452),pale=new T.Color(0xf3e8d7)
  const pine=new T.Color(0x203c37),brush=new T.Color(0x808247),color=new T.Color()
  const shore=[]
  // Each section runs from below the north waterline over the saddle
  // to the wave-cut face. Break up the exposed rock with dark clefts.
  for(let i=0;i<=64;i++){
    const x=41+i*1.5
    const end=Math.sqrt(smoothstep(x,41,77)*(1-smoothstep(x,101,137)))
    const z=-542+.105*(x-85)+.66*Math.sin(x*.18)
    const w=1+end*(8.6+random())
    const h=10.25*end
    const ledge=.63+.13*random(),cut=.5+.26*Math.sin(x*.33)+.24*random()
    shore.push([x,z,w,h,cut])
    const section=[
      [-1,-3,stone],[-.77,h*.67,stone],[-.47,h*.93,brush],
      [-.34,h,stone],[.34,h,stone],
      [.5,h*(.8+.2*random()),color.copy(brush).lerp(pine,random())],
      [ledge,h*(.43+.32*cut),cut>.42?pale:stone],
      [.86,h*.2,cut>.62?pale:stone],[1,-3,stone]
    ]
    for(const [j,[u,y,tint]] of section.entries()){
      vertex(x,end?y:-3,z+u*w,tint)
      if(i&&j){
        const a=first+i*section.length+j,b=a-section.length
        indices.push(b-1,b,a,a,a-1,b-1)
      }
    }
  }
  let start=first+shore.length*9
  // Uneven, overlapping shelves along the tide line and small clusters
  // of windswept crowns. Bury the entire skirt of each radial fan.
  function fan(x,y,z,w,d,h,tint,base,inset){
    vertex(x,y+h,z,tint)
    const phase=random()*Math.PI
    for(let j=0;j<7;j++){
      const a=phase+j*2*Math.PI/7,r=.8+.35*random()
      const dx=w*r*Math.cos(a),dz=d*r*Math.sin(a)
      vertex(x+dx*inset,y+h*(.45+.49*random()),z+dz*inset,tint)
      vertex(x+dx,base,z+dz,base<0?stone:pine)
      const p=start+1+j*2,q=start+1+(j+1)%7*2
      indices.push(start,q,p,p,q,q+1,p,q+1,p+1)
    }
    start+=15
  }
  for(const [x,z,w,h,cut] of shore){
    if(h>1&&random()>.24){
      fan(x,0,z+w*.83,1.5+random()*3,1.3+2*random(),h*(.09+.34*cut),cut>.56?pale:stone,-3,.63)
    }
  }
  const crowns=start
  for(const [x,z,w,h] of shore){
    if(h<4||(x>68&&x<104)||random()<.44)continue
    for(let i=0;i<3;i++){
      const tint=color.copy(pine).lerp(brush,.42*random())
      fan(x+i-1,h-.9,z+w*(random()-.53),1.4+random()*2,2.2,1.8+random()*3.2,tint,h*.47,.51)
    }
  }

  // Stepped, pale masonry. Small reveals pick up the existing bay lighting.
  const wall=0xeadcc4,trim=0xab9679,glass=0x48555d,roof=0x62594e
  function block(x,z,width,top){
    box(x,top-3.7,z,width,7.4,6,wall)
    box(x,top,z,width+.45,.34,6.5,trim)
    box(x,top+.2,z,width-.8,.21,5.35,roof)
    for(let u=x-width/2+1.4;u<x+width/2-1;u+=2.12){
      box(u,top-2.48,z+3,.84,3.04,.19,glass)
    }
    box(x,top-2.52,z+3.1,width,.32,.13,trim)
  }
  block(88,-541.7,28,15.4)
  block(107,-539.6,9,11.6)
  block(63,-544,9,9.65)
  box(86,15.87,-542,17,.81,2.8,trim)
  for(const x of [77,94,99])box(x,16,-542,1.21,1.79,1.32,roof)
  const turn=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI/4)
  for(const rotation of [undefined,turn]){
    box(70,12,-543,2,8.4,2,wall,rotation)
    box(70,16.3,-543,3.1,.66,3.1,roof,rotation)
    box(70,17.4,-543,1.89,1.61,1.89,glass,rotation)
    box(70,18.43,-543,2.5,.52,2.5,roof,rotation)
  }
  box(70,19.31,-543,.33,1.4,.33,roof)
  light(70,17.4,-541.9,true)
  return crowns
}
