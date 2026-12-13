import * as T from 'three'
import {wagonDetail} from './wagon-detail.js'
import {roadsterLine} from './roadster-line.js'
import {roadsterFascia} from './roadster-fascia.js'
import {roadsterDeck} from './roadster-deck.js'
import {roadsterCabin} from './roadster-cabin.js'
import {roadsterWheel} from './roadster-wheel.js'

// Metres, with the car facing -Z. The same hard points drive both detail
// levels, the suspension and the opening sequence.
export const radius = .342, track = .829, axle = 1.38
export const hinge = .89, doorFront = -.8, doorRear = .76
export const seat = side => ({ x: side*.40, y: .44, z: .18 })

// Per-vertex finish channels are roughness, metalness and emission. Negative
// emission tags paint, lamps, raised type, registration, timber and rubber.
function finish(color, roughness=.68, metalness=0, emission=0) {
  return [...new T.Color(color).toArray(),roughness,metalness,emission]
}
const enamel = finish(0xffffff,.22,.32,-1), shadowPaint = finish(0xbdb8b5,.3,.22,-1)
const chrome = finish(0xd8d5cc,.135,.93), alloy = finish(0xaca99f,.235,.77)
const graphite = finish(0x45464c,.32,.62), rubber = finish(0x16171b), black = finish(0x090a0e)
const tire = finish(0x302d29,.72), tread = finish(0x23221f,.83), trim = finish(0x22242a,.33,.18)
const leather = finish(0x463733,.6), saddle = finish(0x805743,.68), piping = finish(0xb79265,.56)
const pillarVinyl = finish(0x292728,.78)
const red = finish(0xb00f0b,.13,.08,-2), ruby = finish(0x4a050b,.18,.12,.03)
const reflector = finish(0xcc121a,.25,.15,.18)
const amber = finish(0xe65e0c,.28,.13,.36), lamp = finish(0xfff4d2,.19,.32,.66)
const white = finish(0xf0e9cf,.68,0,-5), blue = finish(0x152534,.68,0,-4)
const glass = finish(0x1a2e3c,.12,.15), led = finish(0xf21529,.15,.11,-3)
// Opaque windows and wheel faces only on the two distant meshes. Their
// finish tags select filtered reflections and radial detail in car.js.
const tint=finish(0x213343,.12,.15,-9), rimFace=finish(0xa6a9a7,.25,.52,-10)
const running = finish(0xddeeff,.16,.15,.87)
const grille = finish(0x10131b,.42,.31)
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
  roundEnds(rearOnly=false){
    const p=this.positions
    for(let i=0;i<p.length;i+=3){
      if(rearOnly && p[i+2]<0)continue
      const x=Math.abs(p[i]),z=Math.abs(p[i+2])
      if(z<1.82)continue
      const turn=T.MathUtils.smoothstep(z,1.82,2.17)
      const side=T.MathUtils.smoothstep(x,.51,.95)
      p[i+2]-=Math.sign(p[i+2])*.048*side*turn
      // At close range the coupe has a separate stamped crown. Keep the
      // lamp centres level with their reflector coordinates in car.js.
      if(!rearOnly)p[i+1]-=.014*turn*side
    }
  }
  geometry() {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    g.setAttribute('finish',new T.Float32BufferAttribute(this.finishes,3))
    if(this.uv) g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    return g
  }
}

// At the middle distance a few centimetres occupy at most a pixel.
// Keep the visible face of thin trim at its original depth, including
// all paint and emission tags. Cast housings remain three dimensional.
class Exterior extends Part {
  // Support the middle of the stamped grille and bumper before wrapping
  // both corners around the flanks. Bend the trim along with the shell.
  constructor(horizon=false){
    super()
    this.horizon=horizon
  }
  patch(mat,rows,reverse){
    if(rows[0].length===2 && rows.every(([a,b])=>Math.abs(a[2])>1.92 && Math.abs(a[0]-b[0])>1.24)){
      const span=this.horizon || rows.length===2 ?[0,.5,1]:[0,.2,.8,1]
      rows=rows.map(([a,b])=>span.map(t=>a.map((v,i)=>mix(v,b[i],t))))
    }
    super.patch(mat,rows,reverse)
  }
  geometry(){
    this.roundEnds()
    return super.geometry()
  }
  box(mat,x,y,z,w,h,d,bevel=0){
    if(y>1.5 && Math.max(w,d)<.2){
      // The low roof-rack feet are mostly hidden under the long rails.
      this.quad(mat,[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z])
      this.quad(mat,[x,y-h/2,z-d/2],[x,y+h/2,z-d/2],[x,y+h/2,z+d/2],[x,y-h/2,z+d/2])
    }else if(y>1.5 && Math.max(w,d)>.9){
      // Keep a top glint and the two-sided web on each luggage rail.
      const a=w/2,b=h/2,c=d/2
      this.quad(mat,[x-a,y+b,z-c],[x-a,y+b,z+c],[x+a,y+b,z+c],[x+a,y+b,z-c])
      if(w>d)this.quad(mat,[x-a,y-b,z],[x+a,y-b,z],[x+a,y+b,z],[x-a,y+b,z])
      else this.quad(mat,[x,y-b,z-c],[x,y+b,z-c],[x,y+b,z+c],[x,y-b,z+c])
    }else if(Math.abs(z)>2.15 && d<.055){
      const Z=z+Math.sign(z)*d/2
      this.quad(mat,[x-w/2,y-h/2,Z],[x+w/2,y-h/2,Z],[x+w/2,y+h/2,Z],[x-w/2,y+h/2,Z])
    }else if(Math.abs(x)>.88 && w<.078){
      const X=x+Math.sign(x)*w/2
      this.quad(mat,[X,y-h/2,z-d/2],[X,y+h/2,z-d/2],[X,y+h/2,z+d/2],[X,y-h/2,z+d/2])
    }else super.box(mat,x,y,z,w,h,d,bevel)
  }
}

function wheel(part,x,y,z,s,detail,variant) {
  if(detail && variant===3)return roadsterWheel(roadsterKit,part,x,y,z,s)
  if(detail && variant===2)return estate.wheel(part,x,y,z,s,detail)
  const lathe=(profile,n=40) => part.lathe(x,y,z,profile.map(([d,r,m])=>[d*s,r,m]),n)
  if(!detail) {
    // The fleet material resolves the sidewall, rolled rim and hub on
    // one swept face. Spend the saved ring on a rounder rolling outline.
    lathe([[-.106,0],[-.106,radius,tire],[.102,radius,tread],[.125,0,rimFace]],20)
    return
  }
  lathe([
    [-.122,0],[-.122,.308,tread],[-.115,.328,tire],[-.096,.34,tire],[-.084,radius,tread],
    // A continuous inner shoulder on the sport tyre leaves the two
    // outboard rain channels and the 40-section contact profile intact.
    ...(variant ? [[-.058,radius,tread],[-.054,.335,rubber],[-.048,.335,black],[-.044,radius,rubber]] : []),
    [-.007,radius,tread],[-.004,.335,rubber],[.004,.335,black],[.007,radius,rubber],
    [.044,radius,tread],[.048,.335,rubber],[.054,.335,black],[.058,radius,rubber],
    [.084,radius,tread],[.099,.339,tread],[.113,.329,tire],[.121,.311,tire],[.125,.29,tire],
    [.126,.283,tread],[.125,.278,tire],[.122,.25,tire],[.12,.246,rubber],[.12,.231,tire],
    [.127,.227,chrome],[.131,.221,chrome],[.127,.215,alloy],[.108,.207,chrome],
    [.082,.206,graphite],[.06,.191,black],[.059,0,black]
  ])
  lathe([[.06,.178],[.069,.171,alloy],[.07,.098,graphite],[.073,0,black]],28)
  const count=5
  for(let i=0;i<count;i++) {
    const angle=i*2*pi/count
    const point=(r,a,depth)=>[depth,r*Math.sin(angle+a),r*Math.cos(angle+a)]
    if(variant) {
      // Wide swept silver blades on the commuter.
      const face=(r,a,w,d)=>[point(r,a-w,.091),point(r,a-w,d-.008),point(r,a,d),
        point(r,a+w,d-.008),point(r,a+w,.091)]
      part.patch(alloy,[face(.047,0,.57,.112),face(.139,.21,.35,.126),face(.212,.39,.253,.116)])
    } else for(const d of [-1,1]) {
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
      part.quad(graphite,inner,outer,point(.207,.165*d,.086),point(.055,.045*d,.084))
      part.quad(graphite,hub,edge,point(.207,.29*d,.086),point(.06,.42*d,.084))
    }
    part.lathe(0,.042*Math.sin(angle),.042*Math.cos(angle),[[.105,.011],[.115,.009,chrome],[.116,0,graphite]],6)
  }
  lathe([[.093,.071],[.106,.061,alloy],[.107,.031,alloy],[.114,.029,chrome],[.115,0,trim]],20)
}

