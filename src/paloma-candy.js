import * as T from 'three'

const red=0xc5261c,wine=0x671315,black=0x241717,gold=0xf5c268,brass=0xc48a42
const paper=0xffefc4,opal=0xffdd92,teal=0x11585e
const kettleZ=6.94

export function palomaCandy(kit){
  const art=labels(kit.root)
  cart(kit,art)
  popper(kit,art)
  const kernel=popcorn(kit.add,kettleZ)
  refreshments(kit,art,kernel)
  art.finish?.()
}

function cart({box,cyl,tube,add},art){
  const z=7.76
  box('ceramic',wine,.61,.59,z,.624,.6,2.88)
  box('ceramic',red,.614,.6,z,.646,.52,2.893)
  for(const y of [.298,.868]){
    box('ceramic',wine,.616,y,z,.66,.066,2.93)
    box('brass',brass,.616,y+.014,z,.667,.019,2.944)
    box('brass',gold,.616,y-.021,z,.667,.006,2.944)
  }
  box('wood',black,.655,.911,z,.76,.051,3.018)
  box('brass',gold,.655,.936,z,.775,.016,3.04)
  box('marble',paper,.655,.962,z,.785,.036,3.05)
  for(const s of [-1,1]){
    const edge=z+1.4*s
    box('brass',brass,.939,.59,edge,.019,.509,.044)
    for(let i=-1;i<=1;i++)box('brass',gold,.943,.59+i*.047,z+s*1.01,.009,.019,.77-.14*Math.abs(i))
    // Push rails and maker's plates at the ends, visible from the lobby.
    const grip=z+1.55*s
    tube('brass',gold,.017,[[.398,.755,edge],[.398,.755,grip],[.83,.755,grip],[.83,.755,edge]],8)
    cyl('wood',black,.614,.755,grip,.023,.023,.338,10,0,0,Math.PI/2)
    box('brass',gold,.614,.545,z+1.452*s,.535,.174,.023)
    art('crest',.614,.545,z+1.466*s,.516,.154,-s*Math.PI/2)
    const axle=z+1.085*s
    cyl('metal',black,.616,.327,axle,.04,.04,.788,10,0,0,Math.PI/2)
    for(const x of [.266,1.005]){
      // Open spoked wheels with a rubber tyre and rolled brass rim.
      const rim=(r,t,ink,finish)=>add(finish,ink,new T.TorusGeometry(r,t,5,24).rotateY(Math.PI/2).translate(x,.327,axle))
      rim(.305,.022,black,'matte')
      rim(.28,.015,gold,'brass')
      for(let i=0;i<6;i++)box('brass',brass,x,.327,axle,.018,.55,.014,i*Math.PI/6)
      cyl('ceramic',red,x,.327,axle,.072,.072,.07,16,0,0,Math.PI/2)
      cyl('brass',gold,x+.037,.327,axle,.051,.051,.022,12,0,0,Math.PI/2)
      cyl('brass',brass,x+.05,.327,axle,.024,.024,.021,6,0,0,Math.PI/2)
    }
  }
  for(const y of [.37,.802])box('brass',gold,.938,y,z,.006,.007,2.82)
  box('ceramic',wine,.949,.59,z,.022,.354,1.25)
  box('brass',gold,.961,.59,z,.013,.328,1.21)
  box('matte',teal,.968,.59,z,.007,.303,1.18)
  art('crest',.973,.59,z,1.167,.291)
}

