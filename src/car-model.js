import * as T from 'three'

// Metres, with the car facing -Z. The same hard points drive both detail
// levels, the suspension and the opening sequence.
export const radius = .342, track = .829, axle = 1.38
export const hinge = .89, doorFront = -.8, doorRear = .76
export const seat = side => ({ x: side*.40, y: .44, z: .18 })

// Per-vertex finish channels are roughness, metalness and emission. Two tags
// reserve the paint and stop lenses for live changes without re-batching.
function finish(color, roughness=.68, metalness=0, emission=0) {
  return [...new T.Color(color).toArray(),roughness,metalness,emission]
}
const enamel = finish(0xffffff,.205,.23,-1), shadowPaint = finish(0xbdb8b5,.3,.22,-1)
const chrome = finish(0xe4e7e9,.12,.86), alloy = finish(0xb5bbc2,.22,.71)
const graphite = finish(0x45464c,.32,.62), rubber = finish(0x16171b), black = finish(0x090a0e)
const tire = finish(0x292a2d,.86), tread = finish(0x202123,.88), trim = finish(0x22242a,.33,.18)
const leather = finish(0x463733,.6), saddle = finish(0x805743,.68), piping = finish(0xb79265,.56)
const red = finish(0xd51912,.15,.12,-2), ruby = finish(0x5a0711,.19,.16,.06)
const reflector = finish(0xcc121a,.25,.15,.18)
const amber = finish(0xe65e0c,.28,.13,.36), lamp = finish(0xfff4d2,.19,.32,.66)
const white = finish(0xf0e9cf), blue = finish(0x152534), glass = finish(0x1a2e3c,.12,.15)
const pi = Math.PI, mix = T.MathUtils.lerp, clamp = T.MathUtils.clamp
const steps = (n,fn) => Array.from({length:n+1},(_,i) => fn(i/n,i))
const same = (a,b)=>a[0]===b[0] && a[1]===b[1] && a[2]===b[2]

// Each patch shares normals internally and leaves a crisp crease along its
// boundary. Mirror the winding too, since the shadow map offsets vertices
// along their normals before double-sided shading can correct them.
class Part {
  positions = []
  colors = []
  finishes = []
  indices = []
  patch(mat,rows,reverse=false) {
    if(reverse)rows=rows.slice().reverse()
    const n = rows[0].length
    for(let j=0;j<rows.length;j++) for(let i=0;i<n;i++) {
      const k=this.positions.length/3
      this.positions.push(...rows[j][i])
      this.colors.push(mat[0],mat[1],mat[2])
      this.finishes.push(mat[3],mat[4],mat[5])
      if(i && j) {
        // Fan out the centre of a disc or the tapered end of a panel.
        const [a,b,c,d]=[rows[j-1][i-1],rows[j-1][i],rows[j][i],rows[j][i-1]]
        if(!same(a,b) && !same(b,c))this.indices.push(k-n-1,k-n,k)
        if(!same(d,c) && !same(a,d))this.indices.push(k-n-1,k,k-1)
      }
    }
  }
  quad(mat,a,b,c,d) {
    this.patch(mat,[[a,b],[d,c]])
  }
  // A short bevel catches the sun on the edges of the lights, bumpers,
  // interior pads, and switchgear. Small distant shapes use planar boxes.
  box(mat,x,y,z,w,h,d,bevel=0) {
    const shape = (a,b,c) => [[x-a,y-b,z+c],[x+a,y-b,z+c],[x+a,y+b,z+c],[x-a,y+b,z+c]]
    const front=shape(w/2,h/2,-d/2+bevel), rear=shape(w/2,h/2,d/2-bevel)
    for(let i=0;i<4;i++) {
      const j=(i+1)%4
      this.quad(mat,front[i],front[j],rear[j],rear[i])
    }
    for(const s of [-1,1]) {
      const rim = s<0 ? front : rear
      const cap = shape(w/2-bevel,h/2-bevel,s*d/2)
      if(bevel) for(let i=0;i<4;i++) {
        const j=(i+1)%4
        if(s<0)this.quad(mat,rim[j],rim[i],cap[i],cap[j])
        else this.quad(mat,rim[i],rim[j],cap[j],cap[i])
      }
      this.quad(mat,...(s<0?cap.reverse():cap))
    }
  }
  // Radial section [depth, radius, finish] swept around an X or Z axle.
  lathe(x,y,z,profile,n,alongZ=false) {
    let prev
    for(const [offset,r,mat] of profile) {
      const row=steps(n,t => {
        const u=r*Math.cos(2*pi*t),v=r*Math.sin(2*pi*t)
        return alongZ ? [x+u,y+v,z+offset] : [x+offset,y+v,z+u]
      })
      if(prev) this.patch(mat,[prev,row],alongZ ? z<0 : x>=0)
      prev=row
    }
  }
  geometry() {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    g.setAttribute('finish',new T.Float32BufferAttribute(this.finishes,3))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    return g
  }
}

