import * as T from 'three'

const dark=0x2b3737,galvanized=0xa5afaa,line=0xd0b183,tar=0x635546

// UV height runs from the top of the wharf to the water. Stains concentrate
// below the iron fasteners. The last strip is submerged at the tide line.
export function tideMap(surface) {
  return surface(512,256,c=>{
    let seed=349
    const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
    const image=c.createImageData(512,256)
    for(let x=0;x<512;x++){
      const seam=x%128
      const streak=rand()**3
      const runoff=Math.max(0,1-Math.abs(seam-17)/9)+Math.max(0,1-Math.abs(seam-111)/9)
      const band=155+7*Math.sin(x*.12)+rand()*10
      for(let y=0;y<256;y++){
        const i=4*(x+y*512)
        const grain=11*Math.sin(y*1.8+Math.sin(x*.023))+6*Math.cos(.24*y+.027*x)
        const channel=y%53<3 || seam<2
        const wet=T.MathUtils.smoothstep(y,band-36,band+4)
        const rust=runoff*Math.max(0,1-y/120)*(.42+.58*streak)
        const salt=Math.max(0,1-Math.abs(band-y-30)/16)*streak
        const shade=rand()*33-14+grain-(channel?48:0)+salt*86-streak*23
        image.data[i]=159+shade-wet*99-rust*18
        image.data[i+1]=114+shade-wet*50-rust*44
        image.data[i+2]=75+shade-wet*35-rust*51
        image.data[i+3]=255
      }
    }
    c.putImageData(image,0,0)
    for(let i=0;i<560;i++){
      const x=rand()*512,y=151+rand()*83
      c.fillStyle=i%5?'#2c321bb8':'#cdba8bcb'
      c.fillRect(x,y,1+rand()*4,1+rand()*6)
    }
    for(let x=0;x<512;x+=128)for(const u of [17,111])for(const y of [17,64,116]){
      c.fillStyle='#4c2d19'
      c.fillRect(x+u-3,y-3,6,6)
      c.fillStyle='#a2754e'
      c.fillRect(x+u-2,y-2,4,2)
    }
  })
}

// An old truck tire used as a fender. A stepped cross section gives the
// sidewall two moulded beads and the tread a broad rubbing face.
export function fenderGeometry() {
  const section=[[.215,-.067],[.223,-.09],[.259,-.09],[.311,-.103],
    [.332,-.103],[.344,-.092],[.359,-.089],[.385,-.066],
    [.385,.066],[.359,.089],[.344,.092],[.332,.103],[.311,.103],
    [.259,.09],[.223,.09],[.215,.067],[.215,-.067]]
  const geom=new T.LatheGeometry(section.map(([r,y])=>new T.Vector2(r,y)),24)
  geom.rotateZ(Math.PI/2)
  geom.name='Suspended tire fenders'
  return geom
}

