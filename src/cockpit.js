import * as T from 'three'
import {mirrorPose} from './car-model.js'

// Body coordinates use metres. The instruments have a separate inclined
// frame so the dial faces, needles and bezels all share the same axis.
const pi=Math.PI
const origin=new T.Vector3(-.4,.781,-.387)
const tilt=-.365
const cluster=new T.Matrix4().makeRotationX(tilt).setPosition(origin)
const dialScale=.752,spacing=.094
const gaugeFrame=cluster.clone().multiply(new T.Matrix4().makeTranslation(0,-.007,0))
  .multiply(new T.Matrix4().makeScale(dialScale,dialScale,1))
const accents=[0xffbd73,0x91e7ff,0xc3eead]
const segments=[0x3f,0x06,0x5b,0x4f,0x66,0x6d,0x7d,0x07,0x7f,0x6f]

function finish(rgb,roughness=.5,metal=0,lamp=0) {
  return [...new T.Color(rgb).toArray(),roughness,metal,lamp]
}
const leather=finish(0x29282b,.78,0,-1),rubber=finish(0x17191d,.72,0,-1)
const soft=finish(0x302e2d,.6),rim=finish(0x74767b,.27,.65),bright=finish(0xcecaca,.2,.83)
const trim=finish(0x212228,.32,.14),shadow=finish(0x07090d,.82),face=finish(0x10151b,.55)
const thread=finish(0x98795b,.66),satin=finish(0x514c49,.46,.58)
const white=finish(0xf7f1db,.55,0,.49),red=finish(0xfc4432,.52,0,.78)
const backlit=finish(0xe8e2d5,.36,0,2), pointer=finish(0xff451d,.27,.12,1.16)
const steps=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))

class Batch {
  positions=[]
  colors=[]
  finishes=[]
  indices=[]
  frame=null
  patch(mat,rows) {
    const width=rows[0].length
    for(let j=0;j<rows.length;j++)for(let i=0;i<width;i++){
      const k=this.positions.length/3,p=rows[j][i]
      if(this.frame) {
        const v=new T.Vector3(...p).applyMatrix4(this.frame)
        this.positions.push(v.x,v.y,v.z)
      } else this.positions.push(...p)
      this.colors.push(mat[0],mat[1],mat[2])
      this.finishes.push(mat[3],mat[4],mat[5])
      if(j && i)this.indices.push(k-width-1,k-width,k,k-width-1,k,k-1)
    }
  }
  box(mat,x,y,z,w,h,d) {
    const row=(height,depth)=>[[x-w/2,y+height*h,z+depth*d],[x+w/2,y+height*h,z+depth*d]]
    const a=row(-.5,-.5),b=row(-.5,.5),c=row(.5,.5),e=row(.5,-.5)
    for(const [u,v] of [[a,b],[b,c],[c,e],[e,a]])this.patch(mat,[u,v])
    for(const i of [0,1])this.patch(mat,[[a[i],b[i]],[e[i],c[i]]])
  }
  // Revolve a cross-section [radius, depth, finish] around local +Z.
  dial(x,y,profile,count=48) {
    let last
    for(const [radius,z,mat] of profile){
      const row=steps(count,t=>[x+radius*Math.cos(t*2*pi),y+radius*Math.sin(t*2*pi),z])
      if(last)this.patch(mat,[last,row])
      last=row
    }
  }
  line(mat,x,y,u,v,z,width) {
    const r=width*.5/Math.hypot(u-x,v-y),dx=(v-y)*r,dy=(x-u)*r
    this.patch(mat,[[[x-dx,y-dy,z],[x+dx,y+dy,z]],[[u-dx,v-dy,z],[u+dx,v+dy,z]]])
  }
  mesh(material,name) {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    g.setAttribute('surface',new T.Float32BufferAttribute(this.finishes,3))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    const mesh=new T.Mesh(g,material)
    mesh.name=name
    return mesh
  }
}

