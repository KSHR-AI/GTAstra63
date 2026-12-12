import {BufferGeometry,Float32BufferAttribute,PlaneGeometry,CircleGeometry} from 'three'

const lacquer=0x50201a, rosewood=0x813a22, gold=0xf4bd59, brass=0xc28a3a
const paper=0xffeac2, vermilion=0xc7371e, indigo=0x204469, green=0x176957
const tea=[0,4,7,9], bakery=[1,3,8,10]

// Small turned objects share a profile of [height,radius] rings. The foot
// darkens at the shelf and the lip is a separate, crisp horizontal face.
function turn(kit,finish,color,x,y,z,sides,rings){
  const points=[],colors=[],faces=[]
  for(const [h,r] of rings){
    const light=.55+.45*Math.min(h/.045,1)
    for(let i=0;i<sides;i++){
      const a=(i+.5)*2*Math.PI/sides
      points.push(x+r*Math.sin(a),y+h,z+r*Math.cos(a))
      colors.push(light,light,light)
    }
  }
  const last=(rings.length-1)*sides
  for(let base=0;base<last;base+=sides){
    for(let i=0;i<sides;i++){
      const a=base+i,b=base+(i+1)%sides
      faces.push(a,b,a+sides,b,b+sides,a+sides)
    }
  }
  const r=rings.at(-1)[1],top=y+rings.at(-1)[0]
  for(let i=0;i<sides;i++){
    const a=(i+.5)*2*Math.PI/sides
    points.push(x+r*Math.sin(a),top,z+r*Math.cos(a))
    colors.push(1,1,1)
  }
  const cap=last+sides
  for(let i=1;i<sides-1;i++)faces.push(cap,cap+i,cap+i+1)
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.setAttribute('color',new Float32BufferAttribute(colors,3))
  g.setIndex(faces)
  kit.add(finish,color,g)
}

// Printed bands, foil seals and strokes sit on the front face only.
function print(kit,color,x,y,z,w,h,roll=0){
  kit.add('matte',color,new PlaneGeometry(w,h).rotateZ(roll).translate(x,y,z))
}

function ticket(kit,x,y,z){
  print(kit,paper,x,y,z,.174,.078)
  print(kit,vermilion,x+.055,y,z+.002,.035,.035,.785)
  for(let i=0;i<3;i++)print(kit,lacquer,x-.024,y+.016-i*.016,z+.002,.08-i*.013,.007)
}

function gift(kit,x,y,z,color){
  kit.box('matte',color,x,y+.102,z,.254,.204,.22)
  print(kit,gold,x,y+.176,z+.111,.254,.021)
  print(kit,gold,x-.069,y+.102,z+.112,.019,.204)
  print(kit,paper,x+.027,y+.085,z+.113,.091,.091,.785)
  print(kit,vermilion,x+.027,y+.085,z+.114,.024,.071)
  print(kit,lacquer,x+.06,y+.085,z+.114,.007,.023)
}

function tin(kit,x,y,z,color,r,h){
  turn(kit,'ceramic',color,x,y,z,8,[[0,r],[h,r]])
  turn(kit,'brass',gold,x,y+h,z,8,[[0,r+.006],[.036,r+.006]])
  const front=z+.924*r
  print(kit,paper,x,y+h*.51,front+.001,r*.73,h*.78)
  print(kit,vermilion,x,y+h*.31,front+.003,r*.23,r*.23,.785)
  for(let i=0;i<3;i++)print(kit,lacquer,x,y+h*(.54+i*.101),front+.003,r*(i===1?.19:.35),.014,.17*i)
}

function pendant(kit,x,y,color){
  const z=-.48
  kit.box('metal',lacquer,x,(3.49+y)/2,z,.013,3.49-y,.013)
  kit.box('brass',brass,x,y+.105,z,.073,.083,.073)
  kit.cyl('ceramic',color,x,y,z,.064,.174,.15,8)
  kit.cyl('brass',gold,x,y-.073,z,.175,.175,.018,8)
  kit.cyl('glow',0xffd595,x,y-.11,z,.145,.089,.062,8)
}

