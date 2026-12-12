import {BufferGeometry,Color,Float32BufferAttribute,MathUtils,Vector3} from 'three'

const {sin,cos,PI,abs}=Math
const {lerp,smoothstep}=MathUtils
const tau=2*PI
const point=(x,y,z)=>new Vector3(x,y,z)
const radial=a=>point(sin(a),0,-cos(a))
const frontAngle=a=>abs(Math.atan2(sin(a),cos(a)))
const sample=(count,fn)=>Array.from({length:count+1},(_,i)=>fn(i/count))

// Metres in head space. Angle zero faces down -Z, pi is the nape.
// Each section contains height, horizontal radius, depth radius and offset.
const skull=[
  [.032,.076,.086,.006],[.072,.094,.101,.006],[.11,.106,.111,.006],
  [.15,.109,.118,.004],[.187,.112,.123,.004],[.215,.114,.126,.003],
  [.24,.106,.118,.005],[.26,.094,.104,.006],[.278,.07,.08,.007],
  [.29,.039,.046,.006],[.296,.002,.002,.004]
]

function scalp(a,y){
  let i=1
  while(i<skull.length-1 && skull[i][0]<y)i++
  const lo=skull[i-1],hi=skull[i]
  const t=MathUtils.clamp((y-lo[0])/(hi[0]-lo[0]),0,1)
  const p=point(sin(a)*lerp(lo[1],hi[1],t),y,lerp(lo[3],hi[3],t)-cos(a)*lerp(lo[2],hi[2],t))
  // The occiput narrows quickly below the ears, before it meets the neck.
  if(p.z>0)p.z*=.735+.265*smoothstep(y,.077,.138)
  return p
}

function hairline(a){
  const d=frontAngle(a)
  // A small point in front of the ear, followed by a clean arch above it.
  return .196+.004*sin(5*a)-.019*smoothstep(d,.77,1.1)
    -.06*smoothstep(d,1.04,1.22)+.042*smoothstep(d,1.33,1.5)
    -.071*smoothstep(d,1.69,2.23)-.011*smoothstep(d,2.13,2.94)
    +.002*sin(31*a)+.001*sin(19*a)
}

// Author each finish as a single indexed surface, then let the character
// builder merge it with the other head pieces. All colours are linear.
function surface(){
  const pos=[],rgb=[],faces=[],normals=[]
  function add(p,c,tone=1,normal=null){
    // Round off the tallest curls below the roof lining.
    const y=p.y>.303?.303+.013*Math.tanh((p.y-.303)/.013):p.y
    pos.push(p.x,y,p.z)
    rgb.push(c.r*tone,c.g*tone,c.b*tone)
    if(normal)normals.push(normal.x,normal.y,normal.z)
    else normals.push(0,0,0)
  }
  function connect(n,loop=true,reverse=false){
    const start=pos.length/3-n
    for(let i=0;i<n-(loop?0:1);i++){
      const p=start+i,q=start+(i+1)%n
      if(reverse)faces.push(p-n,p,q,p-n,q,q-n)
      else faces.push(p-n,q-n,q,p-n,q,p)
    }
  }
  // Swept flattened locks use an elliptical cross section. Loose strands
  // use a narrow ribbon with the same taper, aligned with the scalp.
  function lock(path,guide,width,color,sides=3,depth=.65){
    const tangent=point(),side=point(),out=point(),p=point(),normal=point()
    for(let i=0;i<path.length;i++){
      const t=i/(path.length-1),center=path[i]
      tangent.subVectors(path[Math.min(i+1,path.length-1)],path[Math.max(0,i-1)]).normalize()
      const axis=guide.isVector3?guide:guide(center,t)
      side.crossVectors(tangent,axis)
      if(side.lengthSq()<1e-8)side.set(tangent.z,0,-tangent.x)
      side.normalize()
      out.crossVectors(side,tangent)
      const r=width*(.67+.42*sin(PI*t)-.62*t**4)
      for(let j=0;j<sides;j++){
        const a=tau*j/sides
        const x=sides===2?2*j-1:sin(a)
        const z=sides===2?0:cos(a)
        p.copy(center).addScaledVector(side,x*r).addScaledVector(out,z*r*depth)
        normal.copy(out)
        if(sides>2)normal.multiplyScalar(z).addScaledVector(side,x*depth).normalize()
        add(p,color,(.63+.49*sin(PI*t)+.19*t)*(.89+.37*z),normal)
      }
      if(i)connect(sides,sides!==2)
    }
  }
  function geometry(){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(pos,3))
    g.setAttribute('color',new Float32BufferAttribute(rgb,3))
    g.setIndex(faces)
    g.computeVertexNormals()
    const dest=g.attributes.normal
    for(let i=0;i<dest.count;i++){
      const k=i*3
      if(normals[k] || normals[k+1] || normals[k+2])dest.setXYZ(i,normals[k],normals[k+1],normals[k+2])
    }
    return g
  }
  return {add,connect,lock,geometry}
}

