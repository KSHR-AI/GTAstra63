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

// The pigment, roughness and follicle density follow the same boundaries,
// including the thinner patch below the lip and the split at the philtrum.
function stubbleMask(x,y){
  const u=abs(x)
  const beard=smoothstep(65+.0059*u*u+2.4*sin(.17*x)-y,0,32)*(1-.92*soft(u/32,(y-54)/17))
  const whiskers=soft(u/32,(y-70+.24*u)/9)*(1-.49*soft(u/6,0))
  return max(beard,whiskers,.8*soft(u/13,(y-39)/5))
}

// Surface strips carry pigment and three optional expression offsets. Copy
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
    // Evaluate at the closed pose so the two lid edges receive exactly
    // the same displacement when a blink coincides with a smile.
    const u=abs(x),py=y+eye
    const corner=z>55 ? soft((u-32)/18,(py-56)/19) : 0
    const cheek=z>55 ? soft((u-51)/24,(py-93)/19) : 0
    const raised=z>55 ? soft((u-32)/23,(py-156)/10) : 0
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
  if(surface==='iris')g.userData.iris=[n,m]
  tailor.finish(surface)
  tailor.add(head,0xffffff,g)
  return g
}

export function sculptFace(head,id,skin,hair,tailor){
  const hero=id===0
  const [jaw,space,cheek,nose,bridge,lip,iris]=proportions[id]
  const flesh=new Color(skin),hairColor=new Color(hair)
  const stubble=hero || id===1 || id===3 || id===5
  const lines=new Map()
  // The folds start at the alae and curve out towards the mouth. Reuse
  // their centreline for the soft tissue and the shadow in the crease.
  const crease=y=>20*nose+.54*(86-y)-.0055*square(79-y)
  function slice(y){
    if(lines.has(y))return lines.get(y)
    const row=skull(y)
    row[0]*=lerp(jaw,cheek,smoothstep(y,36,111))
    if(hero){
      // Break the straight line from chin to ear at the mandibular angle.
      row[0]+=.7*soft((y-44)/16,0)-1.3*soft((y-74)/23,0)-6.3*soft((y-18)/15,0)
        -2.5*soft((y-108)/13,0)
      row[1]-=2.6*soft((y-23)/25,0)
    }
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
      - (hero?1.8*soft((u-crease(y))/5,(y-73)/21):2.4*soft((u-21*nose-.44*(86-y))/4,(y-72)/20))
      + 3*soft(u/37,(y-65)/23)
      + 1.2*soft((u-5.7)/3.6,(y-74)/8)
      - 1.9*soft(u/18,(y-34)/7)
      + 2.1*soft(u/23,(y-20)/9)
      + .92*sin(.032*y+x*.019+id)*sin(x*.053)
    )
    if(hero){
      // Round the malar ridge into the lower lid and keep a little
      // fullness over the jaw. The paired brow ridges shade the sockets.
      d+=edge*(
          2.15*soft((u-56)/34,(y-106-.14*(u-56))/23)
        - .7*soft((u-63)/18,(y-75)/22)
        - 3.2*soft((u-33)/23,(y-134)/11)
        + 1.15*soft((u-52)/18,(y-124)/7)
        - .75*soft((u-34)/14,(y-119+.32*(u-34))/4)
        + 3.3*soft((u-31)/33,(y-146-.07*u)/8)
        + 2.2*soft((u-76)/16,(y-49)/17)
        + 2.3*soft(u/12,(y-103)/18)
        + 2.4*soft((u-17)/8,(y-94)/7)
        - 1.9*soft((u-22)/4,(y-93)/9)
        - 2.7*soft((u-10)/6,(y-89)/3.3)
        + 1.55*soft(u/8,(y-86)/7)
        + 1.6*soft((u-6)/4,(y-73)/9)
        + 2.7*soft(u/32,(y-57)/18)
        - 3.4*soft((u-33)/7,(y-54-.04*x)/7)
        + 1.55*soft((u-crease(y)-7)/8,(y-71)/17)
        - 1.9*soft(u/20,(y-37)/6)
        + 3.5*soft(u/23,(y-22)/11)
        - .85*soft(u/4,(y-14)/7)
      )
    }
    return d
  }
  function complexion(x,y){
    const u=abs(x)
    const socket=soft((u-space)/24,(y-133)/14)
    const shadow=soft((u-space)/18,(y-122)/5)
    const nostril=soft((u-10*nose)/5,(y-90)/2.2)
    const fold=soft((u-(hero?crease(y):21*nose+.44*(86-y)))/4,(y-72)/18)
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
    if(hero){
      // Thin skin around the eyes is slightly cool. Warm the centre
      // of each cheek and the sides of the nose, leaving the bridge and
      // brow less saturated, especially in the low afternoon sunlight.
      const hollow=soft((u-37)/30,(y-129)/18)
      const flush=soft((u-54)/24,(y-97)/17)+.78*soft((u-14)/10,(y-96)/8)
      const high=soft((u-51)/26,(y-111)/14)+.65*soft(u/12,(y-122)/22)
      const freckle=soft((u-39)/32,(y-110)/16)*max(0,noise-.4)
      const trough=soft((u-34)/18,(y-119+.32*(u-34))/4.6)
      const temple=soft((u-82)/17,(y-139)/21)
      const tone=.91+.056*high-.19*hollow-.41*freckle-.12*trough-.14*temple
        -.31*soft((u-33)/6,(y-54)/6)-.19*soft((u-9)/10,(y-84)/6)-.14*fold
      c.r*=tone-.023*flush-.082*hollow
      c.g*=tone+.055-.031*flush-.047*hollow
      c.b*=tone+.156-.032*flush+.072*hollow
    }
    if(stubble){
      const beard=hero?stubbleMask(x,y):
        smoothstep(78+square(u/13)+3*sin(x*.16)-y,3,29)*(1-.92*soft(u/30,(y-56)/22))
      const whiskers=hero?0:soft(u/29,(y-70+u*.23)/6)*(1-.45*soft(u/6,0))
      const side=smoothstep(u,85,99)*smoothstep(y,89,152)
      const amount=max(side,beard,.75*whiskers)
      c.lerp(hairColor,(hero?.58+.094*noise:.47+.10*noise)*amount)
      if(hero){
        c.r*=1-.19*amount
        c.b*=1+.22*amount
      }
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
  const faceMesh=patch(head,tailor,'skin',front+rear,rows.length-1,(_,v,i,j)=>{
    const y=rows[j],[w,f,b]=slice(y)
    const face=i<=front
    const a=face?PI*(i/front-.5):PI*((i-front)/rear+.5)
    const x=w*sin(a)
    const z=face?depth(x,y):(f-b)*.5+(f+b)*.5*cos(a)
    const tone=face?complexion(x,y):flesh.clone().multiplyScalar(.76)
    // Continue the beard around the turn of the jaw, avoiding a hard
    // join with the unshaven skin in front of each ear.
    if(hero && !face)tone.lerp(complexion(x,y),smoothstep(cos(a),-.63,0))
    return [x,y,z,tone]
  })
  if(hero)faceMesh.userData.complexion=true

  // Bow-shaped lips meet on a shaded line. Their edges lie flush against
  // the face, with the strongest reflected light on the lower lip.
  const lipBase=new Color(hero?0x703539:0x9e4f43).lerp(flesh,hero?.24:.23)
  const half=hero?33:id===2?31:32
  const lipLine=x=>hero?55.4-1.35*x*x-.52*cos(11*x)*exp(-6*x*x)+.82*x:
    54.4+1.7*abs(x)**1.7+1.1*cos(8*x)*exp(-7*x*x)+.8*x
  const lips=patch(head,tailor,'lip',hero?52:22,12,(t,v)=>{
    const u=t*2-1,x=u*half,h=lip*(1-u*u)**(hero?.79:1)
    const q=v*2-1
    const y=lipLine(u)+q*h*(q>0?7.8+2.3*soft((abs(u)-.27)/.21,0):9.5)
    if(hero){
      const roll=sin(PI*abs(q))
      const ridge=sin(53*u+1.24*q+sin(17*u))*.5+sin(87*u-1.2*q)*.36
      const z=depth(x,y)-.19+h*(2.82*(1-q*q)+roll*(q>0?1.45:1.78)+.11*ridge*roll)
      const c=lipBase.clone().multiplyScalar((q>0?.65:1.1)*(1-.84*exp(-44*q*q))*(1+.091*ridge))
      const fade=max(smoothstep(abs(q)+.26*u*u,.43,.97),smoothstep(abs(u),.69,1))
      return [x,y,z,c.lerp(complexion(x,y),fade)]
    }
    const z=depth(x,y)+.24+h*(5.2-4.9*abs(q)**1.8+1.2*sin(abs(q)*PI))
    const c=lipBase.clone().multiplyScalar((q>0?.69:1.01)*(1-.78*exp(-100*q*q)))
    return [x,y,z,c.lerp(flesh,smoothstep(abs(q),.72,1)*.8)]
  })
  if(hero)lips.userData.vermillion=true
  for(const side of [-1,1]){
    // Dark recessed nostril with an attached rim.
    patch(head,tailor,'skin',12,3,(u,v)=>{
      const a=2*PI*u
      const x=(10*nose+4.4*cos(a)*v)*side
      const y=89.8+1.86*sin(a)*v+side*(x-side*10*nose)*.31
      return [x,y,depth(x,y)+.65,flesh.clone().multiplyScalar(.075+.25*v*v)]
    },side>0)
    ears(head,side,flesh,tailor,hero)
    eye(head,id,side,space,iris,depth,flesh,hairColor,tailor,complexion)
  }
  if(id===6){
    tailor.finish('hardware')
    for(const s of [-1,1]){
      tailor.oval(head,0x26212a,s*.044,.131,-.116,.093,.063,.029)
      tailor.piping(head,0x302e2c,.005,[[0,.143,-.13],[s*.089,.143,-.111],[s*.111,.128,.012]])
    }
  }
}

function eye(head,id,side,space,iris,depth,flesh,hair,tailor,complexion){
  const x0=space*side,y0=132+side*.43+cos(id*9)*.8
  const hero=id===0,w=hero?18:17.6,wide=hero?30:16
  const pale=new Color(hero?0xb1aaa5:0xbdb3a8),rim=hair.clone().multiplyScalar(.68)
  const center=x=>y0+(hero?.074:.038)*(x-x0)*side
  // Allow just enough clearance for the iris under the closed crease.
  // More recession exposes skin through the whites at the inner corners.
  const retreat=hero?-.44:-2.5
  // A shallow spherical cornea turned out towards the temple.
  function cornea(x,y){
    const globe=(hero?102.4:104.7)-(hero?.082:.32)*(x-x0)*side-.024*square(x-x0)-.024*square(y-y0)
    const socket=depth(x,y)+.13
    const surface=lerp(globe,socket,smoothstep(abs(x-x0),9,w))
    if(!hero)return surface
    const delta=surface-socket
    return socket+.5*(delta+sqrt(delta*delta+2.25))
  }
  const height=(x,upper)=>{
    const t=(x-x0)/w
    const aperture=max(0,1-t*t)**(hero?.99:1.05)
    if(hero){
      const lateral=t*side
      const edge=upper?4.12-1.42*lateral+.19*side:-4.32-1.47*lateral
      return center(x)+aperture*edge
    }
    return center(x)+aperture*(upper?5.55-.85*t*side:-4.5-.59*t*side)
  }
  patch(head,tailor,'eye',wide,6,(u,v)=>{
    const x=x0+(2*u-1)*w,y=lerp(height(x,false),height(x,true),v)
    const c=pale.clone().multiplyScalar((.38+.35*sin(u*PI))*(1-v**3*.5))
    if(hero){
      const inner=side===1?1-u:u
      c.lerp(flesh,smoothstep(inner,.72,.97)*.76)
      c.multiplyScalar((.77+.23*sin(PI*v))*(1-.41*v**2))
    }
    // Tuck the tips beneath the canthi, including in a profile view.
    const corner=hero?smoothstep(abs(2*u-1),.7,.94):0
    return [x,y,cornea(x,y),c,0,retreat-.93*corner]
  })
  const pigment=new Color(hero?0x4d3023:iris)
  patch(head,tailor,'iris',wide,9,(u,v,i,j)=>{
    const theta=2*PI*u,r=v*6.7
    const x=x0+r*cos(theta)-side*.43,y=y0+.64+r*sin(theta)
    const c=j<4?new Color(0x120f12):pigment.clone()
    if(j>=4)c.multiplyScalar((.84+.19*sin(12*i))*(1-.34*sin(theta))*(j===9?.37:1.36))
    const shift=3.15
    return [x,y,cornea(x,y)+.3,c,0,retreat,shift,cornea(x+shift,y)-cornea(x,y)]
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
      const fade=hero?smoothstep(abs(t),.69,1):0
      const blend=hero?smoothstep(ease+.28*fade,.21,.95):smoothstep(ease,.29,1)
      // Roll out from the wet edge, then tuck into the upper crease or
      // lower orbital fold. Keep the join with the face shallow at each
      // corner. The same profile follows the lid in the closed pose.
      const relief=hero?(1-fade)*(upper?
        [.26,.56,.82,1.12,.46,-.42,.26,.39,0][j]:
        [.26,.32,.69,.79,.48,.04,.27,.16,0][j]):sin(PI*ease)*.42
      const layer=py=>lerp(cornea(x,py)+1.03,depth(x,py)+.13,blend)+relief
      if(hero){
        // Tint the lower waterline and upper lash roots, then blend both
        // into the same cheek and socket pigment as the surrounding face.
        const baseTone=complexion(x,y)
        const shade=upper?[.05,.12,.32,.84,.77,.38,.66,.94,1][j]:[.28,.65,.91,1,.9,.74,.84,.98,1][j]
        const tint=baseTone.clone().multiplyScalar(shade)
        if(j===1 && !upper)tint.lerp(new Color(0xbf7d68),.48)
        tint.lerp(baseTone,fade)
        return [x,y,layer(y),tint,dy,layer(y+dy)-layer(y)]
      }
      const tone=j===0&&upper?rim.clone():flesh.clone().multiplyScalar(
        upper?[0,.25,.49,.76,.81,.51,.74,.84,.89][j]:[.35,.59,.7,.81,.81,.76,.62,.77,.86][j])
      tone.lerp(flesh,.78*smoothstep(abs(t),.74,1))
      return [x,y,layer(y),tone,dy,layer(y+dy)-layer(y)]
    },!upper)
  }
  // Angle individual hairs out from the wider root at the bridge.
  const arch=u=>hero ?
    145.7+5.4*sin(u*PI*.91)-2.1*u+1.28*side*(1-u):
    150.2+6.7*sin(u*PI*.94)-2.5*u+sin(side*1.3+id)
  patch(head,tailor,'brow',wide,5,(u,v)=>{
    const x=side*(15+58*u)
    const y=arch(u)+(v-.5)*((hero?12.8:9.2)-6.6*u)*(.4+.56*sin(PI*u)**.32)+.32*sin(u*53+v*5)
    const c=hair.clone().multiplyScalar(.73+.3*cos(v*12+u*37))
    c.lerp(flesh,.35*(1-sin(PI*v))+.13*u**6+.44*(1-sin(PI*u)**.32))
    if(hero)c.lerp(complexion(x,y),1-smoothstep(min(u,1-u),0,.103))
    return [x,y,depth(x,y)+.56,c]
  },side<0)
  if(id===0)for(let i=0;i<31;i++){
    const a=i/32
    patch(head,tailor,'brow',2,1,(u,v)=>{
      const t=a+u*(.028+.069*a)
      const x=side*(14+57*t)
      const y=arch(t)+(u-.5)*(9-5*a)+sin(37*a)*1.3+v*(.87-.83*u)
      return [x,y,depth(x,y)+.76,hair.clone().multiplyScalar(1.22+.57*sin(i*14)).lerp(complexion(x,y),.13+.62*u**2)]
    },side<0)
  }
}

