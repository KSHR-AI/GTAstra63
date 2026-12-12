import * as T from 'three'
import {person} from './person.js'
import {panels,signMaterial,coachMaterial} from './cable-art.js'

const pi=Math.PI, both=[-1,1], radius=.27, axle=1.9
function stock(color,rough=.41,metal=.07,grain=0) {
  return [...new T.Color(color).toArray(),rough,metal,grain]
}

const red=stock(0xcb3820),oxide=stock(0x941e11),lip=stock(0x6c1b12),cream=stock(0xffedbf)
const green=stock(0x175045,.53),pine=stock(0x14342b),pitch=stock(0x161e1e,.58)
const gold=stock(0xf8c767,.37,.46),brass=stock(0xe6ae5d,.21,.76),bronze=stock(0x92633b,.41,.58)
const rubber=stock(0x191a1d,.79),iron=stock(0x333435,.56,.43),steel=stock(0x9b9d94,.29,.69)
const oak=stock(0xb76830,.38,0,-1),cedar=stock(0x853b1d,.35,0,-1),board=stock(0x663a23,.64,0,-1)
const post=stock(0x9a4922,.33,.04,-2),walnut=stock(0x552714,.42,.05,-2)
const lens=stock(0xffdd91,.19,.16,2.4),ruby=stock(0xff2608,.21,.11,.83)
const amber=stock(0xe7b451,.26,.13,.42),glass=stock(0x93b8b2),cloth=stock(0x26374b,.77,0)
const ring=(steps,fn)=>Array.from({length:steps+1},(_,i)=>fn(i*2*pi/steps))

// Model space is centred on the railhead. Box yaw and panel yaw are measured
// from +Z, so a panel's first edge always reads left to right from outside.
class Batch {
  pos=[]
  rgb=[]
  finish=[]
  indices=[]
  uv=[]
  vertex(mat,p){
    this.pos.push(...p)
    this.rgb.push(mat[0],mat[1],mat[2])
    this.finish.push(mat[3],mat[4],mat[5])
  }
  strip(mat,a,b){
    const j=this.pos.length/3
    for(let i=0;i<a.length;i++){
      this.vertex(mat,a[i])
      this.vertex(mat,b[i])
      const k=j+i*2
      if(i)this.indices.push(k-2,k,k-1,k-1,k,k+1)
    }
  }
  box(mat,x,y,z,w,h,d,a=0) {
    const s=Math.sin(a),c=Math.cos(a)
    const row=(v,l)=>both.map(u=>[x+c*u*w*.5+s*l*d*.5,y+v*h*.5,z-s*u*w*.5+c*l*d*.5])
    const p=row(-1,1),q=row(1,1),r=row(1,-1),t=row(-1,-1)
    this.strip(mat,p,q)
    this.strip(mat,q,r)
    this.strip(mat,r,t)
    this.strip(mat,t,p)
    this.strip(mat,[p[1],t[1]],[q[1],r[1]])
    this.strip(mat,[t[0],p[0]],[r[0],q[0]])
  }
  panel(mat,x,y,z,w,h,a,key){
    const dx=Math.cos(a)*w*.5,dz=-Math.sin(a)*w*.5
    this.strip(mat,[[x-dx,y-h*.5,z-dz],[x+dx,y-h*.5,z+dz]],
      [[x-dx,y+h*.5,z-dz],[x+dx,y+h*.5,z+dz]])
    if(key){
      const [u,v,width,height]=panels[key]
      for(const i of [u+5,u+width-5])for(const j of [v+height-5,v+5])this.uv.push(i/1024,1-j/1024)
    }
  }
  // Turned brass parts, uprights, lenses and wheels all use the same lathe.
  // The axis is supplied by the end points. Each row is [fraction,radius,finish].
  turn(a,b,rows,n=8,capped=true) {
    const axis=new T.Vector3().subVectors(new T.Vector3(...b),new T.Vector3(...a)).normalize()
    const u=(Math.abs(axis.y)<.95?new T.Vector3(0,1,0):new T.Vector3(0,0,1)).cross(axis).normalize()
    const v=new T.Vector3().crossVectors(axis,u)
    const unit=ring(n,t=>u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v,Math.sin(t)).toArray())
    let prev
    for(let i=0;i<rows.length;i++){
      const [s,r,mat]=rows[i]
      const row=unit.map(point=>point.map((p,k)=>p*r+(1-s)*a[k]+s*b[k]))
      if(prev)this.strip(mat,prev,row)
      if(capped && (i===0 || i===rows.length-1)){
        const j=this.pos.length/3
        for(let k=0;k<n;k++)this.vertex(mat,row[k])
        for(let k=2;k<n;k++)this.indices.push(j,j+(i?k-1:k),j+(i?k:k-1))
      }
      prev=row
    }
  }
  rod(mat,a,b,r,n=7,capped=true){
    this.turn(a,b,[[0,r,mat],[1,r,mat]],n,capped)
  }
  geometry(){
    const g=new T.BufferGeometry()
    g.setIndex(this.indices)
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3))
    g.setAttribute('finish',new T.Float32BufferAttribute(this.finish,3))
    if(this.uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.computeVertexNormals()
    return g
  }
}