function foundation(g,id,hair,skin,random){
  const n=id?36:64,hat=id===1||id===5
  const rows=hat?[0,.027,.1,.22,.44,.68,1]:[0,.027,.1,.22,.44,.68,1,.24,.26,.278,.29,.296]
  // Turn the cut edge back into the head so the fade meets the skin
  // at the forehead, sideburns and back of the neck even in profile.
  for(let j=0;j<n;j++){
    const a=tau*j/n,p=scalp(a,hairline(a)+.004)
    p.addScaledVector(radial(a),frontAngle(a)>1.93?-.018:-.015)
    g.add(p,hair,.73)
  }
  for(let i=0;i<rows.length;i++){
    for(let j=0;j<n;j++){
      const a=tau*j/n,edge=hairline(a)
      const y=i<=6?lerp(edge,.215,rows[i]):rows[i]
      const p=scalp(a,y)
      const fade=1-smoothstep(y-edge,0,frontAngle(a)>2?.088:.026)
      const skinShow=fade*fade*(id===0||id===3?.3:.06)
      const c=hair.clone().lerp(skin,skinShow)
      const grain=sin(21*a+31*y)+sin(14*a-8*y)
      const inset=.006*(1-smoothstep(y-edge,0,.015))
      p.addScaledVector(radial(a),.0009*grain*(1-smoothstep(y,.235,.29))-inset)
      g.add(p,c,.74+.28*random()+.075*grain)
    }
    g.connect(n,true,true)
  }
  // Short dark tufts laid against the exposed skin of the taper. A second
  // staggered tier runs farther up the occipital curve.
  const count=id?25:105
  for(let i=0;i<count;i++){
    const a=1.91+random()*(tau-3.82)
    const end=hairline(a)+random()*(id?.054:.102)
    const length=.009+.022*random(),bend=(random()-.5)*.115
    const path=sample(3,t=>{
      const b=a+bend*t+.024*sin(PI*t+i)
      return scalp(b,end+length*(1-t)).addScaledVector(radial(b),.0003+.0028*sin(PI*t))
    })
    g.lock(path,radial(a),.0004+.0008*random(),hair.clone().lerp(skin,.035),2)
  }
  // Fine, irregular wisps cross the cut line and dissolve the silhouette.
  const wisps=id?28:91
  for(let i=0;i<wisps;i++){
    const a=(i+random())/wisps*2.6-1.3
    const sway=.088*(random()-.53)
    const edge=hairline(a),length=.013*random()
    const path=sample(2,t=>{
      const b=a+sway*t
      const p=scalp(b,edge+.017-(.017+length)*t)
      if(p.z<-.059)p.y=Math.max(.176,p.y)
      return p.addScaledVector(radial(b),.002*sin(t*PI)-.01*t*t)
    })
    g.lock(path,radial(a),.00105,hair,2)
  }
}

