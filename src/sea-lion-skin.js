import {MathUtils} from 'three'

const {lerp}=MathUtils

// A single indexed surface from the hind flippers to the muzzle. Branches
// start on actual edges of the trunk so the bind pose, animated positions,
// coat coordinates and area-weighted normals all agree at the junctions.
export function seaLionSkin(buffers,rig,fur,leather,u,bulk,distant){
  const {positions,colors,joints,weights,indices,uv}=buffers
  const {root,chest,head,fins,feet}=rig
  const n=distant?10:20
  function point(x,y,z,s,t,bone,other=bone,w=0,h=0,tone=1,dark=0){
    const id=positions.length/3
    positions.push(x,y,z)
    uv.push(s,t)
    joints.push(bone.userData.id,other.userData.id,0,0)
    weights.push(1-w,w,0,0)
    const v=tone*(1-.23*h+.046*Math.sin(13*x+10*z)+.031*Math.sin(26*x-23*z+4*h))
    colors.push(v*lerp(fur.r,leather.r,dark),v*lerp(fur.g,leather.g,dark)*(1-.05*h),
      v*lerp(fur.b,leather.b,dark)*(1-.09*h))
    return id
  }
  function bridge(a,b,reverse=false){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length
      const l=reverse?j:i,r=reverse?i:j
      // Two open arcs in the shoulder row become the forelimb roots.
      if(a[l]==null||a[r]==null||b[l]==null||b[r]==null)continue
      // Caps and the webbing share vertices where the rings converge.
      if(a[l]!==b[l])indices.push(a[l],a[r],b[l])
      if(b[l]!==b[r]&&a[r]!==b[r])indices.push(a[r],b[r],b[l])
    }
  }

  // Opposite landmarks on the back and throat let the inner arc shorten
  // as the neck rises, without folding a cylindrical collar into the jaw.
  // Each row is back x,y and belly x,y lying down, then sitting up,
  // followed by half-width and the influence of the next joint.
  const body=[
    [-.87,.225,-.87,.021,-.87,.225,-.87,.021,.138,0],
    [-.69,.312,-.69,.012,-.69,.312,-.69,.012,.185,0],
    [-.51,.39,-.51,.002,-.51,.39,-.51,.002,.232,0],
    [-.29,.486,-.29,-.004,-.29,.486,-.29,-.004,.274*bulk,0],
    [-.13,.54,-.13,-.005,-.13,.54,-.13,-.005,.302*bulk,.16],
    [.015,.562,.015,-.005,-.02,.596,.045,-.005,.313*bulk,.53],
    [.18,.584,.18,.005,.061,.65,.296,.008,.309*bulk,.88],
    [.345,.567,.345,.043,.112,.71,.464,.063,.279*bulk,1],
    [.46,.544,.46,.07,.149,.771,.564,.151,.244*bulk,1],
    [.56,.519,.56,.09,.185,.84,.615,.264,.216*bulk,1]
  ]
  const neck=[
    [.64,.487,.64,.105,.219,.905,.639,.39,.193*bulk,.04],
    [.711,.46,.711,.121,.251,.965,.643,.514,.169*bulk,.15],
    [.765,.443,.765,.136,.279,1.018,.632,.63,.153,.33],
    [.809,.434,.809,.151,.305,1.066,.611,.735,.14,.55],
    [.847,.437,.847,.167,.333,1.109,.589,.822,.135,.78],
    [.881,.445,.881,.182,.366,1.146,.571,.885,.135,.93],
    [.917,.454,.917,.198,.411,1.175,.562,.924,.136,1],
    [.951,.452,.951,.212,.457,1.193,.57,.946,.135,1],
    [.982,.44,.982,.221,.503,1.195,.583,.954,.128,1],
    [1.013,.418,1.013,.229,.554,1.173,.598,.962,.118,1],
    [1.04,.392,1.04,.234,.593,1.135,.613,.967,.106,1],
    [1.067,.373,1.067,.237,.627,1.103,.632,.97,.096,1],
    [1.096,.359,1.096,.24,.656,1.089,.656,.97,.09,1],
    [1.13,.353,1.13,.242,.69,1.083,.69,.972,.081,1],
    [1.154,.344,1.154,.249,.714,1.074,.714,.979,.067,1],
    [1.171,.333,1.171,.264,.731,1.063,.731,.994,.047,1],
    [1.18,.321,1.18,.282,.74,1.051,.74,1.012,.025,1]
  ]
  const rows=[],shoulder=6,top=n/5,bottom=2*top
  let length=0,px,py,previous
  for(const [row,section] of body.concat(neck).entries()){
    if(distant&&[2,9,12,15,18,22,25].includes(row))continue
    const [ax,ay,bx,by,cx,cy,dx,dy,width,w]=section
    const backX=lerp(ax,cx,u),backY=lerp(ay,cy,u)
    const bellyX=lerp(bx,dx,u),bellyY=lerp(by,dy,u)
    const x=(backX+bellyX)/2,y=(backY+bellyY)/2
    if(row)length+=Math.hypot(x-px,y-py)
    px=x
    py=y
    const ring=rows[row]=Array(n)
    const tone=row<3 ? .78+.08*row : row>20 ? 1+.24*Math.sin((row-20)*.5) : 1
    for(let i=0;i<n;i++){
      const side=Math.min(i,n-i)
      if(row===shoulder&&side>top&&side<bottom)continue
      const a=i*2*Math.PI/n,h=Math.cos(a),z=width*Math.sin(a)
      ring[i]=point(x+(backX-x)*h,y+(backY-y)*h,z,length*1.83,side*4/n+x*.06,
        row<body.length?root:chest,row<body.length?chest:head,w,h,tone)
    }
    if(previous)bridge(previous,ring)
    previous=ring
  }
  bridge(previous,Array(n).fill(point(px+.004,py,0,length*1.83+.01,1,head)))

  const pelvis=rows[0]
  const fork=point(-.905,.118,0,-.02,1,root,root,0,0,.78)
  for(const [j,side] of [-1,1].entries()){
    const at=i=>(n+side*i)%n
    const rear=rows[shoulder-1],middle=rows[shoulder],front=rows[shoulder+1]
    let rim=[middle[at(top)]]
    for(let i=top;i<=bottom;i++)rim.push(front[at(i)])
    rim.push(middle[at(bottom)])
    for(let i=bottom;i>=top;i--)rim.push(rear[at(i)])

    // Sweep out from the rib cage and then aft, flattening the paddle.
    // x, height, lateral distance, thickness, width, sweep, fin weight
    const arm=[
      [.175,.225,.374*bulk,.103,.129,.08,.4],
      [.133,.132,.447+.14*(bulk-1),.093,.13,.49,.68],
      [.047,.078,.506,.061,.121,.93,.89],
      [-.075,.046,.547,.041,.113,1.26,1],
      [-.208,.034,.568,.027,.098,1.43,1],
      [-.315,.029,.586,.018,.073,1.51,1],
      [-.372,.027,.593,.011,.039,1.56,1]
    ]
    for(const [i,[x,y,z,h,r,angle,w]] of arm.entries()){
      if(distant&&(i===2||i===5))continue
      const next=rim.map((_,k)=>{
        const a=k*2*Math.PI/rim.length,c=Math.cos(a),d=Math.sin(a)
        const vx=x+r*d*Math.cos(angle)
        // Keep the upper shoulder close to the chest during a roll.
        // The lower edge follows the flipper sooner to clear the deck.
        const weight=w-w*(1-w)*(.67*c-.35*d)
        const s=(vx+.87)*1.83-.045*d*(1-w)
        const t=1.18-.30*c+.4*w+.39*d*w
        return point(vx,y+h*c,side*(z+r*d*Math.sin(angle)+.078*c*(1-w)),
          s,t,chest,fins[j],weight,.45*c,1-.16*w,w)
      })
      // Round the rectangular cutout into the muscle and carry the
      // direction of the fur over its edge.
      if(i===0)rim.forEach((id,k)=>{
        for(const [data,stride] of [[positions,3],[uv,2]]){
          for(let axis=0;axis<stride;axis++){
            const index=id*stride+axis
            data[index]=lerp(data[index],data[next[k]*stride+axis],.23)
          }
        }
      })
      bridge(rim,next,side>0)
      rim=next
    }
    bridge(rim,Array(rim.length).fill(point(-.396,.026,side*.595,.87,1.66,fins[j],fins[j],0,0,.8,1)),side>0)

    // Each half of the last trunk ring shares the same centre edge.
    rim=Array.from({length:n/2+1},(_,i)=>pelvis[at(i)])
    rim.push(fork)
    const leg=[
      [-.954,.099,.086,.078,.061,.17],
      [-1.068,.048,.127,.035,.087,.76],
      [-1.137,.036,.151,.026,.108,1],
      [-1.193,.032,.177,.02,.101,1],
      [-1.224,.031,.19,.013,.093,1]
    ]
    for(const [i,[x,y,z,h,r,w]] of leg.entries()){
      if(distant&&i===2)continue
      const next=rim.map((_,k)=>{
        const a=(k+1)*2*Math.PI/rim.length-Math.PI/2,c=Math.cos(a),d=Math.sin(a)
        return point(x-.032*d*w,y+h*c,side*(z+r*d),(x+.87)*1.83,1-.85*c,root,feet[j],w,c,.78,w)
      })
      bridge(rim,next,side>0)
      rim=next
    }
    if(distant){
      bridge(rim,Array(rim.length).fill(point(-1.27,.031,side*.22,-.75,1,feet[j],feet[j],0,0,.78,1)),side>0)
    }else{
      // Top and underside meet along the scalloped edge of the webbing.
      const tips=[-1.231,-1.256,-1.253,-1.274,-1.271,-1.292,-1.284].map((x,k)=>{
        return point(x,.031,side*(.105+.031*k),(x+.87)*1.83,1,feet[j],feet[j],0,0,.78,1)
      })
      const edge=[1,2,3,4,5,6,5,4,3,2,1,0].map(i=>tips[i])
      const lip=edge.map((id,k)=>{
        if(k===5||k===11)return id
        const c=k<5?1:-1,x=positions[3*id]+.006
        return point(x,.031+.007*c,positions[3*id+2],(x+.87)*1.83,1-.4*c,feet[j],feet[j],0,c,.78,1)
      })
      bridge(rim,lip,side>0)
      bridge(lip,edge,side>0)
    }
  }
}