// Once installed the dashboard is a single opaque draw. The instrument light
// uses per-vertex circuit numbers, so a speed change touches three integers.
function interiorMaterial(lights) {
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,lights)
    const vary='varying vec3 vSurface; varying vec3 vLocal;\n'
    shader.vertexShader='attribute vec3 surface; '+vary+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vSurface = surface;
        vLocal = position;
      `)
    shader.fragmentShader=vary+'uniform int digits[3]; uniform vec3 accent; uniform int driveMode;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float circuit = vSurface.z;
        if (circuit < -.5) {
          vec3 seed = fract(floor(vLocal*723.) * vec3(.1031,.103,.0973));
          seed += dot(seed, seed.yzx+33.33);
          diffuseColor.rgb *= .85+.3*fract((seed.x+seed.y)*seed.z);
        } else if (circuit > 1.5) {
          int id = int(circuit+.5);
          bool on = id==2 || id==driveMode;
          if (id>=10) on = (digits[(id-10)/7] & (1 << ((id-10)%7))) != 0;
          diffuseColor.rgb *= on ? accent : vec3(.018);
          if (on) totalEmissiveRadiance += accent * (id>=10 ? 1.3 : .74);
        } else {
          totalEmissiveRadiance += diffuseColor.rgb*circuit;
        }
      `).replace('#include <roughnessmap_fragment>','float roughnessFactor = vSurface.x;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor = vSurface.y;')
  }
  return material
}

// Strokes in a 4 x 6 engraving grid, rendered directly on the recessed face.
const glyphs={
  0:'103041453616050110',1:'152620 0040',2:'05163645320040',3:'06462343311000',
  4:'360242 3630',5:'46060333413000',6:'46160501103041431303',
  7:'064610',8:'13334536160513334130100113',9:'03334536160503433010',
  M:'0006234640',P:'00063645433303',H:'0006 4046 0343',R:'00063645433303 1340',
  D:'00062645413000',N:'00064046',X:'0640 0046',A:'002640 1333',S:'460603434000',
  T:'0646 2620',E:'46060040 0333',F:'000646 0333'
}
function label(b,mat,text,x,y,z,h){
  const step=h*.92
  const start=x-(text.length-1)*step/2-h/3
  for(let i=0;i<text.length;i++) {
    for(const path of glyphs[text[i]].split(' ')){
      const points=k=>[start+i*step+Number(path[k])*h/6,y+(Number(path[k+1])-3)*h/6]
      for(let k=2;k<path.length;k+=2)b.line(mat,...points(k-2),...points(k),z,h*.134)
    }
  }
}

function dialAngle(t){return (1.23-1.46*t)*pi}
function instrument(b,x,tach){
  b.dial(x,0,[
    [.079,-.008],[.079,.008,rubber],[.077,.014,trim],[.074,.015,bright],
    [.072,.013,rim],[.071,.006,shadow],[.067,.004,satin],[.0001,.004,face]
  ],72)
  const count=tach?40:60
  for(let j=0;j<=count;j++){
    const a=dialAngle(j/count),dx=Math.cos(a),dy=Math.sin(a)
    const main=j%5===0,hot=tach && j>=33
    const mat=hot?red:main?backlit:white
    const r=main ? .053 : .059
    b.line(mat,x+dx*r,dy*r,x+dx*.065,dy*.065,.0048,main ? .002 : .00091)
    if(main && (tach || j%10===0))label(b,mat,String(j*(tach ? .2 : 2)),x+dx*.042,dy*.042,.0054,.0094)
  }
  label(b,white,tach?'RPM':'MPH',x,-.022,.005,.007)
  if(tach)label(b,white,'X1000',x,-.033,.005,.0046)
  for(let i=0;i<8;i++){
    const a=dialAngle(.8+i*.025),next=dialAngle(.825+i*.025)
    if(tach)b.line(red,x+.066*Math.cos(a),.066*Math.sin(a),x+.066*Math.cos(next),.066*Math.sin(next),.005,.003)
  }
}

function speedWindow(b) {
  b.box(satin,0,.02,.003,.066,.095,.008)
  b.box(shadow,0,.02,.008,.062,.09,.006)
  label(b,backlit,'MPH',0,.05,.0118,.008)
  for(let i=0;i<3;i++){
    const x=(i-1)*.018,y=.024,w=.006,h=.016
    const bars=[[-w,h,w,h],[w,h,w,0],[w,0,w,-h],[-w,-h,w,-h],[-w,0,-w,-h],[-w,h,-w,0],[-w,0,w,0]]
    bars.forEach(([x1,y1,x2,y2],j)=>{
      b.line(finish(0xffffff,.47,0,10+i*7+j),x+x1,y+y1,x+x2,y+y2,.012,.0033)
    })
  }
  for(let i=0;i<3;i++)label(b,finish(0xffffff,.48,0,3+i),'RND'[i],(i-1)*.018,-.006,.012,.01)
}

