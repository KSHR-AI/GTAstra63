import * as T from 'three'

const walnut=0x643426,ebony=0x321c1c,bronze=0x65412b,gold=0xe6b464
const claret=[0x9d243d,0x98203a,0x9a223b,0xa0253c]
const cord=0xc75048,oxblood=0x69182a

// Sweep a moulding around a counterclockwise outline. Each station gives
// depth, outline scale and a light multiplier for shadow in the folds.
function mould(kit,finish,color,outline,place,stations,capStart=false,capEnd=false){
  const n=outline.length,positions=[],colors=[],indices=[]
  const point=(u,v,[d,s,light])=>{
    const [x,y,z,shade=1]=place(u*s,v*s,d)
    positions.push(x,y,z)
    const k=light*shade
    colors.push(k,k,k)
  }
  for(const [j,station] of stations.entries()){
    for(const [u,v] of outline)point(u,v,station)
    if(!j)continue
    for(let i=0;i<n;i++){
      const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n
      indices.push(a,b,a+n,a+n,b,b+n)
    }
  }
  function cap(j,reverse){
    const center=positions.length/3
    point(0,0,stations[j])
    for(let i=0;i<n;i++){
      const a=j*n+i,b=j*n+(i+1)%n
      indices.push(center,reverse?b:a,reverse?a:b)
    }
  }
  if(capStart)cap(0,true)
  if(capEnd)cap(stations.length-1,false)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  kit.add(finish,color,g)
}

// Trace the right edge from bottom to crown, then return along the left.
function mirror(half){
  return [...half,...half.filter(([u])=>u>0).reverse().map(([u,v])=>[-u,v])]
}
const crown=mirror([
  [.251,-.4],[.286,-.377],[.3,-.265],[.31,.223],[.307,.29],
  [.294,.337],[.258,.368],[.189,.385],[.1,.396],[0,.4]
])
const squab=mirror([
  [.209,-.298],[.263,-.283],[.287,-.249],[.29,.223],
  [.28,.267],[.248,.291],[.177,.299],[0,.302]
])

// A small fluted casting echoes the larger palmettes on the walls.
function crest(kit,back){
  const xyz=[]
  const at=(u,v,d)=>back(-u,.182+v,-.034-d).slice(0,3)
  for(let i=-4;i<=4;i++){
    const a=i*.31
    const tip=(angle,r,d=0)=>at(.105*r*Math.sin(angle),.069*r*Math.cos(angle),d)
    const peak=tip(a,1,.004),left=tip(a-.13,.8),right=tip(a+.13,.8)
    const foot=tip(a,.13)
    xyz.push(...foot,...peak,...left,...foot,...right,...peak)
  }
  const bottom=at(0,-.051,0),left=at(-.012,0,0),right=at(.012,0,0),top=at(0,.008,.006)
  xyz.push(...bottom,...top,...left,...bottom,...right,...top)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  kit.add('brass',gold,g)
}

function chair(kit,x,z,velvet){
  // A shallow compound curve keeps the shoulders cradled as the back tilts.
  const back=(u,v,d)=>{
    const y=.74+v
    return [x-.31-.172*(y-.55)+.46*u*u+d,y,z-u,
      .36+.64*T.MathUtils.smoothstep(y,.41,.665)]
  }
  mould(kit,'wood',walnut,crown,back,[
    [-.032,.63,.96],[-.032,.899,.59],[-.039,.932,1.1],[-.039,.966,1],
    [-.03,.997,.88],[-.006,1,1]
  ],true)
  crest(kit,back)
  mould(kit,'brass',gold,crown,back,[[-.006,1,1],[.005,1,1]])
  mould(kit,'wood',ebony,crown,back,[[.005,1,1],[.019,.991,.94],[.024,.938,.41]])
  mould(kit,'leather',velvet,crown,back,[
    [.024,.938,.35],[.038,.981,.74],[.063,.993,.96]
  ])
  mould(kit,'leather',cord,crown,back,[[.063,.993,.8],[.068,1,1.2],[.073,.993,.77]])
  mould(kit,'leather',velvet,crown,back,[
    [.073,.993,.82],[.104,.974,1.05],[.128,.912,1.06],[.144,.767,.97],[.15,.43,1]
  ],false,true)

  const pad=(u,v,h)=>[x+.054+v,h,z+u,
    (.22+.78*T.MathUtils.smoothstep(v,-.183,-.031))*(1-.41*(u/.29)**4)]
  mould(kit,'wood',ebony,squab,pad,[[.271,.89,.48],[.299,.96,.77],[.32,.96,.8]],true)
  mould(kit,'leather',velvet,squab,pad,[
    [.32,.96,.55],[.35,.99,.8],[.391,1,1]
  ])
  mould(kit,'leather',cord,squab,pad,[[.391,1,.9],[.397,1.008,1.2],[.402,1,1]])
  mould(kit,'leather',velvet,squab,pad,[
    [.402,1,.88],[.433,.971,1.1],[.453,.883,1],[.46,.64,1]
  ],false,true)
}

