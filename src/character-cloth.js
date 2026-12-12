import * as T from 'three'

// Curved pleats on the garment patterns. Angles run from the outside of
// each limb toward the back. Rows give the anchor height, angle, vertical
// rise, angular spread, width of the folded edge, and outward displacement.
const pleats={
  chest:[
    [.092,1.7,.064,1.35,.029,.018],[.139,1.03,-.052,.82,.029,.019],
    [.199,2.22,-.083,.96,.029,.018],[.264,1.52,.115,1.08,.035,.024],
    [.311,1.38,-.074,.82,.032,.019],[.363,2.49,.128,.69,.03,.02],
    [.386,.53,-.117,.72,.029,.018],[.197,-1.48,.107,1.4,.021,.011]
  ],
  hood:[
    [.465,1.76,.047,1.16,.017,.011],[.486,1.33,-.059,1.34,.019,.013],
    [.536,1.59,.027,1.26,.017,.009],[.561,2.14,.038,1.48,.021,.013],
    [.593,.83,-.043,1.16,.014,.012]
  ],
  arm:[
    [-.094,.76,.134,1.1,.031,.014],[-.149,1.68,-.124,1,.028,.018],
    [-.207,1.91,.058,1.1,.027,.02],[-.248,.61,-.038,1.6,.022,.013],
    [-.289,1.64,.041,1.35,.024,.015],[-.247,-1.52,-.061,1.3,.017,.012]
  ],
  fore:[
    [-.044,.46,-.036,1.35,.021,.013],[-.078,1.43,.048,1.19,.021,.011],
    [-.136,1.79,-.048,1.38,.021,.013],[-.181,.88,.03,1.58,.022,.011],
    [-.117,-1.37,.051,1.48,.024,.011]
  ],
  thigh:[
    [-.077,1.53,.057,1.36,.019,.013],[-.147,1.52,-.095,1.14,.023,.009],
    [-.241,1.98,.105,1.28,.022,.011],[-.304,1.11,-.062,1.4,.023,.013],
    [-.363,1.71,.044,1.3,.019,.012],[-.389,-1.18,-.05,1,.021,.012]
  ],
  shin:[
    [-.053,1.79,-.071,1.51,.023,.012],[-.081,.98,.049,1.27,.019,.01],
    [-.225,1.54,.12,1.13,.025,.011],[-.307,1.77,-.058,1.53,.022,.011],
    [-.348,1.19,.026,1.29,.019,.013],[-.293,-.68,-.064,1.4,.019,.009]
  ]
}