function popper({box,cyl,tube,add},art){
  const x=.64,z=kettleZ
  box('metal',black,x,1.001,z,.705,.042,1.127)
  box('ceramic',red,x,1.062,z,.72,.102,1.156)
  box('brass',gold,x,1.113,z,.734,.02,1.167)
  for(let i=-6;i<=6;i++)box('metal',wine,1.001,1.06,z+.038*i,.005,.051,.014)
  box('brass',brass,.319,1.48,z,.021,.72,1.078)
  box('glow',0x9d5723,.332,1.46,z,.009,.669,.995)
  for(const end of [-1,1]){
    const edge=z+.521*end
    for(const u of [.324,.952]){
      cyl('brass',gold,u,1.48,edge,.021,.021,.73,10)
      for(const y of [1.155,1.78])cyl('ceramic',red,u,y,edge,.031,.031,.068,10)
    }
    add('glass',0xffe0b9,new T.PlaneGeometry(.628,.71).rotateY(end===1?0:Math.PI).translate(x,1.477,edge))
    box('glow',opal,.923,1.788,z+.316*end,.056,.033,.325)
    tube('metal',gold,.011,[[x,1.602,z+.161*end],[x,1.602,z+.232*end],[x,1.813,z+.232*end]])
  }
  add('glass',0xffedd9,new T.PlaneGeometry(1.042,.702).rotateY(Math.PI/2).translate(.953,1.473,z))
  // Suspended tipping kettle, lid, spindle and crank.
  cyl('metal',black,x,1.474,z,.13,.106,.036,16)
  cyl('brass',brass,x,1.551,z,.173,.13,.132,20)
  cyl('brass',gold,x,1.612,z,.181,.181,.022,20)
  cyl('metal',0x998882,x,1.64,z,.087,.171,.034,20)
  cyl('metal',black,x,1.736,z,.019,.019,.18,10)
  cyl('brass',gold,x,1.667,z,.043,.043,.026,12)
  tube('brass',gold,.012,[[x,1.602,z+.232],[.816,1.602,z+.232],[.816,1.562,z+.32]])
  cyl('wood',wine,.816,1.562,z+.366,.024,.021,.127,10,Math.PI/2)
  // Cornice, illuminated marquee and hipped enamel roof.
  box('ceramic',red,x,1.942,z,.712,.235,1.162)
  for(const y of [1.829,2.054]){
    box('brass',gold,x,y,z,.744,.027,1.195)
    box('ceramic',wine,x,y+(y<1.9?-.023:.023),z,.769,.027,1.219)
    box('brass',gold,x,y+(y<1.9?-.039:.039),z,.774,.009,1.224)
  }
  art('pop',.998,1.943,z,1.15,.196)
  for(const s of [-1,1]){
    art('pop',x,1.943,z+.583*s,.701,.196,-s*Math.PI/2)
    for(let i=-2;i<=2;i++)cyl('glow',opal,1.003,1.943+i*.038,z+.55*s,.012,.015,.019,8,0,0,Math.PI/2)
    for(const j of [-1,1]){
      tube('brass',gold,.009,[[x+.37*j,2.093,z+.587*s],[x+.25*j,2.235,z+.4*s]])
    }
    cyl('brass',gold,1.007,1.061,z+.423*s,.036,.036,.019,14,0,0,Math.PI/2)
    cyl('glow',s===1?opal:0xf7552a,1.018,1.061,z+.423*s,.025,.025,.012,12,0,0,Math.PI/2)
  }
  add('ceramic',red,new T.CylinderGeometry(.34,.5,.139,4,1,false,Math.PI/4).scale(1.047,1,1.66).translate(x,2.165,z))
  box('brass',gold,x,2.235,z,.517,.021,.822)
  box('ceramic',wine,x,2.255,z,.449,.026,.743)
  box('brass',brass,x,2.274,z,.051,.019,.57)
}

