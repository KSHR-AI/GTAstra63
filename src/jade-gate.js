import {BufferGeometry,Float32BufferAttribute,Color,Vector2,ShapeUtils} from 'three'

const jade=0x197660,pine=0x135349,sea=0x40a589,ink=0x132d37,blue=0x215374
const lacquer=0xbf3525,red=0xa62820,wine=0x621e1e,gold=0xf5bf59,bronze=0x98612d
const stone=0xa69c87,light=0xd3c7ac,slate=0x696e68,both=[-1,1],tau=2*Math.PI

// Small flat reliefs, flashing and painted facets share a stream per finish.
function surfaces(kit){
  const batches=new Map(),tint=new Color()
  function face(finish,color,...points){
    if(!batches.has(finish))batches.set(finish,{position:[],index:[],color:[]})
    const data=batches.get(finish),first=data.position.length/3
    tint.set(color)
    for(const p of points){
      data.position.push(...p)
      data.color.push(tint.r,tint.g,tint.b)
    }
    for(let i=2;i<points.length;i++)data.index.push(first,first+i-1,first+i)
  }
  function send(){
    for(const [finish,data] of batches){
      const geometry=new BufferGeometry()
      for(const key of ['position','color'])geometry.setAttribute(key,new Float32BufferAttribute(data[key],3))
      geometry.setIndex(data.index)
      kit.add(finish,0xffffff,geometry)
    }
  }
  return {face,send}
}

function post({face,cyl,box},base,x,main){
  const s=main?1:.81,r=main?.51:.405,h=main?8.62:4.29,y=base(x,0)
  // Splayed corners. Only the first course follows the crossfall. Each of
  // the upper courses remains level, even across the steeper west sidewalk.
  const corners=[[.83,1],[1,.83],[1,-.83],[.83,-1],[-.83,-1],[-1,-.83],[-1,.83],[-.83,1]]
  let prev
  for(const [dy,w,col] of [[0,.716],[.32,.716,slate],[.39,.65,stone],[.43,.65,light],
    [.45,.598,slate],[.88,.598,stone],[.945,.67,slate],[1.04,.67,light],[1.10,.60,stone]]){
    const row=corners.map(([u,v])=>{
      const px=x+u*w*s,pz=v*w*s
      return [px,dy?y+dy*s:base(px,pz)-.045,pz]
    })
    if(prev)for(let i=0;i<8;i++){
      const j=(i+1)%8
      face('wall',col,prev[i],prev[j],row[j],row[i])
    }
    prev=row
  }
  face('wall',light,...prev)
  for(let i=0;i<4;i++){
    const a=i*tau/4
    for(const [w,b,d,col] of [[.83,.34,.597,slate],[.76,.28,.61,light],[.675,.215,.62,stone]]){
      box('wall',col,x+d*s*Math.sin(a),y+.661*s,d*s*Math.cos(a),w*s,b*s,.03*s,0,a)
    }
    for(const k of [-1,0,1]){
      const p=(u,v)=>[x+s*(.645*Math.sin(a)+(u+.216*k)*Math.cos(a)),y+(.661+v)*s,
        s*(.645*Math.cos(a)-(u+.216*k)*Math.sin(a))]
      face('wall',slate,p(-.1,0),p(0,-.089),p(.1,0),p(0,.089))
    }
  }
  // Turned granite drum, burnished shoe and studs around the foot.
  for(const [a,b,rb,rt,c,f='wall'] of [[1.09,1.16,.61,.61,slate],[1.16,1.28,.61,.704,stone],
    [1.28,1.38,.704,.65,light],[1.38,1.42,.65,.567,stone],[1.42,1.68,.561,.561,bronze,'brass'],
    [1.42,1.47,.58,.58,gold,'brass'],[1.665,1.713,.572,.56,gold,'brass']]){
    cyl(f,c,x,y+(a+b)*s/2,0,rt*s,rb*s,(b-a)*s,16)
  }
  const foot=y+1.67*s
  const top=main?h:5.17
  cyl('ceramic',lacquer,x,(top+foot)/2,0,r,r,top-foot,24)
  for(const [offset,w,c] of [[.77,.06,gold],[.62,.24,pine],[.46,.06,gold],[.22,.4,red]]){
    cyl('ceramic',c,x,h-offset,0,r+.044,r+.039,w,16)
  }
  for(let i=0;i<16;i++){
    const angle=(i+.5)*tau/16
    for(const [level,rad,color] of [[y+1.564*s,.555*s,gold],[h-.62,r+.038,gold]]){
      const p=(u,v,b=0)=>[x+(rad+b)*Math.sin(angle)+u*Math.cos(angle),level+v,
        (rad+b)*Math.cos(angle)-u*Math.sin(angle)]
      const k=level<h-1?.057*s:.10,tip=p(0,0,.031)
      const points=[p(k,0),p(0,k),p(-k,0),p(0,-k)]
      for(let j=0;j<4;j++)face('brass',color,tip,points[j],points[(j+1)%4])
    }
  }
  // Narrow scuffs on the lacquer where hands and bags brush the posts.
  for(let i=0;i<19;i++){
    const a=(7*i+Math.round(Math.abs(x)))%24*tau/24,b=a+tau/24
    const p=(u,v)=>[x+(r+.003)*(Math.sin(a)*(1-u)+Math.sin(b)*u),foot+.047+(i*.243%1)*.52+v,
      (r+.003)*(Math.cos(a)*(1-u)+Math.cos(b)*u)]
    face('matte',i%3?wine:bronze,p(.11,0),p(.35+i%4*.13,.009),p(.32,.018+i%3*.016))
  }
}