function dashboard(b) {
  // Padded dashboard lip and contrasting saddle stitch parallel to the seam.
  const lip=[[-.783,.823],[-.694,.844],[-.552,.846],[-.505,.841],[-.47,.828],[-.456,.802],[-.455,.661],[-.504,.642]]
  b.patch(leather,steps(18,t=>lip.map(([z,y])=>[(t-.5)*1.536,y,z-.037*(2*t-1)**4])))
  // Seal the gap to the windscreen and form the shallow defroster trough.
  b.patch(rubber,steps(30,t=>{
    const x=(t*2-1)*.804,h=.887+.025*(1-(2*t-1)**2)
    return [[x,h,-.806],[x,h-.006,-.774],[x,.862,-.734],[x,.841,-.69],[x,.794,-.65]]
  }))
  for(const s of [-1,1]) {
    b.patch(leather,steps(8,t=>{
      const z=t-.783
      return [[s*.803,.893,z],[s*.771,.882,z],[s*.747,.852,z],[s*.74,.756,z],[s*.763,.705,z]]
    }))
    b.box(satin,s*.739,.792,-.335,.009,.012,.876)
    b.box(shadow,s*.758,.697,-.721,.106,.337,.102)
  }
  for(let i=0;i<155;i++) {
    const x=(i-77)*.0097
    b.box(thread,x,.837,-.483-.037*(x/.768)**4,.006,.001,.0013)
  }
  b.box(rim,0,.78,-.45,1.527,.009,.009)
  b.box(satin,0,.693,-.45,1.49,.018,.012)
  // Windscreen demisters, centre vents and knurled thumb wheels.
  for(const side of [-1,1]) {
    b.box(shadow,side*.335,.846,-.685,.436,.006,.044)
    for(let i=0;i<18;i++)b.box(soft,side*.335+(i-8.5)*.023,.85,-.685,.004,.005,.038)
  }
  for(const x of [-.704,-.074,.074,.67]) {
    const width=x<-.65?.091:.125
    b.box(rim,x,.737,-.449,width,.082,.02)
    b.box(shadow,x,.737,-.437,width-.005,.077,.012)
    for(let j=0;j<6;j++)b.box(trim,x,.706+.012*j,-.43,width-.011,.005,.009)
    b.box(bright,x,.744,-.424,.029,.004,.005)
  }
  b.box(grille,0,.64,-.447,.302,.099,.029)
  for(const x of [-.112,.112]){
    b.dial(x,.641,[[.032,-.44],[.032,-.413,satin],[.03,-.41,bright],[.028,-.409,trim],[.0001,-.409,soft]],32)
    b.box(white,x,.661,-.408,.002,.01,.002)
  }
  b.box(shadow,0,.64,-.432,.151,.06,.005)
  for(let i=0;i<17;i++)b.box(i<8?backlit:rim,(i-8)*.0078,.64,-.428,.003,i%4===0?.022:.011,.002)
  // Wrap around the existing binnacle without extending into the windshield.
  const arch=[[-.255,.675],[-.255,.809],[-.243,.853],[-.219,.878],[-.19,.888],
    [-.115,.895],[0,.896],[.115,.895],[.19,.888],[.219,.878],[.243,.853],[.255,.809],[.255,.675]]
  b.patch(rubber,arch.map(([x,y])=>[[-.4+x,y-.041,-.675],[-.4+x,y,-.55],
    [-.4+x,y,-.436],[-.4+x*.99,y-.004,-.414],[-.4+x*.94,y-.019,-.408]]))
  b.frame=cluster
  b.box(face,0,-.006,-.013,.486,.203,.025)
  b.frame=gaugeFrame
  instrument(b,-spacing/dialScale,true)
  instrument(b,spacing/dialScale,false)
  b.frame=cluster.clone().multiply(new T.Matrix4().makeTranslation(0,.026,0))
  speedWindow(b)
  b.frame=null
}

const grille=finish(0x17181c,.31,.24)
function needle(b) {
  b.patch(pointer,[[[-.0032,-.015,.008],[.0032,-.015,.008]],[[-.0012,.061,.008],[.0012,.061,.008]]])
  b.dial(0,0,[[.012,.008],[.012,.013,trim],[.009,.015,rim],[.0001,.015,shadow]],24)
}

