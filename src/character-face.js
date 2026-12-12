import {BufferGeometry, Color, Float32BufferAttribute, MathUtils} from 'three'

const {lerp,smoothstep,clamp}=MathUtils
const {sin,cos,abs,PI,sqrt,exp,max,min}=Math
const square=x=>x*x
const soft=(x,y)=>exp(-x*x-y*y)
// Head-local millimetres before the rig's nonuniform scale. Each identity
// has a different mandible, interocular spacing, cheeks, nose and lip line.
const proportions=[
  [1.04,39.5,1,1.08,1.03,1,0x483124],
  [1.08,40,1.02,1.16,1.12,.86,0x443327],
  [.88,40.5,.99,.91,.88,.98,0x485032],
  [1.03,38,.95,1.12,1.08,.85,0x573726],
  [.9,41,1,1.18,.82,1.13,0x43281e],
  [.99,37.5,.97,.93,1.16,.87,0x526471],
  [.92,40,1.02,.96,.93,1.02,0x3b281f]
]
// Height, half breadth, face and occiput. The forehead continues behind
// the hairline. The cheeks are fuller across the face than at the temple.
const sections=[
  [-1,19,96, -50],[4,37,110,-22],[14,56,117,4],[28,71,116,19],
  [46,80,114,28],[65,86,114,51],[87,94,112,76],[108,103,111,94],
  [132,101,108,108],[150,100,114,112],[173,102,113,111],
  [196,102,108,112],[221,96,98,104],[247,79,80,88],[265,51,48,61],[272,11,9,23]
]
function skull(y){
  let j=1
  while(j<sections.length-1 && y>sections[j][0])j++
  const a=sections[j-1],b=sections[j],p=sections[max(0,j-2)],n=sections[min(sections.length-1,j+1)]
  const h=b[0]-a[0],t=(y-a[0])/h
  return [1,2,3].map(i=>{
    const m0=h*(b[i]-p[i])/(b[0]-p[0]),m1=h*(n[i]-a[i])/(n[0]-a[0])
    return lerp(a[i],b[i],t*t*(3-2*t))+t*(1-t)*((1-t)*m0-t*m1)
  })
}

// Surface strips carry pigment and two optional expression offsets. Copy
// only the animated parts into the merged head's morphs when binding.
function patch(head,tailor,surface,n,m,point,flip=false){
  const p=[],c=[],index=[],blink=[],look=[],lift=[]
  let moves=false
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const [x,y,z,tone,eye=0,depth=0,drift=0,shift=0]=point(i/n,j/m,i,j)
    const k=p.length/3
    p.push(x*.001,y*.001,-z*.001)
    c.push(tone.r,tone.g,tone.b)
    blink.push(0,eye*.001,-depth*.001)
    look.push(drift*.001,0,-shift*.001)
    // The mouth corners pull out and up along the cheek. Apply the same
    // field to the lips, cheek and adjacent skin so their seams stay shut.
    const u=abs(x)
    const corner=z>55 ? soft((u-32)/18,(y-56)/19) : 0
    const cheek=z>55 ? soft((u-51)/24,(y-93)/19) : 0
    const raised=z>55 ? soft((u-32)/23,(y-156)/10) : 0
    const side=x<0 ? .76 : 1
    lift.push(.001*side*Math.sign(x)*(2.75*corner+cheek),
      .001*side*(6.15*corner+2.82*cheek+1.98*raised),.001*(1.36*corner-1.37*cheek))
    if(eye||depth||drift||shift||corner||raised||cheek)moves=true
    if(j && i){
      const a=k-n-2,b=a+1,d=k-1
      if(flip)index.push(a,b,k,a,k,d)
      else index.push(a,d,k,a,k,b)
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(p,3))
  g.setAttribute('color',new Float32BufferAttribute(c,3))
  g.setIndex(index)
  g.computeVertexNormals()
  if(moves)g.userData.motion=[blink,look,lift]
  tailor.finish(surface)
  tailor.add(head,0xffffff,g)
}