function wheel(part,x,y,z,s,detail) {
  const lathe=(profile,n=40) => part.lathe(x,y,z,profile.map(([d,r,m])=>[d*s,r,m]),n)
  if(!detail) {
    lathe([[-.106,0],[-.106,radius,tire],[.108,radius,tread],[.12,.226,tire],[.12,0,alloy]],12)
    lathe([[.121,.172],[.122,0,graphite]],10)
    return
  }
  lathe([
    [-.122,0],[-.122,.308,tread],[-.115,.328,tire],[-.096,.34,tire],[-.084,radius,tread],
    [-.058,radius,tread],[-.054,.335,rubber],[-.048,.335,black],[-.044,radius,rubber],
    [-.007,radius,tread],[-.004,.335,rubber],[.004,.335,black],[.007,radius,rubber],
    [.044,radius,tread],[.048,.335,rubber],[.054,.335,black],[.058,radius,rubber],
    [.084,radius,tread],[.099,.339,tread],[.113,.329,tire],[.121,.311,tire],[.125,.29,tire],
    [.126,.283,tread],[.125,.278,tire],[.122,.25,tire],[.12,.246,rubber],[.12,.231,tire],
    [.127,.227,chrome],[.131,.221,chrome],[.127,.215,alloy],[.108,.207,chrome],
    [.082,.206,graphite],[.06,.191,black],[.059,0,black]
  ])
  lathe([[.06,.178],[.069,.171,alloy],[.07,.098,graphite],[.073,0,black]],28)
  for(let i=0;i<5;i++) {
    const angle=i*2*pi/5
    const point=(r,a,depth)=>[depth,r*Math.sin(angle+a),r*Math.cos(angle+a)]
    for(const d of [-1,1]) {
      const inner=point(.055,.045*d,.099), outer=point(.208,.165*d,.115)
      const hub=point(.06,.42*d,.105), edge=point(.208,.29*d,.118)
      // A convex face and raised edge catch separate streaks of sky as the
      // rim spins. The rear web is shaded to give each spoke depth.
      part.patch(alloy,[
        [inner,point(.06,.17*d,.108),hub],
        [point(.135,.09*d,.116),point(.136,.17*d,.125),point(.135,.34*d,.118)],
        [outer,point(.208,.225*d,.122),edge]
      ])
      part.quad(chrome,inner,outer,point(.209,.14*d,.111),point(.055,.025*d,.095))
      part.quad(alloy,inner,outer,point(.207,.165*d,.086),point(.055,.045*d,.084))
      part.quad(graphite,hub,edge,point(.207,.29*d,.086),point(.06,.42*d,.084))
    }
    part.lathe(0,.042*Math.sin(angle),.042*Math.cos(angle),[[.105,.011],[.115,.009,chrome],[.116,0,graphite]],6)
  }
  lathe([[.093,.071],[.106,.061,alloy],[.107,.031,alloy],[.114,.029,chrome],[.115,0,trim]],20)
}

export function wheelGeometry() {
  const part = new Part()
  wheel(part,0,0,0,1,true)
  return part.geometry()
}