// A paper scroll framed by rails. A cut-paper sun sits behind two ridges
// painted in overlapping mineral blues and greens.
function scroll(kit,x,shade){
  print(kit,0xe7bd7b,x,2.14,-1.425,.884,1.42)
  print(kit,paper,x,2.14,-1.422,.803,1.33)
  kit.add('matte',vermilion,new CircleGeometry(.16,20).translate(x+.11,2.55,-1.416))
  for(let i=0;i<2;i++){
    const points=[],faces=[]
    for(let k=0;k<=16;k++){
      const u=k/16-.5
      const h=2.22-.17*i+.24*Math.sin(u*6+i*3.1)+.065*Math.cos(u*16)+.036*(k%2)
      const z=-1.41+i*.01
      points.push(x+.804*u,1.474,z,x+.804*u,h,z)
      const a=k*2
      if(k)faces.push(a-2,a,a-1,a-1,a,a+1)
    }
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(points,3))
    g.setIndex(faces)
    kit.add('matte',i?shade:0x79a6a1,g)
  }
  print(kit,vermilion,x-.29,2.64,-1.395,.065,.079)
  for(const y of [1.43,2.85])kit.box('wood',rosewood,x,y,-1.41,.964,.04,.05)
}

function cabinet(kit,c,side,kind,colors,seed){
  const {box}=kit
  print(kit,0x34201a,c,2.04,-1.477,3.156,1.8)
  scroll(kit,c+side*1.034,colors[0])
  const mid=c-side*.49
  for(const s of [-1,1])box('wood',rosewood,mid+s*1.058,2.03,-1.256,.05,1.78,.422)
  for(let row=0;row<3;row++){
    const y=1.8+row*.538
    box('wood',rosewood,mid,y-.034,-1.254,2.067,.068,.425)
    box('glow',0xffbf6d,mid,y-.073,-1.09,2.048,.01,.035)
    print(kit,brass,mid,y-.022,-1.04,2.06,.008)
    if(row===2)break
    for(let i=0;i<7;i++){
      const x=mid+(i-3)*.29, z=-1.248
      const color=colors[(Math.floor(i/2)+seed+row)%colors.length]
      if(kind==='restaurant' && row===1){
        turn(kit,'ceramic',i%3?0x22463a:0x9c4121,x,y,z,6,[[0,.076],[.216,.08],[.257,.036],[.368,.032]])
        print(kit,paper,x,y+.138,z+.076,.089,.108)
        print(kit,color,x,y+.142,z+.078,.041,.041,.785)
        print(kit,gold,x,y+.354,z+.03,.042,.02)
      }else if(kind==='tea' && row===0){
        tin(kit,x,y,z,color,.123,.316+.04*(i%2))
      }else{
        gift(kit,x,y,z,color)
        if(kind!=='restaurant' && (seed+i*3+row)%4)gift(kit,x,y+.204,z,colors[(seed+row+1)%colors.length])
      }
    }
  }
}

function ledge(kit,x,z,w,h,d){
  kit.box('wood',lacquer,x,1.14+(h-.06)/2,z,w,h-.06,d)
  kit.box('wood',rosewood,x,1.14+h-.03,z,w+.02,.06,d+.02)
  print(kit,gold,x,1.14+h-.017,z+d/2+.011,w,.009)
}

function urn(kit,x,y,z,color){
  turn(kit,'ceramic',paper,x,y,z,12,[[0,.125],[.041,.129],[.265,.207],[.352,.173],[.401,.104]])
  for(const [h,r] of [[.037,.135],[.268,.211],[.397,.122]]){
    kit.cyl('ceramic',color,x,y+h,z,r,r,.026,12,0,Math.PI/12)
  }
  kit.cyl('ceramic',color,x,y+.433,z,.033,.146,.048,12)
  kit.cyl('brass',gold,x,y+.476,z,.022,.037,.045,8)
  // Lotus motif on the belly, following the taper of the glaze.
  for(let i=-2;i<=2;i++){
    const a=.33*i
    const petal=new CircleGeometry(.052,8).scale(.5,1.29,1).rotateZ(-a).rotateX(.325)
    petal.translate(0,y+.17,.178).rotateY(a*.54).translate(x,0,z)
    kit.add('ceramic',color,petal)
  }
}

