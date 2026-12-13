import * as T from 'three'
import {southWidth,southStreets,southCrossings} from './south-ridge.js'
import {
  crossCuts, gradeCuts, height, pavementRise, isDrive, driveHalfWidth, driveRise, apron,
  windingCenter, pathCenter, terraces
} from './street-surface.js'

// Keep adjacent cells indexed together for continuous normals. The optional
// diagonal follows the creases at the edge of a ramp.
export function streetGeometry(parks,south=false) {
  const batches = new Map()
  function grid(kind, xs, zs, point, flip) {
    if(!batches.has(kind)) batches.set(kind,{pos:[],uv:[],indices:[],detailUV:[],tones:[]})
    const {pos,uv,indices,tones} = batches.get(kind)
    const stride = xs.length
    for(let j=0;j<zs.length;j++) for(let i=0;i<stride;i++) {
      const [x,z,h,u=x,v=z,tone] = point(xs[i],zs[j])
      if(tone!==undefined) tones.push(tone,tone,tone)
      const d = pos.length/3
      pos.push(x,height(x,z)+h,z)
      uv.push(u,v)
      if(i && j) {
        const c=d-1, b=d-stride, a=b-1
        const diagonal=flip?.(xs[i-1],zs[j-1],xs[i],zs[j])
        if(diagonal===null) continue // infilled separately at the returns
        if(diagonal) indices.push(a,c,d,a,d,b)
        else indices.push(a,c,b,b,c,d)
      }
    }
  }
  const rows=(a,b)=>south
    ? [a,...Array.from({length:Math.max(0,Math.ceil(b/3)-Math.floor(a/3)-1)},(_,i)=>3*(Math.floor(a/3)+i+1)),b]
    : gradeCuts(a,b)
  function rect(kind,x,z,w,d,h,local=false) {
    const left=x-w/2, front=z-d/2
    const painted=kind==='white'||kind==='yellow'
    grid(kind,crossCuts(left,x+w/2),rows(front,z+d/2),(u,v)=>{
      if(painted){
        // Keep grain in world space. A second UV set follows each stripe,
        // so chipping follows its edges on either street orientation.
        const across=w<d ? (u-left)/w : (v-front)/d
        const along=w<d ? v : u
        batches.get(kind).detailUV.push(across,along+.68*x+.37*z)
      }
      if(kind==='patch'){
        // Asphalt aggregate stays at road scale even on a long trench.
        batches.get(kind).detailUV.push((u-left)/w,(v-front)/d)
        return [u,v,h]
      }
      return [u,v,h,local?(u-left)/w:u,local?(v-front)/d:v]
    })
  }

  function fan(kind,points,point) {
    grid(kind,points,[0],point)
    const {pos,indices}=batches.get(kind)
    const start=pos.length/3-points.length
    for(let i=2;i<points.length;i++) indices.push(start,start+i-1,start+i)
  }

  // Half a return, mirrored at the diagonal crease in sidewalkRise. The
  // outer edge of the channel crosses the old asphalt boundary at the
  // penultimate sample. Only the little wedge inside needs new asphalt.
  const radius=2, width=.42, channel=.004
  const lip=.24, crest=4-lip/2
  const crossing=Math.acos(radius/(radius+width))
  const sweep=Math.PI/8
  const bend=[0,sweep/3,2*sweep/3,sweep]
  const arc=[...bend,crossing,Math.PI/4]
  const panel=[...bend].reverse().concat(-1)
  function corner(a,b,sx,sz,along){
    function point(u,v){
      return [a+sx*(22-(along?v:u)),b+sz*(22-(along?u:v))]
    }
    function radial(inset,angle){
      const r=radius-inset
      return [radius-r*Math.cos(angle),radius-r*Math.sin(angle)]
    }
    function paving([u,v]){
      const [x,z]=point(u,v)
      const h=Math.max(channel,pavementRise(x,z,a,b))
      return [x,z,u===lip && v>=crest ? h+.005 : h]
    }
    // Blend the road into the diagonal rise without a sharp ridge in
    // the pavement. The gutter and the asphalt share this high point.
    const apex=radial(-width,Math.PI/4)
    const crown=(paving(apex)[2]+channel)/2
    grid('gutter',[-width,0],arc,(d,angle)=>{
      const [x,z,h]=paving(radial(d,angle))
      const edge=angle===Math.PI/4 ? crown : channel
      return [x,z,d<0?edge:h,radius*angle,d]
    })
    const [,edge]=radial(-width,crossing)
    fan('asphalt',[[0,0],[0,edge],apex],([u,v])=>[...point(u,v),u===0 ? 0 : crown])

    // Connect the ramp directly to the flared curb. Keep a concrete
    // shoulder under the signal base between the two recessed panels.
    grid('tactile',[0,1],panel,(d,angle)=>{
      const [x,z,h]=paving(angle<0?[d,3]:radial(d,angle))
      const length=(radius-.5)*sweep // arc at the centre of the panel
      const u=angle<0 ? 1 : (sweep-angle)*(radius-.5)/(1+length)
      return [x,z,h,u,d]
    })
    fan('sidewalk',[[2,2],[2,3],[1,3],...bend.map(t=>radial(1,t))],paving)
    fan('sidewalk',[radial(1,sweep),[2,2],radial(0,Math.PI/4),radial(0,crossing),radial(0,sweep)],paving)
    // Split exactly on the slanted break from the toe to the landing.
    fan('sidewalk',[[lip,crest],[lip,3],[1,3],[2,3]],paving)
    const landing=along?[[2,4],[1,4]]:[[2,4]]
    fan('sidewalk',[[2,3],...landing,[lip,4],[lip,crest]],paving)
  }

  // Road strips end at the actual curb lines. Skip the hidden asphalt
  // under each block and stop at the edge of the waterfront apron.
  if(!south)for(let x=-300;x<=300;x+=60) {
    const left=Math.max(-300,x-8),right=Math.min(300,x+8)
    rect('asphalt',(left+right)/2,7,right-left,586,0)
    if(x===300) break
    for(let z=-240;z<=300;z+=60) {
      const back=Math.min(300,z+8)
      rect('asphalt',x+30,(z-8+back)/2,44,back-z+8,0)
    }
  }

  function sidewalk(a,b) {
    const drive = isDrive(a,b)
    const front = Math.max(-286,b-22)
    function seams(cuts,center,lateral) {
      const points = new Set(cuts)
      for(const sign of [-1,1]) for(const r of (lateral?[18,19,20]:[18,19,20,21])) {
        const p = center+sign*r
        if(p>cuts[0] && p<cuts.at(-1)) points.add(p)
      }
      if(drive) for(const sign of [-1,1]) {
        if(!lateral) for(let r=18;r<=22;r+=.25) points.add(center+sign*r)
        if(lateral) for(const r of [apron,apron+.5,apron+1]) points.add(center+sign*r)
      }
      return [...points].sort((x,y)=>x-y)
    }
    const xs = seams(crossCuts(a-22,a+22),a,true)
    const zs = seams(rows(front,b+22),b)
    grid('sidewalk',xs,zs,(x,z)=>[x,z,pavementRise(x,z,a,b)],(l,f,r,t)=>{
      const dx=(r+l)/2-a, dz=(f+t)/2-b
      // Leave an L-shaped opening for the curved ramp and both flares.
      if(Math.min(Math.abs(dx),Math.abs(dz))>18 && Math.max(Math.abs(dx),Math.abs(dz))>20) return null
      return drive && Math.abs(dx)<apron ? dx*dz>0 : dx*dz<=0
    })
    for(const sx of [-1,1]) for(const sz of [-1,1]) {
      if(b===-270 && sz<0) continue
      for(const along of [false,true]) corner(a,b,sx,sz,along)
    }

    for(const side of [-1,1]) for(const along of [false,true]) {
      if(along && side<0 && b===-270) continue
      const center=along?a:b
      const run=(along?xs:zs).filter(t=>Math.abs(t-center)<=20)
      function point(inset,t) {
        return along?[t,b+side*(22-inset)]:[a+side*(22-inset),t]
      }
      // Moulded edge and lip. Drop both to street level at the crossings.
      function finish(middle){
        if(!pavementRise(...point(0,middle),a,b)) return
        const distance=Math.abs(middle-center)
        return distance>14 && distance<18 && !(b===-270 && middle<center) ? 'redCurb' : 'curb'
      }
      // Share the profile down each continuous length of cast curb.
      for(let i=0;i<run.length-1;) {
        const kind=finish((run[i]+run[i+1])/2)
        const start=i++
        while(i<run.length-1 && finish((run[i]+run[i+1])/2)===kind)i++
        if(!kind) continue
        const stations=run.slice(start,i+1)
        if(stations[0]===center-19)stations.splice(1,0,center-22+crest)
        if(stations.at(-1)===center+19)stations.splice(-1,0,center+22-crest)
        grid(kind,[0,1,2,3],stations,(n,t)=>{
          const [x,z]=point([0,0,.034,lip][n],t)
          const y=pavementRise(x,z,a,b)
          const top=Math.max(channel,y+(Math.abs(t-center)>=19?0:.005))
          return [x,z,[-.015,y*.8,top,top][n],t,[0,.12,.165,.37][n]]
        })
      }
      grid('gutter',[-width,0],run,(inset,t)=>[...point(inset,t),channel,t,inset])
      // Keep the short slots transverse on both street axes. Use the
      // same grade stations as the adjacent channel, including Juniper.
      const start=center+side*15-.38
      const cuts=along?crossCuts:rows
      grid('drain',[-.41,-.03],cuts(start,start+.76),(inset,t)=>[
        ...point(inset,t),.009,(inset+.41)/.38,(t-start)/.76
      ])
    }
  }

  function garden(a,b) {
    rect('grass',a,b,36,36,.16)
    if(Math.abs(a)!==30) return
    const drive=isDrive(a,b), w=drive?driveHalfWidth:2, length=drive?22:18
    const center=z=>drive?windingCenter(z):pathCenter(a,z-b)
    const rise=z=>drive?driveRise(z,b)+.005:.196
    const rows=Array.from({length:length*8+1},(_,i)=>b-length+i/4)
    // The width in world X is fixed by collision. Measure the distance
    // travelled in 3D to keep the edging courses even through each bend.
    const run=[0]
    for(let i=1;i<rows.length;i++){
      const p=rows[i-1], q=rows[i], x=center(p), y=center(q)
      const climb=height(y,q)+rise(q)-height(x,p)-rise(p)
      run.push(run[i-1]+Math.hypot(y-x,q-p,climb))
    }
    const distance=z=>run[(z-b+length)*4]
    const edge=w-.21
    const widths=drive ? [-edge,-2.1,-1.5,-1,-.5,0,.5,1,1.5,2.1,edge] : [-edge,-1.2,0,1.2,edge]
    grid('brick',widths,rows,(d,z)=>{
      const x=center(z)+d
      // Keep the herringbone on a fixed plane so the paving doesn't
      // stretch. The swept tire paths and dirt at the margins follow the road.
      const slope=(center(z+.125)-center(z-.125))*4
      const track=.83*Math.hypot(1,slope)
      const wear=drive ? Math.max(0,1-Math.abs(Math.abs(d)-track)/.55) : 0
      const margin=T.MathUtils.smoothstep(Math.abs(d),edge-.6,edge)
      const tone=236-52*wear-56*margin+11*Math.sin(1.3*z+.81*x)
      return [x,z,rise(z),drive?(x+z)*Math.SQRT1_2:x,drive?(z-x)*Math.SQRT1_2:z,tone]
    })
    // Close the exposed toe of each pedestrian path at the sidewalk.
    // Car entrances already taper to the cross street.
    if(!drive) for(const z of [b-length,b+length]){
      grid('stone',[-w-.18,-w,0,w,w+.18],[.143,.196],(d,y)=>[
        center(z)+d,z,y,d,y,y<.15?128:216
      ])
    }
    for(const side of [-1,1]){
      // One row of stretcher ends, a shallow drainage channel and the
      // chamfered stone lip. The vertical skirt closes the step to the lawn.
      const fall=drive ? -.0025 : 0
      grid('border',[0,.21],rows,(d,z)=>[
        center(z)+side*(edge+d),z,rise(z)+d/.21*fall,distance(z),d,242-238*d
      ])
      const profile=drive
        ? [[0,fall,162],[.045,-.003,123],[.067,.005,211],[.158,.005,250],[.18,.001,209],[.18,-.036,98]]
        : [[0,0,190],[.02,.003,245],[.154,.003,251],[.18,-.004,201],[.18,-.048,104]]
      grid('stone',profile,rows,([d,dy,tone],z)=>[
        center(z)+side*(w+d),z,rise(z)+dy,distance(z),.18+d-dy,tone
      ])
      // At the low end of each turn, short iron grates follow the curve.
      const bends=drive?[-15,-5,5,15]:[-13.5,-4.5,4.5,13.5]
      for(const local of bends){
        const z=b+local
        if(Math.sign(center(z)-a)!==side) continue
        grid('drain',[-.22,.038],[z-.5,z-.25,z],(d,t)=>[
          center(t)+side*(w+d),t,rise(t)+.004,(d+.22)/.258,(t-z+.5)*2
        ])
      }
    }
  }
  // The terrace footprint and crest come from the collision wall. Keep
  // the stone courses level with the base and give the coping a drip edge.
  if(!south)for(const {left,right,front,back} of terraces) {
    const cols=Array.from({length:21},(_,i)=>T.MathUtils.lerp(left,right,i/20))
    const crest=x=>.4+.17*Math.sin((x-left)/(right-left)*Math.PI)
    for(const z of [front+.012,back-.012]){
      grid('masonry',cols,[0,1,2,3],(x,n)=>{
        const y=[.14,.19,crest(x)-.078,crest(x)-.055][n]
        return [x,z,y,x+.37*front,y-.14,[97,213,250,145][n]]
      })
    }
    const profile=[[0,-.055,138],[0,-.016,215],[.016,0,245],[.304,0,245],[.32,-.016,215],[.32,-.055,138]]
    grid('stone',cols,profile,(x,[d,dy,tone])=>[
      x,front+d,crest(x)+dy,x+.31*front,.11+d+dy,tone
    ])
    for(const x of [left,right]){
      grid('masonry',[front+.012,back-.012],[.14,crest(x)-.055],(z,y)=>[x,z,y,z,y-.14,201])
      grid('stone',[0,.016,.304,.32],[0,1],(d,top)=>{
        const y=top?crest(x)-(d===0||d===.32 ? .016 : 0):crest(x)-.055
        return [x,front+d,y,d+.13,y,top?240:174]
      })
    }
  }

  function markings(i,j) {
    for(const sign of [-1,1]){
      if(i<270){
        rect('yellow',i+30+sign*.086,j===-270?j+1:j,.12,j===-270?33:35,.007)
        rect('white',i+30+sign*5.8,j===-270?j+1:j,.1,j===-270?33:35,.007)
        if(j>-270 || sign>0) rect('white',i+30+sign*3,j+sign*17.6,5.5,.32,.007)
      }
      if(j<270){
        // Leave a break in the lane divider across the garden drives.
        if(i===-30 && j>=-150 && j<=-30) {
          for(const side of [-1,1]) for(const [kind,offset] of [['yellow',.086],['white',5.8]]) {
            rect(kind,i+side*11.25,j+30+sign*offset,12.5,.12,.007)
          }
        } else {
          rect('yellow',i,j+30+sign*.086,35,.12,.007)
          rect('white',i,j+30+sign*5.8,35,.1,.007)
        }
        rect('white',i-sign*17.6,j+30+sign*3,.32,5.5,.007)
      }
      if(i<270&&j<270)for(let k=-6;k<=6;k++){
        rect('white',i+30+k,j+30+sign*10,.48,2.6,.007)
        rect('white',i+30+sign*10,j+30+k,2.6,.48,.007)
      }
    }
  }
  if(south){
    for(const x of southStreets){
      rect('asphalt',x,394,16,188,0)
      for(const [z] of southCrossings.slice(0,-1)){
        for(const side of [-1,1]){
          rect('yellow',x+side*.085,z+30,.12,36,.007)
          for(let k=-2;k<=2;k++)rect('white',x+side*3+k*.93,z+11,.43,2.5,.007)
        }
      }
    }
    for(const [z] of southCrossings){
      const front=Math.max(300,z-8)
      for(const x of [-130,-90,-30,30,90,130]){
        const width=Math.abs(x)===130?southWidth-128:44
        rect('asphalt',x,(front+z+8)/2,width,z+8-front,0)
        if(width===44)rect('yellow',x,z+.24,32,.14,.007)
      }
    }
    for(const x of [-90,-30,30,90])for(const z of [330,390,450])sidewalk(x,z)
    grid('sidewalk',crossCuts(-southWidth,southWidth),[488,490,492],(x,z)=>[x,z,Math.min(.15,(z-488)*.075)])
    for(const x of [-130,130])for(const z of [330,390,450]){
      const xCuts=crossCuts(x-2,x+2),zCuts=[z-22,z-20,...rows(z-20,z+20).slice(1,-1),z+20,z+22]
      grid('sidewalk',xCuts,zCuts,(u,v)=>[u,v,.15*Math.min(1,(22-Math.abs(v-z))/2)])
    }
  }else{
    for(let i=-270;i<=270;i+=60) for(let j=-270;j<=270;j+=60) {
      sidewalk(i,j)
      if(parks.has(i+','+j)) garden(i,j)
      markings(i,j)
      const sequence=(i+270)/60*13+(j+270)/60*7
      // Stagger trench cuts and service lids independently of the repeating
      // road texture, keeping them clear of the Hyde cable slots.
      if(i<270) {
        const side=sequence%2?1:-1
        rect('cover',i+30+side*(i===-30?1.4:3),j+sequence%19-9,1,1,.011,true)
        if(sequence%3!==1) rect('patch',i+30-side*4.78,j+sequence%13-6,1.22,3+sequence%9,.004,true)
      }
      if(j<270 && sequence%4===0) rect('patch',i+sequence%13-6,j+33,1.1,4.5,.004,true)
    }
    // Service cut through the older surface at the crest.
    // A smaller utility lid fits between the two steel channels.
    const lid=Array.from({length:49},(_,i)=>i*Math.PI/24)
    grid('cover',lid,[[.005,.01],[.204,.01],[.22,.008],[.237,.014],[.25,.014],[.282,.007],[.297,.006]],
      (angle,[r,h])=>{
        const x=r*Math.cos(angle), z=r*Math.sin(angle)
        return [-2.62+x,73.55+z,h,.5+x/.59,.5+z/.59]
      })
    rect('patch',-4.86,71.4,1.18,5.7,.004,true)
    // A narrower recessed cable channel lies between two polished rail heads.
    // The crossing film breaks back from the lip of each groove.
    const trackRows=gradeCuts(-282,280)
    for(const side of [-1,1]) for(const x of [2.25,3,3.75]) {
      if(x===3) {
        grid('rail',[-1,-.39,-.32,.32,.39,1],trackRows,(u,z)=>
          [side*x+u*.062,z,Math.abs(u)<.39 ? .005 : Math.abs(u)===1 ? .009 : .012,u*.5+.5,z/12])
      } else {
        const inside=side*Math.sign(3-x)
        // A rounded rail crown breaks up the reflection. The running line
        // and the cable channel retain the original track gauge.
        const crown=[[-.08,.009,.0],[-.039,.013,.14],[0,.014,.26],[.017,.012,.31],
          [.024,.005,.37],[.056,.005,.64],[.08,.011,.98]]
        grid('rail',crown,trackRows,([d,h,u],z)=>[side*x+inside*d,z,h,u,z/12])
      }
    }
  }
  const result = new Map()
  for(const [kind,{pos,uv,indices,detailUV,tones}] of batches) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    if(tones.length) geometry.setAttribute('color',new T.Uint8BufferAttribute(tones,3,true))
    if(detailUV.length) geometry.setAttribute('uv1',new T.Float32BufferAttribute(detailUV,2))
    if(kind==='white'||kind==='yellow') {
      // Paint wears fastest where the two tire paths cross a stop bar or
      // zebra stripe. Bake the fade at vertices once, before traffic starts.
      const tone=new Uint8Array(pos.length)
      for(let i=0;i<pos.length;i+=3) {
        const x=pos[i],z=pos[i+2]
        const lane=Math.min(Math.abs(x-60*Math.round(x/60)),Math.abs(z-60*Math.round(z/60)))
        const distance=Math.min(Math.abs(lane-2.1),Math.abs(lane-3.75))
        const fade=1-.32*(1-T.MathUtils.smoothstep(distance,0,.85))
        tone.fill(Math.round(255*fade),i,i+3)
      }
      geometry.setAttribute('color',new T.BufferAttribute(tone,3,true))
    }
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    result.set(kind,geometry)
  }
  return result
}
