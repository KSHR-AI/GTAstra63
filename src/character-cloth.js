import * as T from 'three'

const {lerp,smoothstep}=T.MathUtils
// Garment patterns in joint-local metres, angles measured from the outside
// of each limb towards the back. Each fold has a height, direction, rise,
// angular span, width and depth. Leave the stretched panels between folds
// smooth, particularly on the sleeve caps, across the seat and at the calf.
const pleats={
  chest:[
    [.082,1.77,.048,1.44,.029,.011],[.121,.86,-.06,.84,.029,.012],
    [.161,2.17,-.103,.85,.035,.014],[.239,1.53,.115,1.14,.039,.016],
    [.293,1.76,-.081,1.15,.03,.012],[.335,2.43,.136,.68,.036,.012],
    [.356,.54,-.125,.79,.035,.011],[.197,-1.48,.107,1.4,.021,.011]
  ],
  hood:[
    [.48,1.44,-.043,1.51,.026,.009],[.536,1.66,.034,1.33,.019,.007],
    [.574,2.14,.043,1.28,.024,.012],[.593,.83,-.043,1.16,.019,.009]
  ],
  arm:[
    [-.149,1.61,-.131,1.1,.041,.009],[-.202,1.21,.078,1.34,.034,.012],
    [-.247,.93,-.056,1.46,.027,.013],[-.285,1.93,.047,1.2,.024,.009],
    [-.247,-1.52,-.061,1.3,.024,.012]
  ],
  fore:[
    [-.054,1.24,.037,1.32,.024,.009],[-.114,1.44,-.068,1.59,.03,.013],
    [-.174,1.12,.041,1.65,.025,.011],[-.117,-1.37,.051,1.48,.024,.011]
  ],
  thigh:[
    [-.101,1.54,.041,1.48,.024,.009],[-.19,1.93,-.137,1.09,.037,.007],
    [-.278,1.69,.089,1.36,.031,.011],[-.327,1.23,-.055,1.46,.024,.011],
    [-.372,1.69,.037,1.3,.022,.014],[-.389,-1.18,-.05,1,.021,.01]
  ],
  shin:[
    [-.051,1.67,-.059,1.5,.025,.012],[-.093,1.14,.042,1.31,.023,.009],
    [-.258,1.8,.134,1.03,.031,.009],[-.311,1.71,-.059,1.49,.026,.011],
    [-.348,1.17,.025,1.32,.021,.01],[-.293,-.68,-.064,1.4,.02,.009]
  ]
}

// A narrow valley adjacent to each ridge receives very little skylight.
// Reduce displacement at the ends of a dart as well as its width.
const lobe=t=>Math.max(0,1-t*t)**2

