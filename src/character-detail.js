import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Small repeatable twill, with dirt at two larger scales. Linear intensity
// multiplies the dyed vertex colors. The one map is shared across all joints.
export function jacketMaterial() {
  const size=128
  const pixels=new Uint8Array(size*size*4)
  let seed=9341
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5
  function noise(n) {
    const grid=Float32Array.from({length:n*n},random)
    const tap=(x,y)=>grid[x%n+n*(y%n)]
    return (x,y)=>{
      const u=x*n/size,v=y*n/size,i=Math.floor(u),j=Math.floor(v)
      const mix=T.MathUtils.lerp
      return mix(mix(tap(i,j),tap(i+1,j),u-i),mix(tap(i,j+1),tap(i+1,j+1),u-i),v-j)
    }
  }
  const blotch=noise(7), nap=noise(32)
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const thread=(((x+y*2)%4)<2?9:-9)
    const stain=blotch(x,y)
    const light=202+thread+71*random()+109*nap(x,y)+53*stain
    const p=(y*size+x)*4
    pixels[p]=Math.min(255,light)
    pixels[p+1]=Math.min(255,light-12*stain)
    pixels[p+2]=Math.min(255,light-21*stain)
    pixels[p+3]=255
  }
  const map=new T.DataTexture(pixels,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return new T.MeshStandardMaterial({map,vertexColors:true,roughness:.72,color:new T.Color(1.29,1.29,1.29)})
}

export function portrait(head,skin,hair,{loft,oval,piping,shade,add}) {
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

  // Fade from bare nape to a dark crown. The back lies close to the skull.
  loft(head,hair,[
    [.028,.108,.093,.027,0,.004,5.4],[.052,.161,.121,.038,0,.003,3.1],
    [.083,.185,.145,.049,0,0,2.1],
    [.119,.208,.165,.045,0,0,1.85],[.151,.224,.204,.025,0,.004,1.25],
    [.185,.231,.254,.005,0,.006,1],[.223,.232,.253,.003],
    [.264,.191,.212],[.284,.124,.143]
  ],24)
  oval(head,hair,0,.254,-.006,.202,.112,.221)
  // Stagger short curved locks in rings. Vary the root and tip radii so the
  // highlights follow the flow of the hair without a row of identical curls.
  for(let k=0;k<4;k++){
    const count=22-5*k
    for(let i=0;i<count;i++){
      const a=(i+k*.47)*Math.PI*2/count
      const r=.101-k*k*.0085
      const y=.194+k*.026+Math.sin(i*17.33+k)*.011
      const twist=.27*Math.cos(5.38*i)+.24
      const point=(angle,radius,h)=>new T.Vector3(
        radius*Math.cos(angle)+.014*k/3,h,1.12*radius*Math.sin(angle)-.012*k/3)
      const path=new T.CatmullRomCurve3([
        point(a-.12,r-.009,y-.032),point(a,r+.009,y),
        point(a+twist*.47,r+.008,y+.021),point(a+twist,r-.009,y+.032)])
      const lock=new T.TubeGeometry(path,5,.022+.004*Math.sin(a*7),5,false)
      const p=lock.attributes.position
      const vertex=new T.Vector3()
      const highlights=[]
      for(let j=0;j<p.count;j++) {
        const t=Math.floor(j/6)/5
        vertex.fromBufferAttribute(p,j).lerp(path.getPointAt(t),.67*t**4)
        p.setXYZ(j,vertex.x,vertex.y,vertex.z)
        highlights.push(.62+1.42*Math.sin(Math.PI*t)**2+.22*Math.cos(j*2.51))
      }
      lock.setAttribute('intensity',new T.Float32BufferAttribute(highlights,1))
      lock.computeVertexNormals()
      add(head,shade(hair,.86+.33*(i%4)),lock)
    }
  }
}

export function roundedPanel(node,color,x,y,z,w,h,d,r,add,tilt=0){
  const g=new RoundedBoxGeometry(w,h,d,1,r)
  g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
  add(node,color,g.rotateZ(tilt).translate(x,y,z))
}