function popcorn(add,z){
  let seed=427
  const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  const height=(x,u)=>1.245+.094*Math.exp(-15*((x-.61)**2+(u+.113)**2))+.02*Math.sin(u*8+x*5)
  const shades=[0xffda74,0xffefa8,0xfff6cb,0xf1b741]
  // Reuse the same soft-edged puff. The kit copies each lobe into the batch.
  const puff=new T.OctahedronGeometry(1)
  const {position,normal}=puff.attributes
  for(let i=0;i<normal.array.length;i++)normal.array[i]+=.86*position.array[i]
  puff.normalizeNormals()
  const base=position.clone(),normals=normal.clone()
  const matrix=new T.Matrix4(),turn=new T.Euler(),scale=new T.Vector3()
  function kernel(x,y,w){
    const r=.016+.012*random()
    for(let i=0;i<2;i++){
      matrix.makeRotationFromEuler(turn.set(random()*2,0,random()*4))
      normal.copyArray(normals.array).transformDirection(matrix)
      matrix.scale(scale.setScalar(r)).setPosition(x+i*.007,y+i*.009,w+i*.012)
      position.copyArray(base.array).applyMatrix4(matrix)
      add('matte',shades[Math.floor(random()*4)],puff)
    }
  }
  // A continuous crinkled bed fills the cabinet behind the individual puffs.
  function bed(g,top){
    const p=g.attributes.position,colors=[]
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),u=p.getZ(i),d=top?1:p.getY(i)+.5
      p.setY(i,1.12+(height(x,u)-1.12+.009*Math.sin(51*x+76*u))*d)
      const v=.35+.65*random()
      colors.push(v,.59*v,.17*v)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.computeVertexNormals()
    add('matte',0xffffff,g.translate(0,0,z))
  }
  bed(new T.PlaneGeometry(.586,.99,12,22).rotateX(-Math.PI/2).translate(.631,0,0),true)
  bed(new T.PlaneGeometry(.99,1,22,4).rotateY(Math.PI/2).translate(.924,0,0))
  for(const s of [-1,1])bed(new T.PlaneGeometry(.586,1,12,4).rotateY(s===1?0:Math.PI).translate(.631,0,.495*s))
  for(let i=0;i<170;i++){
    const x=.36+random()*.55,u=random()*.938-.469
    kernel(x,height(x,u)+.015,z+u)
  }
  for(let i=0;i<130;i++){
    const x=i<70?.916:.366+.536*random(),u=i<70?random()*.942-.471:(i%2?-.482:.478)
    kernel(x,1.13+random()*(height(x,u)-1.12),z+u)
  }
  return kernel
}

function refreshments({box,cyl,tube,add},art,kernel){
  const z=8.72
  // Brass-edged stair display with foil-wrapped bars.
  box('wood',black,.562,1.005,z,.62,.05,.91)
  for(let i=0;i<3;i++){
    const x=.76-.184*i,y=1.05+.098*i
    box('wood',wine,x,(y+1.03)/2,z,.181,y-1.03,.893)
    box('brass',gold,x+.082,y,z,.018,.023,.89)
    for(let j=-2;j<=2;j++){
      const u=z+.167*j,k=(i*2+j+3)%3
      const ink=[0x9a1729,0x1a7776,0xdc6723][k]
      box('metal',paper,x,y+.05,u,.054,.096,.158,0,0,.29)
      box('ceramic',ink,x,y+.052,u,.057,.098,.139,0,0,.29)
      art('bar'+k,x+.029,y+.061,u,.136,.088,0,.29)
    }
  }
  box('ceramic',teal,.27,1.288,z,.068,.614,.91)
  box('brass',gold,.306,1.458,z,.015,.243,.884)
  art('menu',.315,1.458,z,.862,.224)
  box('brass',gold,.39,1.602,z,.296,.038,.938)
  box('glow',opal,.513,1.58,z,.035,.019,.89)
  for(const s of [-1,1])box('brass',brass,.387,1.287,z+s*.45,.022,.613,.019)
  const shell=new T.CylinderGeometry(.108,.077,.215,18,1,true).toNonIndexed()
  const stripes=[new T.Color(paper),new T.Color(red)],colors=[]
  for(let i=0;i<shell.attributes.position.count;i++)colors.push(...stripes[Math.floor(i/6)%2].toArray())
  shell.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  for(const [x,u] of [[.458,7.694],[.635,7.837],[.818,7.664]]){
    add('matte',0xffffff,shell.clone().translate(x,1.0875,u))
    cyl('matte',paper,x,1.192,u,.111,.111,.014,18)
    cyl('matte',0xeebd62,x,1.208,u,.052,.106,.026,14)
    for(let i=0;i<24;i++){
      const r=.018*Math.sqrt(i)
      kernel(x+r*Math.sin(2.4*i),1.234-r*.24,u+r*Math.cos(2.4*i))
    }
  }
  for(const [x,u] of [[.445,8.053],[.633,8.134],[.785,8.005],[.94,8.167]]){
    cyl('matte',teal,x,1.07,u,.064,.042,.18,12)
    for(const h of [1.122,1.137])cyl('matte',paper,x,h,u,.062,.061,.006,12)
    cyl('matte',paper,x,1.165,u,.064,.067,.018,12)
    tube('matte',red,.006,[[x,1.169,u],[x,1.249,u+.01],[x+.026,1.284,u+.046]])
  }
}