// A curved shoulder rises over each wheel, then sweeps back into the deck.
// Matching offsets on both sides of each shut line keep the door flush.
const nose = -2.185, tail = 2.18, rocker = .268
const arch = .399, bottom = .183
function width(z) {
  return .94 + .024*Math.exp(-(((Math.abs(z)-axle)/.46)**2))
    - .105*(clamp((Math.abs(z)-1.76)/.425,0,1)**2)
}
function shoulder(z) {
  return .825 + .018*z - .08*(clamp((-z-1.61)/.58,0,1)**2)
}
function sideX(z,y) {
  const archDistance = Math.hypot(Math.abs(z)-axle,Math.max(0,y-radius))
  const flare = .013*(1-T.MathUtils.smoothstep(archDistance,arch,.50))
  const waist = .009*Math.exp(-(((y-.723)/.098)**2))
  return width(z) - .063*((y-.656)/.472)**2 + flare + waist
}
function sidePanel(part,s,cuts,detail) {
  const rows = cuts.map(([z,base]) => {
    const h=shoulder(z)
    const side=(detail ? [0,.12,.38,.62,.78,.90,1] : [0,.65,1]).map(t=>{
      const y=mix(base,h,t)
      return [s*sideX(z,y),y,z]
    })
    const w=sideX(z,h),end=.804-.06*clamp((Math.abs(z)-1.8)/.38,0,1)
    return [...side,[s*(w-.012),h+.033,z],[s*(w-.053),h+.06,z],[s*end,h+.075,z]]
  })
  part.patch(enamel,rows,s<0)
}
function sides(part,s,detail) {
  for(const center of [-axle,axle]) {
    const arc = steps(detail?24:10,t=>[center-arch*Math.cos(pi*t),radius+arch*Math.sin(pi*t)])
    const cuts = [[center-arch-.025,bottom],...arc,[center+arch+.025,bottom]]
    const panel = center<0 ? [
      [nose,.255],[-2.14,.23],[-2.06,.204],[-1.945,bottom],...cuts,[-.9,bottom],[doorFront-.005,bottom]
    ] : [[doorRear+.005,bottom],[.89,bottom],...cuts,[1.94,bottom],[2.06,.208],[2.135,.24],[tail,.261]]
    sidePanel(part,s,panel,detail)
    // Roll the arch edge inwards. The tub behind the lip stays dark even
    // with the front wheels on full lock.
    const lip = cuts.map(([z,y]) => {
      const x=sideX(z,y)
      const dz=.012*(center-z)/arch,dy=-.012*Math.max(0,y-radius)/arch
      return [[s*x,y,z],[s*(x+.003),y+dy,z+dz],[s*(x-.018),y+dy,z+dz]]
    })
    part.patch(shadowPaint,lip,s>0)
    part.patch(black,lip.map(row=>[row[2],[s*.65,row[2][1],row[2][2]]]))
    if(detail) {
      const z=Math.sign(center)*1.91
      for(const [mat,dy,dz,e] of [[trim,.031,.081,.005],[chrome,.025,.075,.007],[center<0?amber:reflector,.019,.068,.009]]) {
        part.patch(mat,steps(4,t=>{
          const v=z+dz*(t*2-1)
          return [-dy,dy].map(b=>[s*(sideX(v,.57+b)+e),.57+b,v])
        }),s<0)
      }
    }
  }
  const sill=steps(detail?6:2,t=>mix(doorFront-.005,doorRear+.005,t))
  part.patch(shadowPaint,sill.map(z=>[
    [s*sideX(z,bottom),bottom,z],[s*sideX(z,rocker),rocker,z],[s*.702,rocker,z]
  ]))
  part.box(trim,s*.907,.202,0,.075,.075,1.97)
  part.box(alloy,s*.946,.231,0,.01,.012,1.963)
  if(detail) {
    // Recessed cooling slots aft of the front arch.
    for(let i=0;i<3;i++) {
      const z=-.952+i*.041
      part.patch(trim,steps(4,t=>{
        const y=.723-.178*t
        return [z+.03*t,z+.03*t+.016].map(v=>[s*(sideX(v,y)+.008),y,v])
      }))
    }
    part.box(rubber,s*.734,.226,0,.089,.082,1.59)
    for(const z of [doorFront-.005,doorRear+.005]) {
      part.patch(shadowPaint,steps(7,t=>{
        const y=mix(rocker,shoulder(z),t)
        return [[s*sideX(z,y),y,z],[s*.69,y,z]]
      }))
      part.box(black,s*.761,.562,z,.12,.588,.008)
    }
  }
}