// Each roof plane fans out from the ridge. The hip is shared by the two
// adjacent planes, including the upsweep at the four flying corners.
function roof(kit,cx,eave,main){
  const {face,box}=kit
  const half=main?10.58:3.06,d=main?2.18:1.30,r=half-d
  const rise=main?1.83:1.04,curl=main?1.23:.71,s=main?1:.71
  const height=(u,t)=>eave+rise*(1-t)**1.9+.17*s*u**4+curl*t*t*u**8
  const steps=[0,.21,.46,.74,1]
  function plane(side,hip){
    // Travel left to right when seen from outside.
    function point(u,t,h=0,out=0){
      const v=hip?1:u,w=r+d*t
      const y=height(v,t)+h-(hip?.34*curl*t*t*(1-u*u):0)
      return hip?[cx+side*(w+out),y,-side*d*t*u]:[cx+side*w*u,y,side*(d*t+out)]
    }
    const n=hip?(main?12:8):(main?64:20)
    // Continuous scalloped sections with raised glazed cover tiles and
    // darker, flat pan tiles. Slight variation between kiln batches.
    const greens=[0x228267,0x278966,jade,0x20785b,0x218067]
    for(let i=0;i<n;i++){
      const u=f=>2*(i+f)/n-1
      const tint=greens[(i*i+3*i+Math.floor(i/3))%greens.length]
      const section=[[-.5,0],[-.23,.01],[0,.105],[.23,.01],[.5,0]]
      let prev
      for(const t of steps){
        const row=section.map(([a,h])=>point(u(.5+a),t,h*s*(hip&&!t?0:1)))
        if(prev)for(let k=0;k<4;k++){
          if(hip&&t===steps[1])face('tile',k===1||k===2?tint:pine,prev[k],row[k],row[k+1])
          else face('tile',k===1||k===2?tint:pine,prev[k],row[k],row[k+1],prev[k+1])
        }
        prev=row
      }
      const p=(a,b,offset=.012)=>point(u(.5+a),1,b*s,offset)
      face('tile',pine,p(-.5,-.11),p(.5,-.11),p(.5,0),p(-.5,0))
      face('ceramic',tint,p(-.23,0,.018),p(.23,0,.018),p(0,.105,.018))
      face('ceramic',jade,p(-.23,.01,.019),p(-.18,-.14,.019),p(0,-.19,.019),
        p(.18,-.14,.019),p(.23,.01,.019))
      face('ceramic',gold,p(-.115,-.052,.026),p(0,-.12,.026),p(.115,-.052,.026),p(0,.014,.026))
    }
    const segments=hip?6:main?24:10
    for(let i=0;i<segments;i++){
      const u=i*2/segments-1,v=(i+1)*2/segments-1
      // Dark soffit and a stack of fascia mouldings below the drip line.
      const a=point(u,1,-.35*s),b=point(v,1,-.35*s)
      const inside=t=>hip?[cx+side*r,eave-.35*s,-side*d*.55*t]:
        [cx+side*r*t,eave-.35*s,side*d*.55]
      face('wood',wine,inside(u),inside(v),b,a)
      for(const [lo,hi,c] of [[-.35,-.30,gold],[-.30,-.126,red],[-.126,0,ink]]){
        face('wood',c,point(u,1,lo*s),point(v,1,lo*s),point(v,1,hi*s),point(u,1,hi*s))
      }
    }
  }
  for(const side of both){
    plane(side,false)
    plane(side,true)
  }
  box('wood',wine,cx,eave-.24*s,0,2*r,.22*s,1.1*d)
  // Diagonal cap ridges, kicked up at the extremities.
  for(const side of both)for(const z of both){
    let prev
    for(const t of [...steps,1.10]){
      const h=height(1,Math.min(t,1))+s*Math.max(0,t-1)*3.9
      const p=(w,y)=>[cx+side*(r+d*t+w*s),h+s*y,z*(d*t-w*s)]
      const row=[p(-.10,-.13),p(-.10,.18),p(0,.28),p(.10,.18),p(.10,-.13)]
      if(prev)for(let k=0;k<5;k++){
        const j=(k+1)%5,points=[prev[k],prev[j],row[j],row[k]]
        face('ceramic',k===0||k===3?pine:k===1?sea:jade,...(side*z<0?points:points.reverse()))
      }
      prev=row
    }
    face('ceramic',gold,...(side*z<0?prev:prev.reverse()))
  }
  for(const [y,h,w,depth,c] of [[.105,.26,.33,.41,pine],[.25,.045,.36,.43,gold],[.35,.17,.28,.32,jade]]){
    box('ceramic',c,cx,eave+rise+y*s,0,2*r+w*s,h*s,depth*s)
  }
}

