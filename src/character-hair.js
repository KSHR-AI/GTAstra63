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

// Bring the taper into the neck at the same rate as the short tufts.
function napeInset(a,y){
  return .009*(1-smoothstep(y-hairline(a),0,.088))*smoothstep(frontAngle(a),1.9,2.6)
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
      const nape=smoothstep(frontAngle(a),1.74,2.17)
      const skinShow=id?fade*fade*(id===3?.3:.06):fade*(.2+.68*nape)
      const c=hair.clone().lerp(skin,skinShow)
      const grain=sin(21*a+31*y)+sin(14*a-8*y)
      const inset=.006*(1-smoothstep(y-edge,0,.015))
      p.addScaledVector(radial(a),.0009*grain*(1-smoothstep(y,.235,.29))-inset)
      if(id===0){
        const crown=smoothstep(y,Math.max(.115,edge),Math.max(.168,edge+.027))
        const waves=sin(17*a+87*y)+cos(11*a-152*y)
        const height=crown*(.0052+.0017*waves)*(1-smoothstep(y,.254,.294))
        p.addScaledVector(radial(a),height-napeInset(a,y))
        // Near the cut, continue the scalp's normal across the folded
        // edge. The inset itself mustn't cast a bright line in profile.
        const slope=-.98*nape*(1-smoothstep(y,.074,.144))
        const normal=y<.187?radial(a).setY(slope).normalize():null
        g.add(p,c,.8+.21*random()+.09*grain-.37*crown+.063*waves,normal)
      }else g.add(p,c,.74+.28*random()+.075*grain)
    }
    g.connect(n,true,true)
  }
  // Short dark tufts laid against the exposed skin of the taper. A second
  // staggered tier runs farther up the occipital curve.
  const count=id?25:115
  for(let i=0;i<count;i++){
    const a=1.91+random()*(tau-3.82)
    const end=hairline(a)+random()*(id?.054:.102)
    const length=.009+.022*random(),bend=(random()-.5)*.115
    const path=sample(3,t=>{
      const b=a+bend*t+.024*sin(PI*t+i)
      const y=end+length*(1-t)
      const taper=id?0:napeInset(b,y)
      return scalp(b,y).addScaledVector(radial(b),.0003+.0028*sin(PI*t)-taper)
    })
    const pigment=id?.035:.04+.42*(1-smoothstep(end-hairline(a),0,.088))
    g.lock(path,radial(a),.0004+.0008*random(),hair.clone().lerp(skin,pigment),2)
  }
  // Fine, irregular wisps cross the cut line and dissolve the silhouette.
  const wisps=id?28:64
  for(let i=0;i<wisps;i++){
    const a=(i+random())/wisps*2.6-1.3
    const sway=.088*(random()-.53)
    const edge=hairline(a),length=(id?.013:.008)*random()
    const path=sample(2,t=>{
      const b=a+sway*t
      const p=scalp(b,edge+.017-(.017+length)*t)
      if(p.z<-.059)p.y=Math.max(.176,p.y)
      return p.addScaledVector(radial(b),.002*sin(t*PI)-.01*t*t)
    })
    g.lock(path,radial(a),id?.00105:.00084,hair,2)
  }
}