function canopy(body,panes,doors,windows,coupe,detail) {
  const rear=coupe?1.53:1.41, roofStart=-.174, roofEnd=coupe ? .623 : .869
  const top=coupe?1.316:1.406
  const n=detail?12:6
  const crown=u=>1-u*u
  const glassX=t=>.804-.135*t+.017*Math.sin(pi*t)
  const side=(s,z,t)=>[s*glassX(t),mix(shoulder(z)+.075,top,t),z]
  const roof=(u,t)=>[u*glassX(1),top+(.079+.021*Math.sin(pi*t))*crown(u),mix(roofStart,roofEnd,t)]
  body.patch(enamel,steps(detail?7:2,t=>steps(n,v=>roof(v*2-1,t))),true)
  if(detail) {
    body.patch(trim,steps(4,t=>steps(n,v=>{
      const [x,y,z]=roof(v*2-1,t)
      return [x,y-.017,z]
    })))
  }
  for(const s of [-1,1]) {
    const door=doors.get(s), window=windows.get(s)
    const post = coupe ? .511 : .668
    const slope = t=>mix(doorFront,roofStart,t)
    const trailing = t=>mix(doorRear,post,t)
    const back = t=>mix(rear,roofEnd,t)
    function strip(part,mat,left,right,t0=0,t1=1) {
      part.patch(mat,steps(detail?6:1,f=>{
        const t=mix(t0,t1,f)
        return [side(s,left(t),t),side(s,right(t),t)]
      }),s>0)
    }
    strip(body,enamel,slope,t=>slope(t)+.045)
    strip(body,trim,t=>slope(t)+.045,t=>slope(t)+.061)
    strip(window,glass,t=>slope(t)+.061,t=>trailing(t)-.023,.034,.968)
    strip(door,chrome,t=>slope(t)+.061,t=>trailing(t)-.023,0,.034)
    strip(door,trim,t=>trailing(t)-.023,trailing)
    strip(body,trim,t=>slope(t)+.061,t=>trailing(t)-.023,.968,1)
    strip(body,trim,trailing,t=>trailing(t)+.034)
    const quarter=t=>mix(trailing(t)+.034,back(t),coupe ? .59 : .81)
    strip(panes,glass,t=>trailing(t)+.034,quarter,.034,.955)
    strip(body,enamel,quarter,back)
    strip(body,chrome,t=>trailing(t)+.034,quarter,0,.034)
    strip(body,trim,t=>trailing(t)+.034,quarter,.955,1)
    if(detail) {
      // Door jambs and headliner hide the inner edge of the sheet metal.
      body.patch(trim,steps(6,t=>{
        const [x,y,z]=side(s,trailing(t)+.023,t)
        return [[x,y,z],[x-s*.048,y-.017,z]]
      }))
      body.patch(trim,steps(6,t=>{
        const [x,y,z]=side(s,slope(t)+.042,t)
        return [[x,y,z],[x-s*.044,y-.024,z]]
      }))
      body.box(trim,s*.647,top-.013,(roofEnd+roofStart)/2,.044,.041,roofEnd-roofStart)
    }
  }
  for(const [z0,z1,dir] of [[doorFront,roofStart,-1],[rear,roofEnd,1]]) {
    const screen=(u,t)=>{
      const z=mix(z0,z1,t),y=mix(shoulder(z)+.075,top,t)
      return [u*glassX(t),y+crown(u)*(mix(.026,.079,t)+.017*Math.sin(pi*t)),
        z+dir*.044*crown(u)*Math.sin(pi*t)]
    }
    const sheet=(part,mat,a,b,l=-1,r=1)=>part.patch(mat,
      steps(detail && b-a>.5 ? 7:1,v=>steps(Math.abs(r-l)<.08?1:n,t=>screen(mix(l,r,t),mix(a,b,v)))))
    sheet(body,trim,0,.039)
    sheet(body,trim,.962,1)
    for(const side of [-1,1]) {
      sheet(body,trim,.039,.962,side*.954,side*.966)
      sheet(body,alloy,.039,.962,side*.966,side*.978)
      sheet(body,trim,.039,.962,side*.978,side)
    }
    sheet(panes,glass,.039,.962,-.954,.954)
    if(detail) {
      // Lift the rear slats above the curved glazing so they remain visible
      // at shallow angles.
      if(dir>0) for(let i=0;i<14;i++) {
        const t=.083+i*.065
        const edge=(v,rise,offset)=>steps(n,u=>{
          const [x,y,z]=screen(.954*(u*2-1),v)
          return [x,y+rise,z+offset]
        })
        const lip=edge(t,.01,.008)
        body.patch(graphite,[lip,edge(t+.014,.006,.003)])
        body.patch(trim,[edge(t-.004,.005,.006),lip])
      }
    }
    const end=dir>0 ? tail : nose
    const zs=dir>0 ? [z0,1.65,1.8,1.94,2.06,2.135,end] : [z0,-1.05,-1.47,-1.61,-1.8,-1.945,-2.06,-2.14,end]
    const deck=(z,u)=>{
      const x=.804-.06*clamp((Math.abs(z)-1.8)/.38,0,1)
      const ridge=dir<0 ? .024*Math.exp(-(((Math.abs(u)-.58)/.13)**2))*Math.sin(pi*(z-z0)/(end-z0)) : 0
      return [u*x,shoulder(z)+.075+.026*crown(u)+ridge,z]
    }
    body.patch(enamel,zs.map(z=>steps(n,t=>deck(z,t*2-1))),dir>0)
    if(detail) for(const s of [-1,1]) {
      body.patch(trim,zs.map(z=>[deck(z,s*.938),deck(z,s*.948)].map(([x,y,v])=>[x,y+.003,v])))
    }
    if(detail && dir<0) for(const s of [-1,1]) {
      for(let i=0;i<6;i++) {
        const z=-.93-.032*i
        body.patch(trim,[z,z-.017].map(v=>steps(6,t=>{
          const [x,y]=deck(v,s*(.14+.55*t))
          return [x,y+.004,v]
        })))
      }
    }
  }
}

