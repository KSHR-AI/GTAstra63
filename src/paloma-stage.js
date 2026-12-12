import * as T from 'three'

const {PI,cos,sin,abs}=Math
const center=4.93,gold=0xe4b369,bronze=0x996133,teal=0x14454b,ebony=0x102329
const velvet=0xad1830,walnut=0x673528

// Sweep from left to right, then bottom to top. Bake occlusion into the
// folds themselves so even the narrow gathers hold their depth in low light.
function fabric(kit,finish,color,cols,rows,point,reverse=false){
  const position=[],shade=[],index=[]
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const [x,y,z,k=1]=point(i/cols,j/rows)
    position.push(x,y,z)
    shade.push(k,k,k)
    if(i && j){
      const a=j*(cols+1)+i,b=a-cols-1
      if(reverse)index.push(b-1,a-1,b,b,a-1,a)
      else index.push(b-1,b,a-1,b,a,a-1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('color',new T.Float32BufferAttribute(shade,3))
  g.setIndex(index)
  kit.add(finish,color,g)
}

function braid(kit,count,radius,point){
  const path=[]
  for(let i=0;i<=count;i++){
    const [x,y,z]=point(i/count)
    path.push(new T.Vector3(x-.005,y,z))
  }
  kit.add('brass',gold,new T.TubeGeometry(new T.CatmullRomCurve3(path),count,radius,5))
}

function tassel({cyl},x,y,z){
  cyl('brass',bronze,x,y-.064,z,.009,.009,.13,6)
  cyl('brass',gold,x,y-.146,z,.025,.044,.044,8)
  cyl('brass',gold,x,y-.184,z,.044,.031,.032,8)
  cyl('brass',0xc78a40,x,y-.274,z,.03,.066,.154,8)
  cyl('brass',gold,x,y-.213,z,.039,.043,.024,8)
}

function curtain(kit,side){
  // Pinch the whole panel at the tieback. Vary both the phase and the
  // amplitudes of the flutes as the hem loosens and rests on the boards.
  function pleat(u,v){
    const pull=Math.exp(-(((v-.312)/.137)**2))
    const flare=1-.47*pull-.13*sin(v*PI)
    const wave=10*PI*u+.67*sin(14*u+4*v)+.38*cos(9*u-7*v)
    const fold=cos(wave)-.19*cos(2*wave)
    const x=8.855-(.069+.038*flare)*fold-.062*sin(PI*u)-.035*cos(PI*v*3)
    const y=.316+4.35*v+.013*sin(wave+v)*(1-v)
    const z=center+side*(4.116-.631*u*flare)
    const tie=Math.exp(-(((v-.312)/.044)**2))
    return [x,y,z,(.74+.49*fold)*(1-.65*tie)*(1-.35*v**4)]
  }
  fabric(kit,'leather',0x761226,36,5,(u,v)=>{
    const fold=cos(12*PI*u+.58*sin(PI*v))
    return [9.173-.048*fold,.307+4.01*v,center+side*(4.56-1.071*u),.62+.389*fold]
  },side>0)
  fabric(kit,'leather',velvet,42,16,pleat,side>0)
  braid(kit,16,.014,v=>pleat(1,v))
  // A curved band of passementerie spans the gathered ridges.
  function band(u,v){
    const t=Math.min(1,u*1.25),wrap=Math.max(0,5*u-4)
    const [,y,z]=pleat(t,.312)
    return [8.698-.055*sin(PI*t)+.184*wrap,y+.095*(v-.5)+.082*(t-.5),z-side*.049*t]
  }
  fabric(kit,'brass',bronze,10,1,band,side>0)
  for(const v of [0,1])braid(kit,10,.011,u=>band(u,v))
  tassel(kit,8.656,1.72,center+side*3.839)
}

function pelmet(kit){
  // A recessed pleated skirt fills the gaps between the three swags.
  fabric(kit,'leather',0x761226,192,1,(u,v)=>{
    const fold=cos(64*PI*u+.5*sin(20*u))
    return [9.06-.06*fold,4.065+v*1.13,center+8.2*(u-.5),.63+.41*fold]
  })
  for(const i of [-1,0,1]){
    // Compress the horizontal folds towards their two suspension points.
    // The wider middle swag laps over the two outer ones.
    const width=i?1.37:1.49,sag=i?.75:.868
    function swag(u,v){
      const a=(2*u-1)*1.38,span=cos(a)
      const fall=(span-.188)/.812
      const wave=PI*(8*v+.18*fall)+.35
      const fold=cos(wave)-.195*cos(2*wave)
      const z=center+2.64*i+width*sin(a)*(1+.068*v)
      const y=4.865+.29*v-sag*fall*(1-.84*v)
      const x=(i?8.664:8.55)-span*(.082*fold+.065)-.048*v
      return [x,y,z,(.74+.5*fold)*(.62+.45*span)]
    }
    fabric(kit,'leather',velvet,24,22,swag)
    braid(kit,24,.022,u=>swag(u,0))
  }
  for(const side of [-1,1])tassel(kit,8.35,4.789,center+side*1.322)
}

function lightTower(kit,side){
  const {box}=kit,z=center+side*4.35
  box('wood',ebony,8.683,2.788,z,.228,4.96,.65)
  for(const s of [-1,1])box('brass',bronze,8.553,2.8,z+s*.315,.051,4.92,.024)
  for(const i of [-1,0,1]){
    const offset=abs(i),u=z+i*.17,x=8.45+.07*offset
    const top=4.15-.335*offset,foot=1.15+.224*offset
    box('wood',teal,x+.08,2.841,u,.215,4.558,.166)
    for(const s of [-1,1]){
      box('brass',gold,x-.029,2.804,u+s*.069,.062,4.485,.019)
      box('brass',bronze,x-.038,2.63,u+s*.043,.024,3.32,.009)
    }
    // Ribbed opal diffuser between stepped brass ferrules.
    box('glow',0xffbc61,x-.044,(top+foot)/2,u,.046,top-foot,.072)
    box('glow',0xffdf96,x-.071,(top+foot)/2,u,.013,top-foot,.032)
    for(const s of [-1,1]){
      const y=s>0?top:foot
      for(let j=0;j<3;j++)
        box('brass',j===1?bronze:gold,x-.048,y+s*(.028+.056*j),u,.086,.056,.148-.032*j)
      box('brass',gold,x-.037,y+s*.281,u,.056,.228,.023)
    }
  }
  box('wood',ebony,8.678,.4,z,.253,.2,.636)
  for(const s of [-1,1]){
    const y=s>0?5.05:.705
    box('wood',teal,8.524,y,z,.355,.45,.664)
    box('brass',gold,8.513,y-s*.229,z,.397,.05,.68)
    box('brass',bronze,8.511,y-s*.154,z,.366,.021,.67)
    box('brass',gold,8.334,y,z,.036,.207,.207,PI/4)
    box('wood',ebony,8.316,y,z,.028,.154,.154,PI/4)
    box('brass',gold,8.297,y,z,.02,.076,.076,PI/4)
  }
}

function crown({box}){
  box('wood',ebony,8.932,5.167,center,1.032,.44,8.55)
  for(const [y,h,x,d,color] of [
    [4.971,.057,8.394,.101,gold],[5.031,.063,8.374,.121,bronze],
    [5.264,.035,8.372,.122,gold],[5.337,.099,8.33,.168,teal]
  ])box(color===teal?'wood':'brass',color,x,y,center,d,h,8.59)
  // Fan-shaped relief above the centre and both swag joints.
  for(const i of [-1,0,1]){
    const z=center+i*1.322,r=i?.7:1
    for(let j=-4;j<=4;j++){
      const angle=j*.29
      const h=r*(.476-.023*abs(j))
      const y=4.761+.023*abs(i)
      box('brass',j%2?bronze:gold,8.287-.007*(4-abs(j)),y+.5*h*cos(angle),
        z+.5*h*sin(angle),.061,h,.072*r,angle)
    }
    box('brass',gold,8.252,4.8,z,.109,.198*r,.198*r,PI/4)
    box('wood',teal,8.193,4.8,z,.023,.128*r,.128*r,PI/4)
  }
}

function apron(kit){
  // A continuous bowed stage with eight shallow scallops. Sweep the same
  // curve through each bead of the nosing to keep the seams tight.
  function edge(u){
    return 8.185+.082*(2*u-1)**2-.022*cos(u*16*PI)
  }
  const profile=[
    ['wood',ebony,.03,0],['wood',walnut,.03,.081],['brass',gold,.03,.101],
    ['wood',walnut,.03,.113],['wood',ebony,.03,.201],['brass',bronze,0,.227],
    ['wood',walnut,0,.252],['brass',gold,0,.276],['wood',walnut,.02,.3]
  ]
  for(let i=1;i<profile.length;i++){
    const [,,dx,y]=profile[i-1]
    const [finish,color,x1,y1]=profile[i]
    fabric(kit,finish,color,64,1,(u,v)=>[edge(u)+(v?x1:dx),v?y1:y,center+9.38*(u-.5)])
  }
  fabric(kit,'wood',walnut,64,1,(u,v)=>[v?9.72:edge(u)+.02,.3,center+9.38*(u-.5)])
  for(let i=-7;i<=7;i++){
    const z=center+i*.58
    kit.cyl('metal',ebony,8.42,.326,z,.096,.113,.052,8)
    kit.cyl('brass',gold,8.42,.359,z,.094,.097,.018,8)
    kit.cyl('glow',0xffbb68,8.42,.388,z,.049,.076,.041,8)
  }
}

export function palomaStage(kit){
  apron(kit)
  kit.box('matte',0x110d14,9.478,2.8,center,.29,4.97,9.38)
  for(const side of [-1,1]){
    kit.box('brass',bronze,9.284,2.35,center+side*3.455,.04,3.204,.025)
    kit.box('brass',bronze,9.284,2.35+side*1.592,center,.04,.02,6.89)
    curtain(kit,side)
    lightTower(kit,side)
  }
  pelmet(kit)
  crown(kit)
}