// One sheet for both enamel signs, the price board and the wrappers.
function labels(root){
  if(typeof document==='undefined')return ()=>{}
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=640
  const c=canvas.getContext('2d')
  const regions={},positions=[],uv=[],indices=[]
  const ivory='#ffefc9',amber='#ffbd4d',ink='#112e33',scarlet='#a11c13'
  function rect(color,x,y,w,h){
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  function type(text,x,y,w,h,color,font='bold serif'){
    c.save()
    c.translate(x,y)
    c.fillStyle=color
    c.font=font.replace(' ',` ${h}px `)
    c.textAlign='center'
    c.textBaseline='middle'
    c.scale(w/c.measureText(text).width,1)
    c.fillText(text,0,0)
    c.restore()
  }
  function panel(name,x,y,w,h,base,border){
    regions[name]=[x+3,y+3,w-6,h-6]
    c.setTransform(1,0,0,1,x,y)
    rect(base,0,0,w,h)
    c.strokeStyle=border
    c.lineWidth=4
    c.strokeRect(11,11,w-22,h-22)
  }
  panel('pop',0,0,1024,190,scarlet,amber)
  for(const s of [-1,1]){
    for(let i=-1;i<=1;i++){
      const w=254-43*Math.abs(i)
      rect(amber,512+s*(146+w/2)-w/2,43+i*10,w,4)
    }
  }
  type('F R E S H',512,46,239,43,ivory,'bold sans-serif')
  type('POPCORN',517,129,827,137,'#5e0b12')
  type('POPCORN',512,122,827,137,ivory)
  panel('crest',0,198,1024,256,ink,'#ad7643')
  type('P A L O M A',512,112,824,161,'#e0ab60')
  type('★    C O N F E C T I O N S    ★',512,206,708,43,'#e4c697','bold sans-serif')
  panel('menu',0,462,558,178,ivory,scarlet)
  type('POPCORN   15¢',279,63,453,66,scarlet)
  type('SODA   10¢    •    CANDY   5¢',279,124,464,45,ink,'bold sans-serif')
  for(let i=0;i<3;i++){
    panel('bar'+i,568+i*153,462,150,133,['#951630','#056062','#dc6820'][i],amber)
    type(['Cherry','Mint','Nougat'][i],75,61,116,50,ivory,'italic serif')
    type('★   ★   ★',75,97,72,21,amber)
  }
  function art(name,x,y,z,w,h,yaw=0,tilt=0){
    const [a,b,d,e]=regions[name]
    const g=new T.PlaneGeometry(w,h).rotateY(Math.PI/2+yaw).rotateZ(tilt).translate(x,y,z)
    const offset=positions.length/3
    positions.push(...g.attributes.position.array)
    for(let i=0;i<4;i++)uv.push((a+d*(i%2))/canvas.width,1-(b+(i>1?e:0))/canvas.height)
    for(const i of g.index.array)indices.push(i+offset)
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
    const signs=new T.Mesh(g,new T.MeshBasicMaterial({map,color:0xe7ded6}))
    signs.name='Paloma · concession signs and wrappers'
    root.add(signs)
  }
  return art
}