export function jadeGate(kit,base){
  const model={...kit,...surfaces(kit)}
  for(const side of both){
    post(model,base,8.95*side,true)
    post(model,base,13.14*side,false)
    span(model,11.045*side,false)
    brackets(model,11.045*side,false)
    roof(model,11.045*side,5.90,false)
    crest(model,11.045*side,5.90,false)
  }
  span(model,0,true)
  brackets(model,0,true)
  roof(model,0,9.55,true)
  crest(model,0,9.55,true)
  model.send()
}

// Centred tie beams, open lozenges and the painted panels above them.
function span(kit,x,main){
  const {box,face,cyl}=kit
  const y=main?6.26:4.27,width=main?19.16:5.44,top=main?8.61:5.17
  const lintel=(lo,hi,d,c,w=width)=>box('wood',c,x,(lo+hi)/2,0,w,hi-lo,d+(main?0:.2))
  lintel(y,y+.095,.94,wine)
  lintel(y+.095,y+.16,.99,gold)
  lintel(y+.16,y+.42,.88,red)
  lintel(y+.42,y+.51,.96,jade)
  lintel(top-.15,top,.97,wine)
  lintel(top-.215,top-.145,1.03,gold)
  lintel(top-(main?.35:.39),top-.215,.9,red)
  for(let k=main?-2:0;k<=(main?2:0);k++){
    cyl('brass',bronze,x+3*k,y-.03,0,.23,.194,.072,10)
    cyl('glow',0xffbf69,x+3*k,y-.073,0,.146,.146,.023,10)
  }
  if(main){
    lintel(7.54,7.64,.85,red,17.99)
    lintel(7.64,8.28,.77,ink,17.88)
    for(const s of both){
      for(const u of [2.62,5.55,8.27]){
        box('wood',wine,u*s,7.54,0,.29,1.71,.88)
        for(const side of both){
          box('ceramic',jade,u*s,7.57,.46*side,.21,1.59,.07)
          box('ceramic',gold,u*s,7.57,.51*side,.054,1.46,.044)
        }
      }
      for(const cx of [4.08,6.91]){
        for(const sign of both){
          box('wood',gold,s*cx,6.8,sign*.25,2.68,.12,.125)
          box('wood',jade,s*cx,7.49,sign*.25,2.68,.13,.125)
        }
        for(let k=-1;k<=1;k++){
          const a=cx+.85*k
          // Interlocking diamonds with small central tenons.
          for(const i of both)for(const j of both){
            box('wood',jade,s*(a+.213*i),7.142+.15*j,0,.574,.079,.34,0,0,s*i*j*-.612)
          }
          box('wood',pine,s*a,7.14,0,.052,.582,.154)
          box('wood',lacquer,s*a,7.14,0,.185,.185,.43,0,0,Math.PI/4)
          for(const i of both)box('brass',gold,s*a,7.14,i*.22,.116,.116,.044,0,0,Math.PI/4)
        }
        for(const side of both){
          box('ceramic',blue,s*cx,7.952,.395*side,2.42,.49,.06)
          // Palmette painted in two tones of green with gold outlining.
          const p=(a,b,z=.439)=>[s*cx+side*a,7.952+b,side*z]
          for(const t of both){
            for(const dir of both){
              const leaf=(scale,z,color)=>{
                const pts=[[.14,0],[.48,-.18],[.86,-.12],[1.15,0],[.67,-.064]].map(
                  ([u,v])=>p(t*u,dir*v*scale,z))
                face('ceramic',color,...(t*dir>0?pts:pts.reverse()))
              }
              leaf(1,.439,gold)
              leaf(.68,.446,sea)
            }
            face('ceramic',gold,p(.62*t-.12,0),p(.62*t,-.041),p(.62*t+.12,0),p(.62*t,.041))
          }
          for(let l=0;l<8;l++){
            const a=l*tau/8
            const tip=(q,r)=>p(.255*Math.cos(q)*r,.215*Math.sin(q)*r,.45)
            face('ceramic',l%2?gold:light,p(0,0,.45),tip(a-.39,.59),tip(a,1),tip(a+.39,.59))
          }
          box('ceramic',red,s*cx,7.95,side*.464,.15,.15,.04,0,0,Math.PI/4)
        }
      }
    }
    // The enamel inscription is applied separately at z = +/-1.
    box('wood',wine,0,7.60,0,5.14,1.96,1.71)
    box('ceramic',ink,0,7.60,0,4.93,1.73,1.972)
    for(const side of both){
      for(const i of both){
        for(const [d,b,c] of [[.044,.074,gold],[.133,.094,red],[.195,.041,gold]]){
          box('ceramic',c,0,7.60+i*(.70+d),side*1.008,4.6+2*d+b,b,.138)
          box('ceramic',c,i*(2.30+d),7.60,side*1.008,b,1.4+2*d,.138)
        }
        for(const j of both){
          box('brass',gold,i*2.47,7.60+j*.85,side*1.106,.206,.206,.09,0,0,Math.PI/4)
          box('ceramic',jade,i*2.47,7.60+j*.85,side*1.164,.11,.11,.052,0,0,Math.PI/4)
        }
      }
    }
  }
  // Carved knee braces and pairs of bright brass end pins.
  for(const i of both){
    const col=x+(main?8.95:2.095)*i,w=main?1:.72
    for(const [h,a,b,c] of [[.41,.64,.62,blue],[.27,.86,.85,jade],[.112,1.09,1.37,red]]){
      box('wood',c,col-i*a*w,y-h,0,b*w,.22,.57)
    }
    box('wood',wine,col-i*.91*w,y-.268,0,1.47*w,.137,.61,0,0,-i*.37)
    for(const side of both){
      for(const k of [0,1,2]){
        box('brass',gold,col-i*(.61+.4*k)*w,y-.364+.122*k,side*.322,.114,.114,.055,0,0,.785)
      }
    }
  }
  for(let i=0,n=main?31:9;i<n;i++)for(const side of both){
    const a=x+side*(i-(n-1)/2)*.571
    const p=(u,v)=>[a+side*u,y+.288+v,side*(main?.45:.55)]
    face('ceramic',wine,p(-.277,0),p(0,-.125),p(.277,0),p(0,.125))
    const q=(u,v)=>[a+side*u,y+.288+v,side*(main?.461:.561)]
    face('ceramic',gold,q(-.167,0),q(0,-.066),q(.167,0),q(0,.066))
  }
}