function doorPanel(door,s,detail) {
  const cuts=steps(detail?8:2,t=>[mix(doorFront+.004,doorRear-.004,t),rocker+.009])
  sidePanel(door,s,cuts,detail)
  const handle=s*.949
  door.box(black,handle,.754,.58,.019,.068,.201)
  door.box(chrome,handle+s*.012,.766,.58,.022,.028,.178)
  // Exterior mirror and stalk move with the door.
  door.box(trim,s*.9,.946,-.53,.209,.038,.056)
  door.box(trim,s*.995,1.009,-.52,.187,.129,.106,detail ? .022 : 0)
  door.box(alloy,s*.995,1.009,-.466,.157,.095,.009)
  if(!detail)return
  const front=cuts[0][0],rear=cuts.at(-1)[0]
  door.patch(shadowPaint,cuts.map(([z,y])=>[[s*sideX(z,y),y,z],[s*.778,y,z]]))
  door.patch(trim,cuts.map(([z])=>[[s*.804,shoulder(z)+.075,z],[s*.777,.857,z]]))
  for(const z of [front,rear]) {
    const h=shoulder(z),w=sideX(z,h)
    const outline=steps(6,t=>{
      const y=mix(rocker+.009,h,t)
      return [s*sideX(z,y),y,z]
    })
    outline.push([s*(w-.012),h+.033,z],[s*(w-.053),h+.06,z],[s*.804,h+.075,z])
    door.patch(shadowPaint,outline.map(([x,y,v])=>[[x,y,v],[s*.778,Math.min(.859,y),v]]))
  }
  door.box(trim,s*.8,.569,-.02,.055,.583,1.543,.012)
  door.box(leather,s*.768,.654,-.02,.026,.321,1.426,.01)
  door.box(saddle,s*.752,.642,-.05,.013,.164,1.132,.005)
  door.box(rubber,s*.72,.56,-.055,.099,.075,.674,.019)
  door.box(black,s*.753,.743,-.29,.023,.065,.182)
  door.box(alloy,s*.734,.746,-.29,.02,.022,.148)
  door.box(reflector,s*.805,.418,rear+.005,.041,.058,.012)
}

function interior(body,steering) {
  body.box(rubber,0,.18,0,1.584,.079,1.9)
  body.box(trim,0,.46,-.765,1.48,.566,.147)
  body.box(trim,0,.703,-.644,1.538,.243,.319,.055)
  body.box(black,-.40,.78,-.543,.499,.197,.209,.047)
  body.box(graphite,0,.716,-.479,.271,.179,.025,.01)
  for(let i=0;i<4;i++) body.box(trim,0,.762-.015*i,-.465,.228,.009,.006)
  body.box(trim,0,.293,.078,.21,.206,1.35,.031)
  body.box(alloy,0,.397,-.069,.128,.008,.21)
  body.box(black,0,.406,-.069,.048,.009,.161)
  body.box(graphite,0,.457,-.049,.022,.115,.022)
  body.box(leather,0,.528,-.049,.054,.058,.061,.014)
  body.box(trim,0,.574,1.165,1.45,.426,.636,.041)
  body.box(leather,0,.588,.946,1.356,.462,.189,.052)
  // The steering wheel rotates in its own inclined plane.
  for(const x of [-.503,-.297]) {
    body.lathe(x,.793,-.436,[[0,.068],[.008,.063,chrome],[.009,0,black]],20,true)
    body.box(lamp,x,.815,-.424,.004,.047,.006)
  }
  body.box(trim,-.40,.745,-.403,.089,.103,.209,.02)
  steering.lathe(0,0,0,[[-.013,.153],[-.02,.169,leather],[-.012,.182,trim],
    [.011,.182,trim],[.021,.168,leather],[.014,.151,leather],[-.013,.153,trim]],32,true)
  steering.box(alloy,0,0,0,.318,.025,.011)
  steering.box(graphite,0,-.076,0,.031,.167,.015)
  steering.lathe(0,0,0,[[.004,.056],[.023,.046,trim],[.024,0,leather]],20,true)
  // Bolstered buckets with stitched inserts, rails and separate headrests.
  for(const s of [-1,1]) {
    const x=seat(s).x
    body.box(black,x,.257,.087,.461,.087,.529)
    body.box(leather,x,.316,.063,.54,.096,.532,.035)
    body.box(saddle,x,.348,.055,.371,.061,.455,.022)
    body.box(leather,x,.69,.425,.536,.634,.18,.057)
    body.box(saddle,x,.702,.343,.37,.524,.052,.024)
    for(let i=0;i<6;i++) body.box(leather,x,.492+i*.079,.315,.339,.006,.005)
    for(const d of [-1,1]) {
      body.box(leather,x+d*.225,.689,.343,.095,.575,.175,.041)
      body.box(piping,x+d*.193,.701,.263,.005,.481,.007)
      body.box(alloy,x+d*.065,1.024,.421,.015,.117,.014)
    }
    body.box(leather,x,1.126,.426,.317,.18,.135,.043)
  }
}