function teaService(kit,x,y,z,color,dir){
  turn(kit,'ceramic',color,x,y,z,12,[[0,.11],[.088,.181],[.173,.177],[.22,.113]])
  kit.cyl('ceramic',color,x,y+.238,z,.032,.134,.036,10)
  kit.cyl('brass',gold,x,y+.27,z,.03,.022,.033,8)
  kit.cyl('ceramic',color,x+.216*dir,y+.16,z,.028,.062,.196,8,0,0,-.87*dir)
  const loop=[]
  for(let i=0;i<=6;i++){
    const a=(i/6-.5)*Math.PI
    loop.push([x-dir*(.136+.133*Math.cos(a)),y+.129+.083*Math.sin(a),z])
  }
  kit.tube('ceramic',color,.017,loop,5)
  for(const s of [-1,1]){
    const cx=x+s*.234
    turn(kit,'ceramic',paper,cx,y,z+.114,8,[[0,.046],[.078,.085]])
    kit.cyl('ceramic',0x8c411c,cx,y+.08,z+.114,.075,.075,.003,8)
  }
}

function teaWindow(kit,c,s,colors,seed){
  ledge(kit,c,-.804,3.03,.34,.425)
  ledge(kit,c,-.379,3.03,.091,.394)
  for(let i=0;i<5;i++){
    const x=c+s*(.152-i*.329)
    tin(kit,x,1.48,-.8,colors[(i+seed)%4],.149,.288+.051*((i+seed)%3))
  }
  gift(kit,c+s*.612,1.48,-.8,colors[3])
  gift(kit,c+s*.612,1.684,-.8,colors[1])
  urn(kit,c+s*1.125,1.48,-.805,colors[0])
  for(let i=0;i<3;i++){
    const x=c+s*(-1.292+i*.31)
    gift(kit,x,1.231,-.379,colors[(i+seed)%4])
    if(i===1)gift(kit,x,1.435,-.379,colors[0])
  }
  teaService(kit,c+s*.043,1.231,-.392,seed%2?green:vermilion,s)
  for(let i=0;i<3;i++){
    const x=c+s*(.621+i*.321)
    tin(kit,x,1.231,-.386,colors[(i+1)%4],.132,.209+.076*(i%2))
  }
  for(let i=-1;i<=1;i++)ticket(kit,c+i*.995,1.187,-.162)
}

function bakeryWindow(kit,c,colors,seed){
  for(let row=0;row<2;row++){
    const z=-.368-row*.435,h=.116+.242*row
    ledge(kit,c,z,3.067,h,.392)
    for(let i=-1;i<=1;i++){
      const x=c+i*1.014
      kit.box('ceramic',colors[0],x,1.154+h,z,.98,.028,.336)
      kit.box('matte',paper,x,1.172+h,z,.94,.008,.301)
      ticket(kit,x,1.14+h-.061,z+.213)
      const pastry=(i+row+seed+1)%3,y=1.176+h
      for(let j=0;j<4;j++){
        const u=x+(j-1.5)*.226
        if(pastry===0){
          turn(kit,'matte',0xd58b39,u,y,z,9,[[0,.074],[.075,.104]])
          kit.cyl('ceramic',0xffc527,u,y+.079,z,.088,.088,.008,9)
        }else if(pastry===1){
          turn(kit,'matte',j%2?0xf9d49d:0xe5a351,u,y,z,8,[[0,.089],[.062,.106],[.118,.059]])
          kit.add('matte',vermilion,new CircleGeometry(.018,6).rotateX(-Math.PI/2).translate(u,y+.12,z))
        }else{
          turn(kit,'matte',0xbe5f1e,u,y,z,10,[[0,.101],[.084,.102],[.096,.089]])
          kit.cyl('matte',0xe6a04c,u,y+.1,z,.061,.061,.01,6)
        }
      }
    }
  }
}