function fishingNet(surface) {
  const map=surface(256,256,c=>{
    c.lineWidth=3.5
    c.strokeStyle='#d4c5a1'
    for(let x=0;x<=256;x+=32)for(let y=0;y<=256;y+=64) {
      c.beginPath()
      c.moveTo(x-16,y+32)
      c.lineTo(x,y)
      c.lineTo(x+16,y+32)
      c.lineTo(x,y+64)
      c.lineTo(x-16,y+32)
      c.stroke()
      c.fillStyle='#a37a42'
      c.fillRect(x-3,y-3,6,6)
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.repeat.set(3,1.5)
  return new T.MeshLambertMaterial({map,alphaTest:.35,side:T.DoubleSide})
}

// A seine draped over the outside of the upper rail. Both corners rest
// on the rail. Its lower edge clears the guard timber and the tide.
export function netGeometry() {
  const geom=new T.PlaneGeometry(2.54,.65,18,5)
  geom.name='Drying seine'
  const pos=geom.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),v=.5-pos.getY(i)/.65
    const sag=Math.max(0,1-(x/1.27)**2)
    pos.setXYZ(i,x,-v*(.55+.16*sag),.012+.088*v+.041*Math.sin(x*14)*v)
  }
  geom.computeVertexNormals()
  return geom
}

export function pierTackle({batch,surface,trim,patina}) {
  const up=new T.Vector3(0,1,0)
  const across=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),Math.PI/2)
  const shore=new T.Quaternion().setFromAxisAngle(up,Math.PI/2)
  const along=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/2)
  // Share one distance threshold for lanyards, floats and their supports.
  const fittings=new T.MeshStandardMaterial({map:patina,roughness:.69,metalness:.14})
  const pin=batch(new T.CylinderGeometry(1,1,1,6),fittings,46)
  function wire(a,b,r,col){
    const start=new T.Vector3(...a),delta=new T.Vector3(...b).sub(start)
    const mid=start.addScaledVector(delta,.5)
    pin(mid.x,mid.y,mid.z,r,delta.length(),r,col,new T.Quaternion().setFromUnitVectors(up,delta.normalize()))
  }
  const tread=surface(256,256,c=>{
    c.fillStyle='#333433'
    c.fillRect(0,0,256,256)
    for(const y of [34,57,184,209]){
      c.fillStyle='#54504a'
      c.fillRect(0,y,256,3)
      c.fillStyle='#1b1c1d'
      c.fillRect(0,y+3,256,3)
    }
    for(let x=0;x<256;x+=8){
      c.strokeStyle='#161718'
      c.lineWidth=2
      c.beginPath()
      c.moveTo(x,128);c.lineTo(x+3,136);c.lineTo(x,144)
      c.stroke()
    }
  })
  const rubber=new T.MeshStandardMaterial({map:tread,bumpMap:tread,bumpScale:.47,roughness:.82})
  const tire=batch(fenderGeometry(),rubber,46)
  const net=batch(netGeometry(),fishingNet(surface),46)
  const wood=tideMap(surface)
  const boards=new T.BoxGeometry()
  boards.name='Tide-stained wharf siding'
  const siding=batch(boards,new T.MeshStandardMaterial({map:wood,bumpMap:wood,bumpScale:.22,roughness:.88}),79)

  function cleat(x,y,z,quay) {
    // Cast base, angled knees, two horns and four socket-head anchors.
    const a=quay?shore:undefined
    trim(x,y+.018,z,.17,.036,.44,dark,a)
    const point=(s,v,t)=>quay?[x+t,y+v,z+s]:[x+s,y+v,z+t]
    for(const sign of [-1,1]){
      for(const h of [-1,1])pin(...point(.056*h,.045,.164*sign),.017,.024,.017,galvanized)
      wire(point(0,.03,.082*sign),point(0,.128,.126*sign),.042,dark)
      wire(point(0,.122,.158*sign),point(0,.154,.282*sign),.031,galvanized)
    }
    wire(point(0,.121,-.174),point(0,.121,.174),.044,dark)
  }

  function hawser(start,end,sag,radius,colour) {
    let last=start
    for(let i=1;i<=6;i++){
      const t=i/6, p=start.map((v,j)=>v+(end[j]-v)*t)
      p[1]-=4*sag*t*(1-t)
      wire(last,p,radius,colour)
      last=p
    }
  }

  for(const side of [-1,1]){
    const rotation=new T.Quaternion().setFromAxisAngle(up,side*Math.PI/2)
    // Stay inside the existing line of paired dolphins. No ropes cross the
    // walking surface or continue to vessels or the floating wildlife dock.
    for(let i=0;i<14;i++){
      const z=-300-(i+.5)*4.95
      siding(side*8.031,-.546,z,.062,1.348,4.946,0xe3ddca)
      if(i%3===0){
        // A short hawser belayed between the toe-rail and the nearest pile.
        cleat(side*7.815,.392,z+.68,false)
        hawser([side*7.815,.49,z+.72],[side*8.39,.637,z+.46],.095,.028,line)
        hawser([side*7.815,.46,z+.6],[side*8.315,.56,z+.42],.085,.021,tar)
      } else if(i%3===1) {
        const x=side*8.19
        tire(x,-.265,z,1,1,1,0xdddddd)
        for(const s of [-1,1]){
          // Lead each lanyard through the opening, around the upper sidewall
          // and to a through-bolted bracket above the rubbing strip.
          const start=[side*8.074,.08,z+.252*s]
          trim(side*8.057,.065,z+.252*s,.057,.107,.112,dark)
          pin(...start,.026,.034,.026,galvanized,across)
          const path=[start,[side*8.074,-.096,z+.114*s],[side*8.312,-.096,z+.114*s],
            [side*8.312,.142,z+.166*s],start]
          for(let k=1;k<path.length;k++)wire(path[k-1],path[k],.015,line)
        }
      }
    }
    // Keep the sightline above the sea lion dock free of nets.
    for(const i of (side<0?[2,7,11]:[1,5,8])){
      const z=-300-(i+.5)*4.95
      net(side*7.68,1.17,z,1,1,1,i%2?0x41736a:0x58726b,rotation)
      for(let j=-4;j<=4;j++){
        const u=z+.31*j
        wire([side*7.62,1.208,u],[side*7.719,1.13,u],.012,line)
        pin(side*7.704,1.176,u,.043,.143,.043,j%3?0xe39349:0xd7c899,along)
      }
    }
    // Cast drainage slots in the concrete apron. Flush grating leaves
    // the full promenade accessible between the lamps and timber gateway.
    for(const offset of [11.78,28.16,43.5,56.24]){
      const x=side*offset, z=-299.173
      trim(x,.146,z,.854,.017,.328,0x272d2b)
      for(const dz of [-.151,0,.151])trim(x,.153,z,.858,.012,.017,0x887467)
      for(let j=-7;j<=7;j++)trim(x+.059*j,.156,z,.021,.014,.285,0x77675b)
      for(const s of [-1,1])pin(x+s*.399,.161,z,.014,.009,.014,galvanized)
    }
    // Mooring hardware sits on the existing concrete parapet along shore,
    // outside the promenade. Keep the 4 m rail supports clear.
    for(let j=0;j<5;j++){
      const x=side*(14+12*j)
      cleat(x,.43,-299.71,true)
      // Short tucks of rope under both horns.
      for(const s of [-1,1])wire([x+s*.134,.511,-299.76],[x+s*.134,.511,-299.65],.018,line)
      hawser([x+.149*side,.509,-299.69],[x+1.98*side,.558,-299.67],.061,.016,line)
      for(let k=0;k<3;k++)
        siding(x+side*4*(k-1),-.533,-300.029,3.99,1.31,.062,0xb9b6a2)
    }
  }
  for(const add of [siding,tire,net,pin])add.commit()
}
