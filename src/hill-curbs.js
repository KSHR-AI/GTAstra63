import {BufferGeometry,CircleGeometry,Color,CylinderGeometry,Float32BufferAttribute,PlaneGeometry,
  Quaternion,QuadraticBezierCurve3,RingGeometry,TorusGeometry,Vector3} from 'three'
import {height} from './street-surface.js'

const half=Math.PI/2
const oxide=0x874a2c, iron=0x493e35, recess=0x282420, zinc=0x9a9281

// Fit a thin layer of chipped enamel to the nine flats of the existing
// casting. Let rust rise unevenly from the shoe and collect under the flange.
function barrel(kit,x,y,z){
  const layers=[[.149,iron],[.165,oxide],[.191,0xb2835d],[.232,0xd1b99a],
    [.36,0xd8ceba],[.65,0xe5ddcb],[.683,0x98816a],[.699,iron]]
  const shell=new CylinderGeometry(.143,.143,1,9,layers.length-1,true)
  const p=shell.attributes.position,colors=[],color=new Color()
  for(let i=0;i<p.count;i++){
    const row=Math.round((p.getY(i)+.5)*(layers.length-1))
    const [h,tint]=layers[row]
    const stain=.5+.5*Math.sin(x*4+z+p.getX(i)*68+p.getZ(i)*49)
    p.setY(i,h+(row===2?.024:row===3?.066:0)*stain)
    color.set(tint).multiplyScalar(.82+.21*stain)
    colors.push(color.r,color.g,color.b)
  }
  shell.setAttribute('color',new Float32BufferAttribute(colors,3))
  kit.add('wall',0xffffff,shell.translate(x,y,z))
}

const blankLink=new BufferGeometry().copy(new TorusGeometry(.01,.0037,3,6)).rotateZ(half)
// Alternate the link planes and space them by arc length so they don't
// bunch at the low point of the tether.
function retainer(kit,x,y,z,s,side){
  const point=(u,h,d)=>new Vector3(x+s*u,y+h,z+side*d)
  const chain=new QuadraticBezierCurve3(point(.188,.447,.042),
    point(.194,.14-.036*s,.146),point(.065,.37,.148))
  const up=new Vector3(0,1,0),q=new Quaternion()
  const path=chain.getSpacedPoints(12)
  for(let i=0;i<12;i++){
    const a=path[i],b=path[i+1],center=a.clone().lerp(b,.5)
    const link=blankLink.clone().scale(1,(a.distanceTo(b)+.01)/.02,1).rotateY(.43+i*half)
    link.applyQuaternion(q.setFromUnitVectors(up,b.clone().sub(a).normalize()))
    kit.add('metal',i%3?iron:0x806954,link.translate(...center))
  }
}

function hydrant(kit,x,z){
  const {cyl,box}=kit,y=height(x,z)+.15,side=z<60?1:-1
  barrel(kit,x,y,z)
  cyl('matte',iron,x,y+.006,z,.209,.219,.14,9)
  cyl('metal',0x8b6a4e,x,y+.105,z,.209,.208,.018,9)
  cyl('brass',0x99866a,x,y+.705,z,.165,.165,.017,12)
  cyl('ceramic',0xe8dcc5,x,y+.786,z,.188,.184,.024,9)
  cyl('matte',iron,x,y+.895,z,.077,.088,.017,8)
  cyl('metal',zinc,x,y+.934,z,.059,.061,.014,8)
  for(let i=0;i<8;i++){
    const a=(i+.5)*Math.PI/4,s=Math.sin(a),c=Math.cos(a)
    cyl('metal',i%3?0x876e53:oxide,x+.154*s,y+.162,z+.154*c,.016,.02,.023,6)
    cyl('metal',i%3?zinc:iron,x+.166*s,y+.811,z+.166*c,.013,.016,.024,6)
  }

  // The larger street-facing outlet has a rolled rim, black gasket and
  // pentagonal wrench lug. The two lateral outlets belong to the base prop.
  function outlet(finish,color,d,r,base,h,sides=12){
    cyl(finish,color,x,y+.505,z+side*d,r,base,h,sides,side*half)
  }
  outlet('matte',0xc5b296,.125,.097,.119,.076)
  outlet('metal',iron,.16,.106,.106,.021)
  outlet('brass',0xb08c59,.18,.104,.11,.026)
  outlet('matte',0x82684d,.194,.082,.098,.012)
  outlet('brass',0xc6a371,.21,.036,.044,.033,5)
  for(const s of [-1,1]){
    box('metal',iron,x+s*.188,y+.457,z+side*.039,.028,.054,.027)
    box('brass',0x957456,x+s*.065,y+.37,z+side*.132,.023,.037,.048)
    retainer(kit,x,y,z,s,side)
  }
}

