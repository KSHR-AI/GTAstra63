import * as T from 'three'
import {lightPaper} from './cafe-light.js'

const walnut=0x6c3521, stain=0x3a2019, moulding=0x8c4d2a, brass=0xc19049
const gold=0xf3c873, enamel=0x174841, jade=0x23615a, cream=0xffedc7
const baked=[
  ['Butter croissant','4.25'],['Morning bun','4.50'],
  ['Chocolate slice','5.50'],['Berry tart','5.00']
]
const tau=Math.PI*2

// The pastry names also drive the four cards in the glass cabinet.
export function cafeCounter(kit){
  const {box,cyl}=kit
  const art=signwriting(kit.root)
  box('wood',stain,0,.485,-5.497,7.55,.97,.872)
  box('wood',walnut,0,.536,-5.054,7.58,.756,.026)
  box('wood',stain,0,.153,-5.038,7.61,.117,.092)
  for(const y of [.21,.873,.914]){
    box('wood',moulding,0,y,-5.023,7.61,.032,.048)
    box('brass',brass,0,y+.01,-4.996,7.61,.009,.009)
  }
  // Bookmatched panels, recessed fields and narrow fluted stiles.
  for(let i=-3;i<=3;i++){
    const x=i*1.07
    box('wood',stain,x,.544,-5.034,.937,.57,.023)
    box('wood',i%2?0x70402b:0x663520,x,.544,-5.02,.862,.509,.023)
    for(const s of [-1,1]){
      box('wood',moulding,x+.438*s,.544,-5.009,.022,.54,.019)
      box('wood',moulding,x,.544+.261*s,-5.009,.862,.018,.019)
      box('brass',brass,x+.411*s,.544,-5.006,.006,.461,.005)
      box('brass',brass,x,.544+.23*s,-5.006,.829,.006,.005)
    }
  }
  for(let i=0;i<=7;i++){
    const x=(i-3.5)*1.07
    box('wood',walnut,x,.546,-5.02,.105,.642,.061)
    for(let k=-1;k<=1;k++)box('wood',moulding,x+.026*k,.546,-4.986,.013,.584,.014)
    for(const y of [.235,.848])box('brass',brass,x,y,-4.978,.102,.027,.019)
    if(i===0||i===2||i===5||i===7){
      cyl('brass',brass,x,.155,-4.979,.037,.037,.069,10,Math.PI/2)
      box('brass',brass,x,.112,-4.973,.032,.088,.031)
    }
  }
  cyl('brass',gold,0,.153,-4.959,.021,.021,7.6,12,0,0,Math.PI/2)
  box('wood',stain,0,.958,-5.44,7.65,.074,.99)
  box('brass',brass,0,.991,-5.44,7.68,.012,1.012)
  box('marble',0xe8dcc7,0,1.022,-5.44,7.7,.056,1.02)
  box('brass',brass,0,.546,-4.995,.756,.231,.018)
  box('matte',enamel,0,.546,-4.983,.738,.213,.011)
  art('crest',0,.546,-4.976,.716,.197)
  for(const s of [-1,1]){
    // Wing counters close the staff area while leaving two side aisles.
    box('wood',walnut,3.61*s,.492,-7.322,.442,.984,2.742)
    box('brass',brass,3.61*s,.988,-7.322,.456,.02,2.742)
    box('marble',0xe8dcc7,3.61*s,1.022,-7.322,.48,.056,2.742)
  }
  backBar(kit,art)
  displayCase(kit,art)
  art.finish?.()
}

