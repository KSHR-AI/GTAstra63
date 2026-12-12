import * as T from 'three'

// Shared vertices soften the ridge lighting. The shore, scrub and dry grass
// follow the folds in the terrain instead of changing at each triangle.
export function headlands(box){
  const vertices=[], colors=[], indices=[]
  let seed=3381
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const rock=new T.Color(0x756e65), dark=new T.Color(0x233a35)
  const scrub=new T.Color(0x526c4a), dry=new T.Color(0xbda15d)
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
  function ridge(cx,cz,rx,rz,height,steps=17){
    const forest=[]
    let previous,inner
    for(let i=0;i<=steps;i++){
      // Grow sample count with circumference. A constant ring count
      // concentrates triangles in the summit, leaving flat coastal facets.
      const r=i/steps,n=i===0?1:i*8+4,first=vertices.length/3
      for(let j=0;j<n;j++){
        const a=2*Math.PI*j/n
        const shore=1+.058*Math.sin(5*a+cx)+.032*Math.sin(11*a-cz)+.009*Math.cos(26*a)
        const x=cx+rx*r*Math.cos(a)*shore, z=cz+rz*r*Math.sin(a)*shore
        const folds=.1*Math.sin(.026*x+.016*z)+.053*Math.sin(.055*x-.033*z)
          +.024*Math.sin(.092*x+.062*z)+.011*Math.cos(.132*x-.072*z)
        const spur=.156*Math.cos(4*a+r+cz)+.093*Math.sin(9*a+cx)+.048*Math.cos(15*a-r)
        let y=height*(1-r**1.79)*(.942+folds+r*spur)-5
        // Bring the east approach up behind the cable anchorage, tapering
        // the fill into the foreshore before the low tide mark.
        if(cx===98){
          const run=smoothstep(x,18,59)*(1-smoothstep(x,79,119))
          const lateral=Math.abs(z+642-.25*(x-57))
          y+=9.6*run*(1-smoothstep(lateral,9,41))*smoothstep(y,0,8)
        }
        const brush=.49+.161*Math.sin(.06*x+.018*z)+.18*Math.cos(.028*x-.037*z)+.82*folds+.11*(random()-.5)
        color.copy(dark).lerp(scrub,smoothstep(brush,.12,.53)).lerp(dry,smoothstep(brush,.49,.88))
        color.lerp(rock,1-smoothstep(y,1,8+6*brush))
        vertex(x,y,z,color)
        const village=x>208 && z< -423 && z> -790 && y>4 && y<54 && (cx===645||cx===305||cx===195)
        if(village && i>=7 && i%2===0 && j%2===0 && z>cz-28 && houseRandom()>.36){
          cottage(x,y,z)
        }else if(brush<.34 && y>6 && random()>.62)forest.push([x,y,z])
        if(village && houseRandom()>.76)forest.push([x,y,z])
      }
      // Walk both rings in angular order to join the mismatched counts.
      if(i===1){
        for(let j=0;j<n;j++)indices.push(previous,first+(j+1)%n,first+j)
      }else if(i>1){
        for(let j=0,k=0;j<inner || k<n;){
          const u=previous+j%inner,v=first+k%n
          if((j+1)*n<(k+1)*inner)indices.push(u,previous+(++j)%inner,v)
          else indices.push(u,first+(++k)%n,v)
        }
      }
      previous=first
      inner=n
    }
    for(const [x,y,z] of forest){
      grove(x,y,z)
      if(random()>.76)grove(x+random()*4,y-1,z+random()*4)
    }
  }
  ridge(-502,-949,620,227,92,22)
  ridge(183,-985,560,230,84,23)
  ridge(-645,-615,241,195,115)
  ridge(645,-506,294,161,78)
  ridge(-770,112,300,476,181,14)
  ridge(20,820,900,370,184,14)
  ridge(574,502,315,230,111,13)
  ridge(195,-713,230,173,59,19)
  ridge(305,-654,152,108,35,13)
  ridge(98,-645,121,66,29,13)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