function ears(head,side,flesh,tailor,hero){
  tailor.finish('ear')
  const tint=flesh.clone().multiply(new Color(1.04,.78,.76))
  if(hero){
    // Radial sections of a cupped ear, ending at the attachment to the
    // skull. The rolled helix narrows into the lobe below the tragus.
    const folds=[[0,-4],[.19,-4],[.35,-1],[.47,2],[.57,3],[.67,1],
      [.73,-1],[.8,2],[.87,5],[.935,4],[1,1],[.99,-4],[.86,-9],[.51,-13],[0,-15]]
    patch(head,tailor,'ear',26,folds.length-1,(u,v,i,j)=>{
      const [r,h]=folds[j],a=u*PI*2
      const d=r*sin(a),across=r*cos(a)
      const lobe=1-smoothstep(d,-.83,-.34)
      const width=23*across*(1-.19*lobe)+4*d
      const tragus=soft((across+.35)/.16,(d+.17)/.21)
      const turn=lerp(h,3-5*r*r,lobe)+4.7*tragus
      const y=110+35*d+1.9*across+2*lobe
      const z=-6-.83*width+.56*turn
      const shade=.69+.036*turn+.24*lobe-.21*soft(across/.29,d/.37)
      return [side*(107+.55*width+.84*turn),y,z,tint.clone().multiplyScalar(shade)]
    },side===1)
    return
  }
  tailor.oval(head,tint,.105*side,.11,.007,.037,.077,.042,-side*.16)
  tailor.oval(head,tint.clone().multiplyScalar(.48),.12*side,.113,.006,.01,.043,.026)
  tailor.piping(head,tint,.0045,[[.112,.078,.008],[.123,.109,.025],[.126,.136,.016],
    [.121,.141,-.002],[.112,.129,-.011],[.11,.12,-.003]].map(([x,y,z])=>[x*side,y,z]))
  tailor.piping(head,tint,.0037,[[.115,.087,.003],[.125,.102,.016],[.126,.118,.012],[.124,.126,.007]].map(([x,y,z])=>[x*side,y,z]))
  tailor.oval(head,tint,.123*side,.107,-.005,.007,.016,.01,-side*.15)
  tailor.piping(head,tint,.0027,[[.125,.116,.012],[.126,.119,.004],[.121,.132,.001]].map(([x,y,z])=>[x*side,y,z]))
}