function underframe(b,fine){
  b.box(iron,0,.422,0,1.45,.18,5.86)
  b.box(lip,0,.543,0,1.805,.136,6.15)
  b.box(board,0,.608,0,1.811,.051,6.16)
  if(fine){
    for(let i=-9;i<=9;i++)b.box(i%2?board:cedar,i*.095,.633,0,.091,.014,6.13)
    b.box(iron,0,.251,0,.296,.35,1.4)
    b.box(rubber,0,.127,0,.092,.223,.59)
  }
  for(const s of both){
    const x=s*.958
    b.box(oxide,x,.281,0,.204,.084,6.04)
    b.box(gold,s*1.052,.319,0,.016,.019,6.04)
    b.box(rubber,x,.328,0,.178,.018,6.03)
    b.box(red,s*.903,.535,0,.026,.139,6.13)
    b.box(bronze,s*.914,.616,0,.015,.036,6.14)
    if(!fine)continue
    for(const dx of [-.054,0,.054])b.box(steel,x+dx,.339,0,.009,.006,6.01)
    for(const z of [-2.76,-1.24,0,1.24,2.76]){
      b.box(iron,s*.824,.374,z,.068,.286,.063)
      b.box(iron,s*.923,.228,z,.213,.036,.058)
      b.rod(brass,[x,.276,z],[s*1.052,.276,z],.014,6)
    }
    b.box(pitch,s*.813,.378,0,.029,.109,2.9)
    for(const end of both){
      const z=end*axle
      b.rod(iron,[0,radius,z],[s*.75,radius,z],.078)
      b.box(iron,s*.835,.283,z,.057,.149,.176)
      b.box(bronze,s*.865,.284,z,.01,.091,.097)
      for(let i=0;i<3;i++){
        b.box(iron,s*.826,.393+i*.023,z,.048,.019,.75+.163*i)
      }
    }
  }
}

// A single rotating axle mesh is used twice. The turned steel tyres meet
// the two rail centres at x=±.75 without an offset in the parent transform.
function wheelset(){
  const b=new Batch()
  for(const s of both){
    b.turn([s*.68,0,0],[s*.826,0,0],[
      [0,.253,iron],[.09,radius,steel],[.83,radius,steel],[.89,.246,iron],
      [.87,.227,bronze],[.63,.207,iron],[.61,.074,pitch],[.96,.068,iron],[1,.052,steel]
    ],24)
    for(let i=0;i<8;i++) {
      const a=i*pi/4
      const p=r=>[s*.788,r*Math.sin(a),r*Math.cos(a)]
      b.rod(iron,p(.062),p(.218),.022,5,false)
    }
  }
  return b.geometry()
}