function curls(g,hair,random){
  // Offset neighbouring roots with a golden-angle spiral. Curls sink
  // into the undercoat at the root, loop outwards and taper back in.
  for(let i=0;i<108;i++){
    const a=i*2.399963, h=(i+.5)/108
    const y=Math.max(hairline(a)+.009,.168+.124*h)
    const root=scalp(a,y)
    const out=radial(a)
    out.y=Math.max(0,(y-.19)/.105)/Math.max(.16,Math.sqrt(1-h*h))
    out.normalize()
    const across=point(cos(a),0,sin(a))
    const up=point().crossVectors(across,out)
    const phase=tau*random(),sweep=(4.1+1.1*random())*(i%3===0?-1:1)
    const width=.0058+.0035*random()
    const lift=.018+.011*random()
    const ring=.012+.004*random()
    const tint=hair.clone().multiplyScalar(.83+.91*random())
    function turn(t,stray){
      const theta=phase+t*sweep
      const p=root.clone()
        .addScaledVector(out,(lift+stray)*sin(PI*t)-.009)
        .addScaledVector(across,ring*sin(theta)+.009*(t-.5))
        .addScaledVector(up,.014*cos(theta)+.021*(.5-t))
      if(p.z<-.058)p.y=Math.max(.188,p.y)
      return p
    }
    g.lock(sample(7,t=>turn(t,0)),out,width,tint,3,.74)
    const loose=sample(5,t=>{
      const p=turn(t,.01+.002*sin(phase))
      return p.addScaledVector(across,.006*cos(3*t+phase)).addScaledVector(up,.004*sin(4*t+phase))
    })
    g.lock(loose,out,.00092,hair.clone().multiplyScalar(.71),2)
    // Split a fine fibre off each lock, especially around the silhouette.
    const free=i%6===0
    const strand=sample(5,t=>turn(t,width*(free?1.18:.86)).addScaledVector(across,.003*sin(5*t+phase)))
    g.lock(strand,out,free?.0019:.00125,tint.clone().multiplyScalar(1.44),free?3:2)
  }
  // Shorter loops blend the full crown into the tightly trimmed sides.
  for(let i=0;i<40;i++){
    const a=.94+(tau-1.88)*(i+random())/40
    const y=Math.max(.131+.047*random(),hairline(a)+.017)
    const path=sample(4,t=>{
      const b=a+.083*sin(t*4+i)
      return scalp(b,y+.026*(1-t)).addScaledVector(radial(b),.012*sin(PI*t)-.002)
    })
    g.lock(path,radial(a),.004+.003*random(),hair.clone().multiplyScalar(1.22),3)
  }
}

// Back curtain for the jaw-length auburn bob and longer centre-parted waves.
function waves(g,id,hair,random){
  const long=id===6
  function fall(a,t){
    const edge=long?-.089:.021
    const finish=edge+.009*sin(7*a)+.008*cos(13*a)
    const b=a+(long?.065:.027)*sin(9*t+a*3)
    const curl=sin(t*(long?12:6)+a*4)
    const blend=smoothstep(t,0,.24)
    const r=.076+.038*blend+.013*sin(t*PI)+.005*curl
    return point(r*sin(b),lerp(.269,finish,t),.012-(r+.017)*cos(b)+.018*t)
  }
  for(let i=0;i<=7;i++){
    for(let j=0;j<=24;j++){
      const a=lerp(1.08,tau-1.08,j/24)
      g.add(fall(a,i/7),hair,.75+.17*sin(28*a))
    }
    if(i)g.connect(25,false)
  }
  for(let i=0;i<35;i++){
    const a=lerp(1.08,tau-1.08,(i+random())/35)
    const outward=radial(a),offset=.005+.007*random()
    const tint=hair.clone().multiplyScalar(.89+.79*random())
    const extra=.019*random()
    const path=sample(7,t=>{
      const p=fall(a,t)
      p.y-=extra*t**3
      return p.addScaledVector(outward,offset*sin(PI*t))
    })
    g.lock(path,outward,.009+.008*random(),tint,4,.54)
    const fine=path.map((p,j)=>p.clone().addScaledVector(outward,.008*sin(j*PI/7)))
    g.lock(fine,outward,.0014,tint.clone().multiplyScalar(1.45),2)
  }
}