export function wheelGeometry(variant=0) {
  const part = new Part()
  wheel(part,0,0,0,1,true,variant)
  const geometry=part.geometry()
  const {position,normal}=geometry.attributes
  // The diagonal split of each lathed quad biases the two edges of a
  // tread rib in opposite directions. Remove that tangential component
  // so neither the split nor the closing seam glints once per revolution.
  // Keep the hard radial edges on the grooves and the raised mouldings.
  const n=new T.Vector3()
  for(let i=0;i<position.count;i++){
    const y=position.getY(i),z=position.getZ(i),r2=y*y+z*z
    if(r2<.23*.23)continue
    n.fromBufferAttribute(normal,i)
    const scale=(y*n.y+z*n.z)/r2
    n.set(n.x,y*scale,z*scale).normalize()
    normal.setXYZ(i,n.x,n.y,n.z)
  }
  return geometry
}

// A curved shoulder rises over each wheel, then sweeps back into the deck.
// Matching offsets on both sides of each shut line keep the door flush.
const nose = -2.185, tail = 2.18, rocker = .268
const arch = .399, bottom = .183
const roadsterKit={finish,enamel,shadowPaint,chrome,alloy,graphite,rubber,black,trim,tint,
  led,grille,glass,steps,mix,clamp,seat,axle,hinge,doorFront,doorRear,radius,nose,tail,
  red,ruby,reflector,amber,lamp,white,blue,running,tire,tread,rimFace}
const cabrillo=roadsterLine(axle,arch,radius)
const estate = wagonDetail({finish,chrome,alloy,graphite,trim,black,rubber,tire,tread,
  amber,reflector,led,lamp,radius,axle,arch})