function roof(b,fine){
  // Broad arched eaves underneath a narrower raised clerestory.
  function crown(w,length,y,h,t,n){
    const arc=(z,drop)=>Array.from({length:n+1},(_,i)=>{
      const u=i*2/n-1
      return [w*u,y+h*(1-u*u)-drop,z]
    })
    const front=arc(-length,0),back=arc(length,0),under=arc(-length,t),far=arc(length,t)
    b.strip(green,back,front)
    b.strip(walnut,under,far)
    b.strip(pine,front,under)
    b.strip(pine,far,back)
    for(const s of both)b.box(pine,s*(w-.015),y-t*.5,0,.024,t,length*2)
    if(!fine)return
    for(const s of both){
      b.box(brass,s*(w-.005),y-t*.68,0,.01,.014,length*2-.012)
      const z=s*(length+.002)
      b.strip(gold,arc(z,t*.59),arc(z,t*.72))
    }
    for(let i=-3;i<=3;i++) {
      const z=length*i/3.75
      b.strip(pine,arc(z+.012,-.005),arc(z-.012,-.005))
    }
  }
  crown(1.06,3.341,2.838,.121,.108,fine?16:6)
  b.box(pine,0,2.99,0,1.01,.193,4.647)
  crown(.59,2.425,3.102,.085,.082,fine?10:4)
  for(const s of both) {
    b.box(amber,s*.506,2.992,0,.013,.067,4.54)
    if(!fine)continue
    for(let j=-7;j<=7;j++)b.box(pine,s*.514,2.991,j*.3,.021,.106,.038)
    b.box(cream,s*.948,2.675,0,.093,.146,6.146)
    b.box(oxide,s*.993,2.657,0,.021,.061,6.14)
    b.box(gold,s*1.002,2.626,0,.013,.014,6.152)
    b.rod(brass,[s*.737,2.511,-2.991],[s*.737,2.511,2.991],.019,10)
    for(let j=-3;j<=3;j++){
      b.rod(bronze,[s*.737,2.51,.954*j],[s*.737,2.8,.954*j],.013,6,false)
    }
  }
  if(fine){
    b.rod(cedar,[0,2.789,-3.112],[0,2.789,3.112],.035)
    for(const z of [-1.94,0,1.94]){
      b.turn([0,2.8,z],[0,2.624,z],[[0,.096,brass],[.32,.113,brass],[.43,.101,bronze],
        [.61,.086,cream],[.86,.066,lens],[1,.034,lens]],12)
    }
  }
}