// Two courses of crossing arms step out from each bearing block. The upper
// arms carry the eave purlin in front of and behind the tie beam.
function brackets({box,face},x,main){
  const y=main?8.61:5.17,s=main?1:.74,n=main?5:1,step=main?1.79:2.095
  for(let i=-n;i<=n;i++){
    const cx=x+i*step
    const block=(u,v,z,w,h,d,c,a=0)=>box('wood',c,cx+u*s,y+v*s,z*s,w*s,h*s,d*s,0,0,a)
    block(0,.069,0,.51,.14,.79,blue)
    block(0,.16,0,.62,.07,.89,gold)
    block(0,.264,0,1.02,.156,.36,pine)
    block(0,.304,0,.32,.23,1.98,red)
    block(0,.512,0,.3,.22,main?3.86:3.10,jade)
    for(const a of both){
      block(.418*a,.319,0,.50,.155,.39,jade,.32*a)
      block(.547*a,.48,0,.27,.144,.58,red)
      block(.547*a,.57,0,.32,.066,.67,gold)
      block(0,.337,.926*a,.42,.116,.3,gold)
      block(0,.443,.926*a,.49,.12,.4,blue)
      block(0,.533,.968*a,1.315,.137,.345,red)
      for(const k of both)block(k*.463,.421,.89*a,.51,.142,.231,sea,k*.37)
      const z=main?1.935:1.555
      block(0,.52,z*a,.33,.206,.096,gold)
      block(0,.52,(z+.06)*a,.199,.124,.045,pine)
    }
    // The outside bearing blocks climb to follow the kick at each corner.
    const rise=main?.417:.181
    if(Math.abs(i)===n){
      block(0,.548+rise/2,0,1.22,rise+.04,main?3.29:2.72,wine)
      block(0,.687,0,1.28,.09,main?3.32:2.74,bronze)
    }
  }
  for(const a of both){
    box('wood',wine,x,y+.535*s,a*(main?1.575:.94),2*step*n+.41,.16*s,.16*s)
    const count=main?51:15,d=main?2.18:1.30
    for(let i=0;i<count;i++){
      const u=(2*i+1)/count-1
      const h=(main?9.55:5.90)+.17*s*u**4+(main?1.23:.71)*u**8
      const cx=x+a*u*(main?10.58:3.06)
      box('wood',red,cx,h-.363*s,a*(d-.281*s),.119*s,.13*s,.582*s)
      const p=(i,j)=>[cx+a*i*s,h+(-.363+j)*s,a*(d+.022*s)]
      face('ceramic',light,p(-.053,-.05),p(.053,-.05),p(.053,.05),p(-.053,.05))
    }
  }
}