function curls(g,hair,random){
  const uv=[]
  // Build only the exposed arc of each lock. The two inner ridges catch
  // light separately, with shadow along the edges and at the root. Shade
  // them as part of the larger mass so subpixel curls don't flash at dusk.
  function tuft(path,out,width,tint,phase,columns){
    const tangent=point(),side=point(),normal=point(),p=point(),scalpNormal=point()
    const offset=random(),split=1.15*sin(phase)
    let length=0
    for(let i=0;i<path.length;i++){
      const t=i/(path.length-1),center=path[i]
      if(i)length+=center.distanceTo(path[i-1])
      tangent.subVectors(path[Math.min(i+1,path.length-1)],path[Math.max(0,i-1)]).normalize()
      side.crossVectors(tangent,out).normalize()
      scalpNormal.set(center.x,Math.max(0,center.y-.195)*1.21,(center.z-.004)*.8).normalize()
      const crest=sin(PI*t)
      const r=width*(.54+.59*crest-.47*t*t)*(.92+.14*sin(phase+8*t))
      const tone=.51+.66*crest+.11*t
      for(let j=0;j<columns;j++){
        const x=2*j/(columns-1)-1
        const ridge=1-x*x
        const depth=r*(ridge*.47+x*.17*sin(phase+5*t))
        p.copy(center).addScaledVector(side,x*r).addScaledVector(out,depth)
        normal.copy(scalpNormal).addScaledVector(side,x*(columns===2?.19:.55))
          .addScaledVector(tangent,-.27*tangent.dot(out)).normalize()
        g.add(p,tint,tone*(columns===2?1:.37+ridge*(1.07+x*split)),normal)
        // The material's strand pattern runs along V. Use arc length so
        // it follows each bend, even across the top of the head.
        uv.push(offset+x*width*3.5,length*3.55)
      }
      if(i)g.connect(columns,false)
    }
  }
  // Stagger roots across the dome. The crown sweeps to one side, with
  // tighter rolls near the temples and a few lower curls on the brow.
  for(let i=0;i<132;i++){
    const a=i*2.399963,h=(i+.5)/132
    const edge=Math.max(hairline(a)+.006,.158)
    const y=lerp(edge,.293,h)
    const root=scalp(a,y)
    const out=point(root.x,Math.max(0,y-.189)*1.23,(root.z-.004)*.8).normalize()
    const across=point(cos(a),0,sin(a))
    const up=point().crossVectors(across,out).normalize()
    const phase=tau*random(),sweep=(3.6+3.1*random())*(random()<.35?-1:1)
    const width=.004+.006*random()
    const lift=.016+.008*random()
    const ring=.006+.005*random()
    const drop=.022+.017*random()
    const tint=hair.clone().multiplyScalar(.56+1.48*random())
    tint.r*=.92+.2*random()
    function turn(t,stray=0){
      const theta=phase+t*sweep,loop=sin(PI*t)
      const p=root.clone()
        .addScaledVector(out,(lift+stray)*loop-.006+.002*sin(theta))
        .addScaledVector(across,ring*sin(theta)+.011*(t-.5)+stray*cos(theta))
        .addScaledVector(up,ring*cos(theta)+drop*(.5-t))
      if(p.z<-.052)p.y=Math.max(.184,p.y)
      return p
    }
    tuft(sample(8,t=>turn(t)),out,width,tint,phase,width<.0073?3:4)
    // Fine split ends trail just outside the main lock. Keep the
    // silhouette compact by letting them turn back into the undercoat.
    if(i%4!==0){
      const stray=width*(.48+.33*random())
      const path=sample(5,t=>turn(t,stray).addScaledVector(up,.003*sin(6*t+phase)))
      tuft(path,out,.00085+.0012*random(),tint.clone().multiplyScalar(1.3+.53*sin(phase)),phase,2)
    }
  }
  for(let i=0;i<34;i++){
    const a=.94+(tau-1.88)*(i+random())/34
    const y=Math.max(.123+.032*random(),hairline(a)+.012)
    const path=sample(5,t=>{
      const b=a+.066*sin(t*5+i)
      return scalp(b,y+.036*(1-t)).addScaledVector(radial(b),.009*sin(PI*t)-.003)
    })
    tuft(path,radial(a),.004+.004*random(),hair.clone().multiplyScalar(.91+.52*random()),i,3)
  }
  return uv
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
  const curlUV=id===0?curls(g,tint,random):null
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
  const geometry=g.geometry()
  tailor.add(head,0xffffff,geometry)
  // The tailor fills in projected UVs and surface bytes before merging.
  const {uv,surface:finish}=geometry.attributes
  if(curlUV && uv && finish){
    uv.array.set(curlUV,uv.array.length-curlUV.length)
    for(let i=0;i<finish.count;i++)finish.setX(i,.76)
  }
}