// Pack portrait coordinates into the existing UV and finish channels.
// A radial iris stays centred under upper-lid occlusion and during a gaze
// shift. Wrap pores around both cheeks at the same physical scale.
function portraitSurface(geometry,parts){
  const {position,uv,surface}=geometry.attributes
  let start=0
  for(const part of parts){
    const end=start+part.attributes.position.count
    if(part.userData.iris){
      const [n,m]=part.userData.iris
      for(let k=start;k<end;k++){
        const t=(k-start)%(n+1),r=(k-start-t)/(n+1)/m
        const a=2*PI*t/n
        uv.setXY(k,r*cos(a),r*sin(a))
      }
    }
    if(part.userData.vermillion){
      for(let k=start;k<end;k++){
        uv.setXY(k,position.getX(k)*4.67,position.getY(k)*1.83)
        surface.setX(k,.496)
      }
    }
    if(part.userData.complexion){
      for(let k=start;k<end;k++){
        const x=position.getX(k),z=position.getZ(k)
        const u=abs(x)*1000,y=position.getY(k)*1000
        const beard=stubbleMask(x*1000,y)*smoothstep(-z,-.026,.033)
        const shine=soft(u/21,(y-104)/23)+.52*soft(u/45,(y-171)/19)+.5*soft((u-52)/25,(y-113)/14)
        surface.setX(k,.595-.119*shine+.087*beard)
        surface.setW(k,.137+.19*beard)
        uv.setXY(k,.398*Math.atan2(x,-z),y*.00368)
      }
    }
    start=end
  }
}