function saloon(b,panes,signs,fine){
  for(const s of both){
    const yaw=s*pi*.5
    b.box(oxide,s*.867,1.041,0,.101,.87,2.416)
    b.box(red,s*.921,1.041,0,.027,.792,2.326)
    b.box(cream,s*.891,1.411,0,.128,.115,2.438)
    b.box(cream,s*.89,2.55,0,.105,.218,2.444)
    b.box(cedar,s*.887,2.699,0,.112,.161,2.422)
    b.box(cedar,s*.914,1.465,0,.163,.041,2.45)
    signs.panel(cream,s*.94,1.026,0,2.174,.626,yaw,'railway')
    for(let i=-2;i<=2;i++){
      const z=i*.578
      b.box(cream,s*.892,1.991,z,.102,1.173,.068)
      if(fine){
        b.box(post,s*.949,1.978,z,.018,.991,.026)
        b.box(walnut,s*.84,1.979,z,.036,1.008,.074)
        if(i>-2){
          b.box(amber,s*.898,2.518,z-.289,.064,.084,.506)
          for(const k of both)b.box(post,s*.926,2.518,z-.289+k*.119,.025,.088,.021)
        }
      }
    }
    panes.panel(glass,s*.889,1.973,0,2.313,.995,yaw)
    if(fine){
      for(const h of [.677,1.369])b.box(gold,s*.938,h,0,.015,.015,2.356)
      b.box(brass,s*.95,1.442,0,.019,.018,2.395)
      b.box(oak,s*.835,1.437,0,.052,.053,2.392)
      for(const h of [1.496,2.436,2.578])b.box(post,s*.912,h,0,.097,.036,2.358)
    }
    // Open passage into the centre saloon, with varnished bulkheads.
    const z=s*1.158
    for(const k of both){
      const x=k*.626
      b.box(walnut,x,1.042,z,.5,.811,.088)
      b.box(post,k*.381,1.668,z,.083,2.126,.112)
      b.box(cream,x,2.568,z,.54,.283,.11)
      panes.panel(glass,x,1.94,z,.429,1.004,s===1?0:pi)
      if(fine){
        b.box(oak,x,1.452,z,.473,.05,.132)
        b.box(cedar,x,1.037,z,.373,.652,.095)
        b.box(post,k*.813,1.954,z,.041,1.026,.102)
        b.box(cedar,x,2.428,z,.431,.04,.142)
        b.rod(brass,[k*.333,1.073,z],[k*.333,1.831,z],.017)
      }
    }
    b.box(walnut,0,2.591,z,.736,.251,.126)
    signs.panel(cream,0,2.59,z+s*.066,.628,.161,s===1?0:pi,'line')
    if(fine)signs.panel(cream,0,2.589,z-s*.066,.459,.207,s===1?pi:0,'notice')
  }
}

function platforms(b,fine){
  for(const s of both){
    for(const end of both){
      for(const z of [1.184*end,1.986*end,3.031*end]){
        const x=s*.933
        if(!fine){
          b.box(cream,x,1.654,z,.081,2.142,.084)
          continue
        }
        b.turn([x,.583,z],[x,2.671,z],[
          [0,.057,oxide],[.305,.052,red],[.312,.061,brass],[.33,.061,gold],
          [.342,.041,brass],[.412,.027,post],[.806,.027,brass],[.834,.042,gold],
          [.845,.048,bronze],[.864,.048,cream],[.871,.038,brass],[.95,.042,cream],[1,.071,cream]
        ],8,false)
        b.box(oxide,x,.703,z,.127,.176,.115)
        b.box(brass,x,.789,z,.132,.021,.123)
        const k=Math.abs(z)>3?-1:1
        b.rod(cream,[x,2.433,z],[x,2.65,z+k*end*.235],.035,6,false)
      }
      if(fine){
        // Upright handhold mounted just inside the corner post.
        if(s===-end){
          b.rod(brass,[s*.843,1.55,end*2.98],[s*.843,2.32,end*2.98],.016,10)
          for(const y of [1.55,2.32])b.rod(bronze,[s*.933,y,end*3.031],[s*.843,y,end*2.98],.021,8)
        }
        const x=s*.935
        b.rod(brass,[x,1.377,end*1.168],[x,1.377,end*1.993],.019,8,false)
        b.rod(oxide,[x,1.051,end*1.168],[x,1.051,end*1.993],.022,7,false)
        for(const z of [2.162,2.799]){
          b.rod(brass,[s*.737,2.519,z*end],[s*.737,2.394,z*end],.012,6,false)
          b.rod(brass,[s*.737,2.395,z*end-.059],[s*.737,2.395,z*end+.059],.015,7)
        }
      }
    }
    if(!fine)continue
    // Paired hardwood slats on cast iron seat frames. The centre benches
    // face one another and the exposed rear benches face out to the bay.
    for(const open of [false,true]){
      const z=open?1.728:0,length=open ? .943 : 2.118
      const x=s*(open ? .248 : .635),dir=open?s:-s
      for(const k of both){
        const leg=z+length*.385*k
        b.box(iron,x,.819,leg,.088,.355,.09)
        b.box(iron,x,1.005,leg,.423,.063,.056)
        b.box(iron,x-dir*.193,1.243,leg,.04,.506,.053)
      }
      for(let j=0;j<5;j++) {
        b.box(j%2?cedar:oak,x+dir*(j-2)*.081,1.053,z,.076,.034,length)
        b.box(j%2?cedar:oak,x-dir*(.146+.011*j),1.115+.082*j,z,.033,.078,length)
      }
      b.box(brass,x+dir*.201,1.053,z,.013,.033,length)
      b.box(cedar,x-dir*.185,1.503,z,.085,.057,length)
    }
  }
}

