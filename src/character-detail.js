import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export function portrait(head,skin,hair,{loft,oval,piping,shade,add,finish}) {
  finish('skin')
  // The jaw sits forward of the ear canal. Bring the eye sockets in below
  // the brows and leave space between cheek and temple for the sideburns.
  loft(head,skin,[
    [.005,.063,.089,-.068,0,0,.56],[.018,.124,.13,-.055,0,0,.72],
    [.047,.166,.169,-.034,0,0,.87],[.078,.187,.189,-.019],
    [.107,.212,.222,-.006],[.124,.211,.222,-.004],
    [.138,.206,.215,-.002,0,0,.81],[.155,.207,.228,-.003],
    [.193,.213,.232,.002],[.238,.187,.192,.006]
  ],22)
  loft(head,skin,[[.081,.034,.021,-.113],[.091,.045,.041,-.122],
    [.103,.032,.048,-.121],[.142,.024,.023,-.11],[.154,.028,.022,-.106]],10)
  for(const s of [-1,1]){
    oval(head,skin,s*.107,.111,.009,.042,.078,.037,-s*.14)
    oval(head,shade(skin,.53),s*.119,.113,.013,.015,.047,.03)
    oval(head,shade(skin,.44),s*.015,.09,-.134,.012,.007,.008)
    const x=s*.041
    oval(head,0xdec5ad,x,.133,-.104,.047,.014,.012)
    oval(head,0x2a1915,x,.133,-.111,.015,.014,.007)
    piping(head,hair,.003,[[s*.018,.134,-.11],[x,.141,-.109],[s*.063,.135,-.092]])
    piping(head,hair,.0055,[[s*.016,.153,-.118],[s*.047,.158,-.108],[s*.074,.153,-.089]])
  }
  oval(head,0x824638,0,.053,-.118,.065,.016,.014)
  piping(head,0x482320,.002,[[.035,.053,-.117],[0,.055,-.126],[-.035,.053,-.117]])

  finish('curl')
  // Fade from bare nape to a dark crown. The back lies close to the skull.
  loft(head,hair,[
    [.021,.098,.087,.017,0,.007,9.4],[.052,.158,.116,.038,0,.006,4.7],
    [.083,.185,.145,.049,0,0,2.1],
    [.119,.208,.165,.045,0,0,1.85],[.151,.224,.204,.025,0,.004,1.25],
    [.185,.231,.254,.005,0,.006,1],[.223,.232,.253,.003],
    [.264,.191,.212],[.284,.124,.143]
  ],24)
  oval(head,hair,0,.254,-.006,.202,.112,.221)
  add(head,hair,curls())
}