export function sculptFace(head,id,skin,hair,tailor){
  const hero=id===0
  const [jaw,space,cheek,nose,bridge,lip,iris]=proportions[id]
  const flesh=new Color(skin),hairColor=new Color(hair)
  const stubble=hero || id===1 || id===3 || id===5
  const lines=new Map()
  function slice(y){
    if(lines.has(y))return lines.get(y)
    const row=skull(y)
    row[0]*=lerp(jaw,cheek,smoothstep(y,36,111))
    lines.set(y,row)
    return row
  }
  function depth(x,y){
    const [w,f,b]=slice(y)
    const u=abs(x),mid=(f-b)*.5
    const t=sqrt(max(0,1-square(u/w)))
    // Subtle differences between sides, glabella, zygomatic arch, the
    // hollow behind the cheek and a continuous nasal bridge and alae.
    const edge=smoothstep(t,.06,.62)
    let d=mid+(f-mid)*t
    d+=edge*(
        6*soft((u-57)/27,(y-106)/21)
      - 5.6*soft((u-76)/17,(y-67)/25)
      - 1.3*soft((u-space)/20,(y-132)/11)
      + 2.8*soft((u-39)/31,(y-151)/8)
      + 1.3*soft((u-29)/9,(y-117)/5)
      + 3.8*soft(u/15,(y-145)/13)
      + 16*bridge*soft(u/(10*nose),(y-119)/26)
      + 19.8*bridge*soft(u/(13.5*nose),(y-99)/11.6)
      + 14*soft((u-14*nose)/7,(y-94)/6.6)
      + 6*soft(u/5,(y-89)/7)
      - 2.4*soft((u-21*nose-.44*(86-y))/4,(y-72)/20)
      + 3*soft(u/37,(y-65)/23)
      + 1.2*soft((u-5.7)/3.6,(y-74)/8)
      - 1.9*soft(u/18,(y-34)/7)
      + 2.1*soft(u/23,(y-20)/9)
      + .92*sin(.032*y+x*.019+id)*sin(x*.053)
    )
    return d
  }
  function complexion(x,y){
    const u=abs(x)
    const socket=soft((u-space)/24,(y-133)/14)
    const shadow=soft((u-space)/18,(y-122)/5)
    const nostril=soft((u-10*nose)/5,(y-90)/2.2)
    const fold=soft((u-21*nose-.44*(86-y))/4,(y-72)/18)
    const red=.106*soft((u-58)/27,(y-95)/19)+.085*soft(u/17,(y-98)/12)
    const under=soft(u/23,(y-36)/6)
    const c=flesh.clone().multiplyScalar(1-.39*socket-.23*shadow-.14*fold-.65*nostril-.24*under
      -.41*soft(u/18,(y-86)/4)-.16*soft((u-45)/29,(y-148)/3))
    // Soft occlusion under the hairline and on the underside of the jaw.
    const brow=smoothstep(y+(u/18)**2,161,207)
    c.multiplyScalar(1-.46*brow-.11*soft((u-87)/15,(y-88)/23)-.15*(1-smoothstep(y,8,32)))
    c.r*=1+red
    c.g*=1-red*.74
    c.b*=1-red*.38
    const noise=sin(x*17.86+y*13.7)*sin(x*.451-y*1.94)
    if(stubble){
      const beard=smoothstep(78+square(u/13)+3*sin(x*.16)-y,3,29)
        *(1-.92*soft(u/30,(y-56)/22))
      const whiskers=soft(u/29,(y-70+u*.23)/6)*(1-.45*soft(u/6,0))
      const side=smoothstep(u,85,99)*smoothstep(y,89,152)
      const amount=max(side,beard,.75*whiskers)
      c.lerp(hairColor,(.47+.10*noise)*amount)
    }
    return c.multiplyScalar(.96+.035*noise-.24*(1-smoothstep(y,4,23)))
  }
  // Concentrate samples in the expressive middle of the face. Rings
  // return across the smooth back of the skull at lower angular density.
  const front=hero?76:48,rear=hero?22:14
  const rows=[]
  for(let h=-1;h<272;){
    rows.push(h)
    const detail=(h>79&&h<115)||(h>114&&h<161)||(h>36&&h<71)
    h+=detail?(hero?1.85:3.2):h<180?(hero?3.8:5.4):8
  }
  rows.push(272)
  patch(head,tailor,'skin',front+rear,rows.length-1,(_,v,i,j)=>{
    const y=rows[j],[w,f,b]=slice(y)
    const face=i<=front
    const a=face?PI*(i/front-.5):PI*((i-front)/rear+.5)
    const x=w*sin(a)
    const z=face?depth(x,y):(f-b)*.5+(f+b)*.5*cos(a)
    return [x,y,z,face?complexion(x,y):flesh.clone().multiplyScalar(.76)]
  })

  // Bow-shaped lips meet on a shaded line. Their edges lie flush against
  // the face, with the strongest reflected light on the lower lip.
  const lipBase=new Color(0x9e4f43).lerp(flesh,.23)
  const half=hero?33:id===2?31:32
  const lipLine=x=>54.4+1.7*abs(x)**1.7+1.1*cos(8*x)*exp(-7*x*x)+.8*x
  patch(head,tailor,'lip',hero?40:22,12,(t,v)=>{
    const u=t*2-1,x=u*half,h=lip*(1-u*u)
    const q=v*2-1
    const y=lipLine(u)+q*h*(q>0?7.8+2.3*soft((abs(u)-.27)/.21,0):9.5)
    const z=depth(x,y)+.24+h*(5.2-4.9*abs(q)**1.8+1.2*sin(abs(q)*PI))
    const c=lipBase.clone().multiplyScalar((q>0?.69:1.01)*(1-.78*exp(-100*q*q)))
    return [x,y,z,c.lerp(flesh,smoothstep(abs(q),.72,1)*.8)]
  })
  for(const side of [-1,1]){
    // Dark recessed nostril with an attached rim.
    patch(head,tailor,'skin',12,3,(u,v)=>{
      const a=2*PI*u
      const x=(10*nose+4.4*cos(a)*v)*side
      const y=89.8+1.86*sin(a)*v+side*(x-side*10*nose)*.31
      return [x,y,depth(x,y)+.65,flesh.clone().multiplyScalar(.075+.25*v*v)]
    },side>0)
    ears(head,side,flesh,tailor)
    eye(head,id,side,space,iris,depth,flesh,hairColor,tailor)
  }
  if(id===6){
    tailor.finish('hardware')
    for(const s of [-1,1]){
      tailor.oval(head,0x26212a,s*.044,.131,-.116,.093,.063,.029)
      tailor.piping(head,0x302e2c,.005,[[0,.143,-.13],[s*.089,.143,-.111],[s*.111,.128,.012]])
    }
  }
}