// Shaped ridge-end tiles. The raised tails are legible in silhouette from
// either approach. Recessed eyes and scales catch light below the crest.
function crest({face,cyl,oval},x,eave,main){
  const y=eave+(main?1.83:1.04),r=main?8.40:1.76,s=main?1:.596
  function carving(cx,sign,shape,depth,color){
    const contour=shape.map(([a,b])=>new Vector2(a,b))
    const triangles=ShapeUtils.triangulateShape(contour,[])
    const p=(i,d)=>[cx+sign*shape[i][0]*s,y+shape[i][1]*s,d*s]
    for(const side of both)for(const [a,b,c] of triangles){
      face('tile',color,p(a,depth*side),p(sign*side>0?b:c,depth*side),p(sign*side>0?c:b,depth*side))
    }
    const winding=ShapeUtils.isClockWise(contour)?-sign:sign
    for(let i=0;i<shape.length;i++){
      const j=(i+1)%shape.length
      face('ceramic',pine,p(i,depth*winding),p(i,-depth*winding),p(j,-depth*winding),p(j,depth*winding))
    }
  }
  for(const sign of both){
    if(!main&&sign*x<0)continue
    const cx=x+r*sign
    carving(cx,sign,[[-.85,.36],[-.89,.57],[-.61,.58],[-.52,.77],[-.26,.79],[-.65,1.26],
      [-.08,.94],[.14,.99],[.36,1.19],[.36,1.44],[.25,1.65],[.68,1.32],[.74,.95],[.58,.51],
      [.82,.37],[.33,.36],[.22,.14],[-.22,.16],[-.26,.31]],.224,jade)
    for(const side of both){
      const p=(a,b,z=.234)=>[cx+sign*a*s,y+b*s,z*side*s]
      const relief=(c,points)=>face('ceramic',c,...(sign*side>0?points:points.reverse()))
      relief(gold,[p(-.34,.83),p(.18,.81),p(.53,1.07),p(.42,1.21),p(.12,.933)])
      relief(sea,[p(.29,.41),p(.47,.57),p(.65,.96),p(.43,.82)])
      relief(gold,[p(-.86,.389),p(-.21,.422),p(-.58,.495)])
      for(const [u,v,b,col] of [[-.43,.638,.145,gold],[-.433,.637,.084,ink],[.14,.616,.164,sea],[.16,.614,.077,gold]]){
        const z=b>.1?.248:.265
        const pts=Array.from({length:8},(_,k)=>p(u+b*Math.cos(k*tau/8),v+b*Math.sin(k*tau/8),z))
        relief(col,pts)
      }
    }
    if(main){
      carving(x,sign,[[.1,.35],[.46,.82],[.44,1.05],[.86,1.39],[.76,.93],[1.17,.98],[.84,.69],
        [.707,.64],[1.41,.55],[1.74,.35]],.138,sea)
    }
  }
  if(main){
    cyl('ceramic',pine,x,y+.503,0,.438,.62,.156,12)
    cyl('brass',gold,x,y+.605,0,.48,.36,.105,12)
    oval('ceramic',gold,x,y+.975,0,.74,.74,.74)
    cyl('brass',gold,x,y+1.478,0,.006,.119,.395,10)
  }
}