// Distribute locks over an ellipsoidal scalp, then sweep a tapering curl
// through the tangent plane of each follicle. Thin paired strands at some
// tips break up the hairline. Each lock shares the head material and draw.
function curls(){
  const pos=[],tones=[],idx=[]
  const radial=new T.Vector3(),across=new T.Vector3(),up=new T.Vector3()
  const root=new T.Vector3(),center=new T.Vector3(),vertex=new T.Vector3()
  const count=94
  for(let i=0;i<count;i++){
    const a=i*2.399963
    const h=(i+.5)/count, r=Math.sqrt(1-h*h)
    const seed=Math.sin(13.94*i+2.9)
    const phase=3*Math.sin(i*11.137)
    radial.set(r*Math.cos(a),h,r*Math.sin(a))
    across.set(-Math.sin(a),0,Math.cos(a))
    up.crossVectors(across,radial)
    root.set(radial.x*.11,.186+radial.y*.107,radial.z*.12-.004)
    const coarse=.015+seed*.003
    const length=.02+.006*Math.cos(3.2*i)
    const twist=i%3===0?-1:1
    for(let strand=0;strand<(i%3===0?2:1);strand++){
      const sides=strand?3:5
      for(let k=0;k<=6;k++){
        const t=k/6
        const curl=phase+twist*4.9*t
        const rise=Math.sin(t*Math.PI)
        const distance=(strand?.034:.027)*rise-.011+.005*seed
        center.copy(root).addScaledVector(radial,distance)
          .addScaledVector(across,length*Math.sin(curl)+.013*(t-.5))
          .addScaledVector(up,.013*Math.cos(curl)+.031*(t-.5))
        const radius=(strand?.0024:coarse)*(.56+.53*rise-.47*t*t)
        const start=pos.length/3
        for(let j=0;j<sides;j++){
          const angle=(j+.5)*Math.PI*2/sides
          const ct=Math.cos(angle),st=Math.sin(angle)
          vertex.copy(center).addScaledVector(radial,radius*ct)
            .addScaledVector(across,radius*st*Math.sin(curl))
            .addScaledVector(up,radius*st*Math.cos(curl))
          pos.push(vertex.x,vertex.y,vertex.z)
          tones.push((.84+.26*seed)*(1.08+rise*(.92+.89*ct))*(strand?1.8:1))
          if(k){
            const m=start+j,n=start+(j+1)%sides
            if(twist<0)idx.push(m-sides,m,n,m-sides,n,n-sides)
            else idx.push(m-sides,n,m,m-sides,n-sides,n)
          }
        }
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('intensity',new T.Float32BufferAttribute(tones,1))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function roundedPanel(node,color,x,y,z,w,h,d,r,add,tilt=0){
  const g=new RoundedBoxGeometry(w,h,d,1,r)
  g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
  add(node,color,g.rotateZ(tilt).translate(x,y,z))
}

export function satchel(chest,{add,box,piping,shade,finish}) {
  finish('hide')
  const leather=0x4f433c, edge=0x232327, brass=0xd8b477
  function panel(color,x,y,z,w,h,d,r) {
    finish(color===brass?'hardware':'hide')
    if(r<=.004) {
      box(chest,color,...path([[x,y,z]])[0],w,h,d,.42)
    } else roundedPanel(chest,color,...path([[x,y,z]])[0],w,h,d,r,add,.42)
  }
  const path=points=>points.map(([x,y,z])=>[
    -.048+x*Math.cos(.42)-y*Math.sin(.42),.166+x*Math.sin(.42)+y*Math.cos(.42),.175+z])
  panel(edge,0,0,0,.292,.224,.109,.038)
  panel(leather,0,0,.037,.285,.209,.097,.03)
  panel(edge,0,-.017,.075,.259,.148,.055,.017)
  // A soft envelope flap bows over its contents. Scuff exposed edges
  // while leaving the undercut around the fasteners dark.
  panel(0x332922,0,.021,.097,.277,.139,.018,.008)
  const face=[],triangles=[],wear=[]
  const cols=24,rows=14
  for(let j=0;j<=rows;j++){
    const v=j/rows
    for(let i=0;i<=cols;i++){
      const u=i/cols*2-1
      const dome=(1-u*u)*Math.sin(v*Math.PI)
      const roll=Math.sin(u*13+v*4)*Math.abs(u)**3
      const crease=Math.exp(-(((v+.19*u-.65)/.09)**2))
      const scuff=(Math.sin(57*u+21*v)+Math.sin(16*v-u*9))*Math.abs(u)**5
      const pinch=Math.exp(-(((Math.abs(u)-.81)/.101)**2))*(1-v)**3
      const y=-.042+.13*v-.005*(1-u*u)*(1-v)
      const z=.107+.018*dome+.002*roll-.003*crease-.003*pinch+.0008*scuff
      face.push(...path([[u*.134*(1-.05*(1-v)**8),y,z]])[0])
      wear.push(.74+.61*dome+.65*Math.abs(u)**8+.21*roll-.31*crease+.26*scuff-.45*pinch)
      if(i && j){
        const k=j*(cols+1)+i
        triangles.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1)
      }
    }
  }
  const flap=new T.BufferGeometry()
  flap.setAttribute('position',new T.Float32BufferAttribute(face,3))
  flap.setAttribute('intensity',new T.Float32BufferAttribute(wear,1))
  flap.setIndex(triangles)
  flap.computeVertexNormals()
  add(chest,shade(leather,1.17),flap)
  // Sew the top fold just below the raised welt. Worn edge, channel
  // and shadow fall within the same draw as the leather flap.
  piping(chest,0x1d1c1b,.005,path([[-.13,.079,.11],[0,.084,.115],[.13,.079,.11]]))
  piping(chest,0x876e55,.002,path([[-.13,.082,.112],[0,.087,.118],[.13,.082,.112]]))
  panel(edge,.128,.079,.041,.041,.072,.024,.005)
  panel(brass,.128,.093,.059,.056,.023,.013,.002)
  panel(edge,.128,.093,.063,.043,.012,.013,.002)
  panel(brass,-.132,.062,.082,.014,.021,.015,.003)
  panel(edge,-.134,.036,.09,.017,.049,.014,.003)
  panel(brass,-.134,.021,.1,.014,.009,.007,.003)
  panel(0x302a26,0,-.026,.115,.045,.021,.007,.002)
  panel(brass,0,-.024,.121,.035,.012,.006,.002)
  // Zipper slider and tapered pull hang to one side of the bag.
  finish('hardware')
  piping(chest,brass,.003,path([[-.141,.068,.082],[-.157,.064,.09],
    [-.161,.041,.09],[-.152,.04,.09],[-.143,.061,.085]]))
  panel(0x54392a,-.161,.013,.091,.016,.064,.008,.004)
  panel(brass,-.161,.026,.097,.009,.01,.005,.002)
  for(const s of [-1,1]){
    panel(edge,s*.109,-.049,.097,.021,.067,.019,.004)
    panel(0x6c5744,s*.144,.035,.051,.018,.081,.012,.004)
    panel(0x392e27,s*.146,-.026,.033,.013,.089,.052,.006)
    panel(brass,s*.144,.03,.059,.009,.012,.005,.002)
    finish('hide')
    piping(chest,edge,.004,path([[s*.135,.06,.076],[s*.14,.01,.072],[s*.13,-.074,.068],[0,-.092,.069]]))
    panel(brass,s*.109,-.047,.108,.024,.012,.007,.002)
    panel(brass,s*.112,.056,.114,.009,.009,.006,.002)
    finish('hide')
    piping(chest,0x79604a,.00165,path([[s*.124,.07,.111],[s*.125,-.018,.112],[s*.112,-.036,.112],[0,-.038,.114]]))
    piping(chest,0x19171a,.004,path([[s*.138,.064,.101],[s*.136,-.026,.104],[s*.114,-.043,.105],[0,-.047,.106]]))
  }
  finish('twill')
  webbing(chest,edge,add)
  finish('hardware')
  box(chest,brass,.101,.404,.184,.078,.039,.016,-.49)
  finish('twill')
  box(chest,edge,.101,.404,.187,.063,.027,.016,-.49)
  finish('hardware')
  box(chest,0x8c714e,.101,.404,.197,.065,.006,.005,-.49)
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
    [-1,0,.6],[-.94,.006,.98],[-.86,.007,1.7],[-.77,.006,.67],
    [-.69,.009,1.14],[0,.011,1.42],[.69,.009,1.04],[.77,.006,.67],
    [.86,.007,1.7],[.94,.006,.98],[1,0,.6],[.91,-.006,.45],[-.91,-.006,.45]
  ]
  const pos=[],tone=[],indices=[],n=section.length
  const guide=new T.Vector3(),normal=new T.Vector3(),point=new T.Vector3()
  for(let i=0;i<=40;i++){
    const t=i/40,p=strap.getPoint(t),tangent=strap.getTangent(t)
    const side=T.MathUtils.smoothstep(t,.65,.88)
    guide.set(1-side,-.54-.46*side+.41*Math.sin(t*Math.PI)**4,0)
    guide.addScaledVector(tangent,-guide.dot(tangent)).normalize()
    normal.crossVectors(guide,tangent)
    const width=.029+.007*T.MathUtils.smoothstep(t,.04,.16)-.008*side
    for(let j=0;j<n;j++){
      const [u,d,light]=section[j]
      point.copy(p).addScaledVector(guide,u*width).addScaledVector(normal,d)
      pos.push(point.x,point.y,point.z)
      tone.push(light*(1+.14*Math.cos(30*t)))
      if(i){
        const a=i*n+j,b=i*n+(j+1)%n
        indices.push(a-n,b-n,b,a-n,b,a)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('intensity',new T.Float32BufferAttribute(tone,1))
  g.setIndex(indices)
  g.computeVertexNormals()
  add(chest,color,g)
}

// The last is wider at the ball of the foot. Pinch the inner arch, flatten
// the back of the heel and lift the toe of the layered sole off the ground.
export function sneaker(node,side,{add,loft,box,piping}){
  const upper=0x9e3825, overlay=0x762a20, canvas=0xe9d2b1
  function last(color,rows){
    const vertices=[],faces=[],tone=[],segments=24
    for(const [y,width,front,back,light=1] of rows){
      const first=vertices.length/3
      for(let j=0;j<segments;j++){
        const a=j*Math.PI*2/segments
        const x=Math.cos(a),t=Math.sin(a)
        const z=.5*(front+back)+.5*(back-front)*Math.sign(t)*Math.abs(t)**.72
        const arch=Math.max(0,1-((z+.041)/.062)**2)
        const curve=width*(side*x<0?1-.13*arch:1)
        const toe=Math.max(0,(-z-.145)/.064)
        vertices.push(curve*Math.sign(x)*Math.abs(x)**.69,y+.014*toe*toe,z)
        tone.push(light*(1-.21*arch))
        if(first){
          const i=first+j,k=first+(j+1)%segments
          faces.push(i-segments,i,k,i-segments,k,k-segments)
        }
      }
    }
    const top=vertices.length/3-segments
    for(let i=1;i<segments-1;i++)faces.push(0,i,i+1,top,top+i+1,top+i)
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    g.setAttribute('intensity',new T.Float32BufferAttribute(tone,1))
    g.setIndex(faces)
    g.computeVertexNormals()
    add(node,color,g)
  }
  last(0x625347,[[-.086,.056,-.196,.08],[-.079,.064,-.206,.089]])
  last(canvas,[[-.079,.065,-.207,.089,.74],[-.072,.067,-.207,.09],
    [-.056,.067,-.207,.091],[-.05,.064,-.201,.09,.8]])
  last(upper,[[-.051,.065,-.204,.09],[-.032,.064,-.2,.089],[-.018,.062,-.181,.086],
    [-.006,.064,-.135,.083],[.029,.064,-.084,.079],[.059,.061,-.065,.073]])
  last(overlay,[[.024,.065,-.089,.082],[.043,.066,-.082,.079],[.059,.063,-.069,.074]])
  loft(node,0x332927,[[.041,.124,.151,.002],[.071,.119,.142,.002]],16)
  for(const s of [-1,1]){
    piping(node,overlay,.009,[[0,-.038,.082],[s*.047,-.032,.074],[s*.062,.018,.015]])
    piping(node,canvas,.004,[[s*.062,-.028,-.126],[s*.064,-.012,-.068],[s*.062,.003,-.022]])
  }
  box(node,overlay,0,.002,.082,.064,.056,.011)
  box(node,canvas,0,-.003,.089,.037,.009,.005)
  for(let i=0;i<4;i++)box(node,canvas,0,-.002+i*.009,-.131+i*.014,.073,.006,.009,(i%2-.5)*.12)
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