function eye(head,id,side,space,iris,depth,flesh,hair,tailor){
  const x0=space*side,y0=132+side*.43+cos(id*9)*.8
  const w=17.6,wide=id===0?26:16
  const pale=new Color(0xbdb3a8),rim=hair.clone().multiplyScalar(.68)
  const center=x=>y0+.038*(x-x0)*side
  // A shallow spherical cornea turned out towards the temple.
  const cornea=(x,y)=>lerp(104.7-.32*(x-x0)*side-.024*square(x-x0)-.024*square(y-y0),
    depth(x,y)+.13,smoothstep(abs(x-x0),9,w))
  const height=(x,upper)=>{
    const t=(x-x0)/w
    const aperture=(max(0,1-t*t))**1.05
    return center(x)+aperture*(upper?5.55-.85*t*side:-4.5-.59*t*side)
  }
  patch(head,tailor,'eye',wide,6,(u,v)=>{
    const x=x0+(2*u-1)*w,y=lerp(height(x,false),height(x,true),v)
    return [x,y,cornea(x,y),pale.clone().multiplyScalar((.38+.35*sin(u*PI))*(1-v**3*.5)),0,-2.5]
  })
  const pigment=new Color(iris)
  patch(head,tailor,'iris',wide,9,(u,v,i,j)=>{
    const theta=2*PI*u,r=v*6.7
    const x=x0+r*cos(theta)-side*.43,y=y0+.64+r*sin(theta)
    const c=j<4?new Color(0x161115):pigment.clone()
    if(j>=4)c.multiplyScalar((.84+.19*sin(12*i))*(1-.34*sin(theta))*(j===9?.37:1.36))
    // A pin highlight from the sky on the convex surface.
    const glint=soft((x-x0+2.16)/1.08,(y-y0-3.25)/.92)
    c.r+=.91*glint;c.g+=.98*glint;c.b+=1.16*glint
    const shift=3.15
    return [x,y,cornea(x,y)+.3,c,0,-2.5,shift,cornea(x+shift,y)-cornea(x,y)]
  },true)
  for(const upper of [false,true]){
    const direction=upper?1:-1
    // Both lids close around the globe, the upper lid travelling farther.
    // The narrow wet line beneath the lashes remains visible in a blink.
    patch(head,tailor,'skin',wide,8,(u,v,i,j)=>{
      const t=u*2-1,x=x0+t*(w+v*v*8.3)
      const ease=v**1.72
      const base=height(x0+t*w,upper)
      const y=lerp(base,center(x)+direction*(18-6*t*t),ease)
      const close=center(x)-(1-t*t)*1.46
      const dy=(close-base)*(1-ease)
      const blend=smoothstep(ease,.29,1)
      const layer=(py)=>lerp(cornea(x,py)+1.03,depth(x,py)+.13,blend)+sin(PI*ease)*.42
      const tone=j===0&&upper?rim.clone():flesh.clone().multiplyScalar(
        upper?[0,.25,.49,.76,.81,.51,.74,.84,.89][j]:[.35,.59,.7,.81,.81,.76,.62,.77,.86][j])
      tone.lerp(flesh,.78*smoothstep(abs(t),.74,1))
      return [x,y,layer(y),tone,dy,layer(y+dy)-layer(y)]
    },!upper)
  }
  // Angle individual hairs out from the wider root at the bridge.
  const arch=u=>150.2+6.7*sin(u*PI*.94)-2.5*u+sin(side*1.3+id)
  patch(head,tailor,'brow',wide,5,(u,v)=>{
    const x=side*(15+58*u)
    const y=arch(u)+(v-.5)*(9.2-6.6*u)*(.4+.56*sin(PI*u)**.32)+.32*sin(u*53+v*5)
    const c=hair.clone().multiplyScalar(.73+.3*cos(v*12+u*37))
    c.lerp(flesh,.35*(1-sin(PI*v))+.13*u**6+.44*(1-sin(PI*u)**.32))
    return [x,y,depth(x,y)+.56,c]
  },side<0)
  if(id===0)for(let i=0;i<31;i++){
    const a=i/32
    patch(head,tailor,'brow',2,1,(u,v)=>{
      const t=a+u*(.028+.069*a)
      const x=side*(14+57*t)
      const y=arch(t)+(u-.5)*(9-5*a)+sin(37*a)*1.3+v*(1.21-.77*u)
      return [x,y,depth(x,y)+.76,hair.clone().multiplyScalar(1.22+.57*sin(i*14)).lerp(flesh,.28*u)]
    },side<0)
  }
}