function cabinet(kit,x,y,z){
  const {box,cyl,tube}=kit
  const green=0x58665f,edge=0x859086
  for(const s of [-1,1]){
    const u=x+s*.047
    tube('metal',zinc,.013,[[u,y+.66,z+.108],[u,y+.794,z+.108],
      [u,y+.844,z+.145],[u,y+.994,z+.145]],7)
    cyl('metal',iron,u,y+.633,z+.108,.02,.022,.13,6)
    cyl('metal',iron,u,y+.948,z+.145,.02,.02,.035,8)
    cyl('brass',0xaf9573,u,y+.928,z+.145,.022,.022,.013,6)
    const v=y+1.168+s*.145
    cyl('metal',zinc,x,v,z,.103,.103,.03,12)
    box('metal',iron,x,v,z+.097,.154,.05,.055)
    box('metal',zinc,x-.103,v,z+.167,.022,.055,.033)
  }
  box('matte',green,x,y+1.168,z+.15,.203,.416,.086)
  box('matte',recess,x,y+1.168,z+.193,.2,.406,.008)
  box('matte',edge,x,y+1.168,z+.201,.198,.395,.012)
  box('matte',green,x,y+1.168,z+.207,.182,.379,.007)
  box('metal',edge,x,y+1.376,z+.159,.217,.016,.116)
  cyl('metal',zinc,x+.062,y+1.155,z+.214,.017,.017,.012,8,half)
  box('matte',recess,x+.062,y+1.155,z+.221,.004,.021,.003,0,0,.34)
  for(let i=0;i<4;i++){
    box('matte',0x374139,x,y+1.023+.019*i,z+.212,.106,.011,.005)
    box('metal',edge,x,y+1.029+.019*i,z+.214,.11,.006,.009)
  }
  // Porcelain warning badge.
  box('matte',recess,x,y+1.267,z+.212,.097,.097,.005,0,0,Math.PI/4)
  box('ceramic',0xe5ae4c,x,y+1.267,z+.215,.084,.084,.004,0,0,Math.PI/4)
  box('matte',recess,x,y+1.267,z+.217,.025,.009,.004)
  for(const s of [-1,1])box('matte',recess,x+s*.002,y+1.267+s*.016,z+.218,.011,.044,.004,0,0,-.59)
}

function signal(kit,x,z){
  const y=height(x,z)+.09,side=z<60?1:-1
  const {cyl,box}=kit
  if(side>0)cabinet(kit,x,y,z)
  for(let i=0;i<4;i++){
    const a=half*i
    cyl('metal',i===1?oxide:zinc,x+.222*Math.cos(a),y+.187,z+.222*Math.sin(a),.019,.024,.024,6)
  }
  // Inspection plate between adjacent ribs on the pedestal.
  const a=(side>0?0:Math.PI)-Math.sign(x)*side*Math.PI/8,s=Math.sin(a),c=Math.cos(a)
  function plate(finish,color,h,d,w,b,t){
    box(finish,color,x+d*s,y+h,z+d*c,w,b,t,0,a)
  }
  plate('matte',recess,.361,.174,.096,.251,.018)
  plate('matte',0x596058,.361,.185,.085,.231,.013)
  for(const h of [.271,.451])plate('metal',zinc,h,.195,.017,.017,.009)
  // The narrow paint bands stop below the walk indication and its bracket.
  cyl('matte',iron,x,y+1.778,z,.102,.102,.125,12)
  cyl('ceramic',0xe6d9ba,x,y+1.778,z,.105,.105,.087,12)
  cyl('ceramic',0xb56931,x,y+1.778,z,.108,.108,.042,12)
}