// Eyelids, irises and cheeks move together. Position and normal targets share
// their topology with the hair and skull so the whole head stays one draw.
export function facialMotion(geometry,parts){
  portraitSurface(geometry,parts)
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
  const beat=t/1.83+(id===0?.17*sin(t*1.17):0),fixation=Math.floor(beat)
  const next=smoothstep(beat-fixation,id===0?.95:.915,1)
  const focus=i=>sin(18.73*i+1.2)*.16+sin(i*7.72)*.56
  let gaze=lerp(focus(fixation),focus(fixation+1),next)
  // Partly counter the rig's idle head turn between fixations. During
  // exertion, look mostly straight ahead and shorten the lateral glances.
  if(id===0)gaze=gaze*lerp(.28,.78,relaxed)+.27*relaxed*sin(t*1.36)
  // A restrained, asymmetric expression around the mouth between glances.
  const smile=smoothstep(cos(t*.67+.23*sin(t*1.71)),.22,1)
  weights[2]=smile*relaxed*(id===1 ? .29 : .74)
  // As the cheeks lift, narrow both lids without stacking the offsets
  // onto a fully shut eye.
  weights[0]=id===0?lerp(blink,1,.095*weights[2]):blink
  weights[1]=clamp(gaze,-.85,.85)*(1-blink)
}
