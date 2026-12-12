import * as T from 'three'
import {record} from './obstacles.js'
import {pierTackle} from './pier-tackle.js'

const steel=0x323938, black=0x191e21, bronze=0xbb9257, zinc=0xb4b9ad
const ochre=0xeab24b, teal=0x246566, timber=0xa57347, cream=0xefe5c3, vermilion=0xce4d31

// Four painted panels and a cast inspection hatch, packed in one small map.
function dockSigns(surface,group) {
  const map=surface(1024,512,c=>{
    function box(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
    function text(str,x,y,size,color,font='Georgia,serif'){
      c.font='bold '+size+'px '+font
      c.textAlign='center'
      c.fillStyle=color
      c.fillText(str,x,y)
    }
    const pale='#ffe9ba',green='#143f41',red='#a23629'
    box(0,0,1024,512,green)
    c.strokeStyle='#e2b56e'
    c.lineWidth=6
    c.strokeRect(17,17,990,216)
    text('FOGBOUND',512,137,125,pale)
    text('B A I T    •    T A C K L E    •    I C E',512,202,39,'#ffbd66','sans-serif')
    for(const x of [111,913]){
      box(x-38,168,76,6,'#ffcd7f')
      box(x-21,188,42,6,'#ffcd7f')
    }
    box(0,250,319,262,red)
    c.strokeStyle=pale
    c.strokeRect(13,263,292,236)
    text('BAIT',159,381,97,pale)
    text('& ICE',159,464,66,pale)
    box(320,250,224,262,'#2f3530')
    text('TODAY',432,306,37,pale)
    for(const [i,str] of ['Anchovy    5','Squid         7','Herring     6','Ice              3'].entries()){
      text(str,432,356+42*i,27,'#eae5cf','sans-serif')
    }
    box(544,250,480,262,'#5e6058')
    for(let i=0;i<11;i++)for(let j=0;j<12;j++) {
      const x=556+j*39,y=267+i*21
      c.beginPath()
      c.moveTo(x,y)
      c.lineTo(x+17,y+((i+j)%2?11:-11))
      c.strokeStyle='#282b27'
      c.lineWidth=7
      c.stroke()
      c.strokeStyle='#90958c'
      c.lineWidth=3
      c.stroke()
    }
    box(635,341,304,82,'#494741')
    text('H Y D E   •   0 6',785,396,33,'#c8bca3','sans-serif')
    // Fine crazing and chips along enamel edges.
    for(let i=0;i<3800;i++) {
      const x=1024*((i*.61231)%1),y=512*((i*i*.38617)%1)
      box(x,y,1+(i%11),.8+(i%4)*.47,i%2?'#e4d5bd20':'#1d130f37')
    }
  })
  const positions=[],uv=[],idx=[]
  function panel(a,b,c,d,x,y,w,h) {
    const n=positions.length/3
    positions.push(...a,...b,...c,...d)
    idx.push(n,n+1,n+2,n,n+2,n+3)
    const l=x/1024,r=(x+w)/1024,t=1-y/512,bot=1-(y+h)/512
    uv.push(l,bot,r,bot,r,t,l,t)
  }
  function finish() {
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.setIndex(idx)
    geometry.computeVertexNormals()
    const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({map,roughness:.66}))
    mesh.receiveShadow=true
    group.add(mesh)
    return mesh
  }
  return {panel,finish}
}