function steamers(kit,x,y,z,n){
  for(let i=0;i<n;i++){
    const h=y+i*.115
    turn(kit,'wood',i%2?0xe8ae61:0xde9846,x,h,z,9,[[0,.184],[.115,.192]])
    print(kit,0x966338,x,h+.058,z+.18,.024,.076)
    for(const a of [-1,1]){
      print(kit,0x966338,x+a*.04,h+.058,z+.18,.01,.076)
    }
  }
  for(let i=-1;i<=1;i++){
    turn(kit,'matte',i?paper:0xffc65a,x+.086*i,y+n*.115,z+(i?.061:-.062),7,[[0,.067],[.034,.068],[.079,.026]])
  }
}

function diningWindow(kit,c,s,color,roast){
  ledge(kit,c,-.794,3.03,.332,.444)
  ledge(kit,c,-.361,3.03,.093,.392)
  urn(kit,c+s*1.061,1.472,-.8,color)
  if(roast){
    kit.box('brass',brass,c-.48*s,2.445,-.74,1.932,.028,.028)
    for(const end of [-1,1])kit.box('brass',brass,c-.48*s+.94*end,1.96,-.74,.028,.976,.028)
    for(let i=0;i<3;i++){
      const x=c+s*(.071-.552*i),y=1.687+.052*(i%2)
      kit.box('metal',0xd9c6aa,x,(2.445+y+.53)*.5,-.74,.015,2.445-y-.53,.015)
      turn(kit,'ceramic',i%2?0xa93c13:0x8d2d11,x,y,-.74,8,
        [[0,.011],[.108,.158],[.254,.152],[.391,.068],[.534,.034],[.574,.057]])
      for(const d of [-1,1]){
        kit.cyl('ceramic',0x763015,x+d*.094,y+.028,-.709,.059,.025,.225,6,0,0,.316*d)
        kit.cyl('ceramic',0xbd4d17,x+d*.134,y+.198,-.654,.051,.024,.21,6,0,0,.23*d)
      }
    }
  }else{
    steamers(kit,c-s*1.068,1.472,-.788,3)
    steamers(kit,c-s*.582,1.472,-.788,2)
    teaService(kit,c+s*.085,1.472,-.848,color,s)
  }
  for(let i=-2;i<=2;i++){
    const x=c+i*.596
    if(i%2)steamers(kit,x,1.233,-.357,roast?2:1)
    else{
      turn(kit,'ceramic',paper,x,1.233,-.361,10,[[0,.084],[.042,.117],[.143,.19]])
      kit.cyl('ceramic',color,x,1.377,-.361,.194,.194,.017,10,0,Math.PI/10)
      kit.add('matte',i?0xc57328:0xffdda3,new CircleGeometry(.164,10).rotateX(-Math.PI/2).translate(x,1.388,-.361))
      for(const d of [-1,1])kit.box('wood',lacquer,x+.074+d*.024,1.486,-.361,.011,.321,.011,0,0,-.541+d*.053)
      ticket(kit,x,1.188,-.146)
    }
  }
}

export function jadeDisplays(kit,lot){
  const {id,sign,accent}=lot
  const kind=tea.includes(id)?'tea':bakery.includes(id)?'bakery':'restaurant'
  for(const side of [-1,1]){
    const c=side*2.885,seed=id+(side>0?1:0)
    const colors=[id%2?indigo:green,vermilion,accent,gold]
    const s=id%3?side:-side
    cabinet(kit,c,s,kind,colors,seed)
    for(const end of [-1,1])pendant(kit,c+.85*end,2.644+.066*((seed+end+1)%3),sign)
    if(kind==='tea')teaWindow(kit,c,s,colors,seed)
    else if(kind==='bakery')bakeryWindow(kit,c,colors,seed)
    else diningWindow(kit,c,s,colors[0],side===(id%2?1:-1))
  }
}