function endWall(b,panes,signs,fine,end){
  const yaw=end===1?0:pi
  // The centre windscreen is flat. Angled quarter lights and cheeks fold
  // back toward the open steps at both ends.
  for(const side of [-1,0,1]){
    const a=yaw+end*side*Math.atan2(.145,.251)
    const x=side*.805,z=end*(side?3.1025:3.175),w=side ? .294 : 1.361
    const beam=(mat,h,height,depth,offset=0)=>
      b.box(mat,x+offset*Math.sin(a),h,z+offset*Math.cos(a),w,height,depth,a)
    beam(oxide,.611,.258,.139)
    beam(red,1.033,.726,.088)
    beam(cream,1.435,.106,.107)
    beam(cream,2.623,.249,.102)
    panes.panel(glass,x,1.994,z,w,1.042,a)
    if(!fine)continue
    beam(pitch,.457,.094,.185)
    beam(brass,.64,.032,.146)
    beam(gold,.697,.017,.022,.046)
    beam(gold,1.354,.018,.024,.046)
    beam(lip,1.388,.026,.106)
    beam(cedar,1.484,.044,.147)
    beam(brass,1.501,.014,.167)
    beam(walnut,2.519,.053,.144)
    beam(pine,2.701,.058,.134)
    if(side) {
      beam(oxide,1.029,.54,.035,.039)
      beam(gold,.78,.011,.013,.059)
      beam(gold,1.28,.011,.013,.059)
      const p=r=>[x+Math.sin(a)*r,1.056,z+Math.cos(a)*r]
      b.turn(p(.062),p(.13),[[0,.078,iron],[.7,.073,bronze],[.82,.061,brass],[1,.049,ruby]],12)
    }
  }
  for(const side of both){
    // The window on the boarding side has a clear view through the corner.
    const boarding=side!==end
    const x=side*(boarding ? .911 : .674)
    const z=end*(boarding?3.036:3.172)
    b.box(cream,x,2.006,z,.074,1.118,.082)
    signs.panel(cream,side*.424,1.029,end*3.226,.546,.485,yaw,'fleet')
    if(!fine)continue
    b.box(cedar,x,1.996,z+end*.048,.038,1.071,.021)
    b.box(brass,x,2,z+end*.063,.013,1.014,.01)
    b.box(iron,side*.49,.308,end*3.125,.057,.346,.063)
    b.rod(brass,[side*.847,.808,end*3.147],[side*.847,1.298,end*3.147],.017)
    for(const y of [.809,1.298])b.rod(bronze,[side*.847,y,end*3.061],[side*.847,y,end*3.147],.018,6)
  }
  b.box(cream,0,1.997,end*3.17,.046,1.056,.075)
  b.box(iron,0,.156,end*3.137,1.562,.066,.097)
  if(fine){
    b.box(rubber,0,.177,end*3.19,1.534,.041,.029)
    for(let j=-6;j<=6;j++)b.box(iron,j*.112,.298,end*3.135,.018,.266,.025)
    b.box(post,0,1.997,end*3.121,.039,1.067,.036)
    b.box(brass,0,1.997,end*3.103,.009,1.019,.01)
    signs.panel(cream,0,2.631,end*3.12,.692,.172,yaw+pi,'line')
    b.box(walnut,0,1.08,end*3.132,1.34,.663,.043)
    signs.panel(cream,end*-.394,1.188,end*3.106,.438,.196,yaw+pi,'notice')
  }
  b.box(bronze,0,2.642,end*3.236,1.766,.306,.094)
  signs.panel(cream,0,2.642,end*3.287,1.727,.275,yaw,end<0?'wharf':'hill')
  b.turn([0,1.04,end*3.207],[0,1.04,end*3.35],fine?[
    [0,.143,pine],[.47,.161,pitch],[.52,.166,bronze],[.68,.167,brass],
    [.78,.153,gold],[.75,.133,bronze],[.64,.124,pitch],[.83,.105,cream],[1,.044,lens]
  ]:[[0,.15,brass],[.84,.154,brass],[1,.119,lens]],fine?20:10)
}

