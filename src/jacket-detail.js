import * as T from 'three'

// Mesh strips follow the existing jacket pattern in chest-local metres.
// The optional intensity attribute is baked into the shared vertex colours
// by the tailor before these pieces are merged with the rest of the chest.
const {lerp,smoothstep}=T.MathUtils
function strip(rows,reverse=false){
  const positions=[],intensity=[],triangles=[]
  const width=rows[0].length
  for(let i=0;i<rows.length;i++)for(let j=0;j<width;j++){
    const [x,y,z,tone=1]=rows[i][j]
    const k=positions.length/3
    positions.push(x,y,z)
    intensity.push(tone)
    if(i && j){
      const a=k-width-1,b=k-width,c=k-1
      if(reverse)triangles.push(a,c,b,c,k,b)
      else triangles.push(a,b,c,c,b,k)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('intensity',new T.Float32BufferAttribute(intensity,1))
  g.setIndex(triangles)
  g.computeVertexNormals()
  return g
}

// The original hood is a soft, closed loft. Draw the front down into the
// opening and the inner cap under the lining. Preserve the folds lower down
// and the topological correspondence with the tailor's surface attributes.
function openHood(hood){
  const p=hood.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const front=1-smoothstep(z,-.04,.06)
    // Spread the compression over the full roll so the folded surface
    // keeps climbing toward the neck, including at the back of the hood.
    const depth=lerp(.052,.072,front)
    const edge=smoothstep(y,lerp(.503,.48,front),.642)
    // The sling lifts the lower fold where it crosses the right shoulder.
    const sling=smoothstep(x,.072,.142)*smoothstep(z,.044,.117)*
      smoothstep(y,.421,.497)*(1-smoothstep(y,.54,.584))
    p.setXYZ(i,x+.01*sling,y-depth*edge,z+.013*front*edge+.022*sling)
  }
  hood.computeVertexNormals()
}

// Three rails run from the zip stop around one shoulder to the centre back.
// The outer rail is buried under the shell. The second turns over the crown
// and the third describes where the recessed lining meets the neck.
const outer=[
  [.005,.478,-.154],[.034,.496,-.156],[.067,.514,-.139],
  [.104,.501,-.136],[.139,.514,-.112],[.16,.542,-.066],
  [.154,.548,-.011],[.155,.532,.067],[.128,.531,.15],
  [.074,.533,.188],[0,.532,.198]
]
const rim=[
  [.004,.495,-.166],[.022,.522,-.157],[.048,.551,-.144],
  [.071,.577,-.125],[.097,.598,-.102],[.118,.607,-.067],
  [.121,.613,-.009],[.122,.626,.061],[.101,.645,.112],
  [.069,.655,.127],[0,.661,.131]
]
const inside=[
  [0,.492,-.158],[.006,.519,-.144],[.02,.547,-.113],
  [.035,.565,-.087],[.045,.575,-.06],[.058,.581,-.038],
  [.063,.584,-.006],[.056,.597,.028],[.039,.601,.048],
  [.021,.609,.056],[0,.612,.058]
]
const curve=points=>new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
// Interpolate along the folded edge itself so each short length of thread
// follows the roll. The darker intervals sit at the needle holes.
function topstitch(edge,reverse){
  const rows=[]
  for(let i=1;i<edge.length;i++){
    for(const [j,light] of [.47,1.53,1.32,.43,1.27,1.38].entries()){
      rows.push(edge[i-1].map((point,k)=>point.map((v,axis)=>{
        const component=lerp(v,edge[i][k][axis],j/6)
        return axis===3?component*light:component
      })))
    }
  }
  rows.push(edge.at(-1))
  return strip(rows,reverse)
}

function collar(chest,coat,{add,shade,finish}){
  const rails=[outer,rim,inside].map(curve)
  for(const s of [-1,1]){
    const rows=[],lining=[],thread=[]
    for(let i=0;i<=26;i++){
      const t=i/26
      const [base,lip,neck]=rails.map(c=>c.getPoint(t))
      const drift=Math.sin(t*Math.PI)
      // Leave a high shoulder on the strap side. The unsupported rim
      // hangs lower at the nape, its fold skewed across the centre seam.
      const back=smoothstep(t,.62,1)
      lip.y+=drift*(.007*Math.sin(17*t+2*s)+s*.009)-.012*back
      const nx=Math.sin(t*Math.PI),nz=-Math.cos(t*Math.PI)
      const ease=.23+.77*smoothstep(t,0,.28)
      const wrinkle=.003*drift*Math.sin(35*t+3*s)
      const tuck=drift*.014*Math.sin(13*t+s*1.7)+s*.013*Math.sin(Math.PI*back)
      function roll(a,b,k,offset,height,tone) {
        const d=(offset+wrinkle)*ease
        return [s*(lerp(a.x,b.x,k)+d*nx),lerp(a.y,b.y,k)+height*ease,
          lerp(a.z,b.z,k)+d*nz,tone*(1+wrinkle*31)]
      }
      const shell=(...values)=>roll(base,lip,...values)
      const inner=(...values)=>roll(lip,neck,...values)
      const fold=[
        shell(0,-.005,0,.32),shell(.17,.008,tuck*.6,.67),
        shell(.35,.017,tuck,1.09),shell(.48,.008,tuck,.63),
        shell(.57,-.003,tuck*.85,.34),shell(.68,.008,tuck*.6,1.04),
        shell(.87,.011,tuck*.17,1.02),shell(.96,.009,.001,1.19),
        shell(1,.004,.002,1.37),shell(1,-.002,0,.84)
      ]
      rows.push(fold)
      thread.push([shell(.77,.011,tuck*.4,.64),shell(.8,.012,tuck*.33,1.08)])
      lining.push([
        fold.at(-1),inner(.095,.001,-.003,.82),inner(.152,0,-.008,.48),
        inner(.226,0,-.012,.86),inner(.406,0,-.008,1.23),
        inner(.653,0,-.013,.67),inner(.936,0,-.007,.38),inner(1,0,-.008,.28)
      ])
    }
    finish('cotton')
    add(chest,shade(coat,1.07),strip(rows,s<0))
    add(chest,shade(coat,.71),topstitch(thread,s<0))
    finish('twill')
    add(chest,0x50403a,strip(lining,s<0))
  }
}

// Ribbed underlayer visible only through the small V at the throat.
function insert(chest,{add,finish,loft}){
  const courses=[
    [.486,.009,-.159],[.501,.013,-.158],[.522,.025,-.15],
    [.547,.047,-.133],[.56,.063,-.119],[.578,.068,-.103],
    [.584,.068,-.098],[.588,.068,-.096],[.591,.067,-.091],[.592,.066,-.077]
  ]
  const rows=[]
  for(let i=-10;i<=10;i++){
    const u=i/10
    rows.push(courses.map(([y,w,z],k)=>{
      const rib=(i%2===0?1:-1)*.00057
      return [w*u,y+u*u*.008,z+u*u*.017+rib,
        (k===7?1.62:k===5 ? .59 : 1)*(.84-rib*206)*(1-.47*u*u)]
    }))
  }
  finish('twill')
  add(chest,0x343135,strip(rows))
  loft(chest,0x302e32,[
    [.565,.158,.181,-.01],[.582,.162,.182,-.01,0,0,.66],
    [.591,.164,.181,-.009,0,0,1.26],[.595,.159,.173,-.009],[.596,.14,.148,-.009]
  ],18)
}

// Front relief measured along the closed part of the jacket. The slider
// stops above the strap and the lower tape is tucked into the ribbed hem.
const chain=[
  [.033,-.178],[.047,-.176],[.061,-.173],[.075,-.178],[.084,-.177],
  [.109,-.162],[.139,-.166],[.162,-.153],[.184,-.155],[.21,-.151],
  [.229,-.149],[.266,-.157],[.304,-.158],[.338,-.162],[.389,-.171],
  [.412,-.164],[.422,-.171],[.454,-.166],[.474,-.165],[.494,-.16]
]
function zipper(chest,coat,{finish,shade,add,loft,piping,oval}){
  finish('twill')
  const tape=[[-.017,.009,.5],[-.012,.001,.76],[-.009,-.001,1.3],
    [-.007,-.002,.66],[0,-.002,.5],[.007,-.002,.72],[.009,-.001,1.23],[.012,.001,.83],[.017,.009,.5]]
  add(chest,shade(coat,.32),strip(chain.map(([y,z])=>tape.map(([x,d,tone])=>[x,y,z+d,tone])),true))
  finish('hardware')
  // Cast teeth have alternating noses. The two rows interlock across the
  // centre line. Turn the tips down into the tape to avoid a floating chain.
  const teeth=new T.BufferGeometry(),positions=[],faces=[],wear=[]
  let k=1
  for(let i=0;i<68;i++){
    const y=.043+i*.00646,s=i%2?1:-1
    while(chain[k][0]<y)k++
    const [y0,z0]=chain[k-1],[y1,z1]=chain[k],slope=(z1-z0)/(y1-y0)
    const z=z0+slope*(y-y0)
    const start=positions.length/3
    for(const [x,d,w,tone] of [[.006,.001,.0024,.57],[.0049,.004,.0021,.91],
      [.0003,.005,.00196,1.41],[-.0017,.0036,.00135,.88],[-.0022,.001,.00121,.43]]){
      for(const side of [-1,1]){
        const h=side*w
        positions.push(x*s,y+h,z+h*slope-d)
        wear.push(tone)
      }
      const a=positions.length/3-4
      if(a>=start){
        if(s===1)faces.push(a,a+2,a+1,a+1,a+2,a+3)
        else faces.push(a,a+1,a+2,a+1,a+3,a+2)
      }
    }
  }
  teeth.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  teeth.setAttribute('intensity',new T.Float32BufferAttribute(wear,1))
  teeth.setIndex(faces)
  teeth.computeVertexNormals()
  add(chest,0x67574a,teeth)
  loft(chest,0x4c4541,[
    [.471,.014,.009,-.167],[.477,.016,.013,-.168],
    [.488,.025,.015,-.166],[.494,.022,.011,-.165]
  ],10)
  piping(chest,0x967a56,.0029,[[0,.489,-.17],[0,.486,-.18],[.001,.477,-.181],[.002,.474,-.172]])
  finish('hide')
  loft(chest,0x4b3329,[
    [.433,.006,.005,-.177,.012],[.436,.014,.005,-.178,.012],
    [.444,.017,.006,-.179,.011],[.463,.014,.007,-.177,.006],
    [.478,.013,.008,-.177,.003],[.483,.007,.005,-.177,.002]
  ],9)
  finish('hardware')
  oval(chest,0xc19a67,.007,.459,-.181,.0065,.0065,.003)
}

function drawstrings(chest,{finish,add,loft,piping}){
  for(const s of [-1,1]){
    const x=s*.065
    // Leather backing under a rolled metal eyelet, tilted with the chest.
    finish('hide')
    add(chest,0x4d362d,new T.CylinderGeometry(.015,.014,.011,12)
      .rotateX(-1.08).translate(x,.505,-.148))
    finish('hardware')
    add(chest,0x9a784f,new T.TorusGeometry(.0078,.00235,5,12)
      .rotateX(.49).translate(x,.508,-.153))
    finish('cotton')
    piping(chest,0xffedce,.0042,[[x,.508,-.151],[x,.503,-.159],
      [s*.062,.488,-.159],[s*.059,.474,-.161]])
    finish('hardware')
    loft(chest,0x423d3a,[
      [.325,.008,.008,-.162,s*.058],[.327,.011,.011,-.162,s*.058],
      [.345,.011,.011,-.162,s*.058],[.348,.009,.009,-.162,s*.058]
    ],9)
    loft(chest,0xa2825d,[
      [.329,.0116,.0116,-.162,s*.058],[.332,.0116,.0116,-.162,s*.058]
    ],9)
  }
}

export function jacketDetail(chest,coat,tailor,hood){
  if(hood)openHood(hood)
  insert(chest,tailor)
  collar(chest,coat,tailor)
  zipper(chest,coat,tailor)
  drawstrings(chest,tailor)
  tailor.finish('cotton')
}