function width(z) {
  return .94 + .024*Math.exp(-(((Math.abs(z)-axle)/.46)**2))
    - .105*(clamp((Math.abs(z)-1.76)/.425,0,1)**2)
}
// The wheel centres and cabin hard points stay fixed. Derive every panel
// meeting the beltline from one continuous profile for each body style.
function profile(variant,hero=false) {
  if(variant===3)return cabrillo
  const coupe=variant===0,wagon=variant===2
  const [rear,roofStart,roofEnd,top,post,taper] = coupe
    ? [1.53,-.174,.623,1.316,.511,.135]
    : wagon ? [2.004,-.296,1.698,1.462,.692,.083]
            : [1.682,-.115,.96,1.366,.633,.158]
  function shoulder(z) {
    const drop = clamp((-z-1.61)/.58,0,1)**2
    if(coupe)return .825+.018*z-.08*drop
    if(wagon)return .898+.012*z-.042*drop
    return .85+.043*z-.095*drop-.033*clamp((z-1.72)/.46,0,1)**2
  }
  function sideX(z,y) {
    const archDistance = Math.hypot(Math.abs(z)-axle,Math.max(0,y-radius))
    const flare = .013*(1-T.MathUtils.smoothstep(archDistance,arch,.50))
    if(hero) {
      // A broad upper shoulder and an inward return into the sill.
      // Keep this section continuous across both shut lines.
      const shoulderRoll=.025*T.MathUtils.smoothstep(y,.47,.72)
      const lowerReturn=.047*(1-T.MathUtils.smoothstep(y,.24,.57))
      const tuck=.033*T.MathUtils.smoothstep(y,.69,.89)
      return width(z)+flare+shoulderRoll-lowerReturn-tuck
    }
    // The pressed crease faces slightly upward along the coupe's beltline.
    // It reflects the opposite curb, then the windows above that curb.
    const waist = coupe ? .017*Math.exp(-(((y-.638)/.115)**2))
                        : .009*Math.exp(-(((y-.723)/.098)**2))
    if(wagon)return width(z) + flare - .032*((y-.645)/.486)**2
    const crease = coupe ? 0 : .017*Math.exp(-(((y-.52-.049*z)/.116)**2))
    return width(z) - .063*((y-.656)/.472)**2 + flare + waist - crease
  }
  return {coupe,wagon,hero,rear,roofStart,roofEnd,top,post,taper,shoulder,sideX}
}
function sidePanel(part,s,cuts,detail,shape) {
  const {shoulder,sideX}=shape
  const rows = cuts.map(([z,base]) => {
    const h=shoulder(z)
    const side=(detail ? [0,.12,.38,.62,.78,.90,1] : [0,.65,1]).map(t=>{
      const y=mix(base,h,t)
      return [s*sideX(z,y),y,z]
    })
    const w=sideX(z,h),end=.804-.06*clamp((Math.abs(z)-1.8)/.38,0,1)
    if(!detail)return [...side,[s*(w-.029),h+.048,z],[s*end,h+.075,z]]
    return [...side,[s*(w-.012),h+.033,z],[s*(w-.053),h+.06,z],[s*end,h+.075,z]]
  })
  part.patch(enamel,rows,s<0)
  if(shape.wagon)estate.siding(part,s,cuts,shape,detail)
  if(detail && (shape.coupe||shape.roadster)) {
    // A folded hem along each door edge turns the reflection down into
    // the narrow rubber seal. The door's half stays on its hinge.
    for(const edge of [rows[0],rows.at(-1)]) {
      const z=edge[0][2]
      if(Math.min(Math.abs(z-doorFront),Math.abs(z-doorRear))>.006)continue
      const inward=edge===rows[0]?1:-1
      const folded=edge.map(([x,y,z],i)=>{
        const fall=T.MathUtils.smoothstep(i,5,9)
        return [x-s*.006*(1-fall),y-.006*fall,z-inward*.002]
      })
      part.patch(shadowPaint,[edge,folded],s*inward>0)
      part.patch(rubber,[folded,folded.map(([x,y,z])=>[x-s*.005,y-.004,z-inward*.002])],s*inward>0)
    }
  }
}
function sides(part,s,detail,shape) {
  const {shoulder,sideX,coupe,wagon}=shape
  for(const center of [-axle,axle]) {
    const arc = steps(detail?24:wagon?8:10,t=>[center-arch*Math.cos(pi*t),radius+arch*Math.sin(pi*t)])
    const cuts = [[center-arch-.025,bottom],...arc,[center+arch+.025,bottom]]
    const panel = center<0 ? [
      [nose,.255],[-2.14,.23],[-2.06,.204],[-1.945,bottom],...cuts,[-.9,bottom],[doorFront-.005,bottom]
    ] : [[doorRear+.005,bottom],[.89,bottom],...cuts,[1.94,bottom],[2.06,.208],[2.135,.24],[tail,.261]]
    sidePanel(part,s,panel,detail,shape)
    // Roll the arch edge inwards. The tub behind the lip stays dark even
    // with the front wheels on full lock.
    const lip = cuts.map(([z,y]) => {
      const x=sideX(z,y)
      const dz=.012*(center-z)/arch,dy=-.012*Math.max(0,y-radius)/arch
      return [[s*x,y,z],[s*(x+.003),y+dy,z+dz],[s*(x-.018),y+dy,z+dz]]
    })
    if(detail)part.patch(wagon?trim:shadowPaint,lip,s>0)
    if(detail && coupe && center<0){
      // At full droop a low sightline can pass over the engine block
      // straight through both wheel wells. Close the tub behind the tyre.
      const lining=cuts.slice(1,-1).map(([z,y])=>[[s*.65,.34,z],[s*.65,y,z]])
      part.patch(black,lining,s<0)
    }
    if(detail && shape.hero){
      // Polished folded lip over a charcoal gasket. Follow the arch on
      // both sides of the flare instead of drawing a flat circular decal.
      const line=r=>cuts.map(([z,y])=>{
        const v=z+(z-center)*r/arch,h=y+Math.max(0,y-radius)*r/arch
        return [s*(sideX(v,h)+.006),h,v]
      })
      const bead=line(.007)
      part.patch(alloy,[line(-.004),bead],s>0)
      part.patch(trim,[bead,line(.012)],s>0)
    }
    part.patch(black,lip.map(row=>[row[detail?2:0],[s*.65,row[2][1],row[2][2]]]))
    if(wagon) {
      // Wide, unpainted stone guards along the wheel cutouts.
      part.patch(trim,cuts.map(([z,y])=>[0,.051].map(r=>{
        const a=z+r*(z-center)/arch,b=y+r*Math.max(0,y-radius)/arch
        return [s*(sideX(a,b)+.014),b,a]
      })),s<0)
    }
    if(detail && coupe) {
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
  part.box(coupe||wagon||shape.roadster?trim:enamel,s*.907,coupe ? .202 : .216,0,.075,wagon ? .107 : .075,1.97)
  part.box(wagon?graphite:alloy,s*.946,.231,0,.01,wagon ? .047 : .012,1.963)
  if(detail) {
    // Recessed cooling slots aft of the front arch.
    if(coupe)for(let i=0;i<3;i++) {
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

// The stamped blades track the curved backlight. Leave a clear gap above
// the traces and fold the trailing edge down to catch a thin line of sky.
function backlightLouvers(body,screen) {
  const anodized=finish(0x343940,.33,.18)
  for(let i=0;i<8;i++){
    const t=.108+.112*i
    const blade=(lift,depth)=>steps(6,u=>{
      const [x,y,z]=screen(.94*(2*u-1),t)
      return [x,y+lift,z+depth]
    })
    const edge=blade(.01,.076)
    body.patch(anodized,[blade(.009,.009),blade(.016,.052),edge],true)
    body.patch(trim,[edge,blade(.001,.077)],true)
  }
  // Two outer channels and a centre stay support the vanes. The lower
  // flange sits in the dark ceramic border on either side of the pane.
  for(const u of [-.94,0,.94]){
    body.patch(trim,steps(9,t=>{
      const [x,y,z]=screen(u,.043+t*.909)
      const w=u?.008:.005
      return [[x-w,y-.003,z],[x-w,y+.012,z+.023],[x+w,y+.012,z+.023],[x+w,y-.003,z]]
    }))
  }
}

function canopy(body,panes,doors,windows,shape,detail) {
  const {coupe,wagon,shoulder,rear,roofStart,roofEnd,top,post,taper}=shape
  const paneGlass=detail?glass:tint
  const n=detail?12:6
  const crown=u=>1-u*u
  const glassX=(t,z=0)=>.804-taper*t+.017*Math.sin(pi*t)-.06*clamp((z-1.8)/.38,0,1)
  const side=(s,z,t)=>[s*glassX(t,z),mix(shoulder(z)+.075,top,t),z]
  const bulge=coupe ? .021 : wagon ? .011 : .055
  const roof=(u,t)=>[u*glassX(1),top+(.079+bulge*Math.sin(pi*t))*crown(u),mix(roofStart,roofEnd,t)]
  body.patch(enamel,steps(detail?7:3,t=>steps(n,v=>roof(v*2-1,t))),true)
  if(detail) {
    body.patch(trim,steps(4,t=>steps(n,v=>{
      const [x,y,z]=roof(v*2-1,t)
      return [x,y-.017,z]
    })))
  }
  for(const s of [-1,1]) {
    const door=doors.get(s), window=windows.get(s)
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
    strip(window,paneGlass,t=>slope(t)+.061,t=>trailing(t)-.023,.034,.968)
    strip(door,chrome,t=>slope(t)+.061,t=>trailing(t)-.023,0,.034)
    strip(door,trim,t=>trailing(t)-.023,trailing)
    strip(body,trim,t=>slope(t)+.061,t=>trailing(t)-.023,.968,1)
    const pillar=t=>trailing(t)+(coupe ? .034 : .069)
    strip(body,trim,trailing,pillar)
    const quarter=t=>mix(pillar(t),back(t),coupe ? .59 : wagon ? .86 : .77-.095*t)
    if(wagon) {
      const cargo=t=>mix(1.412,1.309,t)
      strip(panes,paneGlass,pillar,cargo,.034,.955)
      strip(body,trim,cargo,t=>cargo(t)+.062)
      strip(panes,paneGlass,t=>cargo(t)+.062,quarter,.034,.955)
      if(detail) {
        // Return the far pillar into the cabin. A single flat strip can
        // look like a rod sticking out of the wiper through the back glass.
        body.patch(rubber,steps(6,t=>{
          const [x,y,z]=side(s,cargo(t),t)
          return [[x,y,z],[x-s*.036,y,z+.01],[x-s*.036,y,z+.052],[x,y,z+.062]]
        }),s<0)
        body.patch(rubber,steps(6,t=>{
          const [x,y,z]=side(s,back(t),t)
          return [[x,y,z],[x-s*.051,y,z-.029],[x-s*.051,y,quarter(t)]]
        }),s<0)
      }
    } else strip(panes,paneGlass,pillar,quarter,.034,.955)
    strip(body,enamel,quarter,back)
    strip(body,chrome,pillar,quarter,0,.034)
    strip(body,trim,pillar,quarter,.955,1)
    if(detail) {
      // Door jambs and headliner hide the inner edge of the sheet metal.
      body.patch(trim,steps(6,t=>{
        const [x,y,z]=side(s,trailing(t)+.023,t)
        return [[x,y,z],[x-s*.048,y-.017,z]]
      }))
      body.patch(shape.hero?pillarVinyl:trim,steps(6,t=>{
        const [x,y,z]=side(s,slope(t)+.042,t)
        if(shape.hero)return [[x,y,z],[x-s*.017,y-.006,z+.012],
          [x-s*.044,y-.023,z+.013],[x-s*.051,y-.031,z-.017]]
        return [[x,y,z],[x-s*.044,y-.024,z]]
      }),s>0 && shape.hero)
      body.box(trim,s*(glassX(1)-.022),top-.013,(roofEnd+roofStart)/2,.044,.041,roofEnd-roofStart)
    }
  }
  if(wagon) {
    estate.rack(body,detail)
  } else if(!coupe) {
    body.patch(grille,steps(detail?6:2,t=>steps(n,v=>{
      const [x,y,z]=roof((v*2-1)*.81,.12+t*.66)
      return [x,y+.009,z]
    })),true)
  }
  for(const [z0,z1,dir] of [[doorFront,roofStart,-1],[rear,roofEnd,1]]) {
    const screen=(u,t)=>{
      const z=mix(z0,z1,t),y=mix(shoulder(z)+.075,top,t)
      const curved=coupe && dir>0
      return [u*glassX(t,z),y+crown(u)*(mix(.026,.079,t)+(curved ? .035 : .017)*Math.sin(pi*t)),
        z+dir*(curved ? .073 : .044)*crown(u)*Math.sin(pi*t)]
    }
    const segments=detail?7:dir<0?4:3
    const sheet=(part,mat,a,b,l=-1,r=1)=>part.patch(mat,
      steps(b-a>.5 ? segments:1,v=>steps(Math.abs(r-l)<.08?1:n,t=>screen(mix(l,r,t),mix(a,b,v)))),
      !detail && dir<0)
    sheet(body,trim,0,.039)
    sheet(body,trim,.962,1)
    for(const side of [-1,1]) {
      if(wagon && dir>0)sheet(body,rubber,.039,.962,side*.925,side*.954)
      if(detail){
        sheet(body,trim,.039,.962,side*.954,side*.966)
        sheet(body,alloy,.039,.962,side*.966,side*.978)
        sheet(body,trim,.039,.962,side*.978,side)
      }else sheet(body,trim,.039,.962,side*.954,side)
    }
    const start=panes.positions.length/3
    const paneWidth=wagon && dir>0 ? .925 : .954
    sheet(panes,paneGlass,.039,.962,-paneWidth,paneWidth)
    if(detail) {
      // Give only the backlight the full UV rectangle. This keeps the
      // heated traces on the curved glass, with no floating strips.
      if(dir>0 && (coupe || wagon)) {
        panes.uv=new Float32Array(2*panes.positions.length/3)
        for(let i=start;i<panes.positions.length/3;i++){
          panes.uv[i*2]=(i-start)%(n+1)/n
          panes.uv[i*2+1]=Math.floor((i-start)/(n+1))/segments
        }
        for(const pane of windows.values())pane.uv=new Float32Array(2*pane.positions.length/3)
      }
      if(dir>0 && coupe) {
        if(!shape.hero)backlightLouvers(body,screen)
        // Recessed parcel shelf and two inset speaker grilles behind the
        // rear seats, visible through the clear part of the backlight.
        body.box(trim,0,.807,1.297,1.487,.093,.451,.018)
        for(const s of [-1,1]) {
          body.box(graphite,s*.424,.855,1.285,.302,.012,.192,.004)
          body.box(black,s*.424,.862,1.285,.281,.005,.169)
        }
      }
      if(dir>0 && wagon) {
        body.patch(trim,steps(9,t=>[0,.028].map(h=>{
          const [x,y,z]=screen(-.087+.843*t,.125+.118*t+h)
          return [x,y,z+.018]
        })))
        body.box(trim,-.063,1.069,2.012,.077,.049,.057,.012)
      }
    }
    const end=dir>0 ? tail : nose
    const zs=dir>0 ? [z0,...[1.65,1.8,1.94,2.06,2.135].filter(z=>z>z0),end] : [z0,-1.05,-1.47,-1.61,-1.8,-1.945,-2.06,-2.14,end]
    const deck=(z,u)=>{
      const x=.804-.06*clamp((Math.abs(z)-1.8)/.38,0,1)
      const crownHeight=dir<0 ? .024 : detail && coupe ? .014 : 0
      const offset=dir>0 ? .81 : coupe ? .58 : .78
      const ridge=dir>0 && Math.abs(u)===1 ? 0 :
        crownHeight*Math.exp(-(((Math.abs(u)-offset)/.13)**2))*Math.sin(pi*(z-z0)/(end-z0))
      return [u*x,shoulder(z)+.075+.026*crown(u)+ridge,z]
    }
    const deckCuts=detail?zs:zs.filter((z,i)=>!i || z===end || Math.abs(z)===1.8 || Math.abs(z)===2.06 || z===-1.47)
    body.patch(enamel,deckCuts.map(z=>steps(n,t=>deck(z,t*2-1))),dir>0)
    if(detail) for(const s of [-1,1]) {
      body.patch(trim,zs.map(z=>[deck(z,s*.938),deck(z,s*.948)].map(([x,y,v])=>[x,y+.003,v])))
    }
    if(detail && dir<0 && coupe) for(const s of [-1,1]) {
      for(let i=0;i<6;i++) {
        const z=-.93-(shape.hero?.036:.032)*i
        if(shape.hero) {
          // Pressed louver with a shadowed mouth facing the windscreen.
          // Follow the hood crown so the slot ends meet the stamping.
          const cuts=[0,.09,.5,.91,1]
          const blade=(offset,lift)=>cuts.map(u=>{
            const [x,y,v]=deck(z+offset,s*(.18+.49*u))
            return [x,y+.002+lift*Math.sin(pi*u)**.45,v]
          })
          const crest=blade(.002,.005)
          body.patch(enamel,[blade(-.013,0),crest],s>0)
          body.patch(trim,[crest,blade(.004,0)],s>0)
          continue
        }
        body.patch(trim,[z,z-.017].map(v=>steps(6,t=>{
          const [x,y]=deck(v,s*(.14+.55*t))
          return [x,y+.004,v]
        })))
      }
    }
  }
}

// The glass and the camera-view insert use the same outward-facing pivot.
export function mirrorPose(variant,s=-1) {
  return {x:s*.995,y:1.009+profile(variant).shoulder(-.53)-.816,z:-.458,yaw:-s*.31}
}

function mirrorHousing(door,s,detail,shape) {
  const {x,y,z,yaw}=mirrorPose(shape.coupe?0:shape.wagon?2:shape.roadster?3:1,s)
  const point=(u,v,d)=>[x+Math.cos(yaw)*u+Math.sin(yaw)*d,y+v,z+Math.cos(yaw)*d-Math.sin(yaw)*u]
  const cap=shape.coupe||shape.wagon?trim:enamel
  if(!detail){
    // Taper from the rear-facing mirror to its nose, around the same
    // pivot as the glass on the opening door.
    const rim=(w,h,d)=>[point(-w,-h,d),point(w,-h,d),point(w,h,d),point(-w,h,d)]
    const shell=rim(.094,.061,0),nose=rim(.063,.039,-.108)
    door.quad(trim,[s*.795,y-.077,-.53],[s*.951,y-.077,-.53],
      [s*.951,y-.036,-.53],[s*.795,y-.036,-.53])
    door.patch(cap,[[...nose,nose[0]],[...shell,shell[0]]])
    door.quad(cap,...nose.reverse())
    door.quad(alloy,...shell)
    return
  }
  // Taper the stalk into the underside of the cast shell.
  door.patch(trim,[[.794,-.072,.05],[.86,-.069,.028],[.947,-.046,.032]].map(([u,h,r])=>
    steps(8,t=>[s*u,y+h+r*.65*Math.cos(2*pi*t),-.526+r*Math.sin(2*pi*t)])))
  const ring=(w,h,r,d)=>{
    const row=[]
    for(let i=0;i<4;i++)for(let k=0;k<=3;k++){
      const a=(i+k/3)*pi/2
      const dx=(i===0||i===3)?1:-1,dy=i<2?1:-1
      row.push(point(dx*(w-r)+r*Math.cos(a),dy*(h-r)+r*Math.sin(a),d))
    }
    return [...row,row[0]]
  }
  const shell=ring(.098,.064,.022,-.031),lip=ring(.094,.061,.02,.001)
  const glass=ring(.082,.049,.014,-.003)
  door.patch(cap,[ring(.013,.009,.006,-.124),ring(.077,.043,.031,-.101),
    ring(.095,.061,.026,-.071),shell])
  door.patch(trim,[shell,lip,ring(.084,.051,.016,.003),glass])
  for(const [mat,row] of [[alloy,glass],[cap,ring(.013,.009,.006,-.124)]]){
    for(let i=1;i<15;i+=2)door.quad(mat,row[0],row[i],row[i+1],row[i+2])
  }
}

function doorPanel(door,s,detail,shape) {
  const {sideX,shoulder,wagon,coupe}=shape
  const cuts=steps(detail?8:2,t=>[mix(doorFront+.004,doorRear-.004,t),rocker+.009])
  sidePanel(door,s,cuts,detail,shape)
  if(shape.roadster){
    mirrorHousing(door,s,detail,shape)
    roadsterDoor(door,s,cuts,detail,shape)
    return
  }
  if(detail && shape.hero) {
    // The painted rocker spear ends at the door gap and travels with it.
    const line=offset=>cuts.map(([z])=>{
      const y=.35+.041*z+.046*Math.max(0,z-.39)+offset
      return [s*(sideX(z,y)+.008),y,z]
    })
    door.patch(trim,[line(-.031),line(.038)],s>0)
    door.patch(graphite,[line(.052),line(.063)],s>0)
  }
  const handle=s*.949
  if(coupe)door.box(black,handle,.754,.58,.019,.068,.201)
  if(wagon)estate.pull(door,s,.58,detail,shape)
  else door.box(coupe?chrome:enamel,handle+s*.012,.766,.58,.029,.031,.178)
  if(wagon)door.box(trim,s*.908,.342,-.019,.064,.144,1.545,.02)
  // Exterior mirror and stalk move with the door.
  mirrorHousing(door,s,detail,shape)
  if(!detail)return
  const front=cuts[0][0],rear=cuts.at(-1)[0]
  door.patch(shadowPaint,cuts.map(([z,y])=>[[s*sideX(z,y),y,z],[s*.778,y,z]]))
  // Matte interior weatherstrip. The exterior chrome is a separate strip
  // above it and should not send the sun directly through the back window.
  door.patch(coupe||wagon?rubber:trim,cuts.map(([z])=>[[s*.804,shoulder(z)+.075,z],[s*.777,.857,z]]))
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

function interior(body,steering,shape) {
  if(shape.wagon)estate.bench(body)
  else if(!shape.coupe) {
    const cloth=finish(0x38414f,.77)
    body.box(trim,0,.807,1.338,1.501,.099,.64,.023)
    body.box(cloth,0,.774,1.028,1.4,.33,.192,.041)
    for(const s of [-1,1])body.box(cloth,s*.416,1.002,1.075,.343,.177,.138,.052)
  }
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

function plate(body,coupe) {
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
  if(coupe)glyphs.forEach((glyph,i)=>{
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

// Station lines through the shut edge, the shoulder roll and the return at
// the corners. Match the side panel cuts, including the small flare over
// the tail lamps. All rear trim is wrapped with the metal in roundEnds.
function trunk(body,shape) {
  const {sideX,shoulder}=shape
  const h=shoulder(tail),w=sideX(tail,h)
  const flank=t=>mix(.261,h,t)
  const rows=[
    [flank(0),.012],[flank(.12),.014],[flank(.38),.012],
    [flank(.62),.012],[flank(.78),.012],[.766,.012],
    [.777,.023],[.787,.026],[flank(.9),.024],
    [h,.022,w],[h+.033,.017,w-.012],[h+.06,.009,w-.053],[h+.075,0,.744]
  ]
  // A shallow crown across the lid rolls sharply into the last 25 mm.
  const point=([y,bow,x=sideX(tail,y)],u)=>[u*x,y,tail+bow*(1-.26*u**6-.74*u**80)]
  const section=[-1,-.984,-.95,-.89,-.79,-.6,-.33,0,.33,.6,.79,.89,.95,.984,1]
  // Split the stamping below the raised lip for a crisp shadow line.
  for(const band of [rows.slice(0,7),rows.slice(6)]){
    body.patch(enamel,band.map(row=>section.map(u=>point(row,u))))
  }
  for(const s of [-1,1]){
    const reveal=rows.slice(6).map((row,i)=>[0,.009].map(d=>{
      const u=mix(.877,.938,i/6)
      const [x,y,z]=point(row,u+d)
      return [s*x,y,z+.004]
    }))
    body.patch(trim,reveal,s<0)
  }
  // A winged diamond on the lock escutcheon. Two planes per wing pick up
  // different reflections, with the dark backing just visible at the rim.
  body.lathe(0,.851,2.201,[[0,.034],[.01,.034,trim],[.014,.03,chrome],[.015,0,graphite]],12,true)
  for(const s of [-1,1]){
    const a=[0,.873,2.22],b=[s*.018,.853,2.219],c=[0,.828,2.219],d=[0,.851,2.224]
    body.patch(chrome,[[b,a],[d,d],[b,c]],s<0)
    const wing=[[.028,.838,.861],[.071,.855,.87],[.113,.872,.877]]
    const strip=(t,z)=>wing.map(([x,lo,hi])=>[s*x,mix(lo,hi,t),z-.005*x])
    body.patch(graphite,[strip(0,2.211),strip(1,2.211)],s<0)
    body.patch(alloy,[strip(.15,2.212),strip(.65,2.217),strip(.92,2.212)],s<0)
  }
}

// A swept profile lets the chrome catch the road below, houses at eye level
// and a narrow bright reflection of sky across the top. The ends wrap around
// the rear quarters. Keep the rear lip low and taper its tips into the deck.
function rearTrim(body) {
  const corners=[[-.879,.047],[-.825,.016],[-.773,.006],[-.71,0],[0,0],[.71,0],
    [.773,.006],[.825,.016],[.879,.047]]
  // Follow the quarter-panel edge under the bumper. Turn the apron
  // inward here so its corner can't slice diagonally across the paint.
  const end=s=>[[s*.78,.21,2.079],[s*.826,.205,2.093],[s*.851,.224,2.11],
    [s*.868,.26,2.127],[s*.897,.403,2.154]]
  const apron=corners.map(([x,inset])=>[
    [x*.89,.21,2.08],[x*.904,.201,2.153-inset],
    [x*.929,.217,2.193-inset],[x*.96,.257,2.207-inset],
    [x,.403,2.229-inset*.36]
  ])
  body.patch(graphite,[end(-1),...apron,end(1)],true)
  // Fold the apron under the plate with four short, tapered vanes.
  for(const x of [-.368,-.134,.134,.368]){
    const web=(dx,y,z)=>[x+dx,y,z]
    body.patch(trim,[[web(-.009,.196,2.11),web(0,.191,2.11),web(.009,.196,2.11)],
      [web(-.009,.208,2.231),web(0,.203,2.238),web(.009,.208,2.231)],
      [web(-.009,.372,2.216),web(0,.372,2.223),web(.009,.372,2.216)]])
    for(const s of [-1,1]){
      const d=s*.009
      body.patch(graphite,[[web(d,.196,2.11),web(d,.208,2.231)],
        [web(d,.372,2.11),web(d,.372,2.216)]],s>0)
    }
  }
  const sections=[[-.913,-.105],[-.901,-.038],[-.881,-.013],[-.84,-.002],[-.7,.003],
    [0,.009],[.7,.003],[.84,-.002],[.881,-.013],[.901,-.038],[.913,-.105]]
  const profile=[[.366,2.184],[.366,2.234],[.377,2.25],[.392,2.253],
    [.458,2.254],[.469,2.251],[.477,2.239],[.478,2.179]]
  // Pull each end into the quarter, narrowing the cross section as the
  // bright face turns sideways so the top and bottom edges stay broad.
  const wrap=(x,z,h,d)=>{
    const t=T.MathUtils.smoothstep(Math.abs(x),.846,.913)
    const depth=2.254-d
    return [x-Math.sign(x)*depth*t,h,d+z+depth*t]
  }
  body.patch(chrome,sections.map(([x,z])=>profile.map(([h,d])=>wrap(x,z,h,d))),true)
  // A recessed rubber strip between the apron and the rolled bright edge.
  body.patch(rubber,sections.map(([x,z])=>[wrap(x,z,.476,2.221),wrap(x,z,.49,2.214)]),true)
  body.patch(rubber,sections.map(([x,z])=>[wrap(x,z,.38,2.252),wrap(x,z,.389,2.255)]),true)
  for(const side of [-1,1]) {
    // Flanged openings frame the exhaust tips where they leave the valance.
    body.lathe(side*.648,.285,2.187,[[.019,.084],[.036,.079,rubber],[.04,.068,black]],20,true)
  }
  const spoiler=[[-.853,.32],[-.839,.65],[-.806,.95],[-.724,1],[-.43,1],[0,1],
    [.43,1],[.724,1],[.806,.95],[.839,.65],[.853,.32]]
  const blade=[[.91,2.018],[.937,2.023],[.95,2.065],[.98,2.176],
    [.979,2.198],[.973,2.205],[.943,2.201],[.935,2.184],[.91,2.018]]
  const rows=spoiler.map(([x,w])=>blade.map(([h,d])=>{
    const tip=T.MathUtils.smoothstep(Math.abs(x),.73,.86)
    const y=.948+(h-.948)*w+.027*(1-(x/.76)**2)
    return [x,y-tip*(.012+.031*T.MathUtils.smoothstep(.953-h,0,.043)),2.15+(d-2.15)*w-.041*tip]
  }))
  body.patch(trim,rows.map(row=>row.slice(0,5)))
  body.patch(rubber,rows.map(row=>row.slice(4)))
  for(const end of [rows[0],rows.at(-1)]) {
    body.patch(trim,steps(3,(_,i)=>[end[i],end[7-i]]),end===rows.at(-1))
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
      // Keep the long top and bottom edges on the same arc as the lenses.
      if(i%2===0)for(const x of dx*s>0 ? [.64,.45] : [.45,.64])
        rim.push([s*x,.617+dy*(.115-inset),z])
    }
    return [...rim,rim[0]]
  }
  const edge=ring(.003,2.24),lip=ring(.01,2.241)
  body.patch(trim,[ring(0,2.196),edge])
  body.patch(alloy,[edge,lip])
  body.patch(black,[lip,ring(.011,2.201)])
  for(let i=0;i<3;i++) {
    const x=s*(.359+i*.18)
    // The rear of each reflector is hidden in the common housing. Sweep
    // just the two visible bevels, carrying the cut corners into the lens.
    const rim=(w,h,r,z)=>[[w,h-r],[w-r,h],[-w+r,h],[-w,h-r],[-w,r-h],
      [r-w,-h],[w-r,-h],[w,r-h],[w,h-r]].map(([u,v])=>[x+u,.617+v,z])
    const crown=rim(.083,.094,.009,2.219)
    body.patch(black,[rim(.09,.103,.009,2.201),crown])
    body.patch(ruby,[crown,rim(.073,.081,.003,2.226)])
    body.patch(red,steps(4,v=>steps(4,u=>{
      const a=2*u-1,b=2*v-1
      const cut=Math.abs(a*b)===1 ? .003 : 0
      return [x+(.075-cut)*a,.617+(.083-cut)*b,2.226+.011*(1-a*a)*(1-b*b)]
    })))
  }
}

// Swept bumpers, grilles and light housings. The cross section is expressed
// as [height, distance out from the end panel]. Pull the ends around the
// quarters so the leading edge reads from the sidewalk as well as head-on.
function trafficFascia(body,shape,detail) {
  const bevel=detail ? .016 : 0
  const {sideX}=shape
  const strip=(part,dir,width,rows,bend=.08)=>{
    const cuts=detail ? [-1,-.966,-.9,-.71,-.33,0,.33,.71,.9,.966,1] : [-1,-.84,0,.84,1]
    const face=dir<0?nose:tail
    body.patch(part,cuts.map(u=>rows.map(([y,d])=>{
      const z=face+dir*(d-bend*u**6)
      const inset=Math.max(0,width-sideX(z,y)+.024)
      return [u*(width-inset*u**16),y,z]
    })),dir>0)
  }
  // Project one light continuously around each corner. Each sample is
  // [lateral position, support height, lens height, depth].
  function lampBand(mat,s,dir,samples,from,to,offset) {
    const end=dir<0?nose:tail
    // Round each transition without overshooting either panel. At long
    // range the original control polygon is sufficient.
    const sections=detail ? samples.flatMap((p,i)=>{
      if(!i || i===samples.length-1)return [p]
      return [-1,1].map(step=>p.map((v,k)=>mix(v,samples[i+step][k],.23)))
    }) : samples
    body.patch(mat,sections.map(([x,y,h,z])=>steps(detail?2:1,v=>{
      const d=offset+(v===.5 ? .005 : 0)
      return [s*(x+d*Math.max(0,(x-.8)*9)),y+h*mix(from,to,v),end+dir*(z+d)]
    })),s===dir)
  }
  strip(enamel,-1,.871,[[.208,-.036],[.243,.035],[.322,.069],[.487,.037],[.551,-.017]],.117)
  strip(grille,-1,.499,[[.245,.058],[.26,.077],[.356,.081],[.419,.072]],.006)
  strip(grille,-1,.443,[[.5,.031],[.604,.032],[.636,.017]],.014)
  strip(chrome,-1,.447,[[.609,.038],[.63,.034]],.011)
  if(detail)for(let i=0;i<3;i++)body.box(graphite,0,.273+i*.038,-2.267,.903,.009,.008)
  strip(enamel,1,.885,[[.265,-.033],[.318,.067],[.422,.08],[.496,.038],[.512,-.019]],.123)
  strip(trim,1,.816,[[.205,-.04],[.225,.018],[.307,.066],[.325,.067]],.108)
  strip(ruby,1,.781,[[.78,.026],[.817,.027]],.015)
  strip(led,1,.745,[[.795,.038],[.807,.037]],.01)
  for(const s of [-1,1]) {
    const front=[[.382,.56,.072,.024],[.61,.555,.12,.022],[.836,.568,.14,.007],[.884,.604,.114,-.086],[.929,.687,.048,-.201]]
    lampBand(grille,s,-1,front,0,1,0)
    lampBand(running,s,-1,front,.76,.921,.006)
    lampBand(alloy,s,-1,front,.151,.644,.006)
    if(detail)for(const x of [.519,.661]) {
      const y=.607
      body.box(grille,s*x,y,-2.219,.112,.061,.016,.007)
      body.box(running,s*x,y,-2.228,.079,.032,.008,.003)
    }
    body.box(grille,s*.661,.354,-2.228,.207,.103,.045,bevel)
    body.box(alloy,s*.661,.326,-2.253,.183,.017,.008)
    const tailLamp=[[.268,.739,.078,.029],[.491,.705,.12,.031],[.777,.649,.198,.024],[.841,.661,.182,.005],[.911,.753,.096,-.163]]
    lampBand(grille,s,1,tailLamp,0,1,0)
    lampBand(ruby,s,1,tailLamp,.059,.925,.006)
    lampBand(led,s,1,tailLamp,.668,.857,.012)
    lampBand(led,s,1,tailLamp.slice(1),.149,.293,.012)
    body.box(reflector,s*.649,.365,2.246,.184,.025,.012)
    if(detail) {
      body.box(chrome,s*.568,.259,2.231,.218,.056,.045,.014)
      body.box(black,s*.568,.259,2.254,.177,.029,.006)
    }
    // Rear passenger handle and shut line remain flush with the upper
    // quarter. Only the two interactive front doors swing open.
    const latch=1.191
    body.box(alloy,s*(sideX(latch,.799)+.006),.799,latch,.026,.034,.17)
    if(detail) {
      const seam=1.375
      body.patch(black,steps(5,t=>{
        const y=mix(.746,shape.shoulder(seam),t)
        return [seam,seam+.009].map(z=>[s*(sideX(z,y)+.006),y,z])
      }))
    }
  }
}

// Wrap the stamped bumper around the nose. A narrow upper return picks
// up sky while the recess below the bright face remains in shadow.
function coupeNose(body) {
  // Sweep the face, then turn its depth axis into the side panel.
  // The last section rolls back over a rubber end cap instead of
  // disappearing into the fender at a different length on every ridge.
  const rails=[[0,0,0],[.68,.006,.03],[.79,.02,.29],[.848,.054,.77],
    [.875,.115,1.23],[.894,.173,1.32],[.904,.213,pi/2]]
  const [edge,depth]=rails.at(-1)
  const band=(mat,profile,center,seal=false)=>{
    for(const s of [-1,1]){
      const rows=rails.map(([x,t,a])=>profile.map(([h,d])=>
        [s*(x-d*Math.sin(a)),h,-2.27+t+d*Math.cos(a)]))
      const end=(inset,length,scale)=>profile.map(([h,d])=>
        [s*(edge-inset-d),center+(h-center)*scale,-2.27+depth+length])
      const lip=end(.009,.014,.87)
      body.patch(mat,[...rows,end(.002,.009,.97),lip],s<0)
      if(seal)body.patch(rubber,[lip,end(.012,.022,.94),end(.063,.024,.66)],s<0)
    }
  }
  band(chrome,[[.362,.086],[.369,.018],[.378,.004],[.403,0],[.433,.003],
    [.445,.015],[.449,.088]],.405,true)
  band(rubber,[[.38,.002],[.393,-.001]],.405)
  band(trim,[[.218,.107],[.224,.009],[.239,.002],[.258,.014],[.264,.068]],.241,true)
  body.box(black,0,.32,-2.173,1.613,.162,.079,.014)
  // Lower cooling slot, inset from the chrome and the chin spoiler.
  for(const y of [.278,.31,.342]){
    body.patch(graphite,[-.512,0,.512].map(x=>[
      [x,y,-2.215],[x,y+.004,-2.229],[x,y+.011,-2.22]
    ]))
  }
  body.box(black,0,.549,-2.188,1.64,.254,.039,.014)
  // Individual folded fins behind a thin perimeter and a floating V.
  for(let i=0;i<6;i++){
    const y=.476+i*.033
    body.patch(graphite,[-.385,0,.385].map(x=>[
      [x,y,-2.209],[x,y+.004,-2.221],[x,y+.012,-2.216]
    ]))
  }
  for(const s of [-1,1]){
    body.patch(chrome,[[[0,.683,-2.194],[0,.668,-2.217]],
      [[s*.795,.683,-2.194],[s*.795,.668,-2.217]],
      [[s*.827,.658,-2.192],[s*.814,.649,-2.214]],
      [[s*.827,.438,-2.192],[s*.814,.438,-2.214]]],s>0)
    body.patch(alloy,[[[0,.519,-2.239],[0,.55,-2.242]],
      [[s*.041,.551,-2.232],[s*.041,.581,-2.239]],
      [[s*.152,.599,-2.228],[s*.152,.605,-2.23]]],s<0)
    body.patch(chrome,[[[0,.55,-2.242],[0,.6,-2.229]],
      [[s*.041,.581,-2.239],[s*.041,.581,-2.239]]],s<0)
    body.box(trim,s*.698,.316,-2.209,.202,.078,.043,.016)
    body.box(amber,s*.698,.316,-2.226,.17,.048,.022,.007)
  }
}

function fascia(body,shape,detail) {
  const {coupe,shoulder,sideX}=shape
  for(const z of [nose,tail]) {
    const h=shoulder(z),w=sideX(z,h),edge=z===nose ? .255 : .261
    if(detail && coupe && z===tail)trunk(body,shape)
    else if(detail && z===tail) {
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
      const bevel=detail ? [[.012,.033],[.053,.06]] : [[.029,.048]]
      body.patch(enamel,[[[-w,h,z],[w,h,z]],
        ...bevel.map(([dx,dy])=>[[-w+dx,h+dy,z],[w-dx,h+dy,z]]),
        [[-.744,h+.075,z],[.744,h+.075,z]]],z===nose)
    }
    body.patch(enamel,steps(detail?12:6,t=>{
      const u=t*2-1
      return [[u*.744,h+.075,z],[u*.744,h+.075+.026*(1-u*u),z]]
    }),z===tail)
  }
  if(detail)plate(body,coupe)
  else body.box(white,0,.621,2.209,.434,.219,.021)
  if(shape.wagon)return estate.fascia(body,shape,detail)
  if(!coupe) {
    trafficFascia(body,shape,detail)
    return
  }
  if(detail)coupeNose(body)
  else {
    body.box(trim,0,.549,-2.188,1.641,.254,.039)
    body.box(black,0,.32,-2.173,1.645,.162,.079)
    body.box(chrome,0,.409,-2.19,1.718,.076,.134)
    body.box(trim,0,.257,-2.195,1.682,.051,.112)
  }
  for(const s of [-1,1]) {
    for(const x of [.504,.704]) {
      const rim=detail ? [[0,.104],[-.023,.094,graphite],[-.032,.087,chrome],[-.023,.075,trim]]
        : [[0,.104],[-.024,.077,chrome]]
      const lens=detail ? [[-.032,.059,lamp],[-.036,0,lamp]] : [[-.026,0,lamp]]
      body.lathe(s*x,.558,-2.199,[...rim,...lens],detail?24:12,true)
    }
    if(!detail)body.box(amber,s*.733,.327,-2.221,.141,.045,.031)
  }
  if(detail){
    const surround=[-.844,-.834,-.795,-.68,-.5,0,.5,.68,.795,.834,.844]
    body.patch(trim,surround.map(x=>{
      const z=2.202-.018*T.MathUtils.smoothstep(Math.abs(x),.824,.844)
      return [[x,.471,z-.014],[x,.491,z],[x,.75,z],[x,.765,z-.007]]
    }),true)
    body.patch(alloy,surround.map(x=>[[x,.759,2.201],[x,.77,2.197]]),true)
    rearTrim(body)
  } else {
    body.box(trim,0,.619,2.164,1.688,.285,.071)
    body.box(graphite,0,.315,2.152,1.61,.237,.123)
    body.box(chrome,0,.432,2.19,1.763,.099,.132)
    body.box(black,0,.948,2.091,1.705,.056,.179)
    body.box(trim,0,.981,2.111,1.764,.052,.176)
  }
  for(const s of [-1,1]) {
    if(detail)tailLights(body,s)
    else for(let i=0;i<3;i++) {
      const x=s*(.359+i*.18)
      body.box(ruby,x,.617,2.213,.171,.197,.025)
      body.box(red,x,.617,2.226,.155,.168,.012)
    }
    const exhaust=detail ? [[0,.067],[.092,.067,alloy],[.1,.063,chrome],
      [.101,.056,chrome],[.074,.054,rubber],[.073,0,black]]
      : [[0,.067],[.099,.067,alloy],[.101,.055,chrome],[.099,0,black]]
    body.lathe(s*.648,.285,2.19,exhaust,detail?24:6,true)
  }
}

function roadsterDoor(door,s,cuts,detail,{sideX,shoulder}){
  // The pull sits on the same hard point as the fingers in the entry pose.
  door.box(chrome,s*.961,.766,.58,.029,.031,.178,detail?.011:0)
  if(!detail)return
  door.box(trim,s*.943,.755,.58,.026,.071,.201,.012)
  door.patch(shadowPaint,cuts.map(([z,y])=>[[s*sideX(z,y),y,z],[s*.778,y,z]]))
  for(const z of [cuts[0][0],cuts.at(-1)[0]]){
    const h=shoulder(z),w=sideX(z,h)
    const outline=steps(6,t=>{
      const y=mix(rocker+.009,h,t)
      return [s*sideX(z,y),y,z]
    })
    outline.push([s*(w-.012),h+.033,z],[s*(w-.053),h+.06,z],[s*.804,h+.075,z])
    door.patch(shadowPaint,outline.map(([x,y,v])=>[[x,y,v],[s*.778,y,v]]))
  }
  // Carve a tapered dark intake in the reflected sweep below the door
  // crease. The raised rim and both vanes move with the door skin.
  const lip=(t,u,d)=>{
    const y=.329+.265*t
    const z=.692-.067*t-u*(.016+.242*t**.65)
    return [s*(sideX(z,y)+d),y,z]
  }
  door.patch(grille,steps(9,t=>steps(5,u=>lip(t,u,.015))),s<0)
  for(const u of [0,1])door.patch(shadowPaint,steps(9,t=>[
    lip(t,u,.016),lip(t,u+(u?.04:-.08),.028),lip(t,u+(u?.10:-.14),.002)
  ]),s<0)
  for(const v of [.50,.77,.98])door.patch(graphite,steps(2,t=>
    steps(6,u=>lip(v+.016*t,.06+u*.9,.022+.006*t))),s<0)
}

function roadster(detail,horizon=false){
  const body=new Part(),panes=detail?new Part():body,steering=new Part(),doors=new Map()
  const shape=cabrillo
  for(const s of [-1,1]){
    const door=detail?new Part():body
    doors.set(s,door)
    if(horizon){
      body.patch(enamel,[nose,-1.79,-axle,doorFront,0,doorRear,axle,1.80,tail].map(z=>{
        const h=shape.shoulder(z)
        const low=Math.abs(z)>2?.26:bottom
        return [[s*shape.sideX(z,low),low,z],[s*shape.sideX(z,h),h,z],
          [s*(Math.abs(z)>2?.744:.804),h+.075,z]]
      }),s<0)
    }else{
      sides(body,s,detail,shape)
      doorPanel(door,s,detail,shape)
    }
    if(!detail)for(const z of [-axle,axle]){
      if(horizon){
        body.lathe(s*track,radius,z,[[-.11*s,0],[-.11*s,radius,tire],[.17*s,radius,tread],[.17*s,0,rimFace]],10)
      }else wheel(body,s*track,radius,z,s,false,3)
    }
  }
  for(const z of [-1.47,1.47])body.box(black,0,.414,z,1.369,.45,1.32)
  const parts={body,panes,doors,steering,shape,detail,horizon}
  roadsterDeck(roadsterKit,parts)
  roadsterFascia(roadsterKit,parts)
  roadsterCabin(roadsterKit,parts)
  body.roundEnds()
  if(!detail)return body.geometry()
  for(const [s,door] of doors)doors.set(s,door.geometry().translate(-s*hinge,0,-doorFront))
  return {body:body.geometry(),panes:panes.geometry(),doors,windows:new Map(),steering:steering.geometry()}
}

export function bodywork(variant,detail,hero=false) {
  if(variant===3)return roadster(detail)
  const body=detail?new Part():new Exterior(),panes=detail?new Part():body
  const doors=new Map(),windows=new Map(),steering=new Part()
  const shape=profile(variant,hero && variant===0)
  if(detail){
    if(shape.coupe){
      // Tuck the leading edge of the undertray behind the chin.
      const tray=x=>[[x,.646,-2.124],[x,.233,-2.124],[x,.163,-1.82],
        [x,.152,-.814],[x,.646,-.814],[x,.646,-2.124]]
      const left=tray(-.683),right=tray(.683)
      body.patch(black,[right,left])
      for(const side of [left,right]){
        body.patch(black,[[side[0],side[1]],[side[4],side[2]],[side[4],side[3]]],side===right)
      }
    }else body.box(black,0,.399,-1.469,1.366,.374,1.31)
    body.box(black,0,.431,1.469,1.366,.43,1.31)
    body.box(black,0,.196,0,1.46,.074,1.92)
  }else body.box(black,0,.405,0,1.366,.5,4.23)
  for(const s of [-1,1]) {
    doors.set(s,detail?new Part():body)
    windows.set(s,detail?new Part():body)
    sides(body,s,detail,shape)
    doorPanel(doors.get(s),s,detail,shape)
    if(!detail) for(const z of [-axle,axle]) wheel(body,s*track,radius,z,s,false,variant)
  }
  canopy(body,panes,doors,windows,shape,detail)
  fascia(body,shape,detail)
  if(!detail)return body.geometry()
  interior(body,steering,shape)
  if(shape.coupe)body.roundEnds(true)
  for(const s of [-1,1]) {
    doors.set(s,doors.get(s).geometry().translate(-s*hinge,0,-doorFront))
    windows.set(s,windows.get(s).geometry().translate(-s*hinge,0,-doorFront))
  }
  return {body:body.geometry(),panes:panes.geometry(),doors,windows,steering:steering.geometry()}
}

// Beyond a city block, the roof line, painted shoulder, dark glass, wheel
// contacts and illuminated faces carry most of the silhouette. Keep those
// dimensions and material tags in the same frame as the articulated car.
export function distantBody(variant){
  if(variant===3)return roadster(false,true)
  const part=new Exterior(true)
  const {coupe,wagon,rear,roofStart,roofEnd,top,post,taper,shoulder}=profile(variant)
  const timber=finish(0x81482b,.37,.04,-6)
  const stations=[nose,-2.06,-1.76,doorFront,rear,tail]
  const belt=z=>shoulder(z)+.075
  const edge=z=>.804-.06*clamp((Math.abs(z)-1.8)/.38,0,1)
  const eaves=.804-taper
  const roof=(x,z,rise=0)=>[x*eaves,top+(1-x*x)*(.079+rise),z]
  if(!coupe && !wagon){
    // Carry the commuter's panoramic roof through the last switch.
    // Share edges with the painted rails instead of floating a second
    // surface over the crown. Meet the straight header at either end.
    const tile=(mat,xs,rows)=>part.patch(mat,rows.map(t=>xs.map(x=>{
      const p=roof(x,mix(roofStart,roofEnd,t),.055*Math.sin(pi*t))
      if(t===0 || t===1)p[1]=top+.079*(1-Math.abs(x))
      return p
    })),true)
    const across=[-1,-.81,0,.81,1],middle=[.12,.5,.78]
    tile(enamel,across,[0,.12])
    tile(enamel,across,[.78,1])
    tile(enamel,[-1,-.81],middle)
    tile(grille,[-.81,0,.81],middle)
    tile(enamel,[.81,1],middle)
  }else part.patch(enamel,[roofStart,(roofStart+roofEnd)/2,roofEnd].map((z,i)=>
    [-1,0,1].map(x=>roof(x,z,i===1?(coupe ? .021 : .011):0))),true)
  const skin=(s,z)=>{
    const corner=T.MathUtils.smoothstep(Math.abs(z),1.84,2.19)
    const x=.939-.107*corner
    return [[s*(x-.064),bottom+.076*corner,z],[s*x,shoulder(z)-.049,z],[s*edge(z),belt(z),z]]
  }
  for(const s of [-1,1]){
    part.patch(enamel,stations.map(z=>skin(s,z)),s<0)
    const bottomEdge=(z)=>[s*edge(z),belt(z),z]
    const topEdge=z=>roof(s,z)
    const pane=(mat,a,b,c,d)=>part.patch(mat,
      [[bottomEdge(a),topEdge(b)],[bottomEdge(d),topEdge(c)]],s<0)
    pane(enamel,doorFront,roofStart,roofStart+.066,doorFront+.066)
    pane(tint,doorFront+.066,roofStart+.066,post,doorRear)
    pane(trim,doorRear,post,post+.067,doorRear+.067)
    const quarter=coupe ? .59 : wagon ? .86 : .73
    const low=mix(doorRear+.067,rear,quarter),high=mix(post+.067,roofEnd,quarter)
    pane(tint,doorRear+.067,post+.067,high,low)
    pane(enamel,low,high,roofEnd,rear)
    if(wagon){
      part.quad(timber,[s*.949,.42,-1.77],[s*.949,.864,-1.77],[s*.949,.894,1.77],[s*.949,.42,1.77])
      part.quad(alloy,[s*.565,1.552,-.23],[s*.565,1.66,-.23],[s*.565,1.66,1.58],[s*.565,1.552,1.58])
    }
    // Only the bottom tread is exposed beyond the body. Front and rear
    // views still see the full tyre width. The outer discs sit just proud
    // of the side panel, with a dark edge representing the wheel opening.
    for(const z of [-axle,axle]){
      const tyre=(x,r,a)=>[s*x,radius+r*Math.sin(a),z+r*Math.cos(a)]
      const ring=steps(11,(_,i)=>tyre(.961,radius,i*pi/6))
      // Follow the lower four facets only. Run the inner corners into
      // the floor pan so the tyres meet the sill from a low rear view.
      part.patch(tread,ring.slice(7).map(([x,y,z],i)=>
        [[s*.717,i===0 || i===4 ? bottom+.01:y,z],[x,y,z]]),s<0)
      if(s>0)ring.reverse()
      for(let i=1;i<11;i+=2)part.quad(rimFace,ring[0],ring[i],ring[i+1],ring[i+2])
    }
    const mirror=mirrorPose(variant,s)
    part.quad(trim,[s*.82,mirror.y-.082,-.52],[s*1.082,mirror.y-.06,-.52],
      [s*1.082,mirror.y+.061,-.52],[s*.886,mirror.y+.061,-.52])
  }
  part.quad(black,[-.791,bottom,nose],[.791,bottom,nose],[.791,bottom,tail],[-.791,bottom,tail])
  for(const dir of [-1,1]){
    const front=dir<0,z=front?nose:tail,base=front?doorFront:rear
    const deck=at=>[-1,0,1].map(x=>[x*edge(at),belt(at)+.026*(1-x*x),at])
    part.patch(enamel,(front?[z,-2.06,-1.76,base]:[base,z]).map(deck),true)
    const lower=deck(base),upper=[-1,0,1].map(x=>roof(x,front?roofStart:roofEnd))
    const bowed=lower.map(([x,y,z],i)=>[
      (x+upper[i][0])*.5,(y+upper[i][1])*.5+(i===1 ? .031 : 0),
      (z+upper[i][2])*.5+(i===1?dir*.051:0)
    ])
    part.patch(tint,[lower,bowed,upper],front)
    part.patch(enamel,[-1,0,1].map(x=>skin(x,z)),!front)
    part.patch(enamel,[deck(z),[-1,0,1].map(x=>[x*edge(z),belt(z),z])],!front)
    // Flatten the grille and lamp faces onto their own planes. Separate
    // depths keep the lenses readable even in the long downhill view.
    const band=(mat,x,y,w,h,d)=>{
      const p=z+dir*d
      part.quad(mat,[x-w/2,y-h/2,p],[x+w/2,y-h/2,p],[x+w/2,y+h/2,p],[x-w/2,y+h/2,p])
    }
    if(wagon){
      const crossbar=front?-.105:1.449
      part.quad(graphite,[-.578,1.556,crossbar],[.578,1.556,crossbar],[.578,1.606,crossbar],[-.578,1.606,crossbar])
    }
    if(coupe || wagon)band(chrome,0,wagon ? .358 : .423,1.735,wagon ? .142 : .084,.064)
    if(front){
      band(grille,0,coupe ? .556 : .612,1.651,.241,.022)
      if(!coupe)band(grille,0,.327,.92,.148,.04)
    }else{
      if(wagon)band(timber,0,.687,1.24,.425,.024)
      else if(coupe){
        band(trim,0,.616,1.666,.261,.025)
        part.patch(black,[-.85,.85].map(x=>[[x,.957,2.004],[x,1.012,2.136],[x,.97,2.18],[x,.913,2.139]]))
      }else band(led,0,.8,1.49,.021,.037)
      band(white,0,.619,.435,.219,.07)
    }
    for(const s of [-1,1]){
      if(front && coupe){
        for(const x of [.504,.704])band(lamp,s*x,.558,.139,.138,.051)
        band(amber,s*.733,.327,.141,.045,.039)
      }else if(front && wagon){
        band(lamp,s*.607,.65,.382,.156,.076)
        band(amber,s*.607,.532,.37,.044,.076)
      }else if(front)band(running,s*.615,.626,.441,.044,.043)
      else if(coupe)for(const x of [.359,.539,.719])band(red,s*x,.617,.155,.168,.054)
      else if(wagon){
        band(led,s*.731,.597,.17,.191,.062)
        band(amber,s*.731,.836,.166,.082,.055)
      }else{
        band(ruby,s*.561,.744,.566,.129,.03)
        band(led,s*.561,.774,.566,.044,.058)
      }
    }
  }
  return part.geometry()
}