// Bake posed copies of the city's pedestrian models. No extra draw per
// joint and no dependence on the shared pedestrian animation loop.
function occupants(){
  const people=new Batch(),head=new Batch(),controls=new Batch()
  const neck=new T.Vector3()
  function figure(id,x,z,yaw,driver=false){
    const p=person(id)
    p.position.set(x,.64,z)
    p.rotation.y=yaw
    const joint=name=>p.getObjectByName(name)
    const scale=p.scale.x
    joint('hips').position.y=driver ? .945 : .562
    joint('chest').rotation.set(driver?-.089:.086,0,0)
    joint('head').rotation.set(-.027,driver ? .02 : .24,0)
    for(const s of both) {
      joint('thigh'+s).rotation.set(driver?s*.144:1.475,0,-s*.042)
      joint('shin'+s).rotation.x=driver?-.054:-1.491
      joint('foot'+s).rotation.x=driver?-s*.144:.016
      joint('arm'+s).rotation.set(driver ? .336 : .161,0,.086*s)
      joint('fore'+s).rotation.set(driver?1.246:1.071,0,-.29*s)
    }
    if(!driver)p.position.y=1.169-scale*.562
    p.updateMatrixWorld()
    if(driver){
      joint('head').getWorldPosition(neck)
      head.turn([0,.157,.005],[0,.267,.005],[
        [0,.114,pitch],[.21,.118,pitch],[.29,.119,gold],[.47,.121,cloth],[.85,.133,cloth],[1,.113,cloth]
      ],14)
      head.rod(pitch,[0,.161,-.089],[0,.173,-.089],.092,12)
      head.rod(gold,[0,.223,-.102],[0,.223,-.127],.018,8)
      for(const s of both){
        const palm=joint('fore'+s).localToWorld(new T.Vector3(0,-.313,-.008))
        const {x,y,z}=palm
        controls.box(iron,x,.72,z-.092,.111,.16,.299)
        controls.rod(iron,[x,.707,z-.101],[x,y,z],.027,9)
        controls.rod(brass,[x-.095,y,z],[x+.095,y,z],.024,10)
        controls.rod(walnut,[x-.071,y,z],[x+.071,y,z],.029,9)
      }
      // Jacket buttons, lapels and cap badge.
      for(let i=0;i<5;i++)controls.rod(brass,[x,1.68+.074*i,z-.1],[x,1.68+.074*i,z-.17-i*.005],.013,6)
      for(const s of both)controls.rod(cream,[x,1.897,z-.178],[x+s*.103,2.034,z-.139],.016,6)
    }
    p.traverseVisible(o=>{
      if(!o.isMesh)return
      const part=o.parent.name
      const moving=driver && part==='head'
      const batch=moving?head:people
      const {position,color}=o.geometry.attributes
      const start=batch.pos.length/3
      const point=new T.Vector3()
      for(let i=0;i<position.count;i++){
        point.fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld)
        if(moving)point.sub(neck)
        const r=color.getX(i),g=color.getY(i),b=color.getZ(i)
        const uniform=driver && g>r && b>r
        batch.vertex(uniform?cloth:[r,g,b,.76,0,0],point.toArray())
      }
      for(const i of o.geometry.index.array)batch.indices.push(start+i)
    })
  }
  figure(3,-.343,-2.38,0,true)
  figure(1,.255,1.738,-pi/2)
  figure(4,-.656,.395,-pi/2)
  return {people:people.geometry(),head:head.geometry(),controls:controls.geometry(),neck}
}

