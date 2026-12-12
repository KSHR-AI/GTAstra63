import * as T from 'three'
import {fingerCount,fingerSides,palmSides,roundHandRows,thumbSides} from './hand-profile.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export function roundedPanel(node,color,x,y,z,w,h,d,r,add,tilt=0){
  const g=new RoundedBoxGeometry(w,h,d,1,r)
  g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
  add(node,color,g.rotateZ(tilt).translate(x,y,z))
}

// A sequence of cross sections, with light baked at seam recesses and
// rolled edges. The outside normal follows "across" crossed with "along".
function sewn(rows,across,sample,closed=false){
  const pos=[],tone=[],faces=[],n=across.length
  for(const row of rows){
    const start=tone.length
    for(let j=0;j<n;j++){
      const [x,y,z,light=1]=sample(row,across[j])
      pos.push(x,y,z)
      tone.push(light)
      if(start && (closed||j)){
        const a=start+(j+n-1)%n,b=start+j
        faces.push(a-n,b-n,b,a-n,b,a)
      }
    }
  }
  if(closed){
    const top=tone.length-n
    for(let j=1;j<n-1;j++)faces.push(0,j+1,j,top,top+j,top+j+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('intensity',new T.Float32BufferAttribute(tone,1))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

const curve=(t,p)=>Math.sign(t)*Math.abs(t)**p
const arc=(n,angle=Math.PI)=>Array.from({length:n+1},(_,i)=>angle*(2*i/n-1))

export function satchel(chest,{add,box,piping,finish}) {
  const leather=0x58463a, edge=0x302521, brass=0xc59b63
  const pose=new T.Matrix4().makeRotationY(-.24)
    .multiply(new T.Matrix4().makeRotationZ(.42)).setPosition(-.035,.165,.172)
  const path=points=>points.map(p=>new T.Vector3(...p).applyMatrix4(pose).toArray())
  function piece(color,g){
    finish(color===brass?'hardware':'hide')
    add(chest,color,g.applyMatrix4(pose))
  }
  // A pinched bellows gusset expands towards the base and curls into
  // the front pocket. Lower the middle of the bag between the hangers.
  const ring=arc(28).slice(1)
  piece(0x42332b,sewn([
    [-.054,.118,.082,.45],[-.045,.137,.101,.54],[-.022,.146,.107,.92],
    [-.015,.145,.107,1.45],[-.01,.141,.103,.52],[.016,.142,.102,.8],
    [.034,.136,.096,.43],[.05,.143,.104,.94],[.061,.144,.105,1.45],
    [.067,.139,.101,.57],[.073,.134,.095,.49],[.089,.132,.089,.94],
    [.099,.125,.083,1.14],[.103,.107,.064,.7]
  ],ring,([z,w,h,light],a)=>{
    const u=curve(Math.cos(a),.43),v=curve(Math.sin(a),.46)
    const fold=.003*Math.sin(11*v+45*z+2*u)*u**6
    const shade=1-.49*T.MathUtils.smoothstep(z,.086,.104)*T.MathUtils.smoothstep(v,-.82,-.49)
    return [u*(w+fold),v*h-.005*(1-u*u),z,light*shade*(1+fold*68)]
  },true))

  // Cut the flap in one piece from the turned-under hem, over the
  // contents and back around the top. The buckle pulls it taut at centre.
  const widths=[.145,.285,.425,.55,.66,.76,.835,.89,.92,.932,.944,.97,.988,1]
  const span=[...widths.map(x=>-x).reverse(),0,...widths]
  piece(leather,sewn([
    [-.043,.094,.32],[-.046,.106,.5],[-.045,.111,1.63],
    [-.042,.113,1.23],[-.039,.112,.62],[-.037,.112,1.94],[-.035,.112,.74],
    [-.031,.113,1],[-.021,.114,1],[-.009,.114,1],[.003,.114,1],[.014,.114,1],
    [.025,.114,1],[.035,.114,1],[.044,.114,1],[.056,.114,1],
    [.066,.114,1],[.073,.113,.95],[.078,.111,.69],[.081,.112,1.46],
    [.086,.109,1.1],[.095,.1,1.12],[.102,.086,.99],[.111,.065,.92],
    [.109,.041,.8],[.10,.024,.56],[.086,.014,.45]
  ],span,([y,z,light],u)=>{
    const side=Math.abs(u),v=T.MathUtils.clamp((y+.04)/.118,0,1)
    const front=Math.sin(v*Math.PI),bulge=(1-u*u)*front
    const crease=Math.exp(-(((v+.14*u-.68-.066*Math.sin(3*u))/.085)**2))
    const tension=Math.exp(-(((side-.81)/.095)**2))*front
    const dent=.0045*crease+.0035*tension+.0024*Math.sin(9*u+6*v)*side**3
    const inset=side===.932?1.86:(side===.92||side===.944)?.61:1
    const wear=.53*side**12+.07*Math.sin(11*u+18*v)*front
    const x=.138*u*(1-.08*(1-v)**7)
    const drop=.006*(1-u*u)+.004*bulge+.0016*Math.sin(8*u+v)
    // Turn the sides in toward the gusset, rotating the return from
    // horizontal to vertical where it runs round the shoulder of the flap.
    const roll=.024*side**37+.001*(inset<1?1:0)
    const turn=T.MathUtils.smoothstep(y,.071,.102)
    const taper=T.MathUtils.smoothstep(y,.069,.105)
    return [x*(1-.099*taper)-.24*roll*u,y-drop-roll*turn,z+.012*bulge-dent-roll*(1-turn),
      light*inset*(1+.29*bulge+wear-.34*crease-.3*tension)]
  }))

  // Skived leather tabs and domed fasteners, all in the bag's own frame.
  const corners=arc(8).slice(1).map(a=>a+Math.PI/8)
  function tab(color,x,y,z,w,h,d,round=.46){
    piece(color,sewn([[0,1,.56],[.78,.94,1.22],[1,.79,1]],corners,
      ([t,r,light],a)=>[x+w*r*curve(Math.cos(a),round),y+h*r*curve(Math.sin(a),round),z+t*d,light],true))
  }
  tab(edge,0,-.035,.104,.024,.018,.014)
  tab(brass,0,-.035,.117,.017,.007,.005)
  tab(0x50372a,0,-.035,.121,.009,.002,.002)
  for(const s of [-1,1]){
    tab(edge,s*.106,-.058,.091,.012,.028,.015)
    tab(brass,s*.106,-.058,.105,.013,.006,.005)
    tab(edge,s*.109,.057,.107,.008,.008,.009,1)
    tab(brass,s*.109,.057,.115,.005,.005,.004,1)
  }
  tab(edge,.121,.083,.035,.023,.03,.031)
  finish('hardware')
  piping(chest,brass,.004,path([[.102,.088,.062],[.106,.113,.055],[.147,.112,.042],[.149,.076,.042],[.129,.072,.056]]))
  // A folded thong hangs through the zipper slider.
  piping(chest,brass,.003,path([[-.129,.068,.082],[-.157,.064,.09],
    [-.161,.041,.09],[-.152,.04,.09],[-.143,.061,.085]]))
  tab(0x654431,-.157,.014,.087,.009,.034,.008)
  tab(brass,-.157,.026,.094,.004,.005,.003,1)
  finish('twill')
  webbing(chest,0x2e2928,add)
  finish('hardware')
  // Leave both slots open for the webbing to run through.
  const slider=points=>points.map(([x,y])=>[
    .095+.879*x+.477*y,.404+.879*y-.477*x,.185-.1*y])
  piping(chest,brass,.0038,slider([[0,-.017],[-.031,-.017],[-.036,-.012],
    [-.036,.012],[-.031,.017],[.031,.017],[.036,.012],[.036,-.012],[.031,-.017],[0,-.017]]))
  box(chest,0x806345,.095,.404,.186,.072,.006,.007,-.498)
}

// Pad a flat sling around the shoulder. At the hip the guiding axis
// turns to vertical, so the strap wraps over the ribs to meet the bag.
function webbing(chest,color,add){
  const strap=new T.CatmullRomCurve3([
    [.019,.284,.227],[.055,.331,.19],[.102,.42,.171],[.15,.498,.172],
    [.181,.539,.086],[.188,.54,.002],[.173,.511,-.098],
    [.135,.456,-.152],[.058,.361,-.177],[-.017,.281,-.164],
    [-.162,.161,-.11],[-.209,.122,.011],[-.198,.116,.133],[-.166,.109,.196]
  ].map(p=>new T.Vector3(...p)))
  const section=[
    [-1,0,.6],[-.94,.006,1.19],[-.84,.007,2.04],[-.77,.006,.64],
    [-.67,.009,1.1],[0,.011,1.31],[.67,.009,1.05],[.77,.006,.64],
    [.84,.007,2.04],[.94,.006,1.19],[1,0,.6],[0,-.006,.45]
  ]
  const rows=Array.from({length:35},(_,i)=>{
    const t=i/34,p=strap.getPoint(t),tangent=strap.getTangent(t)
    const side=T.MathUtils.smoothstep(t,.65,.88)
    const guide=new T.Vector3(1-side,-.54-.46*side+.41*Math.sin(t*Math.PI)**4,0)
    guide.addScaledVector(tangent,-guide.dot(tangent)).normalize()
    const normal=new T.Vector3().crossVectors(guide,tangent)
    const width=.029+.007*T.MathUtils.smoothstep(t,.04,.16)-.008*side
    return {p,guide,normal,width,t}
  })
  const point=new T.Vector3()
  add(chest,color,sewn(rows,section,({p,guide,normal,width,t},[u,d,light])=>{
    const bend=Math.sin(36*t+2*u)
    const buckle=Math.exp(-(((t-.136)/.018)**2))
    const pad=d+.0014*bend-.002*buckle
    point.copy(p).addScaledVector(guide,u*width).addScaledVector(normal,pad)
    return [point.x,point.y,point.z,light*(1+.14*bend-.41*buckle)]
  },true))
}

// The last is wider at the ball of the foot. Pinch the inner arch, flatten
// the back of the heel and lift the toe of the layered sole off the ground.
export function sneaker(node,side,{add,finish=()=>{}}){
  const upper=0xa4422d, overlay=0x732a21, canvas=0xe9d2b1
  const ring=arc(24).slice(1)
  function last(color,rows,soft=false){
    add(node,color,sewn(rows,ring,([y,width,front,back,light=1],a)=>{
      const x=Math.cos(a)
      const z=.5*(front+back)-.5*(back-front)*curve(Math.sin(a),.72)
      const arch=Math.max(0,1-((z+.041)/.062)**2)
      const w=width*(side*x<0?1-.13*arch:1)
      const toe=Math.max(0,(-z-.145)/.064)
      const ripple=soft?Math.sin(11*a+85*y)*Math.max(0,1-((y+.011)/.04)**2):0
      const worn=.1*Math.sin(7*a+1.4*side)+.06*Math.sin(13*a+70*y)
      const rise=soft?.008*T.MathUtils.smoothstep(y,.02,.06)*Math.sin(a)**2:0
      return [(w+.0018*ripple)*curve(x,.69),y+.014*toe*toe+rise,z,
        light*(1-.21*arch+worn+.19*ripple)]
    },true))
  }
  finish('rubber')
  last(0x625347,[[-.086,.056,-.196,.08,.52],[-.079,.064,-.206,.089,.81]])
  last(canvas,[[-.079,.065,-.207,.089,.46],[-.075,.066,-.207,.089,.81],
    [-.072,.067,-.207,.09],[-.060,.067,-.207,.09,.95],[-.058,.066,-.206,.09,.42],
    [-.056,.067,-.207,.091,1.06],[-.05,.064,-.201,.09,.68]])
  finish('hide')
  last(upper,[[-.052,.061,-.201,.082,.56],[-.045,.065,-.204,.081,1.18],
    [-.032,.064,-.2,.08],[-.024,.063,-.195,.079,.86],[-.018,.062,-.181,.078,1.16],
    [-.013,.063,-.163,.077,.8],[-.006,.064,-.135,.076],[.029,.062,-.084,.068,.73],
    [.05,.059,-.065,.071,.42]],true)
  // Padded collar rolls into the dark lining. Dip below the ankle bone.
  last(overlay,[[.018,.062,-.094,.077,.43],[.024,.065,-.089,.082,1.2],
    [.044,.066,-.082,.079],[.055,.063,-.069,.074,1.2],
    [.059,.059,-.065,.068,.75],[.056,.053,-.059,.06,.23]],true)
  finish('twill')
  last(0x382724,[[.034,.052,-.064,.062],[.063,.053,-.059,.06,.63]],true)
  // The counter wraps around both quarters. Continue its dipped seam
  // through the woven stripe under the leather pull tab.
  finish('hide')
  add(node,overlay,sewn([
    [-.051,.064,.089,.61],[-.044,.066,.091,1.28],[-.011,.066,.087,.92],
    [.006,.066,.085,.63],[.009,.066,.085,1.52],[.013,.066,.084,.83],[.022,.06,.07,.47]
  ],arc(14,1.55),([y,w,d,light],a)=>{
    const wing=Math.sin(a)**4
    const rise=T.MathUtils.smoothstep(y,-.045,.012)
    return [w*curve(Math.sin(a),.65),y+.011*wing*rise,d-.003-(.104-.027*rise)*(1-Math.cos(a)**.74),light]
  }))
  finish('cotton')
  add(node,canvas,sewn([[-.025,.38],[-.022,.82],[-.013,.91],[-.01,.49]],arc(14,1.55),
    ([y,light],a)=>{
      const wing=Math.sin(a)**4
      return [.067*curve(Math.sin(a),.65),y+.014*wing,.088-.11*(y+.025)-.086*(1-Math.cos(a)**.74),light]
    }))
  finish('hide')
  add(node,upper,sewn([[-.039,.53],[-.033,.87],[-.029,1.46],[-.024,.83],[.007,.92],[.019,.48]],
    [-1,-.85,-.68,0,.68,.85,1],([y,light],u)=>{
      const z=.0905-.108*(y+.03)-.009*u**6-.002*Math.abs(u)-.003*T.MathUtils.smoothstep(y,.007,.019)
      return [.017*u,y+.005*u*u,z,light*(1-.4*u*u)]
    }))
  finish('cotton')
  // Flat woven laces cross a recessed tongue. Each end dives into the
  // facing, with the rising lace passed over its partner at each cross.
  const ramp=(u,t,lift)=>[.037*u,-.005+.0089*t-.009*u*u+lift,-.136+.0133*t+.003*u*u-.55*lift]
  add(node,overlay,sewn([4.6,3,1.5,0,-.55],[-1.28,-1.15,-.93,-.8,0,.8,.93,1.15,1.28],
    (t,u)=>[...ramp(u,t,Math.abs(u)>1.15?-.010:Math.abs(u)>.85?.005:.002),Math.abs(u)>.85?1.1:.49]))
  for(let i=0;i<4;i++)for(const s of [-1,1]){
    add(node,canvas,sewn(arc(6,1),[[-.26,0,.52],[-.19,.001,1],[.19,.001,1],[.26,0,.72]],
      (u,[offset,h,light])=>{
        const t=i+.5+.5*s*u+offset
        const lift=(s===1?.008:.005)+h-.012*u**6
        return [...ramp(u,t,lift),light*(1-.32*u*u)]
      }))
  }
}

// The last row of the palm disappears into the sleeve. Individual digits
// fan from the knuckles and turn back in toward the palm as they relax.
export function heroHand(fore,side,skin,{loft,shade}){
  const s=side
  loft(fore,skin,[
    [-.35,.041,.075,-.004,.008*s,0,.78],[-.34,.057,.092,-.004,.008*s],
    [-.314,.061,.086,-.005,.003*s],[-.291,.06,.072,-.003,0,0,.8],
    [-.268,.063,.071,0,0,0,.62],[-.249,.072,.078,0,0,0,.53]
  ],palmSides)
  for(let i=0;i<fingerCount;i++){
    const z=.027-i*.021
    const tip=-.344-[.057,.071,.076,.069][i]
    const curl=s*(.031-.003*i)
    const size=i===0?.019:.022
    loft(fore,shade(skin,.86+.05*i),roundHandRows([
      [tip,.003,.004,z-.004,-curl,0,.75],
      [tip+.005,.015,size*.81,z-.003,-curl+.003*s,0,.98],
      [tip+.018,.019,size*.85,z-.001,-.012*s,0,1],
      [-.369,.021,size,z,.008*s,0,1],
      [-.351,.024,size,z,.015*s,0,1.16],
      [-.332,.024,size,z,.012*s,0,1]
    ]),fingerSides)
  }
  loft(fore,skin,roundHandRows([
    [-.36,.004,.006,-.052,-.041*s],[-.351,.021,.023,-.056,-.045*s],
    [-.337,.024,.027,-.055,-.041*s],[-.316,.034,.035,-.043,-.027*s],
    [-.29,.032,.036,-.024,-.014*s]
  ]),thumbSides)
}

// The last row of the palm disappears into the sleeve. Individual digits
// fan from the knuckles and turn back in toward the palm as they relax.
export function bareHand(fore,side,skin,{loft,shade}){
  const s=side
  loft(fore,skin,[
    [-.35,.041,.075,-.004,.008*s,0,.78],[-.34,.057,.092,-.004,.008*s],
    [-.314,.061,.086,-.005,.003*s],[-.291,.06,.072,-.003,0,0,.8],
    [-.268,.063,.071,0,0,0,.62],[-.249,.072,.078,0,0,0,.53]
  ],12)
  for(let i=0;i<4;i++){
    const z=.027-i*.021
    const tip=-.344-[.057,.071,.076,.069][i]
    const curl=s*(.031-.003*i)
    const size=i===0?.019:.022
    loft(fore,shade(skin,.86+.05*i),[
      [tip,.009,.011,z,-curl,0,.75],[tip+.006,.017,size,z,-curl+.004*s],
      [tip+.019,.02,size,z,-.008*s],[-.369,.022,size,z,.013*s],
      [-.351,.024,size,z,.018*s,0,1.16],[-.332,.024,size,z,.013*s]
    ],7)
  }
  loft(fore,skin,[
    [-.356,.015,.019,-.055,-.041*s],[-.345,.024,.026,-.057,-.042*s],
    [-.329,.029,.031,-.055,-.037*s],[-.313,.039,.04,-.041,-.025*s],
    [-.29,.032,.036,-.024,-.014*s]
  ],9)
}