function plate(body) {
  // Stamped enamel, a raised rolled edge and four recessed fixing screws.
  body.box(rubber,0,.619,2.213,.472,.249,.024,.009)
  body.box(alloy,0,.619,2.223,.458,.237,.028,.007)
  body.box(white,0,.619,2.236,.438,.219,.012,.005)
  for(const x of [-.136,.136]) for(const y of [.526,.71]) {
    body.lathe(x,y,2.242,[[0,.009],[.003,.007,alloy],[.004,0,graphite]],8,true)
  }
  // Miter joins let a single strip form each stroke of the condensed type.
  function pen(mat,points,width,z) {
    const normal=(a,b)=>{
      const x=b[0]-a[0],y=b[1]-a[1],len=Math.hypot(x,y)
      return [-y/len,x/len]
    }
    body.patch(mat,points.map(([x,y],i)=>{
      const before=normal(points[Math.max(0,i-1)],points[Math.max(1,i)])
      const after=normal(points[Math.min(points.length-2,i)],points[Math.min(points.length-1,i+1)])
      const k=width/(2*Math.max(.67,1+before[0]*after[0]+before[1]*after[1]))
      return [-k,k].map(d=>[x+d*(before[0]+after[0]),y+d*(before[1]+after[1]),z])
    }),true)
  }
  function stroke(mat,path,width,offset,base,sx,sy,slant=0,smooth=false) {
    const points=steps(path.length/2-1,(_,j)=>{
      const rise=Number(path[j*2+1])
      return new T.Vector3(offset+(Number(path[j*2])+rise*slant)*sx,base+rise*sy)
    })
    const line=smooth ? new T.CatmullRomCurve3(points).getPoints(3*(points.length-1)) : points
    pen(mat,line.map(p=>[p.x,p.y]),width,2.244)
  }
  const glyphs = [
    ['0008','084856554404','044453524000'],
    ['00284860','1353'],
    ['083468','3430'],
    ['58180602104051534404'],
    ['085824','24445351402001']
  ]
  glyphs.forEach((glyph,i)=>{
    glyph.forEach((path,j)=>stroke(blue,path,.014,(i-2)*.068-.021,.552,.0078,.0132,0,
      (i===0 && j>0) || i===3 || (i===4 && j===1)))
  })
  // Slanted, hand-lettered California script. Short strokes (i dots,
  // crossbars) stay straight while the longer strokes flow into each other.
  const script = [
    ['7748170401205162'],
    ['432403011043413060'],
    ['01044857102051'],
    ['13012041','1617'],
    ['0006697823','0333'],
    ['1403012143441403'],
    ['00143353'],
    ['001424333050'],
    ['13012041','1617'],
    ['432403011043413060']
  ]
  script.forEach((glyph,i)=>{
    const offset=(i-4.5)*.019-.011
    glyph.forEach(path=>stroke(ruby,path,.0036,offset,.681,.0034,.0038,.42,path.length>4))
  })
}