// Both kinds of service cover sit on full-height slabs, clear of the
// tactile pads. Conform each vertex to the grade including the crossfall.
function cover(kit,x,z,angle){
  function lay(finish,color,h,g,u=0,v=0){
    g.rotateX(-half).translate(u,h,v).rotateY(angle).translate(x,0,z)
    const p=g.attributes.position
    for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+height(p.getX(i),p.getZ(i))+.15)
    g.computeVertexNormals()
    kit.add(finish,color,g)
  }
  function bar(finish,color,h,u,v,w,d,a=0){
    lay(finish,color,h,new PlaneGeometry(w,d).rotateZ(a),u,v)
  }
  return {lay,bar}
}

function meter(kit,x,z,angle){
  const {lay,bar}=cover(kit,x,z,angle)
  lay('matte',recess,.002,new CircleGeometry(.195,24))
  lay('metal',0x8d7260,.006,new RingGeometry(.161,.184,24))
  lay('wall',0x62594e,.005,new CircleGeometry(.151,24))
  lay('brass',0xa6855d,.008,new RingGeometry(.123,.133,24))
  for(const s of [-1,1]){
    bar('matte',recess,.008,0,.103*s,.045,.018)
    for(let i=-2;i<=2;i++){
      const end=Math.sqrt(.11**2-(i*.032)**2)
      bar('metal',0x918876,.009,(.045+end)*s/2,i*.032,end-.045,.012)
    }
  }
  // The raised diamond and its centre plug are cast into the lid.
  bar('brass',0xc19967,.008,0,0,.064,.064,Math.PI/4)
  lay('matte',iron,.01,new CircleGeometry(.022,6))
}

function hatch(kit,x,z,angle){
  const {bar,lay}=cover(kit,x,z,angle)
  bar('matte',recess,.002,0,0,.384,.815)
  bar('metal',0x817365,.005,0,0,.362,.793)
  bar('matte',recess,.007,0,0,.322,.744)
  bar('wall',0x6f6c61,.009,0,0,.303,.726)
  for(const s of [-1,1]){
    bar('matte',recess,.011,0,s*.314,.078,.024)
    for(const t of [-1,1]){
      lay('metal',zinc,.012,new CircleGeometry(.015,6),s*.116,t*.325)
      bar('matte',recess,.013,s*.116,t*.325,.016,.005,s*.63)
    }
  }
  for(let i=-5;i<=5;i++)for(let j=-2;j<=2;j++){
    bar('metal',0x918e82,.012,j*.055,i*.051,.043,.013,(i+j)%2?.72:-.72)
  }
}

export function hillCurbs(kit){
  for(const [x,z] of [[-12.74,50.68],[12.87,50.68],[8.81,47.6],[-8.81,72.4]])hydrant(kit,x,z)
  for(const x of [-9.2,9.2])for(const z of [50.8,69.2])signal(kit,x,z)

  meter(kit,-13.43,51.21,.11)
  meter(kit,13.62,50.97,-.28)
  meter(kit,9.37,47.05,half)
  meter(kit,-9.17,73.24,-half)
  hatch(kit,-9.01,46.99,0)
  hatch(kit,10.98,45.06,0)
  hatch(kit,13.07,68.86,half)
}