// A fan of locks leaves a narrow part. The short cut sweeps back across
// the temples, the longer styles end in the first row of the curtain.
function part(g,id,hair,random){
  const short=id===3,n=short?52:18
  for(let i=0;i<n;i++){
    const a=(i+random())*tau/n,front=frontAngle(a)<1.16
    const startX=id===6?0:.027
    const height=front?.191:short?Math.max(hairline(a)+.011,.134):.17
    const tint=hair.clone().multiplyScalar(.95+random()*(short?1.66:.94))
    const path=sample(7,t=>{
      const b=a+(short?.39:.15)*sin(PI*t)
      const y=lerp(.295,height,1-cos(t*PI*.5))
      const p=scalp(b,y)
      p.x+=startX*(1-t)**3
      p.y+=.008*sin(PI*t)
      return p.addScaledVector(radial(b),.011*sin(PI*t)+(short?0:front?-.006*t**3:.018*t))
    })
    const guide=(p,t)=>radial(a).multiplyScalar(t).setY(1-t)
    g.lock(path,guide,short?.011:.018,tint,4,.58)
    if(short)g.lock(path.map(p=>p.clone().addScaledVector(radial(a),.007)),guide,.0018,tint,2)
  }
}

function knot(g,hair,random){
  const center=point(0,.19,.004),tie=point(.01,.35,1).normalize()
  // Combed grooves converge at the tie, following the curvature of the skull.
  for(let i=0;i<27;i++){
    const a=tau*(i+random())/27
    const v=scalp(a,hairline(a)+.008).sub(center).normalize()
    const path=sample(8,t=>{
      const d=v.clone().lerp(tie,t).normalize()
      return point(.116*d.x,.19+.107*d.y,.004+.13*d.z)
    })
    const guide=p=>p.clone().sub(center)
    const tint=hair.clone().multiplyScalar(.85+1.16*random())
    g.lock(path,guide,.008,tint,3,.62)
    g.lock(path.map(p=>p.clone().addScaledVector(guide(p).normalize(),.005)),guide,.0011,tint,2)
  }
  const base=point(0,.238,.147)
  const envelope=(a,v)=>point(.074*sin(a)*cos(v),.068*sin(v),-.062*cos(a)*cos(v)).add(base)
  for(let i=0;i<=8;i++){
    for(let j=0;j<20;j++)g.add(envelope(tau*j/20,(i/8-.5)*3.11),hair,.86)
    if(i)g.connect(20,true,true)
  }
  for(let i=0;i<15;i++){
    const a=tau*i/15
    const path=sample(8,t=>envelope(a+t*2.45,(t-.5)*3.03))
    const guide=p=>p.clone().sub(base)
    g.lock(path,guide,.014,hair.clone().multiplyScalar(.88+random()*1.33),4)
    if(i%2)g.lock(path.map(p=>p.clone().addScaledVector(guide(p).normalize(),.013)),guide,.0019,hair)
  }
  const ribbon=sample(24,t=>point(.075*cos(t*tau),.23+.06*sin(t*tau),.118-.025*sin(t*tau)))
  g.lock(ribbon,point(0,0,1),.009,new Color(0xdacdb6),5)
}

function beard(g,hair,random){
  // Shape a cropped beard around the mouth, with taller strips along the
  // hinge of the jaw. Leave a dip at the centre of the lower lip.
  function jaw(a,t){
    const side=abs(a)/1.37
    const y=lerp(-.01+.047*side**2,.035+.081*side**2,t)
    const r=.055+.043*smoothstep(y,-.021,.065)+.009*smoothstep(y,.065,.105)
      +.004*sin(t*PI)-.006*t**6-.013*side**14
    const mid=-.066+.058*smoothstep(y,-.012,.117)
    const front=-.123+.033*(1-t)**5+.012*smoothstep(y,.037,.1)+.011*t**6
    return point(r*sin(a),y,lerp(mid,front,cos(a)))
  }
  for(let i=0;i<=6;i++){
    for(let j=0;j<=30;j++){
      const p=jaw(1.37*(j/15-1),i/6)
      g.add(p,hair,.7+.53*random())
    }
    if(i)g.connect(31,false,true)
  }
  for(let i=0;i<64;i++){
    const a=2.74*(random()-.5)
    const root=.53+.52*random()
    const path=sample(3,t=>{
      const p=jaw(a+.05*t*sin(i),root*(1-t))
      p.y-=.004*t
      return p.addScaledVector(radial(a),.005*sin(t*PI))
    })
    g.lock(path,radial(a),.004,hair.clone().multiplyScalar(.88+random()),3)
  }
  for(const s of [-1,1])for(let i=0;i<5;i++){
    const path=sample(6,t=>point(s*(.0004+.046*t+.0018*i*t),
      .077-.0025*i-.021*t*t,-.115-.0015*i+.016*t*t-.003*sin(t*PI)))
    g.lock(path,point(0,0,-1),.0046,hair.clone().multiplyScalar(.83+.19*i),3)
  }
}