function wheelCover(b) {
  // A complete three-dimensional rim rotates in the same plane as the
  // stock wheel, including a narrow leather alignment stripe at twelve.
  function section(t) {
    const a=t*2*pi
    return steps(14,u=>{
      const r=.167+.0232*Math.cos(u*2*pi)
      return [r*Math.sin(a),r*Math.cos(a),.024*Math.sin(u*2*pi)]
    })
  }
  const count=112
  b.patch(leather,steps(count,section))
  b.patch(thread,[-.011,.011].map(t=>section(t).map(([x,y,z])=>[x*1.005,y*1.005,z*1.035])))
  for(let i=0;i<count;i++) {
    const a=i*2*pi/count
    const point=(theta,r)=>[Math.sin(theta)*r,Math.cos(theta)*r]
    b.line(thread,...point(a,.156),...point(a+.037,.158),.0228,.0012)
  }
  b.dial(0,0,[[.062,.004],[.058,.026,rubber],[.05,.03,rim],[.048,.032,leather],[.0001,.032,leather]],48)
  label(b,finish(0xd6dadf,.21,.54,.19),'ASTRA',0,0,.0326,.014)
}

function driverMirror() {
  // Keep conventional plane UVs so a render target can be assigned directly.
  // Only the corner vertices move, to follow the rolled inner bezel.
  const w=.161,h=.094,r=.014
  const geometry=new T.PlaneGeometry(w,h,20,12)
  const {position,uv}=geometry.attributes
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i)
    const dx=Math.abs(x)-w/2+r,dy=Math.abs(y)-h/2+r
    const len=Math.hypot(dx,dy)
    if(dx<=0||dy<=0||len<=r)continue
    const u=x-Math.sign(x)*dx*(1-r/len),v=y-Math.sign(y)*dy*(1-r/len)
    position.setXY(i,u,v)
    uv.setXY(i,u/w+.5,v/h+.5)
  }
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({toneMapped:false}))
  mesh.name='Driver mirror'
  return mesh
}

export function createCockpit() {
  const object=new T.Group()
  object.name='Cockpit'
  const digits=new Int32Array(3)
  const lights={digits:{value:digits},accent:{value:new T.Color()},driveMode:{value:4}}
  const material=interiorMaterial(lights)
  const shell=new Batch(),hands=new Batch(),rim=new Batch()
  dashboard(shell)
  needle(hands)
  wheelCover(rim)
  const dials=hands.mesh(material,'Tachometer needle')
  const speedometer=dials.clone()
  speedometer.name='Speedometer needle'
  for(const [mesh,x] of [[dials,-spacing],[speedometer,spacing]]) {
    mesh.position.set(x/dialScale,0,0).applyMatrix4(gaugeFrame)
    mesh.scale.set(dialScale,dialScale,1)
    mesh.rotation.x=tilt
  }
  const cover=rim.mesh(material,'Stitched steering rim')
  cover.position.set(-.4,.765,-.305)
  cover.rotation.x=-.32
  const mirror=driverMirror()
  object.add(shell.mesh(material,'Instrument panel'),dials,speedometer,cover,mirror)
  let lastVariant=-1,lastSpeed=-1
  function update(speed,steering,variant,time) {
    const mph=Math.abs(speed)*2.236936
    const displayed=Math.round(mph)
    if(displayed!==lastSpeed){
      digits[0]=displayed>=100?segments[Math.floor(displayed/100)]:0
      digits[1]=displayed>=10?segments[Math.floor(displayed/10)%10]:0
      digits[2]=segments[displayed%10]
      lastSpeed=displayed
    }
    if(variant!==lastVariant){
      lights.accent.value.setHex(accents[variant])
      const {x,y,z,yaw}=mirrorPose(variant)
      mirror.position.set(x,y,z)
      mirror.rotation.y=yaw
      lastVariant=variant
    }
    lights.driveMode.value=Math.abs(speed)<.1?4:speed<0?3:5
    const wheel=object.parent?.getObjectByName('Steering wheel')
    cover.rotation.z=wheel ? wheel.rotation.z : -steering*2.5/(1+.06*Math.abs(speed))
    const gear=mph<18?0:mph<36?1:mph<57?2:mph<78?3:4
    const rpm=820+mph*210/(1+gear*.7)+Math.sin(time*8)*28
    dials.rotation.z=dialAngle(Math.min(1,rpm/8000))-pi/2
    speedometer.rotation.z=dialAngle(Math.min(1,mph/120))-pi/2
  }
  update(0,0,0,0)
  return {object,update}
}