export function garment(node,rows,pattern=node.name.replace(/-?1$/,'')){
  const side=node.name.endsWith('-1')?-1:1
  const torso=pattern==='chest', hood=pattern==='hood'
  const sleeve=pattern==='arm' || pattern==='fore'
  const pants=pattern==='shin' || pattern==='thigh'
  const upper=pattern==='arm' || pattern==='thigh'
  // The columns on each side of a turned seam carry the needle groove,
  // folded cloth and topstitch. Continue the outseam through the knee.
  const count=torso?36:hood?28:sleeve?20:22
  const seams=torso?[4,14]:hood?[7]:sleeve?[side>0?3:7]:[side>0?3:8]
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
    const edge=smoothstep(Math.min(y-first,last-y),0,.036)
    const loose=hood?1-smoothstep(y,.435,.573):0
    x-=.009*loose
    z-=.014*loose
    // The outer seam follows the turn of the arm or leg. Measure from
    // elbow or knee so the panels match when the limb is extended.
    const joint=y+(upper?(sleeve?.306:.438):0)
    const twist=(sleeve?.18:.125)*Math.sin(10*joint+.48*side)
    const compression=1-smoothstep(Math.abs(joint),.034,.173)
    for(let j=0;j<segments;j++){
      const [cut,panel]=columns[j]
      const angle=cut+(sleeve || pants?side*twist:0)
      const u=Math.cos(angle),v=Math.sin(angle)
      const a=Math.atan2(v,side*u)
      const gather=Math.sin(3*a+8*y+side*.7)+.37*Math.sin(7*a-16*y+side)
      let amount=drape*.115*gather,tone=lerp(1,light,hood?.64:.69),wear=0
      let lift=drape*.34*gather
      // Gather excess length at the ribbed waistband and wrist, keeping
      // the elbow and knee free of circumferential cuff wrinkles.
      const band=torso || pattern==='fore' || pattern==='shin'
      if(band){
        const bunch=(1-smoothstep(y-first,.014,torso?.153:.106))*edge
        const pleat=Math.cos((torso?23:10)*a+y*21+.66*gather)
        amount+=.0047*bunch*pleat
        tone*=1+.17*bunch*pleat
      }
      for(const [anchor,center,rise,span,width,depth] of pleats[pattern]){
        const delta=a-center
        const across=1-(delta/span)**2
        if(across<=0)continue
        const line=anchor+rise*Math.sin(delta)+side*.008*Math.sin(3*a-6*y+.7)
        const offset=(y-line)/(width*(.56+.44*across))
        if(Math.abs(offset)>2)continue
        const ridge=lobe(offset),hollow=lobe((offset+.77)*1.32)
        const weight=across*edge
        amount+=depth*weight*(.74*ridge-.56*hollow)
        tone*=1+weight*(.15*ridge-.47*hollow)
        wear+=weight*ridge
      }
      if(torso){
        tone*=1-.63*u**4*smoothstep(y,.17,.42)
        lift+=.011*u*u*edge
        if(v>0){
          const px=.5*w*u
          // Dip the yoke towards the small of the back. The hood bears
          // down on the middle and the sling bears on the right shoulder.
          lift-=.024*v**4*smoothstep(y,.19,.377)*edge
          const hoodShadow=smoothstep(y,.388,.457)*v**4
          tone*=1-.71*hoodShadow
          const strap=px-(y-.242)*.59
          const pinch=Math.exp(-((strap/.046)**2))*smoothstep(y,.217,.315)
          amount-=.014*pinch
          tone*=1-.66*pinch
          // Bias-cut folds fan down from each armhole. A single long
          // crease terminates against the webbing at the belt.
          const tension=smoothstep(y,.158,.336)*edge
          const seam=(Math.abs(px)-.143-(y-.408)*.34)/.034
          const fold=lobe(seam)*tension,ridge=lobe(seam+.94)*tension
          amount+=.007*ridge-.013*fold
          tone*=1+.13*ridge-.47*fold
          const tug=(y-.248+px*.56+.024*Math.sin(9*px))/.031
          const pull=Math.max(0,1-(px/.192)**2)
          amount+=.012*pull*(lobe(tug)-.64*lobe(tug+.84))
          tone*=1+pull*(.19*lobe(tug)-.43*lobe(tug+.84))
          // The bag casts a broader contact shadow below its lower edge.
          const dx=px+.048, dy=y-.166
          const bagX=(.913*dx+.408*dy)/.171
          const bagY=(.913*dy-.408*dx)/.145
          const shadow=Math.exp(-(bagX**6+bagY**6))
          tone*=1-.78*shadow
          amount-=.011*shadow
          const yoke=smoothstep(y,.385,.395)*v
          tone*=1-.19*yoke
          wear+=.23*yoke
        }
      }else if(hood){
        // A broad V below the rolled lip with the lowest point slightly
        // to the left of the strap. Keep the stitching on this fold.
        const fall=Math.max(0,Math.sin(a-.109))**4
        lift+=.023*loose+edge*(.009*u-.036*fall)
        amount+=.0032*edge*(Math.sin(5*a-12*y)+Math.cos(7*a+19*y))
        tone*=1-.27*loose
      }else{
        // Longitudinal drape between the seam and the centre panel. The
        // angular offset varies with distance from the bent joint.
        const outer=side*u
        const back=Math.max(0,v)
        tone*=1-.56*Math.max(0,-outer)**2
        const channel=(a-1.33-.24*Math.sin(10*joint+.42*side))/.36
        const slack=(1-.53*compression)*edge
        const valley=lobe(channel)*slack
        const lip=lobe(channel-.97)*slack
        amount+=.0046*lip-.0085*valley
        tone*=1+.126*lip-.39*valley
        // Work the fullness into the inside of the bend. Tilt the roll
        // instead of stacking a series of level rings on top of the joint.
        const bend=Math.max(0,sleeve?-v:v)*compression*edge
        lift+=edge*compression*(.012*outer*side+.005*v)
        amount-=.004*bend
        tone*=1-.29*bend
        if(sleeve){
          const cap=pattern==='arm'?smoothstep(y,-.218,-.084):0
          amount-=edge*(.0024+.0018*cap)
          const fold=lobe((a-2.2-1.82*y)/.42)*cap*edge
          amount-=.009*fold
          tone*=1-.36*fold
          // The topstitched outer panel uses a slightly darker cut. Limit
          // the change at the front edge where it turns under the sleeve.
          const facing=smoothstep(outer,.37,.66)*(1-smoothstep(-v,.15,.86))
          tone*=1-.19*facing
          wear+=.14*cap+.16*compression*back
          if(side<0 && pattern==='arm')amount*=1-smoothstep(-u,.67,.86)*
            (1-smoothstep(Math.abs(y+.129),.04,.072))
        }else{
          // Polished knees and a softer fade where the back of the leg
          // folds against the boot. The cargo pocket shades the outseam.
          wear+=.54*compression+.16*back
          if(pattern==='thigh'){
            tone*=1-.53*lobe((y+.235)/.155)*smoothstep(outer,.02,.69)
            tone*=1-.49*smoothstep(y,-.119,-.025)
          }
        }
      }
      const seam=crossSeam!==undefined && v>.25 ? crossSeam : panel
      if(seam!==undefined){
        const strength=edge*(torso && panel!==undefined && crossSeam===undefined
          ? smoothstep(y,.19,.32) : 1)
        const thread=1+.18*Math.sin(384*y+20*a+side)
        amount+=strength*[-.0006,-.0014,.0015,.001][seam+1]
        tone*=lerp(1,[.86,.49,1.5*thread,1.03][seam+1],strength)
        if(seam===1)wear+=.86*strength
      }
      // Bleached yarn exposed on turned edges and the crowns of folds.
      const fade=wear*(1+.23*Math.sin(37*a+173*y))
      if(pants)tint.push(1+.28*fade,1+.23*fade,.958+.15*fade)
      else tint.push(.9+.045*fade,1.056+.21*fade,1.21+.36*fade)
      positions.push(x+(.5*w+amount)*u,y+lift,z+(.5*d+amount)*v)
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
        return lerp(a[k]??fallback,b[k]??fallback,j/count)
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
  g.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// Double-folded elastic with recessed stitching and a rolled lower edge.
// Ripple each ring together so the folds line up through both seam rows.
export function knitBand(node,color,{loft,finish},wrist=false){
  const y=wrist?-.276:-.033
  const w=wrist?.101:.449, d=wrist?.107:.349
  const length=wrist?.051:.076
  const ripple=wrist?.002:.006
  const rows=[
    [0,.91,.43],[.046,.99,1.21],[.12,1,.79],[.176,1,.55],[.225,1,1.06],
    [.69,.99,.86],[.748,1,.42],[.81,1.018,1.28],[.875,1,.67],[1,.936,.34]
  ].map(([v,r,l])=>[y+v*length,w*r,d*r,0,0,ripple,l])
  finish?.('knit')
  loft(node,color,rows,wrist?20:42)
  finish?.('cotton')
}

// A folded cargo pocket wraps from the outer side of the leg to the
// hamstring. Model the bellows and flap as one continuous strip.
export function cargoPocket(node,s,pants,{add,piping,shade,oval,finish}){
  const sections=[
    [-.309,.074,.094,.42],[-.297,.104,.121,.72],[-.288,.115,.13,1.28],
    [-.261,.114,.135,.96],[-.226,.11,.135,1.02],[-.198,.109,.132,.81],
    [-.183,.106,.124,.28],[-.181,.12,.145,.58],[-.174,.122,.147,1.58],
    [-.144,.115,.136,1.19],[-.133,.109,.132,.85],[-.127,.078,.098,.38]
  ]
  const points=[],faces=[],light=[]
  const n=16
  for(const [y,w,d,tone] of sections){
    const start=points.length/3
    for(let i=0;i<=n;i++){
      const u=i/n
      const a=-.74+2.11*u
      const gusset=Math.min(1,Math.min(u,1-u)*12)
      // Face the bellows towards the back of the leg. Terminate its
      // expansion pleat under a smooth flap, with a contrasting welt.
      const bag=smoothstep(-y,.181,.213)*(1-smoothstep(-y,.287,.309))
      const tuck=lobe((u-.6875)/.088)*bag
      const welt=lobe((u-.75)/.058)*bag
      const ripple=.0025*Math.sin(8*a+14*y)+.004*welt-.013*tuck
      const x=.077+(w-.077)*gusset+ripple
      const z=.086+(d-.086)*gusset+ripple
      const sag=.011*Math.sin(u*Math.PI)+.004*Math.sin(2*a+s)
      points.push(s*x*Math.cos(a),y-sag,z*Math.sin(a))
      light.push(tone*(.42+.58*gusset+15*ripple-.46*tuck+.31*welt))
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
  piping(node,shade(pants,1.84),.0021,flap)
  finish('hardware')
  // Seat the snap in the worn corner of the flap on either leg.
  const snap=3*(9*(n+1)+12)
  oval(node,0x9c876a,points[snap]+.003*s,points[snap+1]-.009,points[snap+2]+.005,.012,.013,.013)
  finish('twill')
}
