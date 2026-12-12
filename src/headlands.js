import * as T from 'three'

// Shared vertices soften the ridge lighting. The shore, scrub and dry grass
// follow the folds in the terrain instead of changing at each triangle.
export function headlands(box,windowLight=()=>{}){
  const vertices=[], colors=[], indices=[]
  let seed=3381
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const rock=new T.Color(0x95816a), dark=new T.Color(0x172f2e)
  const scrub=new T.Color(0x5c713f), dry=new T.Color(0xcaa25a)
  const pine=new T.Color(0x294534), sage=new T.Color(0x849055)
  const shale=new T.Color(0x493e38), granite=new T.Color(0xc7a883)
  const color=new T.Color()
  const {smoothstep}=T.MathUtils
  function vertex(x,y,z,c){
    vertices.push(x,y,z)
    colors.push(c.r,c.g,c.b)
  }
  // Open-bottomed, tilted shelves. Break up the rim but keep the two
  // footprints concentric and convex, including on the shortest ledges.
  function shelf(x,y,z,w,d,h,angle,stone){
    const i=vertices.length/3,n=stone?6:5
    const c=Math.cos(angle),s=Math.sin(angle),phase=random()*1.3
    const inset=stone?.64+random()*.25:.46+random()*.34
    const tint=random()*.66
    for(let j=0;j<n;j++){
      const a=phase+j*2*Math.PI/n+.24*random()
      const u=Math.cos(a),v=Math.sin(a)
      const dx=w*u*c-d*v*s,dz=w*u*s+d*v*c
      const slope=stone?.31*u-.13*v:.09*u
      const top=y+h*(.76+slope+.31*random())
      vertex(x+dx,stone?-4:y-3.7,z+dz,stone?shale:dark)
      color.copy(stone?rock:pine).lerp(stone?granite:sage,tint+.31*random())
      vertex(x+dx*inset,top,z+dz*inset,color)
      const p=i+2*j,q=i+2*((j+1)%n)
      indices.push(p,p+1,q,q,p+1,q+1)
      if(j>0&&j<n-1)indices.push(i+1,q+1,p+1)
    }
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
    const row=y+h-1.45
    for(const side of [-1,1]){
      const u=x+w*.24*side,v=z+d*.23*side
      box(x-w*.5,row,v,.28,1.43,1.65,0x374958)
      box(u,row,z+d*.5,1.74,1.43,.28,0x374958)
      if(h>4)box(u,row-2.69,z+d*.5,1.74,1.43,.28,0x374958)
      if(side<0)windowLight(x-w*.5-.18,row,v,false)
      if(side>0 || h>4)windowLight(u,row,z+d*.5+.18,side>0)
    }
  }
  const trees=[],skerries=[]
  function ridge(cx,cz,rx,rz,height,steps=17){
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
          +.012*Math.sin(.231*x+.173*z)*Math.cos(.128*z)
        const spur=.156*Math.cos(4*a+r+cz)+.093*Math.sin(9*a+cx)+.048*Math.cos(15*a-r)
        let y=height*(1-r**1.79)*(.942+folds+r*spur)-5
        if(cx===-645){
          // Two eroded spurs above the western passage. A lower coastal
          // shelf interrupts the steep diagonal where they meet the bay.
          const cut=Math.sin(.046*x+.023*z)+.51*Math.cos(.097*x-.038*z)
          const shelf=9.6*Math.exp(-((y-22)**2)/210)
          y+=smoothstep(y,0,15)*(5.3*cut+2.3*Math.sin(.18*x+.085*z)-shelf)
        }
        // Bring the east approach up behind the cable anchorage, tapering
        // the fill into the foreshore before the low tide mark.
        if(cx===98){
          const run=smoothstep(x,18,59)*(1-smoothstep(x,79,119))
          const lateral=Math.abs(z+642-.25*(x-57))
          y+=9.6*run*(1-smoothstep(lateral,9,41))*smoothstep(y,0,8)
        }
        // Wind-scoured ridges above narrow, cooler drainage folds. Keep
        // the graded approach and the village foundations at survey height.
        const cut=Math.abs(Math.sin(.072*x+.027*z+1.3*Math.sin(.049*z-.02*x)))
        const rib=.51*Math.cos(.186*x+.068*z)+.34*Math.sin(.163*z-.071*x)+.29*(random()-.5)
        const east=cx===98||cx===195
        const rough=east?smoothstep(x,65,101)*(1-smoothstep(x,178,208)):cz<-760?1:0
        y+=rough*smoothstep(y,0,9)*((cut-.46)*6.8+rib*2.2)
        const brush=.47+.168*Math.sin(.06*x+.018*z)+.14*Math.cos(.028*x-.037*z)+.71*folds
          +.29*(cut-.5)+.12*rib
        color.copy(dark).lerp(scrub,smoothstep(brush,.18,.49)).lerp(dry,smoothstep(brush,.43,.84))
        color.lerp(rock,1-smoothstep(y,2,8+6*brush))
        color.multiplyScalar(.84+.28*cut+.14*rib)
        vertex(x,y,z,color)
        if(cz< -400 && z>cz-15 && i===steps-1 && y<9){
          const seam=Math.sin(.114*x-.062*z)+.6*Math.sin(.24*x+.21*z)
          if(seam>-.24&&random()<(east?.87:.45))skerries.push([x,y,z,a,seam])
        }
        const village=x>208 && z< -423 && z> -790 && y>4 && y<54 && (cx===645||cx===305||cx===195)
        if(village && i>=7 && i%2===0 && j%2===0 && z>cz-28 && houseRandom()>.36){
          cottage(x,y,z)
        }
        const coppice=village&&houseRandom()>.76
        const saddle=east&&z>cz-40&&x>70&&x<206
        if(y>6&&(coppice||((brush<.37||cut<.21)&&random()<(saddle?.74:.19)))){
          trees.push([x,y,z,saddle])
        }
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
  }
  ridge(-502,-949,620,227,92,22)
  ridge(183,-985,560,230,84,23)
  ridge(-645,-615,241,195,115,23)
  ridge(645,-506,294,161,78)
  ridge(-770,112,300,476,181,14)
  ridge(20,820,900,370,184,14)
  ridge(574,502,315,230,111,13)
  ridge(195,-713,230,173,59,19)
  ridge(305,-654,152,108,35,13)
  ridge(98,-645,121,66,29,13)
  // Broken outcrops follow the local strike. The largest, highest slab
  // bites into the hillside, while its fragments fan out towards the tide.
  for(const [x,y,z,a,seam] of skerries){
    const c=Math.cos(a),s=Math.sin(a),strike=a+1.22+random()*.45
    const count=z< -760?2:3
    for(let i=0;i<count;i++){
      const reach=i*(2.1+random()*2.2),along=i*(random()-.5)*9
      const w=(6+6*random())*(1-i*.29)
      const h=Math.max(1.6,y+2.2+3.8*seam)*(1-i*.39)
      shelf(x+reach*c-along*s,-1,z+reach*s+along*c,w,w*.67,h,strike,true)
    }
  }
  const crowns=vertices.length/3
  for(const [x,y,z,saddle] of trees){
    // Omit the hidden downslope behind the two northern ridgelines.
    if(z< -1010&&y<71)continue
    if(x>200&&homes.some(p=>Math.abs(p.x-x)<p.w*.5+4&&Math.abs(p.z-z)<p.d*.5+4))continue
    const count=saddle?3:random()<.34?2:1
    for(let j=0;j<count;j++){
      const w=2+random()*3.2
      const h=(.42+random()*.87)*w
      shelf(x+j*(random()-.5)*5,y-.6*j,z+j*(random()-.5)*4,w,.79*w,h,random()*3,false)
    }
  }
  const crownEnd=vertices.length/3
  // A narrow, densely sampled skyline puts vertices along the visible
  // contour instead of spending them on the hidden back of the range.
  const start=vertices.length/3,steps=360
  const peak=(x,w)=>Math.exp(-(x*x)/(w*w))
  for(let j=0;j<=8;j++)for(let i=0;i<=steps;i++){
    const x=-800+i*3
    const z=-1030-23*j+11*Math.cos(.034*x)+22*Math.sin(.015*x)
    const u=x+(j-7)*(9+6*Math.sin(x*.027))
    const high=84*peak(u+430,198)+71*peak(u+250,164)+56*peak(u+120,114)+65*peak(u-3,135)
    const fold=9*Math.sin(.043*u)+4.8*Math.cos(.126*u)+2.6*Math.sin(.219*u)
    const cut=Math.sin(.075*u+.91*j)+.34*Math.cos(.173*x-.09*z)
    const t=1-Math.abs(j-7)/7
    const edge=smoothstep(i,0,30)*smoothstep(steps-i,0,30)
    const y=-5+edge*t*(high+fold*.46+cut*1.8+(random()-.5)*2.2)
    vertex(x,y,z,color.copy(dark).lerp(scrub,.33+.22*cut))
    if(i<steps && j<8){
      const k=start+i+j*(steps+1)
      indices.push(k,k+1,k+steps+1,k+1,k+steps+2,k+steps+1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  // Each crown is a cluster of leaves. Keep its lighting diffuse and
  // avoid triggering the steep rock shading on the sides of the canopy.
  const normal=g.attributes.normal,v=new T.Vector3()
  for(let i=crowns;i<crownEnd;i++){
    v.fromBufferAttribute(normal,i)
    v.y+=1.84
    v.normalize()
    normal.setXYZ(i,v.x,v.y,v.z)
  }
  return g
}