export function satchel(chest,{add,box,piping,shade}) {
  const leather=0x473a31, edge=0x242325, brass=0xbb945e
  function panel(color,x,y,z,w,h,d,r) {
    if(r<=.004) {
      box(chest,color,...path([[x,y,z]])[0],w,h,d,.42)
    } else roundedPanel(chest,color,...path([[x,y,z]])[0],w,h,d,r,add,.42)
  }
  const path=points=>points.map(([x,y,z])=>[
    -.042+x*Math.cos(.42)-y*Math.sin(.42),.183+x*Math.sin(.42)+y*Math.cos(.42),.185+z])
  panel(edge,0,0,0,.315,.212,.119,.027)
  panel(leather,0,0,.037,.291,.198,.097,.024)
  panel(edge,0,-.017,.075,.259,.148,.055,.017)
  // A soft envelope flap bows over its contents. Scuff exposed edges
  // while leaving the undercut around the fasteners dark.
  const flap=new RoundedBoxGeometry(.272,.129,.026,3,.012)
  const posFlap=flap.attributes.position
  const wear=[]
  for(let i=0;i<posFlap.count;i++){
    const x=posFlap.getX(i)/.136,y=posFlap.getY(i)/.0645
    const bow=(1-x*x)*(1-y*y)
    posFlap.setZ(i,posFlap.getZ(i)+.013*bow)
    wear.push(.88+.58*bow+.21*Math.sin(3*x+1.3*y)+.25*Math.abs(y)**8)
  }
  flap.setIndex(Array.from({length:posFlap.count},(_,i)=>i))
  flap.setAttribute('intensity',new T.Float32BufferAttribute(wear,1))
  add(chest,shade(leather,1.32),flap.rotateZ(.42).translate(...path([[0,.023,.097]])[0]))
  panel(0x85654e,0,.078,.108,.253,.005,.005,.002)
  panel(brass,-.132,.062,.082,.014,.021,.015,.003)
  panel(edge,-.134,.036,.09,.017,.049,.014,.003)
  panel(brass,-.134,.021,.1,.014,.009,.007,.003)
  panel(brass,0,-.02,.12,.038,.009,.006,.002)
  for(const s of [-1,1]){
    panel(edge,s*.109,-.049,.097,.021,.067,.019,.004)
    panel(0x6c5744,s*.144,.035,.051,.018,.081,.012,.004)
    panel(brass,s*.144,.03,.059,.009,.012,.005,.002)
    piping(chest,edge,.004,path([[s*.135,.06,.076],[s*.14,.01,.072],[s*.13,-.074,.068],[0,-.092,.069]]))
    panel(brass,s*.109,-.047,.108,.024,.012,.007,.002)
    panel(brass,s*.112,.056,.111,.008,.008,.004,.002)
    piping(chest,0x6e5744,.002,path([[s*.124,.07,.111],[s*.125,-.018,.112],[s*.112,-.032,.112],[0,-.033,.114]]))
  }
  const strap=new T.CatmullRomCurve3([
    [.001,.248,.225],[.067,.342,.171],[.105,.427,.167],[.15,.498,.175],[.181,.542,.083]
  ].map(p=>new T.Vector3(...p)))
  const webbing=new T.TubeGeometry(strap,20,.032,8,false)
  const pos=webbing.attributes.position
  for(let i=0;i<pos.count;i++) {
    const center=strap.getPointAt(Math.floor(i/9)/20)
    pos.setZ(i,center.z+(pos.getZ(i)-center.z)*.36)
  }
  webbing.computeVertexNormals()
  add(chest,edge,webbing)
  piping(chest,edge,.027,[[.182,.534,.09],[.188,.537,.002],[.176,.505,-.097],
    [.135,.456,-.151],[.058,.361,-.167],[-.017,.281,-.161],
    [-.164,.161,-.102],[-.206,.122,.016],[-.191,.116,.151],[-.167,.109,.194]])
  for(const s of [-1,1]){
    piping(chest,0x4d4541,.002,pathOnStrap(s))
  }
  function pathOnStrap(s){
    return [.1,.28,.46,.65,.81].map(t=>{
      const p=strap.getPointAt(t)
      return [p.x+s*.019,p.y-s*.011,p.z+.009]
    })
  }
  box(chest,brass,.093,.397,.179,.071,.035,.016,-.49)
  box(chest,edge,.093,.397,.182,.056,.021,.016,-.49)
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