export function pierFittings(group,{surface,batch,box,round,cable,patina}) {
  const {panel,finish}=dockSigns(surface,group)
  const V=T.Vector3,up=new V(0,1,0)
  const transverse=new T.Quaternion().setFromAxisAngle(new V(0,0,1),Math.PI/2)
  const flat=new T.Quaternion().setFromAxisAngle(new V(1,0,0),Math.PI/2)
  const upright=new T.Quaternion().setFromAxisAngle(up,Math.PI/2)
  const metal=new T.MeshStandardMaterial({map:patina,roughness:.48,metalness:.42})
  const trim=batch(new T.BoxGeometry(),metal,46)
  const pin=batch(new T.CylinderGeometry(1,1,1,6),metal,27)
  const ring=batch(new T.TorusGeometry(1,.073,5,22),undefined,65)
  const spoke=batch(new T.CylinderGeometry(1,1,1,4,1,true),metal,65)
  const float=batch(new T.SphereGeometry(1,9,6),undefined,49)
  function wire(a,b,r,col) {
    const p=new V(...a),q=new V(...b),mid=p.clone().lerp(q,.5),dir=q.sub(p)
    spoke(mid.x,mid.y,mid.z,r,dir.length(),r,col,new T.Quaternion().setFromUnitVectors(up,dir.normalize()))
  }

  // One continuous four-turn hawser. The outer end continues up to the
  // bitt. Adjacent turns rest on the decking without interpenetrating.
  const spiral=[]
  for(let i=0;i<=92;i++){
    const a=Math.atan2(-.215,.244)+i*8*Math.PI/92, r=.343-i*.195/92
    spiral.push(new V(r*Math.sin(a),.0009*Math.sin(2*a),r*Math.cos(a)))
  }
  const ropeGeometry=new T.TubeGeometry(new T.CatmullRomCurve3(spiral),92,.022,6,false)
  ropeGeometry.name='Spliced mooring coils'
  const coil=batch(ropeGeometry,new T.MeshStandardMaterial({map:patina,roughness:.96}),65)

  function bollard(x,z) {
    record(x,z,.33,.277)
    box(x,.201,z,.68,.107,1.095,steel)
    for(const s of [-1,1]) {
      const edge=z+s*.236
      round(x,.453,edge,.136,.437,.136,black)
      round(x,.277,edge,.196,.066,.196,steel)
      round(x,.655,edge,.192,.099,.192,ochre)
      round(x,.71,edge,.154,.026,.154,steel)
      pin(x,.586,edge,.156,.029,.156,0x865132)
      pin(x,.728,edge,.104,.014,.104,0x877959)
      for(const a of [-1,1]){
        pin(x+a*.265,.273,z+s*.457,.038,.044,.038,zinc)
        pin(x+a*.116,.729,edge,.014,.019,.014,bronze)
      }
    }
    cable([x,.51,z-.541],[x,.51,z+.541],.057,steel)
    for(let i=0;i<3;i++)ring(x,.328+i*.051,z,.187,.457,.304,0xd0ab75,flat)
    // Coiled hawser and its loose end.
    coil(x,.173,z-.977,1,1,1,0xcdb283)
    wire([x,.391,z-.43],[x-.14,.223,z-.591],.024,0xcdb283)
    wire([x-.14,.223,z-.591],[x+spiral[0].x,.173,z-.977+spiral[0].z],.022,0xcdb283)
  }

  function utility(x,z) {
    // Flush cast-in iron frames and countersunk brass tie-downs.
    box(x,.128,z,.867,.051,1.396,0x744d39)
    box(x,.146,z,.798,.019,1.307,black)
    panel([x-.36,.157,z-.595],[x-.36,.157,z+.595],[x+.36,.157,z+.595],[x+.36,.157,z-.595],
      548,255,469,252)
    for(const dx of [-.395,.395])for(const dz of [-.655,0,.655])pin(x+dx,.157,z+dz,.024,.01,.024,zinc)
    for(const dz of [-.409,.409])trim(x+.366,.168,z+dz,.051,.039,.187,bronze)
  }

  for(const s of [-1,1]) {
    // A continuous guard timber with faded hazard paint and repair straps.
    box(s*7.815,.265,-334.66,.271,.254,69.313,timber)
    box(s*7.681,.338,-334.66,.023,.048,69.3,ochre)
    for(let i=0;i<=14;i++) {
      const z=-300-4.95*i
      const x=s*7.62
      trim(x,.352,z,.51,.075,.539,steel)
      trim(x,.453,z,.362,.146,.182,steel)
      pin(x,.97,z,.204,.069,.204,0xb9875b)
      pin(x,1.415,z,.157,.036,.157,0xb4a77f)
      pin(x-s*.204,.968,z,.035,.063,.035,zinc,transverse)
      if(i===0)continue
      if(i%3===2) {
        for(const dz of [-.72,.72]) {
          trim(s*7,.184,z+dz,.648,.068,.192,steel)
          for(const dx of [-.22,.22])pin(s*7+dx,.224,z+dz,.024,.04,.024,zinc)
          for(let j=0;j<3;j++) pin(s*6.729,.79+.139*j,z+dz,.021,.048,.021,zinc,transverse)
        }
      }
      if(i%3===0) {
        ring(s*7.35,.9,z,.467,.467,.263,0xc7a076,upright)
        trim(s*7.507,.871,z,.073,.807,.499,vermilion)
      }
    }
    for(const i of [1,6,8,12]) {
      const z=-300-4.95*i
      bollard(s*6.854,z-2.263)
    }
    for(const z of [-311.03,-334.58,-362.02])utility(s*5.042,z+s*.812)
    // A dull steel splice between the old apron and its outer extension.
    for(const z of [-300.18,-324.75,-349.50,-368.914]){
      box(s*6.29,.124,z,2.88,.058,.172,0x68584c)
      for(let j=0;j<6;j++)pin(s*(5+j*.448),.156,z,.024,.013,.024,bronze)
    }
    // Riveted gateway footings and braces.
    box(7*s,.224,-300,.69,.159,.758,steel)
    for(const y of [.378,.71,3.893,5.079,6.174,6.752])round(7*s,y,-300,.244,.097,.244,bronze)
    for(const dx of [-.29,.29])for(const dz of [-.31,.31])pin(7*s+dx,.333,-300+dz,.045,.065,.045,zinc)
  }

  // Working booth on the east side only. The bridge sightline and central
  // passage are completely open. Counter and shade face into the pier.
  const z=-317.34,x=6.88
  record(x,z,.797,.99)
  // Low oak duckboards under the bait counter, with open drainage gaps.
  for(let j=-9;j<=9;j++){
    const dz=z+j*.157
    trim(5.731,.155,dz,.833,.024,.136,j%3?0x805334:0x946340)
    for(const px of [5.386,6.074])pin(px,.168,dz,.012,.005,.012,bronze)
  }
  box(x,.251,z,1.38,.202,3.197,steel)
  box(7.407,1.563,z,.107,2.514,3.123,teal)
  box(x,.67,z,1.093,.813,3.149,teal)
  for(let i=-8;i<=8;i++) {
    trim(6.325,.699,z+i*.181,.038,.729,.163,i%2?0x327773:0x367f7a)
  }
  box(6.399,1.107,z,.669,.104,3.19,timber)
  box(6.241,1.17,z,.277,.042,3.179,cream)
  for(const s of [-1,1]) {
    box(x,1.549,z+s*1.529,1.174,2.453,.119,teal)
    box(6.327,1.61,z+s*1.491,.108,2.571,.156,cream)
    for(let i=0;i<9;i++) trim(x-.512+i*.129,1.041,z+s*1.604,.106,1.427,.029,0x377974)
    const a=z+s*1.622
    panel([x-s*.537,1.816,a],[x+s*.537,1.816,a],[x+s*.537,2.695,a],[x-s*.537,2.695,a],
      6,254,309,252)
    cable([6.312,1.908,z+s*1.414],[6.021,2.224,z+s*1.414],.029,bronze)
  }
  box(6.821,2.789,z,1.64,.137,3.51,vermilion)
  box(6.827,2.878,z,1.52,.072,3.391,steel)
  for(let i=-9;i<=9;i++) trim(6.83,2.934,z+i*.179,1.523,.052,.039,0x5b605d)
  box(6.287,2.458,z,.153,.629,3.189,cream)
  panel([6.197,2.198,z-1.54],[6.197,2.198,z+1.54],[6.197,2.722,z+1.54],[6.197,2.722,z-1.54],
        4,4,1015,239)
  for(let i=0;i<13;i++) {
    const paint=i%2===0?vermilion:cream
    box(6.145,2.145,z+(i-6)*.249,.522,.062,.249,paint)
    box(5.898,2.042,z+(i-6)*.249,.031,.179,.25,paint)
  }
  // Shelves of line spools, metal tins, corks and bait jars.
  for(let i=0;i<2;i++) {
    box(7.172,1.326+i*.409,z,.462,.066,2.85,timber)
    for(let k=0;k<12;k++) {
      const y=1.478+i*.409,u=z-1.233+k*.221
      pin(7.057,y,u,.081,.231,.081,[vermilion,zinc,ochre,teal][(i+k)%4])
      pin(7.057,y+.129,u,.084,.029,.084,steel)
      pin(7.057,y-.013,u,.084,.089,.084,cream)
    }
  }
  trim(6.318,1.517,z-.994,.056,.717,.592,timber)
  panel([6.278,1.184,z-1.27],[6.278,1.184,z-.723],[6.278,1.861,z-.723],[6.278,1.861,z-1.27],324,253,215,254)
  for(let i=0;i<4;i++) {
    const px=6.485+i*.237,y=1.215+Math.sin(i*1.5)*.203
    cable([px,y,z+1.727],[px,2.784,z+1.727],.015,timber)
    float(px,y,z+1.727,.111,.214,.111,i%2?cream:vermilion)
    pin(px,y-.031,z+1.727,.118,.065,.118,i%2?teal:cream)
    pin(px,y+.203,z+1.727,.042,.103,.042,steel)
  }

  function bike(x,z,paint) {
    record(x,z,.314,.622)
    const spokeColor=0x888b86
    for(const s of [-1,1]) {
      const hub=[x,.498,z+s*.546]
      ring(...hub,.327,.327,.394,black,upright)
      ring(...hub,.297,.297,.205,zinc,upright)
      pin(...hub,.04,.169,.04,zinc,transverse)
      for(let j=0;j<10;j++) {
        const a=j*Math.PI/5
        wire(hub,[x,.498+Math.cos(a)*.296,hub[2]+Math.sin(a)*.296],.006,spokeColor)
      }
    }
    const head=[x,1.023,z-.372],saddle=[x,1.021,z+.166],hub=[x,.463,z+.017]
    for(const [a,b] of [[head,hub],[hub,saddle],[head,saddle],[head,[x,.498,z-.546]],
      [[x,.498,z+.546],saddle],[[x,.498,z+.546],hub]])wire(a,b,.022,paint)
    wire(head,[x,1.236,z-.318],.018,zinc)
    wire([x-.266,1.228,z-.318],[x+.266,1.228,z-.318],.017,zinc)
    for(const s of [-1,1])wire([x+s*.265,1.228,z-.318],[x+s*.263,1.199,z-.204],.024,black)
    wire(saddle,[x,1.153,z+.208],.019,zinc)
    float(x,1.155,z+.201,.095,.043,.174,0x633722)
    ring(x+.036,.463,z+.017,.091,.091,.131,steel,upright)
    trim(x,.843,z+.547,.202,.057,.403,timber)
    for(const s of [-1,1]) wire([x+s*.085,.498,z+.546],[x+s*.085,.836,z+.676],.011,steel)
  }
  bike(-7.098,-322.12,0x972d21)
  bike(7.109,-345.99,0x497d89)
  pierTackle({batch,surface,trim,patina})
  for(const item of [trim,pin,ring,spoke,float,coil])item.commit()
  return finish()
}