const standard=[
  [-.142,-.272],[.108,-.272],[.155,-.066],[.221,.164],[.226,.273],
  [-.247,.273],[-.215,.06]
]
const rest=mirror([
  [.028,-.265],[.043,-.238],[.045,.2],[.038,.245],[.022,.263],[0,.269]
])

function arm(kit,x,z,end){
  const panel=(u,v,d)=>[x+u,.311+v,z+d,.45+.5*(v+.27)]
  kit.box('metal',ebony,x-.016,.02,z,.384,.04,.061)
  kit.box('brass',bronze,x-.016,.046,z,.342,.018,.059)
  mould(kit,'wood',walnut,standard,panel,[
    [-.027,.95,1],[-.021,1,.93],[.021,1,.93],[.027,.95,1]
  ],true,true)
  const armrest=(u,v,y)=>[x+.031+v,y-.11*v*v,z+u*(end?.81:1)]
  mould(kit,'wood',ebony,rest,armrest,[[.566,.92,.6],[.586,1,1]],true)
  mould(kit,'brass',gold,rest,armrest,[[.586,1,1],[.597,1,1]])
  mould(kit,'leather',oxblood,rest,armrest,[
    [.597,1,.64],[.63,.993,.89],[.651,.865,1.1],[.658,.614,1]
  ],false,true)
}

// Cut opal letters, with the counters left open to the enamel underneath.
const letters=[
  [[[-3,-4],[-.55,4],[.55,4],[3,-4],[1.8,-4],[1.2,-1.8],[-1.2,-1.8],[-1.8,-4]],
    [[-.92,-.78],[.92,-.78],[0,2.32]]],
  [[[-2.5,-4],[-2.5,4],[1,4],[2.34,2.74],[2.34,1],[1.39,.08],[2.53,-1],[2.53,-2.67],[1.16,-4]],
    [[-1.36,.5],[.58,.5],[1.24,1.18],[1.24,2.32],[.58,3],[-1.36,3]],
    [[-1.36,-3],[.71,-3],[1.42,-2.28],[1.42,-1.19],[.71,-.49],[-1.36,-.49]]],
  [[[2.6,1.9],[2.6,2.52],[1,4],[-1,4],[-2.6,2.52],[-2.6,-2.52],[-1,-4],[1,-4],
    [2.6,-2.52],[2.6,-1.9],[1.5,-1.9],[1.5,-2.21],[.65,-3],[-.65,-3],[-1.5,-2.21],
    [-1.5,2.21],[-.65,3],[.65,3],[1.5,2.21],[1.5,1.9]]]
]
function rowPlate(kit,x,z,side,row){
  const diamond=[[0,-.27],[.123,0],[0,.14],[-.123,0]]
  const panel=(u,v,d)=>[x+u*side,.395+v,z+d*side]
  mould(kit,'brass',gold,diamond,panel,[[.026,1,.7],[.035,.966,1],[.036,.916,.88],[.032,.887,.64]])
  mould(kit,'ceramic',0x114443,diamond,panel,[[.032,.887,1]],false,true)
  const [outer,...holes]=letters[row].map(path=>path.map(([a,b])=>new T.Vector2(a*.013,b*.013)))
  const shape=new T.Shape(outer)
  shape.holes=holes.map(path=>new T.Path(path))
  const g=new T.ShapeGeometry(shape)
  if(side<0)g.rotateY(Math.PI)
  kit.add('glow',0xffcb7d,g.translate(x,.386,z+.034*side))
}

export function palomaSeats(kit){
  for(const [row,x] of [3.08,4.38,5.68].entries()){
    for(const [bank,start] of [1.8,6.02].entries()){
      kit.box('metal',bronze,x,.287,start+1.02,.167,.065,2.65)
      for(let i=0;i<4;i++)chair(kit,x,start+.68*i,claret[(row*3+bank+i)%4])
      for(let i=0;i<=4;i++){
        const end=i===0?-1:i===4?1:0
        const z=start+.68*i-.34-end*.037
        arm(kit,x,z,end)
        if(end)rowPlate(kit,x,z,end,2-row)
      }
    }
  }
}
