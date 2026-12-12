import * as T from 'three'

const q=Math.SQRT1_2,turn=Math.PI/4
const gold=0xffc777,bronze=0xa56b38,black=0x211b1d,ink=0x102e37,sea=0x15545a
const walnut=0x552e24,cream=0xffdf9a,crimson=0x97252c,opal=0xffc581

// Stroked enamel lettering, on a 2 by 3 grid. Keep the little signs in
// the same batch as their hardware, including on the two moving leaves.
const letters={
  E:[[2,3,0,3,0,0,2,0],[0,1.5,2,1.5]], X:[[0,0,2,3],[0,3,2,0]],
  I:[[1,0,1,3]], T:[[0,3,2,3],[1,3,1,0]], O:[[0,0,0,3,2,3,2,0,0,0]],
  P:[[0,0,0,3,2,3,2,1.5,0,1.5]], N:[[0,0,0,3,2,0,2,3]], L:[[0,3,0,0,2,0]],
  A:[[0,0,1,3,2,0],[.4,1,1.6,1]], S:[[2,3,0,3,0,1.5,2,1.5,2,0,0,0]],
  F:[[0,0,0,3,2,3],[0,1.5,2,1.5]], R:[[0,0,0,3,2,3,2,1.5,0,1.5],[1,1.5,2,0]],
  Y:[[0,3,1,1.5,2,3],[1,1.5,1,0]]
}

function lettering(box,text,y,z,h,face){
  const unit=h/3
  for(let i=0;i<text.length;i++){
    const mid=(i-(text.length-1)/2)*3.55
    for(const line of letters[text[i]]){
      for(let j=2;j<line.length;j+=2){
        const [a,b,c,d]=line.slice(j-2,j+2),u=face*(c-a),v=d-b
        const x=face*(mid+(a+c)/2-1)*unit
        box('glow',cream,x,y+((b+d)/2-1.5)*unit,z,unit*(Math.hypot(u,v)+.31),unit*.35,.002,0,0,Math.atan2(v,u))
      }
    }
  }
}

function portal(kit){
  // Frame coordinates match the sliders. Positive depth faces the lobby.
  function box(kind,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    kit.box(kind,color,1.24+(x+z)*q,y,1.24+(z-x)*q,w,h,d,rx,turn+ry,rz)
  }
  for(const s of [-1,1]){
    box('wood',ink,s*1.407,1.55,.145,.884,3.1,.06)
    box('matte',black,s*1.542,1.15,0,.022,2.3,.242)
    box('wood',walnut,s*1.286,1.192,.177,.58,2.384,.044)
    box('brass',bronze,s*1.27,1.161,.201,.478,2.259,.018)
    box('wood',ink,s*1.27,1.161,.206,.445,2.205,.022)
    box('wood',sea,s*1.27,1.212,.214,.354,1.881,.023)
    for(let j=-1;j<=1;j++){
      const w=j?.047:.079
      box('brass',gold,s*(1.27+.092*j),1.212,.228,w,j?1.212:1.446,.009)
      box('glow',opal,s*(1.27+.092*j),1.212,.233,w-.021,j?1.167:1.401,.009)
    }
    for(const y of [.413,2.011]){
      box('brass',gold,s*1.27,y,.228,.098,.098,.017,0,0,turn)
      box('ceramic',ink,s*1.27,y,.238,.067,.067,.008,0,0,turn)
    }
    box('brass',gold,s*.988,1.16,.16,.044,2.32,.084)
    box('metal',black,s*1.27,1.15,-.121,.589,2.3,.02)
    box('brass',gold,s*.988,1.15,-.123,.041,2.3,.024)
  }
  box('wood',ink,0,2.692,.082,3.27,.816,.197)
  box('wood',walnut,0,2.36,.177,3.052,.102,.097)
  for(const y of [2.328,2.4,3.042])box('brass',gold,0,y,.227,3.054,.017,.016)
  box('brass',bronze,0,2.715,.206,1.06,.399,.081)
  box('ceramic',black,0,2.715,.251,1.006,.354,.034)
  box('glow',crimson,0,2.715,.266,.952,.292,.018)
  lettering(box,'EXIT',2.715,.278,.182,1)
  for(const s of [-1,1])for(let j=-1;j<=1;j++){
    box('brass',gold,.887*s,2.715+j*.085,.206,j?.531:.743,.035,.046)
  }
}