function displayCase(kit,art){
  const {box,cyl,add}=kit
  const x=2.15
  box('wood',walnut,x,1.094,-5.422,2.49,.088,.823)
  box('brass',brass,x,1.13,-5.422,2.495,.022,.83)
  box('matte',enamel,x,1.415,-5.806,2.424,.547,.045)
  for(const side of [-1,1]){
    box('metal',0x8d8e81,x+side*.603,1.42,-5.771,1.182,.519,.023)
    box('brass',brass,x+side*.108,1.435,-5.749,.018,.143,.023)
  }
  // Sweep the rolled front glass and the three brass ribs over the same
  // quarter-circle. A single sheet avoids dark doubled reflections.
  const section=[[1.14,-5.046],[1.576,-5.046]]
  for(let i=1;i<=6;i++){
    const angle=i*Math.PI/12
    section.push([1.576+.135*Math.sin(angle),-5.181+.135*Math.cos(angle)])
  }
  const panel=[],faces=[]
  for(const [y,z] of section){
    const i=panel.length/3
    panel.push(.93,y,z,3.37,y,z)
    if(i)faces.push(i-2,i-1,i,i,i-1,i+1)
  }
  const glass=new T.BufferGeometry()
  glass.setAttribute('position',new T.Float32BufferAttribute(panel,3))
  glass.setIndex(faces)
  glass.computeVertexNormals()
  add('glass',0xd9f7ef,glass)
  for(const s of [-1,1]){
    const edge=[[1.14,-5.77],...section,[1.711,-5.77]]
    const cheek=new T.BufferGeometry(),triangles=[]
    cheek.setAttribute('position',new T.Float32BufferAttribute(edge.flatMap(([y,z])=>[x+s*1.218,y,z]),3))
    for(let j=2;j<edge.length;j++)triangles.push(0,s>0?j:j-1,s>0?j-1:j)
    cheek.setIndex(triangles)
    add('glass',0xe2feff,cheek)
  }
  for(const t of [-1,0,1]){
    const u=x+1.219*t
    kit.tube('brass',gold,t?.018:.011,section.map(([y,z])=>[u,y,z]),6)
    box('brass',brass,u,1.419,-5.775,.039,.576,.049)
    for(const y of [1.15,1.418])box('brass',brass,u,y,-5.435,.031,.027,.744)
  }
  box('wood',walnut,x,1.726,-5.5,2.466,.041,.648)
  box('brass',gold,x,1.708,-5.5,2.49,.013,.66)
  box('brass',brass,x,1.751,-5.5,2.479,.015,.651)
  add('glass',0xfaf6ff,new T.PlaneGeometry(2.417,.674).rotateX(-Math.PI/2).translate(x,1.425,-5.441))
  for(const h of [1.151,1.423,1.687]){
    const z=h>1.6?-5.166:-5.081
    box('brass',brass,x,h,z,2.45,.03,.028)
    box('glow',0xffdc8e,x,h-.012,z+.015,2.382,.008,.007)
    if(h>1.2)box('glow',0xffdc9d,x,h-.018,-5.419,2.346,.014,.028)
  }
  for(let i=0;i<4;i++){
    const a=1.551+1.198*(i%2),y=i<2?1.43:1.141
    box('ceramic',cream,a,y+.01,-5.444,1.12,.018,.536)
    box('matte',0xc99562,a,y+.021,-5.444,1.07,.006,.49)
    for(const s of [-1,1]){
      box('ceramic',cream,a,y+.024,-5.444+s*.262,1.116,.021,.014)
      box('ceramic',cream,a+s*.554,y+.024,-5.444,.012,.021,.532)
    }
    box('brass',brass,a,y+.074,-5.136,.262,.103,.015,-.18)
    art('card'+i,a,y+.076,-5.126,.253,.094,-.18)
    for(const sign of [-1,1])cyl('brass',brass,a+sign*.099,y+.02,-5.139,.004,.004,.053,6)
  }
  bake(kit)
}

