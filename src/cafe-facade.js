import * as T from 'three'
import {lightSign} from './cafe-light.js'

const wine=0x672531,oxblood=0x491c24,claret=0x8e3939,shadow=0x28191c
const cream=0xffe4b7,linen=0xeee0bf,brass=0xe9ae58,bronze=0x8f572c,iron=0x392f2f
const clay=0xbc7055,brick=0x954b3d,stone=0xae9180,pi=Math.PI,half=pi/2
const bladeX=4.65,bladeY=4.97,bladeZ=1.42

// One sheet for the gilded fascia, both faces of the projecting enamel
// roundel, two small glass inscriptions and the upstairs sash backdrops.
function paint(){
  const canvas=document.createElement('canvas')
  canvas.width=2048
  canvas.height=1024
  const c=canvas.getContext('2d',{willReadFrequently:true})
  const gold='#f9cd80',paper='#fff0cd',red='#60222c',ink='#301b21'
  function gradient(y,h,...colors){
    const g=c.createLinearGradient(0,y,0,y+h)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  function disk(x,y,r,color){
    c.fillStyle=color
    c.beginPath()
    c.arc(x,y,r,0,2*pi)
    c.fill()
  }
  function stroke(points,width,color){
    c.beginPath()
    for(const [i,[x,y]] of points.entries())i?c.lineTo(x,y):c.moveTo(x,y)
    c.lineWidth=width
    c.strokeStyle=color
    c.stroke()
  }
  c.textAlign='center'
  c.textBaseline='middle'
  c.font='bold 206px Georgia, serif'
  // Space the capitals even in browsers without canvas letterSpacing.
  const title='SUNSET COFFEE'
  const widths=Array.from(title,ch=>c.measureText(ch).width)
  const track=(1870-widths.reduce((a,b)=>a+b))/(title.length-1)
  for(const [dx,dy,fill] of [[5,9,ink],[2,4,'#93522e'],[0,0,gradient(30,152,paper,gold,'#f0ac58',paper)]]){
    let x=89+dx
    c.fillStyle=fill
    for(let i=0;i<title.length;i++){
      c.fillText(title[i],x+widths[i]/2,129+dy)
      x+=widths[i]+track
    }
  }

  // The house mark is a low sun behind the cable span, with three rows
  // of breaking waves. Letter baselines follow the rim in both directions.
  c.save()
  c.translate(380,640)
  for(const [r,color] of [[373,red],[365,gold],[360,red],[259,gold],[253,ink],[244,'#315253']])disk(0,0,r,color)
  function arcText(text,r,sweep,up){
    c.font='bold 95px Georgia, serif'
    for(const [i,ch] of Array.from(text).entries()){
      c.save()
      c.rotate((i/(text.length-1)-.5)*sweep*up)
      c.fillStyle=paper
      c.fillText(ch,0,-up*r)
      c.restore()
    }
  }
  arcText('SUNSET',315,1.93,1)
  arcText('COFFEE',304,1.94,-1)
  for(const s of [-1,1]){
    disk(307*s,0,14,gold)
    for(const a of [-.31,.31])disk(297*s,93*a*3,6,paper)
  }
  c.beginPath()
  c.arc(0,0,241,0,2*pi)
  c.clip()
  for(let i=-7;i<=7;i++){
    const a=i*.21
    stroke([[0,22],[228*Math.sin(a),22-251*Math.cos(a)]],i%2===0?8:4,gold)
  }
  disk(0,21,142,red)
  disk(0,21,132,gradient(-104,140,'#fff5ae','#ffac4f','#e46d46'))
  c.fillStyle='#284247'
  c.fillRect(-242,67,484,176)
  for(const s of [-1,1]){
    const x=s*134
    for(const d of [-12,12])stroke([[x+d,-94],[x+d,100]],9,ink)
    for(let y=-79;y<71;y+=28)stroke([[x-13,y],[x+13,y]],8,ink)
    stroke([[x,-93],[s*232,26]],7,ink)
  }
  const cable=[]
  for(let i=-6;i<=6;i++){
    const x=i*22,y=31-123*(i/6)**2
    cable.push([x,y])
    stroke([[x,y],[x,61]],4,ink)
  }
  stroke(cable,7,ink)
  stroke([[-248,60],[248,60]],13,ink)
  for(let i=0;i<4;i++){
    const wave=[]
    for(let x=-245;x<=246;x+=6)wave.push([x,106+33*i+9*Math.sin(x*.054+i*1.4)])
    stroke(wave,8,i%2?gold:paper)
  }
  c.restore()
  for(const [i,text] of ['S A N   F R A N C I S C O','H O U S E   R O A S T'].entries()){
    const y=365+i*201
    c.font='bold 72px Georgia, serif'
    c.lineWidth=9
    c.strokeStyle=ink
    c.strokeText(text,1400,y+3,1092)
    c.fillStyle=paper
    c.fillText(text,1400,y,1092)
    for(const s of [-1,1]){
      stroke([[1400+492*s,y+56],[1400+53*s,y+56]],5,gold)
      stroke([[1400+30*s,y+56],[1400,y+45],[1400-30*s,y+56],[1400,y+67]],6,gold)
    }
  }
  for(let i=0;i<6;i++){
    const x=776+i*211
    c.fillStyle=gradient(683,332,'#233740','#73929d','#4a5456','#17262b')
    c.fillRect(x,680,207,340)
    for(let j=0;j<12;j++){
      c.fillStyle='#17252886'
      c.fillRect(x+j*18,1020,18,-76-(j*29+i*19)%91)
    }
    for(let j=0;j<=3+i%3;j++){
      c.fillStyle=j%2?'#f6e1bf40':'#edd8be60'
      c.fillRect(x+j*8,683,8,332)
    }
    const h=[76,104,20,151,36,65][i]
    c.fillStyle=gradient(682,h,'#423632','#bdaa8e','#c9b99f')
    c.fillRect(x,682,207,h)
    for(let v=692;v<682+h;v+=10){
      c.fillStyle='#56463f70'
      c.fillRect(x,v,207,2)
    }
    stroke([[x+119,697],[x+61,987]],21,'#d3f4fb17')
    stroke([[x+142,697],[x+84,987]],7,'#e9faff22')
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  return map
}

function lettering(root){
  const points=[],indices=[],uv=[]
  function tile(x,y,z,w,h,ry,u,v,a,b){
    const n=points.length/3
    const dx=w*.5*Math.cos(ry),dz=-w*.5*Math.sin(ry)
    points.push(x-dx,y-h*.5,z-dz,x+dx,y-h*.5,z+dz,x+dx,y+h*.5,z+dz,x-dx,y+h*.5,z-dz)
    const l=u/2048,r=(u+a)/2048,t=1-v/1024,k=t-b/1024
    uv.push(l,k,r,k,r,t,l,t)
    indices.push(n,n+1,n+2,n,n+2,n+3)
  }
  function finish(){
    if(typeof document==='undefined')return
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(points,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(indices)
    g.computeVertexNormals()
    const mat=new T.MeshStandardMaterial({map:paint(),alphaTest:.42,roughness:.56,metalness:.14})
    mat.onBeforeCompile=lightSign
    const mesh=new T.Mesh(g,mat)
    mesh.name='Sunset Coffee · sign painting'
    mesh.receiveShadow=true
    root.add(mesh)
  }
  return {tile,finish}
}

function entrance(kit){
  const door=kit.child()
  door.root.name='Sunset Coffee · pivot'
  door.root.position.set(-.9,0,0)
  for(const x of [.076,1.724]){
    door.box('wood',oxblood,x,1.378,0,.136,2.732,.092)
    door.box('wood',wine,x,1.378,.05,.098,2.727,.018)
  }
  door.box('wood',wine,.9,.236,0,1.516,.448,.087)
  door.box('wood',wine,.9,2.652,0,1.516,.182,.087)
  door.add('glass',0xcfe2de,new T.PlaneGeometry(1.52,2.11).translate(.9,1.51,0))
  for(const s of [-1,1]){
    for(const x of [.155,1.645])door.box('brass',bronze,x,1.51,s*.038,.025,2.11,.02)
    for(const y of [.465,2.556])door.box('wood',claret,.9,y,s*.041,1.535,.042,.034)
    door.box('brass',brass,.9,.124,s*.058,1.765,.194,.009)
    door.box('wood',shadow,.9,.329,s*.049,1.398,.17,.014)
    door.box('wood',claret,.9,.334,s*.059,1.339,.123,.023)
    door.box('brass',bronze,1.716,1.194,s*.063,.102,.62,.014)
    for(const y of [.976,1.412]){
      door.cyl('brass',brass,1.716,y,s*.082,.041,.041,.026,12,half)
      door.cyl('brass',brass,1.716,y,s*.117,.017,.017,.08,10,half)
    }
    door.cyl('brass',brass,1.716,1.194,s*.159,.022,.022,.523,12)
    for(const y of [.938,1.45])door.cyl('brass',brass,1.716,y,s*.159,.027,.027,.016,12)
    door.cyl('brass',brass,1.716,.823,s*.071,.035,.035,.017,12,half)
    door.box('metal',iron,1.716,.818,s*.082,.007,.024,.006)
  }
  for(const y of [.31,1.4,2.43])door.cyl('brass',bronze,0,y,-.055,.019,.019,.156,10)
  return door.root
}

function lantern(kit,x){
  const z=.397
  kit.box('brass',bronze,x,2.307,.205,.114,.261,.043)
  kit.tube('brass',bronze,.019,[[x,2.331,.212],[x,2.424,.285],[x,2.425,z],[x,2.352,z]])
  // Opal glass with a flared rain cap, four ribs and a turned finial.
  kit.cyl('brass',brass,x,2.343,z,.029,.048,.058,10)
  kit.cyl('metal',iron,x,2.275,z,.041,.114,.096,12)
  kit.cyl('brass',brass,x,2.226,z,.116,.116,.019,12)
  kit.cyl('glow',0xffb661,x,2.088,z,.085,.071,.265,12)
  for(const sx of [-1,1])for(const sz of [-1,1]){
    kit.box('metal',bronze,x+sx*.058,2.086,z+sz*.058,.011,.276,.011,.036*sz,0,-.036*sx)
  }
  kit.cyl('brass',brass,x,1.957,z,.09,.09,.018,12)
  kit.cyl('metal',iron,x,1.919,z,.084,.034,.061,12)
  kit.cyl('brass',brass,x,1.866,z,.021,.007,.065,10)
}

function shop(kit,art){
  // Muntins and rails run through to the room side. Leave the glass open
  // below the fanlights, with the street lettering well above eye level.
  const wood=(...args)=>kit.box('wood',...args)
  const gold=(...args)=>kit.box('brass',brass,...args)
  function glass(x,y,w,h){
    kit.add('glass',0xc4dedb,new T.PlaneGeometry(w,h).translate(x,y,-.025))
  }
  for(const s of [-1,1]){
    const mid=2.89*s
    lantern(kit,s*1.02)
    kit.box('wall',stone,2.94*s,-.412,-.048,4.08,.876,.315)
    kit.box('wall',0x7b695e,2.94*s,-.028,.039,4.08,.089,.219)
    wood(oxblood,mid,.231,-.037,3.61,.461,.235)
    for(const offset of [-1.148,0,1.148]){
      const x=mid+offset
      wood(shadow,x,.253,.086,1.079,.313,.035)
      wood(wine,x,.261,.106,1.026,.244,.029)
      wood(claret,x,.263,.125,.951,.177,.022)
      gold(x,.262,.144,.069,.069,.012,0,0,pi/4)
    }
    wood(wine,mid,.466,.012,3.625,.089,.311)
    kit.box('wall',linen,mid,.528,.045,3.637,.059,.31)
    gold(mid,.485,.172,3.624,.013,.015)
    glass(mid,1.656,3.521,2.247)
    // A narrow light on the outer edge leaves a broad central display.
    for(const x of [s*1.154,s*3.537,s*4.63]){
      wood(oxblood,x,1.65,-.007,.072,2.221,.132)
      wood(wine,x,1.653,.068,.049,2.215,.048)
      gold(x,1.647,.094,.011,2.203,.009)
    }
    art.tile(2.34*s,2.333,-.018,1.324,.214,0,781,s<0?277:478,1240,182)
    // Panelled pilasters frame the entrance and the two ends of the shop.
    for(const inner of [true,false]){
      const x=s*(inner?1.02:4.807),w=inner?.24:.341
      wood(oxblood,x,1.815,-.009,w-.008,3.63,.28)
      wood(wine,x,1.586,.131,w*.85,2.166,.082)
      wood(shadow,x,1.614,.174,w*.57,1.891,.012)
      wood(claret,x,1.622,.187,w*.44,1.818,.025)
      for(const edge of [-1,1])gold(x+w*.326*edge,1.611,.183,.009,1.957,.009)
      for(const y of [.503,.605,2.616,2.735,3.484]){
        wood(wine,x,y,.073,w,.083,.312)
        gold(x,y+.024,.233,w,.014,.014)
      }
      wood(wine,x,.26,.078,w-.005,.478,.291)
      kit.box('wall',stone,x,.057,.081,w,.119,.314)
      wood(oxblood,x,3.104,.11,w-.009,.63,.224)
      gold(x,3.102,.23,w*.39,w*.39,.03,0,0,pi/4)
    }
    glass(mid,3.136,3.51,.667)
    for(let i=-2;i<=2;i++){
      const x=mid+.695*i
      wood(wine,x-.347,3.136,.002,.042,.668,.116)
      // Leaded diamonds, amber central lights and square corner panes.
      for(const u of [-1,1]){
        kit.box('brass',bronze,x+u*.149,3.136,.018,.014,.641,.019)
        for(const v of [-1,1]){
          kit.box('brass',brass,x+.072*u,3.136+.135*v,.031,.014,.312,.012,0,0,u*v*.49)
        }
      }
      kit.box('ceramic',i%2?0xbb7541:0x8d4031,x,3.136,.015,.118,.118,.02,0,0,pi/4)
    }
    wood(wine,mid+1.738,3.136,.002,.042,.668,.116)
  }
  glass(0,3.136,1.811,.687)
  for(let i=-5;i<=5;i++){
    const a=i*.267,x=.88*Math.sin(a),y=.598*Math.cos(a)
    kit.box('brass',brass,.5*x,2.831+y*.5,.032,.018,Math.hypot(x,y),.022,0,0,-Math.atan2(x,y))
  }
  for(const [r,z,finish,color] of [[.202,.055,'brass',brass],[.163,.074,'ceramic',0xc8783c]]){
    const sun=new T.CylinderGeometry(r,r,.023,16,1,false,half,pi)
    kit.add(finish,color,sun.rotateX(half).translate(0,2.838,z))
  }
  wood(oxblood,0,2.791,-.011,9.96,.082,.298)
  wood(wine,0,2.821,.096,9.96,.066,.172)
  gold(0,2.796,.186,9.96,.012,.009)
  wood(wine,0,3.631,-.016,9.96,.351,.287)
  wood(oxblood,0,3.484,.09,9.96,.07,.284)
  wood(wine,0,3.565,.021,9.96,.074,.443)
  for(const x of [-3.72,-1.53,1.53,3.72]){
    kit.cyl('metal',iron,x,3.461,.153,.095,.092,.05,12)
    kit.cyl('glow',0xffcf88,x,3.434,.153,.071,.071,.013,12)
  }
}

function marquee(kit,art){
  const box=(...args)=>kit.box('wood',...args)
  box(oxblood,0,4.052,.032,9.96,.896,.286)
  box(wine,0,4.064,.182,9.587,.732,.059)
  for(const y of [3.675,4.462]){
    box(claret,0,y,.139,9.96,.087,.284)
    kit.box('brass',brass,0,y,.286,9.94,.02,.018)
  }
  for(const s of [-1,1]){
    const x=4.125*s
    for(const y of [3.751,4.389])kit.box('brass',bronze,s*2.36,y,.216,4.69,.012,.009)
    kit.cyl('brass',brass,x,4.069,.227,.147,.147,.046,24,half)
    kit.cyl('wood',wine,x,4.069,.255,.114,.114,.024,24,half)
    kit.box('brass',brass,x,4.069,.278,.106,.106,.028,0,0,pi/4)
    for(let i=0;i<16;i++){
      const a=i*pi/8
      kit.box('brass',brass,x+.212*Math.sin(a),4.069+.212*Math.cos(a),.232,.021,i%2?.064:.102,.021,0,0,-a)
    }
    for(const dx of [-1,1])for(const y of [-.047,0,.047]){
      kit.box('brass',brass,x+.397*dx,4.069+y,.237,y?.173:.239,.015,.022)
    }
    // Shallow brass gooseneck lights illuminate the sign from above.
    for(const x of [1.27*s,3.36*s]){
      const z=Math.abs(x)>2?1.239:.784
      kit.tube('metal',iron,.022,[[x,4.496,z-.551],[x,4.657,z-.358],[x,4.679,z-.161],[x,4.607,z-.013],[x,4.492,z]])
      kit.cyl('metal',iron,x,4.462,z,.044,.161,.107,14)
      kit.cyl('brass',bronze,x,4.406,z,.169,.169,.018,14)
      kit.cyl('glow',cream,x,4.394,z,.142,.142,.01,14)
    }
  }
  art.tile(0,4.074,.22,7.79,.752,0,0,0,2048,235)
  // A hanging roundel on a bowed bracket projects beyond the awning.
  const x=bladeX,z=bladeZ,y=bladeY
  kit.box('metal',iron,x,5.336,.102,.193,1.373,.193)
  kit.cyl('metal',iron,x,5.848,1.174,.046,.046,2.302,12,half)
  kit.cyl('brass',brass,x,5.848,2.302,.062,.062,.139,12,half)
  kit.tube('metal',iron,.034,[[x,4.672,.12],[x,5.322,.624],[x,5.611,.946],[x,5.836,1.358]])
  for(const s of [-1,1]){
    kit.cyl('metal',iron,x,5.614,z+s*.334,.022,.022,.462,8)
    kit.cyl('brass',brass,x,5.776,z+s*.334,.041,.041,.057,8)
    art.tile(x+s*.093,y,z,1.395,1.395,s*half,0,260,760,760)
  }
  kit.cyl('brass',brass,x,y,z,.714,.714,.147,48,0,0,half)
  kit.cyl('wood',oxblood,x,y,z,.685,.685,.176,48,0,0,half)
}

function awning(kit){
  // The striped roof rolls over a continuous rail. Each scallop has
  // separate front and back normals and a contrasting hem on both faces.
  const count=25,pitch=9.8/count
  for(let j=0;j<count;j++){
    const x=(j-12)*pitch,tone=j%2?linen:0x862537
    kit.box('matte',tone,x,3.356,.873,pitch,.028,1.492,.367)
    if(j%2===0)for(const s of [-1,1]){
      kit.box('matte',0xd29e70,x+s*.168,3.356,.873,.012,.03,1.491,.367)
    }
    function drop(trim){
      const points=[],index=[]
      for(const s of [-1,1])for(let i=0;i<=10;i++){
        const u=i/10,a=x+(u-.5)*pitch,b=2.915-.116*Math.sin(pi*u)
        const z=1.56+.019*Math.sin(pi*u)+s*(trim?.008:.006)
        const n=points.length/3
        points.push(a,b,z,a,trim?b+.018:3.116,z)
        if(i)index.push(...(s===1?[n-2,n,n+1,n-2,n+1,n-1]:[n-2,n+1,n,n-2,n-1,n+1]))
      }
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(points,3))
      g.setIndex(index)
      g.computeVertexNormals()
      kit.add('matte',trim?0xd6a36c:tone,g)
    }
    drop(false)
    drop(true)
  }
  kit.cyl('metal',bronze,0,3.071,1.516,.039,.039,9.89,10,0,0,half)
  for(const x of [-4.78,-1.02,1.02,4.78]){
    kit.tube('metal',iron,.028,[[x,2.826,.148],[x,3.06,1.519],[x,3.566,.166]])
    kit.tube('metal',iron,.016,[[x,3.412,.17],[x,3.115,.463],[x,2.951,.847]])
    kit.cyl('brass',brass,x,2.958,.875,.039,.039,.06,10,0,0,half)
  }
}

function upstairs(kit,art){
  const box=(...args)=>kit.box('wood',...args)
  // The upper storeys are set back behind the projected sashes. The
  // angled cheeks on the two bays have real returns, sills and soffits.
  // Start inside the ceiling slab so its underside remains exposed.
  kit.box('wall',clay,0,7.428,-4.643,9.96,7.276,9.286)
  for(let i=0;i<34;i++)box(i%2?0xa95f49:0xa65a47,0,4.615+.187*i,.009,9.94,.014,.027)
  const bays=[]
  for(const s of [-1,1]){
    const x=2.911*s
    bays.push({x,z:.714,w:1.864,a:0})
    const w=Math.hypot(.748,.714)
    for(const u of [-1,1]){
      bays.push({x:x+1.306*u,z:.357,w,a:u*Math.atan2(.714,.748)})
    }
    for(const y of [4.578,7.768,10.773])box(brick,x,y,.366,1.887,.165,.736)
  }
  bays.push({x:0,z:.062,w:1.726,a:0})
  for(const [i,{x,z,w,a}] of bays.entries()){
    const c=Math.cos(a),s=Math.sin(a)
    const panel=(color,u,y,d,width,height,depth)=>{
      box(color,x+c*u+s*d,y,z+c*d-s*u,width,height,depth,0,a)
    }
    panel(brick,0,7.662,-.06,w,6.34,.119)
    for(const side of [-1,1]){
      panel(cream,side*(w/2-.047),7.662,.042,.094,6.32,.097)
      panel(0xf2b979,side*(w/2-.047),7.662,.096,.032,6.28,.018)
    }
    for(const level of [0,1]){
      const y=6.32+level*3.094
      const width=w-.284
      panel(clay,0,y-1.457,.034,w-.189,.622,.061)
      panel(brick,0,y-1.423,.066,w-.35,.346,.034)
      panel(0xd68665,0,y-1.404,.09,w-.426,.263,.023)
      panel(shadow,0,y,.015,w-.183,2.209,.047)
      const d=.057,panes=w>1.79?2:1
      for(let k=0;k<panes;k++){
        const u=(k-.5*(panes-1))*width/panes
        const sample=(i+level*2+k)%6
        art.tile(x+c*u+s*d,y,z+c*d-s*u,width/panes,2.062,a,778+211*sample,684,202,330)
      }
      for(const side of [-1,1]){
        panel(linen,side*(w/2-.119),y,.071,.063,2.121,.085)
        panel(linen,0,y+side*1.045,.075,w-.195,.061,.091)
      }
      panel(linen,0,y+.074,.105,w-.193,.057,.087)
      if(panes===2)panel(cream,0,y,.099,.073,2.097,.105)
      panel(cream,0,y-1.096,.102,w+.024,.09,.246)
      panel(brick,0,y-1.177,.07,w,.058,.127)
      panel(cream,0,y+1.125,.109,w+.012,.128,.243)
      panel(0xe3a76b,0,y+1.131,.236,w,.035,.021)
      panel(cream,0,y+1.229,.126,w+.021,.069,.288)
    }
    panel(cream,0,4.534,.076,w+.018,.106,.269)
  }

  // Bracketed top cornice and capped parapets visible from up the hill.
  for(const [y,h,d,color] of [[10.801,.131,.491,brick],[10.96,.275,.188,cream],
    [11.127,.098,.811,brick],[11.237,.139,1.063,cream],[11.336,.065,1.12,bronze]]){
    box(color,0,y,d*.5-.082,9.96,h,d+.164)
  }
  for(let i=-15;i<=15;i++){
    box(cream,i*.318,11.004,.537,.14,.194,.775)
    box(0xdba274,i*.318,10.977,.926,.085,.123,.03)
  }
  kit.box('wall',0x52474a,0,11.096,-4.7,9.96,.079,9.4)
  for(const side of [-1,1]){
    kit.box('wall',brick,side*4.861,11.206,-4.689,.232,.241,9.387)
    kit.box('metal',bronze,side*4.847,11.339,-4.689,.262,.045,9.396)
    kit.box('wall',brick,side*3.769,11.446,-6.547,.718,.851,.61)
    kit.box('wall',stone,side*3.769,11.898,-6.547,.836,.138,.732)
    for(const y of [6.3,9.35])for(const x of [1.16*side,3.48*side]){
      box(cream,x,y,-9.326,1.471,2.153,.098)
      box(iron,x,y,-9.387,1.27,1.976,.024)
      box(linen,x,y,-9.389,1.31,.077,.022)
    }
  }
}

export function cafeFacade(kit){
  const art=lettering(kit.root)
  shop(kit,art)
  marquee(kit,art)
  awning(kit)
  upstairs(kit,art)
  art.finish()
  return entrance(kit)
}
