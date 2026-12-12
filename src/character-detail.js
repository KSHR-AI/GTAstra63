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
  const blotch=noise(6), nap=noise(24)
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const thread=(((x+y*2)%4)<2?9:-9)
    const light=213+thread+42*random()+38*nap(x,y)+31*blotch(x,y)
    const p=(y*size+x)*4
    pixels[p]=pixels[p+1]=pixels[p+2]=Math.min(255,light)
    pixels[p+3]=255
  }
  const map=new T.DataTexture(pixels,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return new T.MeshStandardMaterial({map,vertexColors:true,roughness:.79,color:new T.Color(1.13,1.13,1.13)})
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
      const y=.204+k*.024+Math.sin(i*7.41+k)*.009
      const point=(angle,radius,h)=>new T.Vector3(
        radius*Math.cos(angle)+.014*k/3,h,1.12*radius*Math.sin(angle)-.012*k/3)
      const path=new T.CatmullRomCurve3([
        point(a-.13,r-.009,y-.028),point(a,r+.007,y),
        point(a+.18,r+.005,y+.023),point(a+.32,r-.009,y+.031)])
      const lock=new T.TubeGeometry(path,5,.022,5,false)
      const p=lock.attributes.position
      const vertex=new T.Vector3()
      for(let j=0;j<p.count;j++) {
        const t=Math.floor(j/6)/5
        vertex.fromBufferAttribute(p,j).lerp(path.getPointAt(t),.67*t**4)
        p.setXYZ(j,vertex.x,vertex.y,vertex.z)
      }
      lock.computeVertexNormals()
      add(head,shade(hair,.93+.24*(i%4)),lock)
    }
  }
}

export function roundedPanel(node,color,x,y,z,w,h,d,r,add,tilt=0){
  const g=new RoundedBoxGeometry(w,h,d,1,r)
  g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
  add(node,color,g.rotateZ(tilt).translate(x,y,z))
}

export function satchel(chest,{add,box,piping,shade}) {
  const leather=0x392f2a, edge=0x1d1b1e, brass=0xb38b56
  function panel(color,x,y,z,w,h,d,r) {
    if(r<=.004) {
      box(chest,color,...path([[x,y,z]])[0],w,h,d,.42)
    } else roundedPanel(chest,color,...path([[x,y,z]])[0],w,h,d,r,add,.42)
  }
  const path=points=>points.map(([x,y,z])=>[
    -.054+x*Math.cos(.42)-y*Math.sin(.42),.184+x*Math.sin(.42)+y*Math.cos(.42),.19+z])
  panel(edge,0,0,0,.297,.198,.119,.032)
  panel(leather,0,0,.037,.289,.189,.097,.024)
  panel(edge,0,-.017,.075,.259,.148,.055,.017)
  panel(shade(leather,1.22),0,.023,.097,.272,.119,.026,.013)
  panel(0x85654e,0,.078,.108,.254,.005,.005,.002)
  panel(brass,0,-.02,.112,.046,.009,.005,.002)
  for(const s of [-1,1]){
    panel(edge,s*.109,-.049,.097,.021,.067,.019,.004)
    panel(brass,s*.109,-.047,.108,.024,.012,.007,.002)
    panel(brass,s*.112,.056,.111,.008,.008,.004,.002)
    piping(chest,0x6e5744,.002,path([[s*.124,.07,.109],[s*.125,-.018,.111],[s*.112,-.028,.111],[0,-.029,.111]]))
  }
  const strap=new T.CatmullRomCurve3([
    [-.011,.238,.226],[.061,.342,.165],[.109,.428,.163],[.144,.492,.159],[.182,.535,.071]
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
  box(chest,brass,.093,.397,.179,.071,.035,.016,-.49)
  box(chest,edge,.093,.397,.182,.056,.021,.016,-.49)
}