// Interpolate the tailor's sections, then shape and shade the cloth only
// once at load time. The darker half of each pleat represents occluded sky.
export function garment(node,rows,pattern=node.name.replace(/-?1$/,'')){
  const side=node.name.endsWith('-1')?-1:1
  const torso=pattern==='chest', hood=pattern==='hood'
  const sleeve=pattern==='arm' || pattern==='fore'
  // Cut the panel seams into the same grid as the folds. Narrow columns
  // mark a shadow line, raised turned edge and second line of stitching.
  const count=torso?36:hood?28:sleeve?20:22
  const seams=torso?[4,14]:hood?[7]:sleeve?[side>0?3:7]:[]
  const columns=[]
  const radius=torso?.21:hood?.16:.079
  for(let j=0;j<count;j++){
    const angle=2*Math.PI*j/count
    if(seams.includes(j)){
      for(const k of [-1,0,1,2])columns.push([angle+k*.0036/radius,k])
    }else columns.push([angle])
  }
  const segments=columns.length
  const positions=[],intensity=[],indices=[],tint=[]
  const first=rows[0][0],last=rows.at(-1)[0]
  function ring([y,w,d,z=0,x=0,drape=0,light=1],crossSeam){
    const start=positions.length/3
    const edge=T.MathUtils.smoothstep(Math.min(y-first,last-y),0,.036)
    const loose=hood?1-T.MathUtils.smoothstep(y,.435,.573):0
    x-=.009*loose
    z-=.014*loose
    for(let j=0;j<segments;j++){
      const [angle,panel]=columns[j]
      const u=Math.cos(angle),v=Math.sin(angle)
      const a=Math.atan2(v,side*u)
      const gather=Math.sin(3*a+8*y+side*.7)+.37*Math.sin(7*a-16*y+side)
      let amount=drape*.17*gather, tone=light*(1+.055*gather),wear=0
      // Cloth drawn into the waist and cuffs gathers lengthwise. The high
      // spots are worn smooth, the narrow channels catch very little light.
      const fall=torso?.23:sleeve?.155:.148
      const bunch=Math.max(0,1-(y-first)/fall)*edge
      const pleat=Math.cos((torso?23:11)*a+y*29+1.8*gather)
      amount+=.005*bunch*pleat
      tone*=1+.23*bunch*pleat
      for(const [anchor,center,rise,span,width,depth] of pleats[pattern]){
        const delta=a-center
        const across=1-(delta/span)**2
        if(across<=0)continue
        const line=anchor+rise*Math.sin(delta)+side*.008*Math.sin(3*a-6*y+.7)
        const offset=(y-line)/width
        if(Math.abs(offset)>2)continue
        const ridge=Math.max(0,1-offset*offset)**3
        const hollow=Math.max(0,1-(offset+.77)**2)**2
        const weight=across*edge
        amount+=depth*weight*(ridge-.65*hollow)*(torso?.81:.69)
        tone*=1+weight*(.46*ridge-.53*hollow)
        wear+=weight*ridge
      }
      // Occlusion along inner seams, under the arms and beneath the hood.
      if(torso){
        tone*=1-.6*Math.abs(u)**4*T.MathUtils.smoothstep(y,.17,.42)
        tone*=1-.58*Math.max(0,v)**3*T.MathUtils.smoothstep(y,.37,.45)
        if(v>0){
          // Tension radiates from the bag attachment and shoulder yoke.
          // Its strap compresses the fabric, leaving a dark channel.
          const px=.5*w*u
          const strap=px-(y-.242)*.59
          const under=T.MathUtils.smoothstep(y,.22,.31)
          const pinch=Math.exp(-((strap/.043)**2))*under
          amount-=.013*pinch
          tone*=1-.58*pinch
          const sideFold=(Math.abs(px)-.16-.029*Math.sin(y*14+u))/.027
          const crease=Math.max(0,1-sideFold*sideFold)*edge
          tone*=1-.48*crease
          amount-=.014*crease
          const tug=(y-.26+px*.65+.035*Math.sin(8*px))/.029
          const pull=Math.exp(-(tug*tug))*Math.max(0,1-(px/.18)**2)
          tone*=1+.73*pull
          amount+=.014*pull
          // Recess the back under the skewed leather bag. Broader, softer
          // shadows sit on the lower side of the bag and under the yoke.
          const dx=px+.048, dy=y-.166
          const bagX=(.913*dx+.408*dy)/.17
          const bagY=(.913*dy-.408*dx)/.14
          const shadow=Math.exp(-(bagX**6+bagY**6))
          tone*=1-.72*shadow
          amount-=.011*shadow
          // Long pulls from the shoulder fade into the horizontal gathers.
          const high=T.MathUtils.smoothstep(y,.24,.425)*edge*T.MathUtils.smoothstep(v,.1,.65)
          const fluting=Math.sin(a*17+9*y+gather)+.42*Math.cos(31*a-23*y)
          amount+=.009*high*fluting
          tone*=1+.27*high*fluting
          // Bias-cut wrinkles sweep from the armhole to the strap.
          const seam=(Math.abs(px)-.14-(y-.41)*.37)/.026
          const pullLine=Math.max(0,1-seam*seam)*T.MathUtils.smoothstep(y,.195,.32)*edge
          amount-=.012*pullLine
          tone*=1-.55*pullLine
        }
      }else if(hood){
        const roll=Math.sin(10*a-14*y)+Math.cos(7*a+19*y)
        amount+=.005*roll*edge
        tone*=1+.16*roll
      }else{
        tone*=1-.5*Math.max(0,-side*u)**2
        // Vertical compression at a bent elbow or knee forms a long
        // valley beside the panel seam. Shift it on the loaded side.
        const fold=(a-1.11-.35*Math.sin(y*12+side))/.32
        const valley=Math.max(0,1-fold*fold)*edge
        tone*=1-.54*valley
        amount-=.008*valley
        // A long raised seam catches the rim light. Below it a diagonal
        // crease forms where the sleeve or trouser leg catches at a joint.
        const seamAngle=(a-.51-.13*Math.sin(y*9+side))/.31
        const rib=Math.max(0,1-seamAngle*seamAngle)*edge
        amount+=.007*rib
        tone*=1+.59*side*Math.sin(a*3)*rib
        const joint=pattern==='thigh'||pattern==='arm'?first:last
        const compression=Math.max(0,1-Math.abs(joint-y)/.22)*edge
        const tuck=Math.cos(73*y+3*a+side+.9*Math.sin(y*11-a))
        amount+=.006*tuck*compression
        tone*=1+.32*tuck*compression
        if(pattern==='arm'){
          // Smooth grain along the sleeve cap. Two longer folds stretch
          // toward the gathered fabric on the back of the elbow.
          const tension=T.MathUtils.smoothstep(y,-.26,-.13)*edge
          const pleat=(a-2.06-.96*y)/.36
          const line=Math.max(0,1-pleat*pleat)*tension
          amount-=.011*line
          tone*=1-.47*line
          // Tension under the woven sleeve label flattens the cloth.
          if(side<0)amount*=1-T.MathUtils.smoothstep(-u,.67,.86)*
            (1-T.MathUtils.smoothstep(Math.abs(y+.129),.04,.072))
        }
        if(pattern==='thigh'){
          tone*=1-.38*Math.max(0,1-((y+.228)/.128)**2)*Math.max(0,side*u)
        }
      }
      if(hood || torso || sleeve){
        const seam=crossSeam!==undefined && v>.25 ? crossSeam : panel
        if(seam!==undefined){
          const strength=edge*(torso && panel!==undefined && crossSeam===undefined
            ? T.MathUtils.smoothstep(y,.19,.32) : 1)
          const thread=1+.44*Math.sin(384*y+20*a+side)
          amount+=strength*[-.001,-.002,.003,.001][seam+1]
          tone*=T.MathUtils.lerp(1,[.86,.32,1.85*thread,.94][seam+1],strength)
          if(seam===1)wear+=1.2*strength
        }
        // Fading is strongest on turned edges and the crowns of folds.
        const fade=.27*wear*(1+.48*Math.sin(37*a+173*y))
        tint.push(.91+.15*fade,1+.78*fade,1.14+1.4*fade)
      }
      let lift=torso?.013*u*u*edge:0
      if(hood){
        // Pool the hood at the shoulders. Its free end droops over the
        // centre seam and the loaded fold skews toward the sling.
        lift=.033*loose+edge*(.011*u-.026*Math.max(0,v)**3)
      }
      positions.push(x+(.5*w+amount)*u,y+drape*.53*gather+lift,z+(.5*d+amount)*v)
      intensity.push(tone)
      if(start){
        const i=start+j,k=start+(j+1)%segments
        indices.push(i-segments,i,k,i-segments,k,k-segments)
      }
    }
  }
  ring(rows[0])
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1], b=rows[i]
    const count=Math.max(1,Math.ceil((b[0]-a[0])/(hood?.008:torso?.011:.013)))
    for(let j=1;j<count;j++){
      ring(Array.from({length:7},(_,k)=>{
        const fallback=k===6?1:0
        return T.MathUtils.lerp(a[k]??fallback,b[k]??fallback,j/count)
      }))
    }
    if((torso && b[0]===.389) || (hood && b[0]===.505)){
      for(const k of [-1,0,1,2])ring([b[0]+(k-.5)*.003,...b.slice(1)],k)
    }else ring(b)
  }
  const top=positions.length/3-segments
  for(let i=1;i<segments-1;i++) indices.push(0,i,i+1,top,top+i+1,top+i)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('intensity',new T.Float32BufferAttribute(intensity,1))
  if(tint.length)g.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// Double-folded elastic with recessed stitching and a rolled lower edge.