function ears(head,side,flesh,tailor){
  tailor.finish('ear')
  const tint=flesh.clone().multiply(new Color(1.04,.78,.76))
  tailor.oval(head,tint,.105*side,.11,.007,.037,.077,.042,-side*.16)
  tailor.oval(head,tint.clone().multiplyScalar(.48),.12*side,.113,.006,.01,.043,.026)
  tailor.piping(head,tint,.0045,[[.112,.078,.008],[.123,.109,.025],[.126,.136,.016],
    [.121,.141,-.002],[.112,.129,-.011],[.11,.12,-.003]].map(([x,y,z])=>[x*side,y,z]))
  tailor.piping(head,tint,.0037,[[.115,.087,.003],[.125,.102,.016],[.126,.118,.012],[.124,.126,.007]].map(([x,y,z])=>[x*side,y,z]))
  tailor.oval(head,tint,.123*side,.107,-.005,.007,.016,.01,-side*.15)
  tailor.piping(head,tint,.0027,[[.125,.116,.012],[.126,.119,.004],[.121,.132,.001]].map(([x,y,z])=>[x*side,y,z]))
}

// Eyelids, irises and cheeks move together. Position and normal targets share
// their topology with the hair and skull so the whole head stays one draw.
export function facialMotion(geometry,parts){
  const {position,normal}=geometry.attributes
  const scratch=new BufferGeometry().setIndex(geometry.index)
  geometry.morphAttributes.position=[]
  geometry.morphAttributes.normal=[]
  for(const [channel,name] of ['Blink','Gaze','Smile'].entries()){
    const target=position.clone()
    let offset=0
    for(const part of parts){
      const motion=part.userData.motion?.[channel]
      if(motion)for(let i=0;i<motion.length;i++)target.array[i+offset]+=motion[i]
      offset+=part.attributes.position.count*3
    }
    target.name=name
    geometry.morphAttributes.position.push(target)
    scratch.setAttribute('position',target)
    scratch.computeVertexNormals()
    const normals=normal.clone()
    offset=0
    for(const part of parts){
      const size=part.attributes.position.count*3
      if(part.userData.motion)normals.array.set(scratch.attributes.normal.array.subarray(offset,offset+size),offset)
      offset+=size
    }
    geometry.morphAttributes.normal.push(normals)
  }
}

export function expression(mesh,id,time,relaxed=1){
  const weights=mesh.morphTargetInfluences
  if(!weights)return
  const t=time+id*.917
  const phase=(t+.23*sin(t*.75)+1.9)%4.28
  const blink=phase<.21 ? smoothstep(phase,0,.079)*(1-smoothstep(phase,.102,.21)) : 0
  // Hold fixation for a beat between short glances. Pedestrian animation
  // clocks include each walker's independent gait offset.
  const beat=t/1.83,fixation=Math.floor(beat)
  const next=smoothstep(beat-fixation,.915,1)
  const focus=i=>sin(18.73*i+1.2)*.16+sin(i*7.72)*.56
  // A restrained, asymmetric expression around the mouth between glances.
  const smile=smoothstep(cos(t*.67+.23*sin(t*1.71)),.22,1)
  weights[2]=smile*relaxed*(id===1 ? .29 : .74)
  weights[0]=blink
  weights[1]=clamp(lerp(focus(fixation),focus(fixation+1),next),-.85,.85)*(1-blink)
}