function carriage(fine){
  const b=new Batch(),panes=new Batch(),signs=new Batch()
  underframe(b,fine)
  roof(b,fine)
  saloon(b,panes,signs,fine)
  platforms(b,fine)
  for(const end of both)endWall(b,panes,signs,fine,end)
  if(fine){
    // Bell under the roof and a continuous signal cord down the saloon.
    b.rod(cedar,[-.593,2.533,-2.807],[-.593,2.533,2.823],.007)
    for(const end of both){
      const z=end*2.802
      b.turn([-.593,2.769,z],[-.593,2.565,z],[
        [0,.026,iron],[.27,.028,bronze],[.35,.069,gold],[.71,.082,brass],[.96,.121,brass],[1,.122,gold]
      ],12)
      b.rod(iron,[-.593,2.452,z],[-.593,2.573,z],.011)
      b.rod(brass,[-.593,2.45,z],[-.593,2.492,z],.022,8)
    }
  } else {
    for(const s of both)for(const end of both){
      const x=s*.75,z=end*axle
      b.rod(iron,[x-.059,radius,z],[x+.059,radius,z],radius,10)
    }
    for(const [x,y,z] of [[-.343,1.628,-2.38],[.244,1.2,1.73],[-.656,1.2,.395]]){
      b.rod(cloth,[x,y-.3,z],[x,y+.554,z],.19,6)
      b.rod(post,[x,y+.554,z],[x,y+.782,z],.103,6)
    }
  }
  return {coach:b.geometry(),panes:panes.geometry(),signs:signs.geometry()}
}

let shared
function kit(){
  const coach=coachMaterial()
  const windows=new T.MeshStandardMaterial({color:0x91aca9,roughness:.094,metalness:.28,
    transparent:true,opacity:.168,depthWrite:false,side:T.DoubleSide})
  windows.forceSinglePass=true
  return {coach,windows,letters:signMaterial(),close:carriage(true),far:carriage(false),
    axle:wheelset(),passengers:occupants()}
}

export function createCableCar(){
  const art=shared??=kit()
  const object=new T.LOD()
  object.name='Hyde Street No. 63'
  function mesh(parent,name,geometry,material=art.coach){
    const part=new T.Mesh(geometry,material)
    part.name=name
    part.castShadow=material===art.coach
    part.receiveShadow=material!==art.windows
    parent.add(part)
    return part
  }
  function level(data,distance){
    const group=new T.Group()
    group.name=distance?'Distant cable car':'Cable car'
    mesh(group,'Coachwork',data.coach)
    mesh(group,'Route boards',data.signs,art.letters)
    mesh(group,'Windows',data.panes,art.windows)
    object.addLevel(group,distance,.11)
    group.visible=!distance
    return group
  }
  const near=level(art.close,0)
  level(art.far,46)
  const wheels=both.map(s=>{
    const wheels=mesh(near,'Wheelset',art.axle)
    wheels.position.set(0,radius,s*axle)
    return wheels
  })
  const {people,head,controls,neck}=art.passengers
  mesh(near,'Passengers and operator',people)
  mesh(near,'Grip levers',controls)
  const driver=mesh(near,'Grip operator',head)
  driver.position.copy(neck)
  let previous
  // The cable line reports positive speed for travel toward local -Z.
  function update(speed=0,time=0,stopped=false){
    const dt=previous===undefined?0:Math.max(0,time-previous)
    previous=time
    if(!stopped)for(const set of wheels)set.rotation.x=(set.rotation.x-dt*speed/radius)%(2*pi)
    driver.rotation.y=.063*Math.sin(time*1.37)-(stopped ? .41 : .054)
    driver.rotation.x=.024*Math.sin(time*2.1)+.03
  }
  return {object,update}
}