// Ripple each ring together so the folds line up through both seam rows.
export function knitBand(node,color,{loft},wrist=false){
  const y=wrist?-.276:-.033
  const w=wrist?.101:.449, d=wrist?.107:.349
  const length=wrist?.051:.076
  const ripple=wrist?.002:.006
  const rows=[
    [0,.91,.48],[.046,.99,1.45],[.12,1,.81],[.176,1,.48],[.225,1,1.27],
    [.69,.99,.87],[.748,1,.42],[.81,1.018,1.52],[.875,1,.78],[1,.936,.45]
  ].map(([v,r,l])=>[y+v*length,w*r,d*r,0,0,ripple,l])
  loft(node,color,rows,wrist?20:42)
}

// A folded cargo pocket wraps from the outer side of the leg to the
// hamstring. Model the bellows and flap as one continuous strip.
export function cargoPocket(node,s,pants,{add,piping,shade,oval,finish}){
  const sections=[
    [-.309,.074,.113,.58],[-.297,.102,.124,.9],[-.286,.113,.128,1.2],
    [-.261,.11,.136,.89],[-.226,.099,.132,.79],[-.197,.109,.135,.99],
    [-.183,.106,.126,.51],[-.181,.12,.145,.76],[-.174,.122,.147,1.44],
    [-.144,.115,.136,1.23],[-.133,.109,.132,.95],[-.127,.078,.098,.69]
  ]
  const points=[],faces=[],light=[]
  const n=16
  for(const [y,w,d,tone] of sections){
    const start=points.length/3
    for(let i=0;i<=n;i++){
      const u=i/n
      const a=-.75+2.10*u
      const gusset=Math.min(1,Math.min(u,1-u)*12)
      const tuck=Math.max(0,1-((u-.68)/.07)**2)
      const ripple=.004*Math.sin(14*a+18*y)-.009*tuck
      const x=.077+(w-.077)*gusset+ripple
      const z=.092+(d-.092)*gusset-.009*tuck
      const sag=.013*Math.sin(u*Math.PI)+.006*Math.sin(2*a+s)
      points.push(s*x*Math.cos(a),y-sag,z*Math.sin(a))
      light.push(tone*(.63+.37*gusset+29*ripple-.23*tuck))
      if(i && start){
        const p=start+i,q=p-n-1
        if(s>0)faces.push(q-1,p-1,p,q-1,p,q)
        else faces.push(q-1,p,p-1,q-1,q,p)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('intensity',new T.Float32BufferAttribute(light,1))
  g.setIndex(faces)
  g.computeVertexNormals()
  add(node,pants,g)
  const seam=sections.slice(1,-1).map((_,i)=>{
    const k=3*((i+1)*(n+1)+n-2)
    return [points[k],points[k+1],points[k+2]+.001]
  })
  piping(node,shade(pants,.42),.0024,seam)
  const flap=[]
  for(let i=1;i<n;i+=2){
    const k=3*(8*(n+1)+i)
    flap.push([points[k]+.001*s,points[k+1]+.005,points[k+2]+.001])
  }
  piping(node,shade(pants,1.48),.0021,flap)
  finish('hardware')
  oval(node,0xb09a7a,s*.076,-.172,.109,.012,.013,.013)
  finish('twill')
}