function sash(kit){
  // Brass sunbursts in the four fanlights.
  kit.add('glass',0xaacfd3,new T.PlaneGeometry(.428,1.906).translate(0,1.271,0))
  for(const s of [-1,1]){
    kit.box('wood',ink,s*.231,1.152,0,.046,2.29,.046)
    kit.box('brass',gold,s*.21,1.277,0,.012,1.94,.054)
    kit.box('brass',bronze,s*.244,1.152,0,.008,2.29,.05)
    kit.box('brass',bronze,0,.084,s*.024,.469,.107,.009)
    kit.box('wood',sea,0,.219,s*.023,.385,.12,.01)
    kit.box('brass',gold,0,.219,s*.029,.064,.064,.006,0,0,turn)
    for(const x of [-.112,.112])kit.box('brass',gold,x,.219,s*.029,.115,.014,.006)
  }
  kit.box('wood',ink,0,.168,0,.42,.322,.043)
  kit.box('wood',ink,0,2.256,0,.42,.081,.043)
  for(const y of [.332,1.881,2.214])kit.box('brass',gold,0,y,0,.42,.023,.053)
  for(let j=-4;j<=4;j++){
    const a=j*Math.PI/10,r=Math.min(.209/Math.abs(Math.sin(a)),.33/Math.cos(a))
    const x=r*Math.sin(a),y=r*Math.cos(a)
    kit.box('brass',j%2?bronze:gold,x/2,1.883+y/2,0,.012,r,.016,0,0,-a)
  }
  for(const [kind,color,r,d] of [['brass',gold,.102,.027],['glow',opal,.081,.03]]){
    const disc=new T.CylinderGeometry(r,r,d,14,1,false,Math.PI/2,Math.PI)
    kit.add(kind,color,disc.rotateX(Math.PI/2).translate(0,1.889,0))
  }
  for(const y of [1.813,1.845])kit.box('brass',gold,0,y,0,.42,.009,.017)
}

function pushBar(kit){
  kit.box('brass',bronze,0,1.004,0,.437,.127,.036)
  kit.box('ceramic',sea,0,1.004,-.019,.411,.092,.012)
  for(const x of [-.152,.152]){
    kit.cyl('brass',gold,x,1.004,-.031,.038,.041,.023,10,2*turn)
    kit.cyl('brass',bronze,x,1.004,-.063,.017,.017,.053,8,2*turn)
    kit.cyl('brass',gold,x,1.004,-.077,.028,.028,.024,10,0,0,2*turn)
  }
  kit.cyl('brass',gold,0,1.004,-.077,.021,.021,.383,12,0,0,2*turn)
}

// One hanging enamel plaque and one letterpress program. Negative z and
// decreasing x face the street. The top of each wire loops over the rail.
function signs(kit,program){
  const y=1.424,h=program?.354:.158,w=program?.271:.362
  for(const s of [-1,1]){
    const x=w*.381*s,b=y+h/2,a=1.844
    kit.box('brass',bronze,x/2,(a+b)/2,-.011,.006,Math.hypot(x,a-b),.006,0,0,Math.atan2(x,a-b))
  }
  kit.box('brass',gold,0,y,0,w,h,.027)
  kit.box('ceramic',program?ink:crimson,0,y,-.013,w-.022,h-.022,.012)
  kit.box('wood',sea,0,y,.013,w-.023,h-.023,.01)
  kit.box('brass',gold,0,y,.019,.066,.066,.005,0,0,turn)
  if(!program){
    lettering(kit.box,'OPEN',y,-.022,.067,-1)
    return
  }
  lettering(kit.box,'LAST',y+.112,-.022,.042,-1)
  lettering(kit.box,'FERRY',y-.11,-.022,.039,-1)
  kit.cyl('ceramic',0xee7a3a,.018,y+.019,-.021,.049,.049,.004,16,2*turn)
  for(let j=0;j<9;j++){
    const height=.032+(j*5%9)*.008
    kit.box('matte',0x26535b,(j-4)*.024,y-.067+height/2,-.024,.024,height,.003)
  }
  for(let j=0;j<3;j++)kit.box('glow',cream,.029-j*.024,y-.031-j*.013,-.027,.119-j*.023,.005,.002)
}

export function palomaDoors(kit){
  portal(kit)
  const panels=[]
  for(const s of [-1,1])for(const outer of [false,true]){
    const pane=kit.child()
    pane.root.rotation.y=turn
    pane.root.name=outer?'Paloma · sidelight':'Paloma · sliding door'
    sash(pane)
    if(outer){
      pane.box('brass',bronze,0,1.004,0,.425,.068,.036)
      pane.box('brass',gold,0,1.004,.018,.41,.031,.014)
    }else{
      pushBar(pane)
      signs(pane,s<0)
    }
    panels.push({root:pane.root,s,outer})
  }
  // Synchronize the two tracks so each pair nests in a 51 cm pocket.
  function setDoors(open){
    for(const {root,s,outer} of panels){
      const x=s*(outer?.741+.519*open:.255+1.005*open),z=outer?.071:0
      root.position.set(1.24+(x+z)*q,0,1.24+(z-x)*q)
    }
  }
  setDoors(0)
  return setDoors
}