// Parametric surfaces for the pastry trays. Bake crust colours into the
// folds rather than assigning a material to each separate layer of dough.
function bake({add,box}){
  const pos=[],rgb=[],indices=[]
  const palette=new Map()
  function point(x,y,z,c,tone=1){
    if(!palette.has(c))palette.set(c,new T.Color(c))
    const paint=palette.get(c)
    pos.push(x,y,z)
    rgb.push(paint.r*tone,paint.g*tone,paint.b*tone)
  }
  function patch(n,m,fn,pole=false){
    for(let j=0;j<=m;j++){
      if(pole&&j===m){
        const tip=pos.length/3
        fn(0,1,0,m)
        for(let i=tip-n-1;i<tip-1;i++)indices.push(i,i+1,tip)
        break
      }
      for(let i=0;i<=n;i++){
        const p=pos.length/3
        fn(i/n,j/m,i,j)
        if(i&&j)indices.push(p-n-2,p-n-1,p,p-n-2,p,p-1)
      }
    }
  }
  // [radius, height, colour]. Scallop each tart shell but leave the
  // filling level. All component profiles go from bottom to top.
  function turned(x,y,z,n,rows,ripple=0){
    patch(n,rows.length-1,(u,v,i,j)=>{
      const [r,h,c,t=1]=rows[j],a=tau*u
      const wave=1+ripple*(i%2?1:-1)
      point(x+r*wave*Math.cos(a),y+h,z-r*wave*Math.sin(a),c,t*(1+(wave-1)*1.9))
    },rows.at(-1)[0]===0)
  }
  const honey=0xf2a349,crust=0xb9561b,cream=0xffdaa0
  for(let row=0;row<2;row++)for(let i=0;i<4;i++){
    const z=-5.315-row*.244,x=1.15+i*.266+row*.009
    // Bent, tapering horn with alternating rolled and browned bands.
    const start=pos.length/3
    patch(16,8,(u,v,k)=>{
      const q=2*u-1,a=tau*v
      const rise=1-Math.abs(q)**1.8
      const layer=(k+1)%3
      const r=(.013+.056*rise)*(layer===1?.76:1)
      const yp=.014+.036*rise+r*Math.sin(a)
      const top=.74+.31*Math.sin(a)
      point(x+.122*q,1.455+Math.max(.001,yp),z+.119*q*q-.049+r*Math.cos(a),
        layer===1?crust:honey,top*(layer===0?.85:1.06))
    })
    for(const s of [-1,1]){
      const end=pos.length/3
      point(x+s*.122,1.469,z+.07,crust)
      for(let k=0;k<8;k++){
        const rim=start+17*k+(s>0?16:0)
        if(s<0)indices.push(end,rim,rim+17)
        else indices.push(end,rim+17,rim)
      }
    }
    const bx=x+1.189
    turned(bx,1.455,z,12,[[.077,0,crust,.66],[.098,.052,honey],
      [.095,.079,crust],[.078,.1,honey],[0,.107,crust]])
    // A tapered spiral of vanilla glaze on the cinnamon roll.
    patch(24,4,(u,v)=>{
      const a=-u*tau*2.52+i,b=v*tau,r=.012+.067*u+.009*Math.cos(b)
      point(bx+r*Math.cos(a),1.567-.012*u+.008*Math.sin(b),z+r*Math.sin(a),cream)
    })
    const cy=1.165
    for(const [h,height,color] of [[.018,.036,0x50241a],[.042,.012,0xe4a56a],
      [.066,.036,0x642b1d],[.092,.016,0xedb274],[.118,.036,0x381819]]){
      box('matte',color,x,cy+h,z,.185,height,.173)
    }
    turned(x,cy+.136,z,8,[[.037,0,cream],[.028,.015,0xffedd2],[.003,.036,cream]])
    turned(x+.012,cy+.158,z,7,[[.014,0,0x8f2117],[.019,.014,0xc02824],[0,.031,0xff6445]])
    turned(bx,cy,z,20,[[.071,0,crust],[.101,.048,honey],[.098,.061,cream],
      [.08,.056,honey],[.076,.042,0x951d20],[0,.062,0xf23423]],.054)
    for(let k=0;k<5;k++){
      const a=tau*k/5+i,red=k%2
      const berry=red?0xd43229:0x3d344e
      turned(bx+.045*Math.cos(a),cy+.048,z+.045*Math.sin(a),6,
        [[.019,0,berry,.5],[.025,.02,berry],[.015,.038,red?0xeb5028:0x665983],[0,.042,berry]])
    }
    turned(bx,cy+.054,z,7,[[.026,0,cream],[.031,.028,0xfff0c8],[0,.061,cream]])
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  add('matte',0xffffff,geometry)
}

function backBar({box,cyl,tube,add},art){
  box('wood',stain,0,.494,-8.438,6.77,.988,.497)
  box('marble',0xe8dcc7,0,1.019,-8.411,6.732,.062,.554)
  // Drawer fronts step out from a dark reveal beneath the marble lip.
  // Brass ticket frames double as pulls, recessed on their lower edges.
  for(let i=-3;i<=3;i++)for(let j=0;j<3;j++){
    const x=i*.949,y=.219+j*.301
    box('wood',j%2?walnut:0x79402a,x,y,-8.18,.926,.276,.027)
    box('wood',stain,x,y,-8.165,.855,.221,.009)
    box('wood',walnut,x,y,-8.156,.831,.201,.012)
    box('brass',brass,x,y,-8.145,.192,.069,.014)
    box('matte',0x2e1c16,x,y+.003,-8.136,.155,.052,.006)
    box('matte',0xe5c698,x,y+.006,-8.132,.14,.033,.005)
    box('brass',gold,x,y-.029,-8.133,.21,.016,.025)
  }
  box('wood',walnut,0,2.225,-8.652,7.647,2.35,.079)
  box('ceramic',0xb9ad8f,0,1.486,-8.602,5.24,.856,.023)
  // Staggered glazed tiles, with a dark green border below the shelves.
  for(let j=0;j<5;j++)for(let i=-8;i<=8;i++){
    const end=Math.abs(i)===8
    const x=i*.31+(j%2?.077:-.077)
    box('ceramic',j===0?jade:(i+j)%4?0xe9dfc6:0xded3bd,
      x,1.143+j*.162,-8.581,end?.278:.304,.156,.021)
  }
  for(const [y,h,d,tone] of [[3.362,.065,.431,stain],[3.436,.084,.494,moulding],[3.512,.069,.551,walnut]]){
    box('wood',tone,0,y,-8.69+d*.5,7.686,h,d)
    box('brass',brass,0,y-.022,-8.685+d,7.69,.012,.009)
  }
  for(const s of [-1,1]){
    for(const x of [2.68,3.764]){
      box('wood',walnut,x*s,2.197,-8.45,.122,2.285,.453)
      box('wood',moulding,x*s,2.222,-8.218,.088,2.186,.023)
      box('brass',brass,x*s,2.222,-8.2,.015,2.106,.014)
      for(const y of [1.133,3.27])box('brass',gold,x*s,y,-8.211,.111,.038,.041)
    }
    const x=3.225*s
    for(let j=0;j<4;j++){
      const y=1.605+j*.46
      box('wood',stain,x,y,-8.434,.965,.052,.38)
      box('brass',brass,x,y,-8.24,.964,.015,.013)
      box('glow',0xffc369,x,y-.031,-8.351,.882,.012,.025)
      if(j===3)continue
      // Three blends, each in its own lacquered tin.
      for(let k=-1;k<=1;k++){
        const u=x+k*.291,t=y+.026,h=.316+(j===1?-.045:.011*k)
        const blend=(j+(s>0?1:0))%3
        const color=[0x6b2226,0x1b544e,0xd8b177][blend]
        cyl('metal',color,u,t+h*.5,-8.432,.116,.116,h,12)
        for(const v of [t+.012,t+h])cyl('brass',gold,u,v,-8.432,.121,.121,.022,12)
        art('blend'+blend,u,t+h*.5,-8.313,.143,.173,0,.116)
      }
    }
  }
  for(const [x,w,name] of [[-1.615,1.91,'drinks'],[0,1.196,'house'],[1.615,1.91,'bakery']]){
    box('wood',stain,x,2.62,-8.522,w+.052,1.422,.19)
    box('brass',brass,x,2.62,-8.418,w,1.37,.023)
    box('matte',enamel,x,2.62,-8.401,w-.033,1.336,.019)
    art(name,x,2.62,-8.389,w-.063,1.306)
    // Curved brass picture lamps with warm opal diffusers.
    tube('brass',brass,.018,[[x,3.376,-8.39],[x,3.342,-8.211],[x,3.281,-8.184]])
    cyl('brass',brass,x,3.281,-8.184,.042,.042,w*.59,12,0,0,Math.PI/2)
    box('glow',0xffd697,x,3.249,-8.2,w*.562,.012,.053)
  }
  box('wood',walnut,0,1.883,-8.427,5.267,.071,.449)
  box('brass',brass,0,1.882,-8.193,5.272,.018,.026)
  box('glow',0xffc876,0,1.839,-8.278,5.15,.019,.026)
  // Folded kraft paper coffee bags and the matching ceramic service.
  for(const s of [-1,1])for(let i=0;i<5;i++){
    const x=(1.436+i*.25)*s,h=.276+.023*Math.cos(i*21+s)
    box('matte',i%2?0xc69255:0xb47d47,x,1.05+h*.5,-8.389,.197,h,.137)
    for(const q of [-1,1])box('matte',0xc5965a,x,1.085+h,-8.389+.038*q,.197,.098,.009,-.738*q)
    box('matte',0x986437,x,1.129+h,-8.389,.196,.024,.021)
    art('blend'+(i%3),x,1.074+.5*h,-8.316,.145,.168)
  }
  for(let i=-4;i<=4;i++)for(let j=0;j<(i%2?2:3);j++){
    const x=.232*i,y=1.117+.105*j
    if(!j)cyl('matte',0xb5936e,x,1.051,-8.371,.064,.076,.002,10)
    cyl('ceramic',cream,x,y,-8.371,.079,.048,.134,10)
    cyl('ceramic',jade,x,y+.063,-8.371,.08,.08,.016,10)
    if(j===(i%2?1:2))cyl('ceramic',0x967655,x,y+.072,-8.371,.071,.071,.004,10)
    tube('ceramic',cream,.01,[[x+.074,y+.044,-8.371],[x+.114,y+.044,-8.371],
      [x+.128,y+.023,-8.371],[x+.109,y-.014,-8.371],[x+.063,y-.018,-8.371]],5)
  }
  // Lidded stoneware pots with enamel bands and bent porcelain handles.
  for(const [x,h,color] of [[-3.436,1,cream],[-3.036,.84,jade]]){
    const body=[[.089,0],[.102,.011],[.1,.028],[.114,.107],[.108,.156],[.081,.252],
      [.076,.283],[.085,.294],[.08,.303],[.069,.304],[.05,.322],[.004,.334]]
    const pot=new T.LatheGeometry(body.map(([r,y])=>new T.Vector2(r,y*h)),16)
    add('ceramic',color,pot.translate(x,1.05,-8.42))
    for(const v of [.03,.295]){
      const r=v>.2?.085:.105
      cyl('brass',brass,x,1.05+v*h,-8.42,r,r,.011,16)
    }
    cyl('brass',brass,x,1.05+.343*h,-8.42,.025,.018,.031,10)
    const path=points=>points.map(([a,b])=>[x+a,1.05+b*h,-8.42])
    tube('ceramic',color,.014,path([[.077,.269],[.144,.285],[.176,.249],[.17,.181],[.114,.102]]),7)
    tube('ceramic',color,.025,path([[-.084,.142],[-.133,.185],[-.154,.243],[-.18,.26]]),8)
  }
  // Rounded wood valve radio, illuminated scale and twin Bakelite knobs.
  const x=3.357
  box('wood',stain,x,1.081,-8.34,.579,.062,.277)
  const shell=new T.Shape()
  shell.moveTo(-.282,0)
  shell.lineTo(.282,0)
  shell.lineTo(.282,.303)
  shell.quadraticCurveTo(.282,.367,.218,.367)
  shell.lineTo(-.218,.367)
  shell.quadraticCurveTo(-.282,.367,-.282,.303)
  shell.closePath()
  add('wood',moulding,new T.ExtrudeGeometry(shell,{depth:.27,curveSegments:5,
    bevelThickness:.006,bevelSize:.006,bevelSegments:2}).translate(x,1.113,-8.47))
  box('matte',0x34251b,x,1.351,-8.189,.496,.176,.022)
  for(let i=-4;i<=4;i++)box('wood',walnut,x+.053*i,1.351,-8.17,.025,.179,.019)
  box('brass',brass,x,1.205,-8.177,.29,.084,.029)
  art('dial',x,1.205,-8.16,.28,.071)
  for(const s of [-1,1]){
    cyl('brass',brass,x+s*.194,1.204,-8.176,.038,.038,.05,12,Math.PI/2)
    cyl('matte',0x482624,x+s*.194,1.204,-8.145,.033,.033,.031,12,Math.PI/2)
  }
}

// The signwriting, price cards, radio dial and pantry labels share a
// single canvas and draw. Local +Z faces the street.
function signwriting(root){
  if(typeof document==='undefined')return ()=>{}
  const canvas=document.createElement('canvas')
  canvas.width=2048
  canvas.height=1024
  const c=canvas.getContext('2d',{willReadFrequently:true})
  const regions={},positions=[],uv=[],indices=[]
  const ink='#163d3b',wine='#702b30',paper='#fff0cd',gold='#ffd185'
  function rect(x,y,w,h,color){
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  function text(label,x,y,w,size,color,align='center',font='bold'){
    c.fillStyle=color
    c.font=font+' '+size+'px Georgia, serif'
    c.textAlign=align
    c.textBaseline='middle'
    c.fillText(label,x,y,w)
  }
  function panel(name,x,y,w,h,bg,border,draw){
    regions[name]=[x+2,y+2,w-4,h-4]
    c.save()
    c.translate(x,y)
    rect(0,0,w,h,bg)
    c.strokeStyle=border
    c.lineWidth=3
    c.strokeRect(12,12,w-24,h-24)
    draw()
    c.restore()
  }
  const drinks=[['House drip','3.50'],['Espresso','3.00'],['Cappuccino','4.75'],['Caffè latte','5.00']]
  for(const i of [0,1])panel(i?'bakery':'drinks',768*i,0,752,536,ink,gold,()=>{
    text(i?'B A K E R Y':'C O F F E E',376,83,611,69,gold)
    rect(56,134,640,3,gold)
    rect(56,142,640,1,gold)
    const rows=i?baked:drinks
    rows.forEach(([name,price],j)=>{
      const y=200+j*74
      text(name,57,y,491,53,paper,'left','normal')
      const start=77+Math.min(491,c.measureText(name).width)
      for(let k=569;k>start;k-=15)rect(k,y+11,4,4,'#cfb785')
      text(price,694,y,116,53,paper,'right')
    })
    text(i?'BAKED FRESH DAILY':'ROASTED IN SAN FRANCISCO',376,487,568,26,gold)
  })
  panel('house',1536,0,496,536,wine,gold,()=>{
    text('SUNSET',248,77,433,90,paper)
    text('C O F F E E',248,451,409,62,gold)
    // Repeat the façade's cable span, setting sun and bay.
    c.beginPath()
    c.arc(248,265,141,0,tau)
    c.fillStyle=ink
    c.fill()
    c.lineWidth=4
    c.stroke()
    c.clip()
    for(let i=-7;i<=7;i++){
      c.beginPath()
      c.moveTo(248,284)
      c.lineTo(248+163*Math.sin(i*.207),284-163*Math.cos(i*.207))
      c.stroke()
    }
    c.fillStyle='#ffad51'
    c.beginPath()
    c.arc(248,284,87,0,tau)
    c.fill()
    rect(93,316,315,111,ink)
    const dark='#331e20'
    for(const s of [-1,1]){
      const x=248+s*79
      for(const k of [-1,1])rect(x+k*7-3,209,6,135,dark)
      for(let j=0;j<7;j++)rect(x-7,216+17*j,14,6,dark)
    }
    for(let i=-11;i<=11;i++){
      const k=Math.abs(i),y=k<=6?281-66*(k/6)**2:215+17*(k-6)
      rect(247+i*13,y,3,316-y,dark)
      rect(241+i*13,y,15,6,dark)
    }
    rect(96,311,302,9,dark)
    for(let j=0;j<4;j++)for(let k=115;k<=380;k+=2){
      rect(k,346+j*14+5*Math.sin(k*.096+j),2,4,j%2?paper:gold)
    }
  })
  baked.forEach(([name,price],i)=>panel('card'+i,i*384,560,376,140,paper,wine,()=>{
    text(name,188,49,328,41,ink)
    text('$'+price,188,98,290,42,wine,'center','bold italic')
  }))
  for(let i=0;i<3;i++)panel('blend'+i,256*i,726,236,286,paper,wine,()=>{
    text('SUNSET',118,53,193,46,wine)
    text('C O F F E E',118,91,178,25,ink)
    rect(18,118,200,87,[wine,ink,'#805022'][i])
    text(['Hyde','Marina','Pier'][i],118,162,184,50,paper,'center','italic')
    text('HOUSE ROAST',118,242,182,22,ink)
  })
  panel('crest',768,748,744,209,ink,gold,()=>{
    text('SUNSET COFFEE',372,81,685,86,paper)
    text('S A N   F R A N C I S C O',372,156,628,36,gold)
  })
  panel('dial',1544,748,486,120,'#ffbc58',ink,()=>{
    for(let k=0;k<43;k++)rect(32+k*10,24,3,k%7?19:31,ink)
    for(let k=0;k<7;k++)text([55,65,75,90,110,130,155][k],33+k*70,81,48,27,ink)
    rect(262,14,5,89,wine)
  })

  function art(name,x,y,z,w,h,rx=0,radius=0){
    const [a,b,width,height]=regions[name],n=radius?6:1
    for(let k=0;k<=n;k++)for(const v of [0,1]){
      const i=positions.length/3,t=k/n,dx=(t-.5)*w,dy=(v-.5)*h
      const bend=radius?dx/radius:0
      positions.push(x+(radius?radius*Math.sin(bend):dx),y+dy*Math.cos(rx),
        z+dy*Math.sin(rx)+radius*(Math.cos(bend)-1))
      uv.push((a+t*width)/canvas.width,1-(b+(1-v)*height)/canvas.height)
      if(v&&k)indices.push(i-3,i-1,i,i-3,i,i-2)
    }
  }
  art.finish=()=>{
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(indices)
    g.computeVertexNormals()
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
    const mesh=new T.Mesh(g,new T.MeshStandardMaterial({
      map,roughness:.54,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.32
    }))
    mesh.name='Sunset Coffee · menus and pantry labels'
    mesh.material.onBeforeCompile=lightPaper
    root.add(mesh)
  }
  return art
}