// Cuffed rib-knit cap and six-panel baseball cap. Pinch the sewn darts
// toward the crown. A separate bent peak turns down at the temples.
function cap(g,baseball){
  const color=new Color(baseball?0x3b444b:0x513a33)
  const n=baseball?48:64
  const rows=baseball?[
    [.18,.12,.133,.58],[.184,.13,.146,1.1],[.194,.132,.148,.69],
    [.208,.134,.149,1],[.244,.13,.14,1.1],[.272,.113,.122,1],
    [.291,.091,.098,1.12],[.303,.055,.062,1],[.308,.023,.026,.82],
    [.309,.013,.013,.42],[.315,.011,.011,1.26],[.316,.001,.001,1]
  ]:[
    [.169,.117,.132,.5],[.173,.13,.144,.86],[.183,.135,.148,1.24],
    [.193,.136,.15,1],[.211,.135,.149,1.11],[.215,.133,.146,1.32],
    [.218,.122,.139,.48],[.222,.123,.14,.75],[.236,.127,.142,1.07],
    [.26,.121,.132,1.05],[.284,.098,.103,1.15],[.302,.066,.07,.9],
    [.311,.033,.036,.86],[.315,.003,.003,.63]
  ]
  for(let i=0;i<rows.length;i++){
    const [y,w,d,tone]=rows[i]
    for(let j=0;j<n;j++){
      const a=tau*j/n
      const dart=(j%(baseball?8:16)===0)?1:0
      const knit=baseball?0:cos(32*a)*.0013
      const r=knit-(baseball?.002:.004)*dart*smoothstep(w,0,.074)
      const tilt=(.013*cos(a)+.003*sin(3*a))*(1-smoothstep(y,.212,.285))
      const p=point((w+r)*sin(a),y+tilt,.004+.017*smoothstep(y,.21,.31)-(d+r)*cos(a))
      g.add(p,color,tone*(1+knit*149-.29*dart))
    }
    if(i)g.connect(n,true,true)
  }
  if(!baseball)return
  // Cross sections run from the underside out around the stiff bound edge.
  const rowsPeak=[[0,-.005,.39],[.8,-.005,.52],[.995,-.005,.53],[1,0,.92],
    [.97,.001,1.32],[.946,.001,.78],[.91,.001,1.15],[.73,.003,1],[0,.003,1]]
  for(let i=0;i<rowsPeak.length;i++){
    const [v,h,shade]=rowsPeak[i]
    for(let j=0;j<=18;j++){
      const u=j/9-1
      const x=.11*u*(1-.094*v**3)
      const y=.2-.012*u*u-.006*v+h
      const z=-.061-(.063+.106*v)*Math.sqrt(1-.84*u*u)
      g.add(point(x,y,z),color,shade)
    }
    if(i)g.connect(19,false,true)
  }
}

export function hairStyle(head,id,skin,hair,tailor){
  // Seed locally so streamed portraits have the same outline on every visit.
  let seed=4217+id*547
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const tint=new Color(hair),g=surface()
  foundation(g,id,tint,new Color(skin),random)
  if(id===0)curls(g,tint,random)
  if(id===2||id===6)waves(g,id,tint,random)
  if(id===2||id===3||id===6)part(g,id,tint,random)
  if(id===4)knot(g,tint,random)
  if(id===1)beard(g,tint,random)
  if(id===1||id===5){
    for(let i=0;i<26;i++){
      const a=1.66+(tau-3.32)*(i+random())/26
      const start=hairline(a)+random()*.04
      const path=sample(4,t=>{
        const b=a+.11*sin(4*t+i)
        return scalp(b,lerp(.188,start,t)).addScaledVector(radial(b),.009*sin(PI*t))
      })
      g.lock(path,radial(a),.009,tint.clone().multiplyScalar(.79+random()),3)
    }
    const hat=surface()
    cap(hat,id===5)
    tailor.finish('cotton')
    tailor.add(head,0xffffff,hat.geometry())
  }
  tailor.finish('curl')
  tailor.add(head,0xffffff,g.geometry())
}
