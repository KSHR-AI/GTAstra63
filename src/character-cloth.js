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
  const segments=torso?28:20
  const positions=[],intensity=[],indices=[]
  const first=rows[0][0],last=rows.at(-1)[0]
  function ring([y,w,d,z=0,x=0,drape=0,light=1]){
    const start=positions.length/3
    const edge=T.MathUtils.smoothstep(Math.min(y-first,last-y),0,.036)
    for(let j=0;j<segments;j++){
      const angle=2*Math.PI*j/segments
      const u=Math.cos(angle),v=Math.sin(angle)
      const a=Math.atan2(v,side*u)
      const gather=Math.sin(3*a+8*y)+.37*Math.sin(7*a-16*y)
      let amount=drape*.26*gather, tone=light*(1+.08*gather)
      for(const [anchor,center,rise,span,width,depth] of pleats[pattern]){
        const delta=a-center
        const across=1-(delta/span)**2
        if(across<=0)continue
        const line=anchor+rise*Math.sin(delta)+side*.008*Math.sin(3*a-6*y)
        const offset=(y-line)/width
        if(Math.abs(offset)>2)continue
        const ridge=Math.max(0,1-offset*offset)**2
        const hollow=Math.max(0,1-(offset+.84)**2)**2
        const weight=across*edge
        amount+=depth*weight*(ridge-.68*hollow)
        tone*=1+weight*(.68*ridge-.59*hollow)
      }
      // Occlusion along inner seams, under the arms and beneath the hood.
      if(torso){
        tone*=1-.42*Math.abs(u)**4*T.MathUtils.smoothstep(y,.17,.42)
        tone*=1-.34*Math.max(0,v)**4*T.MathUtils.smoothstep(y,.36,.44)
      }else if(hood){
        tone*=1+.18*Math.sin(13*a-11*y)+.08*Math.cos(17*a+14*y)
      }else tone*=1-.35*Math.max(0,-side*u)**2
      const sag=hood?.026*Math.max(0,v)**3*edge:0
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