// A swept profile lets the chrome catch the road below, houses at eye level
// and a narrow bright reflection of sky across the top. The ends wrap around
// the rear quarters. Keep the rear lip low and taper its tips into the deck.
function rearTrim(body) {
  const corners=[[-.839,.071],[-.808,.029],[-.773,.008],[-.71,0],[0,0],[.71,0],
    [.773,.008],[.808,.029],[.839,.071]]
  body.patch(graphite,corners.map(([x,inset])=>[
    [x*.89,.21,2.08],[x*.904,.201,2.153-inset],
    [x*.929,.217,2.193-inset],[x*.96,.257,2.207-inset],
    [x,.403,2.229-inset]
  ]),true)
  const sections=[[-.897,-.116],[-.89,-.042],[-.876,-.015],[-.84,-.006],[-.7,0],
    [0,.009],[.7,0],[.84,-.006],[.876,-.015],[.89,-.042],[.897,-.116]]
  const profile=[[.387,2.184],[.387,2.234],[.397,2.25],[.413,2.253],
    [.455,2.254],[.469,2.251],[.477,2.239],[.478,2.179]]
  body.patch(chrome,sections.map(([x,z])=>profile.map(([h,d])=>[x,h,d+z])),true)
  const spoiler=[[-.886,.48],[-.86,.88],[-.8,1],[-.45,1],[0,1],[.45,1],[.8,1],[.86,.88],[.886,.48]]
  const blade=[[.921,2.031],[.947,2.033],[.975,2.088],[.991,2.169],
    [.988,2.195],[.979,2.203],[.933,2.193],[.923,2.182],[.921,2.031]]
  const rows=spoiler.map(([x,w])=>blade.map(([h,d])=>
    [x,.934+(h-.934)*w+.01*(1-x*x),2.176+(d-2.176)*w-.012*x*x]))
  body.patch(trim,rows)
  for(const end of [rows[0],rows.at(-1)]) {
    for(let i=1;i<4;i++)body.quad(trim,end[i-1],end[i],end[7-i],end[8-i])
  }
}

function tailLights(body,s) {
  // One recessed housing for each triplet. Sweep a narrow reveal around
  // its perimeter and sink the lenses just inside its leading edge.
  const ring=(inset,z)=>{
    const rim=[]
    for(let i=0;i<4;i++) {
      const dx=(i===0 || i===3)?1:-1,dy=i<2?1:-1
      for(let j=0;j<=2;j++) {
        const a=(i+j/2)*pi/2
        rim.push([s*.538+dx*.271+(.021-inset)*Math.cos(a),
          .617+dy*.094+(.021-inset)*Math.sin(a),z])
      }
    }
    return [...rim,rim[0]]
  }
  const edge=ring(.004,2.239),lip=ring(.01,2.239)
  body.patch(trim,[ring(0,2.196),edge])
  body.patch(graphite,[edge,lip])
  body.patch(black,[lip,ring(.011,2.204)])
  for(let i=0;i<3;i++) {
    const x=s*(.359+i*.18)
    body.box(black,x,.617,2.201,.179,.209,.024,.009)
    body.box(ruby,x,.617,2.213,.171,.197,.025,.009)
    body.patch(red,steps(6,v=>steps(6,u=>{
      const a=2*u-1,b=2*v-1
      return [x+.077*a,.617+.083*b,2.226+.012*(1-a*a)*(1-b*b)]
    })))
    for(const h of [.627,.559])body.box(ruby,x,h,2.232,.15,.004,.014)
  }
}

