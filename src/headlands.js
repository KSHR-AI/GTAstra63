import * as T from 'three'

// Shared vertices soften the ridge lighting. The shore, scrub and dry grass
// follow the folds in the terrain instead of changing at each triangle.
export function headlands(box){
  const vertices=[], colors=[], indices=[]
  let seed=3381
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const rock=new T.Color(0x796b5d), dark=new T.Color(0x21372c)
  const scrub=new T.Color(0x506a35), dry=new T.Color(0xc4a04c)
  const color=new T.Color()
  const {smoothstep}=T.MathUtils
  function vertex(x,y,z,c){
    vertices.push(x,y,z)
    colors.push(c.r,c.g,c.b)
  }
  // Small uneven copses break the skyline without individual tree draws.
  function grove(x,y,z){
    const h=2.6+random()*3.7, w=h*(.39+.27*random())
    const i=vertices.length/3
    for(let n=0;n<5;n++){
      const a=Math.PI*.4*n
      vertex(x+w*Math.cos(a),y-2.4,z+w*Math.sin(a),dark)
      vertex(x+w*.54*Math.cos(a),y+h*(.44+.2*random()),z+w*.54*Math.sin(a),scrub)
      const a0=i+2*n,a1=i+2*((n+1)%5)
      indices.push(a0,a0+1,a1, a1,a0+1,a1+1, a0+1,i+10,a1+1)
    }
    vertex(x+.3*w,y+h,z,dark)
  }
  // Terraced low-rise homes sit directly on sampled vertices, with a deep
  // foundation on the downhill side. Keep their seed separate from the ridges.
  let houseSeed=9481
  const houseRandom=()=>((houseSeed=Math.imul(houseSeed,1664525)+1013904223>>>0)/4294967296)
  const siding=[0xf2d6ac,0xdac9b3,0xc7d7de,0xe2decc,0xbc8a6d,0x8da5ab]
  const homes=[]
  function cottage(x,y,z) {
    const w=6+houseRandom()*4, d=6+houseRandom()*3
    const h=3.6+Math.floor(houseRandom()*2)*2.8
    const paint=siding[Math.floor(houseRandom()*siding.length)]
    const roof=houseRandom()>.56?0x985238:0x39444a
    const chimney=houseRandom()>.45
    if(homes.some(p=>Math.abs(x-p.x)<(p.w+w)/2+1.3 && Math.abs(z-p.z)<(p.d+d)/2+1.1))return
    homes.push({x,z,w,d})
    box(x,y+(h-7)/2,z,w,h+7,d,paint)
    box(x,y+h,z,w+1.25,.7,d+1,roof)
    box(x,y+h+.6,z,w*.72,.86,d*.74,roof)
    if(chimney)box(x+w*.26,y+h+1,z,1,2.8,1,0x693d2d)
    for(const side of [-1,1]){
      box(x-w*.5,y+h-1.45,z+d*.23*side,.28,1.43,1.65,0x374958)
      box(x+w*.24*side,y+h-1.45,z+d*.5,1.74,1.43,.28,0x374958)
    }
  }
  function ridge(cx,cz,rx,rz,height){
    const n=88,steps=16, first=vertices.length/3, forest=[]
    for(let i=0;i<=steps;i++){
      const r=i/steps
      for(let j=0;j<(i===0?1:n);j++){
        const a=2*Math.PI*j/n
        const shore=1+.048*Math.sin(7*a)+.027*Math.sin(13*a)+.014*Math.cos(33*a)
        const x=cx+rx*r*Math.cos(a)*shore, z=cz+rz*r*Math.sin(a)*shore
        const folds=.12*Math.sin(.027*x+.016*z)+.065*Math.sin(.062*x-.033*z)
          +.047*Math.sin(.143*x+.084*z)+.027*Math.cos(.32*x-.08*z)
        const fan=.17*Math.cos(4*a+r)+.14*Math.sin(9*a)+.074*Math.cos(19*a-r)
        const y=height*(1-r**1.55)*(1+folds+r*(fan+random()*.06))-5
        const brush=.49+.19*Math.sin(.069*x+.015*z)+.19*Math.cos(.027*x-.041*z)+.82*folds+.14*(random()-.5)
        color.copy(dark).lerp(scrub,smoothstep(brush,.03,.51)).lerp(dry,smoothstep(brush,.43,.91))
        color.lerp(rock,1-smoothstep(y,1,9+8*brush))
        vertex(x,y,z,color)
        if(i>0){
          const b=first+1+(i-1)*n, k=(j+1)%n
          if(i===1)indices.push(first,b+k,b+j)
          else indices.push(b+j-n,b+k-n,b+j, b+k-n,b+k,b+j)
        }
        const village=x>208 && z< -423 && z> -790 && y>4 && y<54 && (cx===645||cx===305||cx===195)
        if(village && i>=7 && i%2===0 && j%2===0 && z>cz-28 && houseRandom()>.36){
          cottage(x,y,z)
        }else if(brush<.34 && y>6 && random()>.62)forest.push([x,y,z])
        if(village && houseRandom()>.76)forest.push([x,y,z])
      }
    }
    for(const [x,y,z] of forest){
      grove(x,y,z)
      if(random()>.76)grove(x+random()*4,y-1,z+random()*4)
    }
  }
  ridge(-502,-956,620,220,94)
  ridge(183,-985,560,230,91)
  ridge(-645,-615,241,195,115)
  ridge(645,-506,294,161,78)
  ridge(-770,112,300,476,181)
  ridge(20,820,900,370,184)
  ridge(574,502,315,230,111)
  ridge(195,-720,230,158,54)
  ridge(305,-654,152,108,35)
  ridge(112,-643,98,66,23)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
