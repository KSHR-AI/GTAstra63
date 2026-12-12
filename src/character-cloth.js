import * as T from 'three'

// Curved pleats on the garment patterns. Angles run from the outside of
// each limb toward the back. Rows give the anchor height, angle, vertical
// rise, angular spread, width of the folded edge, and outward displacement.
const pleats={
  chest:[
    [.092,1.7,.064,1.35,.023,.013],[.139,1.03,-.052,.82,.021,.012],
    [.199,2.22,-.083,.96,.021,.014],[.264,1.52,.115,1.08,.027,.013],
    [.311,1.38,-.074,.82,.024,.011],[.363,2.49,.128,.69,.025,.013],
    [.386,.53,-.117,.72,.026,.012],[.197,-1.48,.107,1.4,.021,.011]
  ],
  hood:[
    [.465,1.76,.047,1.16,.017,.011],[.486,1.33,-.059,1.34,.019,.013],
    [.536,1.59,.027,1.26,.017,.009],[.561,2.14,.038,1.48,.021,.013],
    [.593,.83,-.043,1.16,.014,.012]
  ],
  arm:[
    [-.094,.76,.134,1.1,.021,.01],[-.149,1.68,-.124,1,.018,.012],
    [-.207,1.91,.058,1.1,.019,.013],[-.248,.61,-.038,1.6,.018,.009],
    [-.289,1.64,.041,1.35,.019,.012],[-.247,-1.52,-.061,1.3,.017,.012]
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
  const segments=torso?36:hood?28:20
  const positions=[],intensity=[],indices=[]
  const first=rows[0][0],last=rows.at(-1)[0]
  function ring([y,w,d,z=0,x=0,drape=0,light=1]){
    const start=positions.length/3
    const edge=T.MathUtils.smoothstep(Math.min(y-first,last-y),0,.036)
    for(let j=0;j<segments;j++){
      const angle=2*Math.PI*j/segments
      const u=Math.cos(angle),v=Math.sin(angle)
      const a=Math.atan2(v,side*u)
      const gather=Math.sin(3*a+8*y+side*.7)+.37*Math.sin(7*a-16*y+side)
      let amount=drape*.26*gather, tone=light*(1+.08*gather)
      for(const [anchor,center,rise,span,width,depth] of pleats[pattern]){
        const delta=a-center
        const across=1-(delta/span)**2
        if(across<=0)continue
        const line=anchor+rise*Math.sin(delta)+side*.013*Math.sin(3*a-6*y+.7)
        const offset=(y-line)/width
        if(Math.abs(offset)>2)continue
        const ridge=Math.max(0,1-offset*offset)**2
        const hollow=Math.max(0,1-(offset+.84)**2)**2
        const weight=across*edge
        amount+=depth*weight*(ridge-.61*hollow)*(torso?.95:.71)
        tone*=1+weight*(.56*ridge-.65*hollow)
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
          amount+=.011*pull
        }
      }else if(hood){
        tone*=1+.18*Math.sin(13*a-11*y)+.08*Math.cos(17*a+14*y)
      }else{
        tone*=1-.5*Math.max(0,-side*u)**2
        // Vertical compression at a bent elbow or knee forms a long
        // valley beside the panel seam. Shift it on the loaded side.
        const fold=(a-1.11-.35*Math.sin(y*12+side))/.32
        const valley=Math.max(0,1-fold*fold)*edge
        tone*=1-.54*valley
        amount-=.008*valley
        if(pattern==='thigh'){
          tone*=1-.38*Math.max(0,1-((y+.228)/.128)**2)*Math.max(0,side*u)
        }
      }
      const sag=hood?.031*Math.max(0,v)**3*edge:0
      positions.push(x+(.5*w+amount)*u,y+drape*.61*gather-sag,z+(.5*d+amount)*v)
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
    const count=Math.max(1,Math.ceil((b[0]-a[0])/(hood?.009:.014)))
    for(let j=1;j<count;j++){
      ring(Array.from({length:7},(_,k)=>{
        const fallback=k===6?1:0
        return T.MathUtils.lerp(a[k]??fallback,b[k]??fallback,j/count)
      }))
    }
    ring(b)
  }
  const top=positions.length/3-segments
  for(let i=1;i<segments-1;i++) indices.push(0,i,i+1,top,top+i+1,top+i)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('intensity',new T.Float32BufferAttribute(intensity,1))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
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
      const a=-.75+2.07*u
      const gusset=Math.min(1,Math.min(u,1-u)*12)
      const ripple=.005*Math.sin(14*a+18*y)
      const x=.077+(w-.077)*gusset+ripple
      const z=.092+(d-.092)*gusset
      const sag=.013*Math.sin(u*Math.PI)+.006*Math.sin(2*a+s)
      points.push(s*x*Math.cos(a),y-sag,z*Math.sin(a))
      light.push(tone*(.65+.35*gusset+21*ripple))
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
  finish('hardware')
  oval(node,0xb09a7a,s*.076,-.172,.109,.012,.013,.013)
  finish('twill')
}