function fascia(body,coupe,detail) {
  for(const z of [nose,tail]) {
    const h=shoulder(z),w=sideX(z,h),edge=z===nose ? .255 : .261
    if(detail && z===tail) {
      // Crown the vertical deck below the spoiler. The middle of each
      // section bows out while the ends meet the rear quarter panels.
      const sections=[
        [edge,sideX(z,edge),0],[.36,sideX(z,.36),.009],
        [.617,sideX(z,.617),.002],[.769,sideX(z,.769),.006],
        [.792,sideX(z,.792),.017],[.815,sideX(z,.815),.016],
        [h,w,.011],[h+.033,w-.012,.004],[h+.06,w-.053,.002],[h+.075,.744,0]
      ]
      body.patch(enamel,sections.map(([y,x,bow])=>steps(12,t=>{
        const u=t*2-1
        return [x*u,y,z+(1-u**4)*bow]
      })))
    } else {
      body.patch(enamel,steps(6,t=>{
        const y=mix(edge,h,t),x=sideX(z,y)
        return [[-x,y,z],[x,y,z]]
      }),z===nose)
      body.patch(enamel,[[[-w,h,z],[w,h,z]],
        [[-w+.012,h+.033,z],[w-.012,h+.033,z]],
        [[-w+.053,h+.06,z],[w-.053,h+.06,z]],
        [[-.744,h+.075,z],[.744,h+.075,z]]],z===nose)
    }
    body.patch(enamel,steps(detail?12:6,t=>{
      const u=t*2-1
      return [[u*.744,h+.075,z],[u*.744,h+.075+.026*(1-u*u),z]]
    }),z===tail)
  }
  const bevel=detail ? .014 : 0
  body.box(trim,0,.549,-2.188,1.641,.254,.039,bevel)
  body.box(black,0,.32,-2.173,1.645,.162,.079,bevel)
  body.box(coupe?chrome:trim,0,.409,-2.19,1.718,.076,.134,bevel)
  body.box(trim,0,.257,-2.195,1.682,.051,.112,bevel)
  if(detail) for(let i=0;i<6;i++) body.box(graphite,0,.482+i*.029,-2.213,.729,.01,.019)
  for(const s of [-1,1]) {
    if(coupe) for(const x of [.504,.704]) {
      body.lathe(s*x,.558,-2.199,[[0,.104],[-.019,.095,alloy],[-.024,.087,chrome],
        [-.021,.075,graphite],[-.026,0,lamp]],detail?24:10,true)
    }
    else body.box(lamp,s*.61,.55,-2.211,.363,.162,.022)
    body.box(amber,s*.733,.327,-2.221,.141,.045,.031,bevel)
  }
  body.box(trim,0,.619,2.164,1.688,.285,.071,bevel)
  if(coupe && detail)rearTrim(body)
  else {
    body.box(graphite,0,.315,2.152,1.61,.237,.123,detail ? .047 : 0)
    body.box(coupe?chrome:trim,0,.432,2.19,1.763,.099,.132,bevel)
  }
  if(coupe && !detail) {
    body.box(black,0,.948,2.091,1.705,.056,.179,bevel)
    body.box(trim,0,.981,2.111,1.764,.052,.176,bevel)
  }
  if(detail) {
    body.box(alloy,0,.774,2.19,1.651,.012,.013)
    body.box(black,0,.386,2.224,1.687,.012,.019)
    plate(body)
  } else body.box(white,0,.621,2.209,.434,.219,.021)
  for(const s of [-1,1]) {
    if(detail)tailLights(body,s)
    else for(let i=0;i<3;i++) {
      const x=s*(.359+i*.18)
      body.box(ruby,x,.617,2.213,.171,.197,.025)
      body.box(red,x,.617,2.226,.155,.168,.012)
    }
    body.lathe(s*.648,.285,2.19,[[0,.067],[.092,.067,alloy],[.1,.063,chrome],
      [.101,.056,chrome],[.074,.054,rubber],[.073,0,black]],detail?24:10,true)
  }
}

export function bodywork(variant,detail) {
  const body=new Part(),panes=detail?new Part():body
  const doors=new Map(),windows=new Map(),steering=new Part()
  const coupe=variant===0
  body.box(black,0,.399,-1.469,1.366,.494,1.31)
  body.box(black,0,.431,1.469,1.366,.43,1.31)
  body.box(black,0,.196,0,1.46,.074,1.92)
  for(const s of [-1,1]) {
    doors.set(s,detail?new Part():body)
    windows.set(s,detail?new Part():body)
    sides(body,s,detail)
    doorPanel(doors.get(s),s,detail)
    if(!detail) for(const z of [-axle,axle]) wheel(body,s*track,radius,z,s,false)
  }
  canopy(body,panes,doors,windows,coupe,detail)
  fascia(body,coupe,detail)
  if(variant===2) {
    body.box(trim,0,1.5,.25,.637,.056,.202)
    body.box(lamp,0,1.59,.25,.59,.158,.186,detail ? .018 : 0)
    if(detail) for(const s of [-1,1]) for(let i=0;i<16;i++) {
      doors.get(s).box(black,s*.942,.59+(i%2)*.091,(i-7.5)*.091,.009,.091,.091)
    }
  }
  if(!detail)return body.geometry()
  interior(body,steering)
  for(const s of [-1,1]) {
    doors.set(s,doors.get(s).geometry().translate(-s*hinge,0,-doorFront))
    windows.set(s,windows.get(s).geometry().translate(-s*hinge,0,-doorFront))
  }
  return {body:body.geometry(),panes:panes.geometry(),doors,windows,steering:steering.geometry()}
}
