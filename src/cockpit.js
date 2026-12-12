import * as T from 'three'
import {mirrorPose} from './car-model.js'
import {nextGear,engineRPM} from './vehicle-audio.js'
import {night} from './daylight.js'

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
const walnut=finish(0x794228,.34,0,-2),ash=finish(0xd5ac72,.42,0,-3)
const saddle=finish(0x664433,.7,0,-1),stitch=finish(0xd9ad77,.7)
const ivory=finish(0xffe6b4,.65,0,.19),ink=finish(0x241f20,.71),oxide=finish(0xa52312,.66)
const chrome=finish(0xede4d2,.29,.73),brass=finish(0xcca16b,.36,.57)
const steps=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))

// Sample the nearest light in each row from street-lamps.js. XY is the
// incident direction on the cabin floor, Z the strength. The wet glass and
// the instrument binnacle share one sample per frame.
function passingLight(object,light){
  object.updateWorldMatrix(true,false)
  const m=object.matrixWorld.elements
  light.set(0,0,0)
  for(let side=-1;side<=1;side+=2){
    for(let row=0;row<3;row++){
      // Hyde at Lombard has two extra lights on the opposite corners.
      const extra=row===2
      const x=m[12]-side*(row ? 7.82 : 6.58)
      const z=m[14]-(row ? side*7.82 : 30+side*9)
      const dx=extra ? -side*7.82-m[12] : 60*T.MathUtils.clamp(Math.round(x/60),-4,4)-x
      const dz=extra ? 60-z : 60*T.MathUtils.clamp(Math.round(z/60),-4,row?4:3)-z
      const d=dx*dx+dz*dz
      if(d>=400)continue
      const energy=((1-(d/400)**2)/(1+.026*d))**2
      const weight=energy/Math.sqrt(36+d)
      light.x+=(dx*m[0]+dz*m[2])*weight
      light.y-=(dx*m[8]+dz*m[10])*weight
      light.z+=energy
    }
  }
}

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
  geometry() {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    g.setAttribute('surface',new T.Float32BufferAttribute(this.finishes,3))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    return g
  }
  mesh(material,name) {
    const mesh=new T.Mesh(this.geometry(),material)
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
    shader.vertexShader='attribute vec3 surface; uniform float grade; '+vary+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vSurface = surface;
        vLocal = position;
        #ifdef ASTRA_ESTATE
          // Slider travels 30 mm per ten percent of road grade.
          if (surface.z < -3.5) transformed.x += .30 * grade;
        #endif
      `)
    shader.fragmentShader=vary+`
      uniform int digits[3],driveMode;
      uniform float cabNight;
      uniform vec3 accent,roadLight;
      uniform vec2 wheelUp;
      uniform vec4 needleAxes;
    `+
      shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float circuit = vSurface.z;
        #ifdef ASTRA_ESTATE
        float detail = 1.-smoothstep(.001,.004,fwidth(vLocal.y));
        if (circuit < -3.5) {
          totalEmissiveRadiance += diffuseColor.rgb*mix(1.,.46,cabNight);
        } else if (circuit < -1.5) {
          // Cut along the board, with slow curls and finer dark pores.
          float x = vLocal.x + .5*vLocal.z;
          float y = vLocal.y + .008*sin(11.*x+22.*vLocal.y) + .003*sin(39.*x);
          float ring = y*277. + sin(132.*y + x*10.);
          float pore = smoothstep(.34,1.,sin(ring*3.5 + sin(19.*x+ring)));
          diffuseColor.rgb *= 1. + .19*sin(ring) + .12*sin(1.7*ring) - .23*pore*detail;
        } else
        #endif
        if (circuit < -.5) {
          vec3 seed = fract(floor(vLocal*723.) * vec3(.1031,.103,.0973));
          seed += dot(seed, seed.yzx+33.33);
          diffuseColor.rgb *= .85+.3*fract((seed.x+seed.y)*seed.z);
        } else if (circuit > 1.5) {
          int id = int(circuit+.5);
          bool on = id==2 || id==driveMode;
          if (id>=10) on = (digits[(id-10)/7] & (1 << ((id-10)%7))) != 0;
          diffuseColor.rgb *= on ? accent : vec3(.018);
          if (on) totalEmissiveRadiance += accent * (id>=10 ? mix(1.3,.56,cabNight) : mix(.74,.31,cabNight));
          else if (id<10) totalEmissiveRadiance += accent*.032*cabNight;
        } else {
          totalEmissiveRadiance += diffuseColor.rgb*circuit*mix(1.,.39,cabNight);
        }
      `).replace('#include <roughnessmap_fragment>','float roughnessFactor = vSurface.x;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor = vSurface.y;')
      .replace('#include <opaque_fragment>',`
        if(cabNight>0.){
          float edge=1.-max(0.,dot(normal,normalize(vViewPosition)));
          vec3 sodium=vec3(1.,.57,.23)*roadLight.z;
          vec3 sky=vec3(.006,.011,.021);
          vec3 reflected=vec3(0.);
          if(abs(vLocal.z)<.06 && abs(vLocal.x)<.22){
            // Wheel vertices rotate in their own frame. Keep the glints
            // on the upper and inner edges as the wheel passes through them.
            float h=dot(vLocal.xy,wheelUp);
            float x=dot(vLocal.xy,vec2(wheelUp.y,-wheelUp.x));
            float rim=length(vLocal.xy);
            float upper=smoothstep(-.08,.14,h);
            float across=1.-smoothstep(.015,.16,abs(x-.36*roadLight.x));
            reflected=(sky+.077*sodium*across)*upper*(.13+.87*edge);
            reflected+=accent*.018*(1.-smoothstep(.145,.17,rim))*upper;
            reflected+=vSurface.y*(sky+.06*sodium);
          }else{
            vec3 p=vLocal-vec3(-.4,.781,-.387);
            vec2 dial=vec2(p.x-(p.x<0.?-.094:.094),dot(p.yz,vec2(.9341,-.35695))+.007);
            float radius=length(dial);
            float bezel=1.-smoothstep(.002,.014,abs(radius-.052));
            float panel=smoothstep(-.08,-.035,p.z);
            reflected=(sky+.046*sodium)*(edge*.47+vSurface.y);
            reflected+=accent*panel*bezel*(.011+.043*vSurface.y);
            if(radius<.052 && panel>.0){
              // A low, blurred return from the needle on the glazed dial.
              vec2 axis=p.x<0. ? needleAxes.xy : needleAxes.zw;
              vec2 ghost=dial+vec2(.001,.003);
              float gap=length(ghost-axis*clamp(dot(ghost,axis),.005,.045));
              reflected+=vec3(.093,.012,.003)*(1.-smoothstep(.0005,.006,gap));
              #ifdef ASTRA_ESTATE
                // The original cream enamel is lit by bulbs under the lip.
                reflected+=diffuseColor.rgb*vec3(.11,.069,.025)*(.62+bezel);
              #else
                reflected+=accent*(.003+.009*bezel);
              #endif
            }
          }
          outgoingLight+=cabNight*reflected;
        }
        #include <opaque_fragment>
      `)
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
  T:'0646 2620',E:'46060040 0333',F:'000646 0333',G:'4616050110404323',
  '+':'0343 2125','-':'0343','%':'0046 0406161404 3032424030'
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
function instrument(b,x,tach,estate=false){
  b.dial(x,0,estate?[
    [.080,-.008],[.080,.006,rubber],[.079,.011,satin],[.077,.014,chrome],
    [.074,.015,brass],[.072,.014,chrome],[.070,.007,rim],[.069,.005,shadow],
    [.066,.004,brass],[.0001,.004,ivory]
  ]:[
    [.079,-.008],[.079,.008,rubber],[.077,.014,trim],[.074,.015,bright],
    [.072,.013,rim],[.071,.006,shadow],[.067,.004,satin],[.0001,.004,face]
  ],72)
  const count=tach?(estate?25:40):60
  const width=estate ? .003 : .002, size=estate ? .0105 : .0094
  for(let j=0;j<=count;j++){
    const a=dialAngle(j/count),dx=Math.cos(a),dy=Math.sin(a)
    const main=j%5===0,hot=tach && j>=(estate?19:33)
    const mat=estate?(hot?oxide:ink):hot?red:main?backlit:white
    const r=main ? .053 : .059
    b.line(mat,x+dx*r,dy*r,x+dx*.065,dy*.065,.0048,main ? width : .00091)
    if(main && (tach || j%10===0))label(b,mat,String(j*(tach ? .2 : 2)),x+dx*.042,dy*.042,.0054,size)
  }
  label(b,estate?ink:white,tach?'RPM':'MPH',x,-.022,.005,.007)
  if(!tach)return
  label(b,estate?ink:white,'X1000',x,-.033,.005,.0046)
  const span=estate ? .24 : .20
  for(let i=0;i<8;i++){
    const a=dialAngle(1-span*(8-i)/8),next=dialAngle(1-span*(7-i)/8)
    b.line(estate?oxide:red,x+.066*Math.cos(a),.066*Math.sin(a),x+.066*Math.cos(next),.066*Math.sin(next),.005,.003)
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

function dashboard(b,estate=false) {
  // Padded dashboard lip and contrasting saddle stitch parallel to the seam.
  const lip=[[-.783,.823],[-.694,.844],[-.552,.846],[-.505,.841],[-.47,.828],[-.456,.802],[-.455,.661],[-.504,.642]]
  b.patch(estate?saddle:leather,steps(18,t=>lip.map(([z,y])=>[(t-.5)*1.536,y,z-.037*(2*t-1)**4])))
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
    b.box(estate?ash:satin,s*.739,.792,-.335,.009,.012,.876)
    if(estate){
      b.box(walnut,s*.741,.773,-.335,.009,.028,.876)
      b.box(chrome,s*.739,.757,-.335,.009,.004,.876)
    }
    b.box(shadow,s*.758,.697,-.721,.106,.337,.102)
  }
  for(let i=0;i<155;i++) {
    const x=(i-77)*.0097
    b.box(estate?stitch:thread,x,.837,-.483-.037*(x/.768)**4,.006,.001,.0013)
  }
  b.box(rim,0,.78,-.45,1.527,.009,.009)
  b.box(satin,0,.693,-.45,1.49,.018,.012)
  // Windscreen demisters, centre vents and knurled thumb wheels.
  for(const side of [-1,1]) {
    b.box(shadow,side*.335,.846,-.685,.436,.006,.044)
    for(let i=0;i<18;i++)b.box(soft,side*.335+(i-8.5)*.023,.85,-.685,.004,.005,.038)
  }
  if(estate)return estateDashboard(b)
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

// A period linear clinometer. The pointer shares the panel draw and only
// moves along X, so the scale stays aligned even on a banked corner.
function gradeMeter(b) {
  b.box(chrome,0,.062,.006,.266,.073,.009)
  b.box(ink,0,.062,.011,.26,.068,.006)
  b.box(brass,0,.062,.014,.254,.061,.002)
  b.box(face,0,.062,.016,.251,.059,.003)
  label(b,white,'GRADE',0,.082,.018,.009)
  label(b,white,'%',.031,.082,.018,.008)
  for(let j=-15;j<=15;j++){
    const major=j%5===0
    const mat=Math.abs(j)>10?red:backlit
    b.line(mat,j*.006,.053,j*.006,major ? .072 : .062,.018,major ? .002 : .001)
    if(major)label(b,white,String(Math.abs(j*2)),j*.006,.044,.018,.008)
  }
  label(b,white,'-',-.112,.06,.018,.015)
  label(b,white,'+',.112,.06,.018,.015)
  const slider=finish(0xff542c,.4,0,-4)
  b.patch(slider,[[[-.008,.072,.021],[.008,.072,.021]],[[-.0015,.061,.021],[.0015,.061,.021]]])
  b.line(slider,0,.064,0,.051,.021,.003)
}

function estateDashboard(b) {
  // Matched veneer across the glovebox and fitted return strips at the doors.
  b.box(walnut,0,.732,-.447,1.502,.165,.026)
  for(const y of [.658,.805]){
    b.box(ash,0,y,-.435,1.501,.011,.006)
    b.box(chrome,0,y+.006,-.434,1.501,.002,.006)
  }
  b.box(shadow,.378,.72,-.434,.389,.117,.004)
  b.box(walnut,.378,.72,-.432,.385,.113,.004)
  b.box(satin,.378,.757,-.427,.082,.021,.01)
  b.box(chrome,.378,.763,-.422,.084,.008,.006)
  label(b,ivory,'ASTRA',.378,.71,-.428,.015)
  // Squared rubber crash pad and bevelled metal return around the two clocks.
  const hood=[[-.26,.669],[-.26,.873],[-.256,.889],[-.242,.9],[.242,.9],
    [.256,.889],[.26,.873],[.26,.669]]
  b.patch(rubber,hood.map(([x,y])=>[[-.4+x,y-.058,-.686],[-.4+x,y,-.555],
    [-.4+x,y,-.429],[-.4+x*.98,y-.007,-.412],[-.4+x*.96,y-.016,-.413]]))
  b.frame=cluster
  b.box(rubber,0,-.001,-.028,.509,.218,.05)
  b.box(chrome,0,-.001,-.007,.5,.21,.012)
  b.box(ash,0,-.001,-.003,.493,.203,.008)
  b.box(walnut,0,-.001,0,.477,.187,.004)
  // Horizontal louvres with a bright thumb tab at the centre of each run.
  function vent(x,y,z,w){
    b.box(chrome,x,y,z,w,.111,.012)
    b.box(shadow,x,y,z+.007,w-.005,.105,.006)
    for(let i=-3;i<=3;i++)b.box(trim,x,y+.013*i,z+.011,w-.009,.006,.01)
    b.box(bright,x,y,z+.018,.023,.005,.005)
  }
  for(const s of [-1,1]){
    vent(s*.20,0,.005,.061)
    for(const y of [-.08,.078]){
      const x=s*.223
      b.dial(x,y,[[.005,.002],[.004,.004,chrome],[.0001,.004,satin]],12)
      b.line(shadow,x-.002,y-.002,x+.002,y+.002,.0044,.0012)
    }
  }
  b.box(brass,0,.046,.003,.068,.097,.006)
  b.frame=gaugeFrame
  instrument(b,-spacing/dialScale,true,true)
  instrument(b,spacing/dialScale,false,true)
  b.frame=cluster.clone().multiply(new T.Matrix4().makeTranslation(0,.026,0))
  speedWindow(b)
  b.frame=null
  vent(.665,.733,-.432,.121)

  // Above the five radio presets sit a glass dial with an FM scale,
  // concentric chrome knobs and a red tuning hairline.
  b.frame=new T.Matrix4().makeRotationX(-.32).setPosition(.009,.734,-.412)
  b.box(rubber,0,0,-.026,.292,.221,.064)
  b.box(ash,0,0,.005,.282,.211,.007)
  gradeMeter(b)
  b.box(chrome,0,-.036,.01,.266,.111,.008)
  b.box(trim,0,-.036,.014,.259,.104,.006)
  b.box(shadow,0,-.018,.018,.161,.052,.006)
  for(let j=0;j<=20;j++){
    const x=(j-10)*.006
    b.line(white,x,-.013,x,j%5===0 ? .002 : -.005,.022,.0012)
    if(j%5===0)label(b,white,String(88+j),x,-.021,.022,.008)
  }
  label(b,backlit,'FM',0,-.034,.022,.007)
  b.line(red,.016,.005,.016,-.04,.023,.002)
  for(let i=-2;i<=2;i++){
    b.box(rubber,i*.03,-.061,.028,.028,.024,.022)
    b.box(rim,i*.03,-.055,.039,.027,.004,.004)
  }
  for(const x of [-.103,.103]){
    b.dial(x,-.033,[[.022,.017],[.022,.024,satin],[.02,.026,chrome],
      [.018,.028,shadow],[.018,.044,rubber],[.016,.047,chrome],[.013,.047,rim],[.0001,.048,trim]],32)
    b.line(ivory,x,-.027,x,-.021,.049,.002)
  }
  b.frame=null
}

const grille=finish(0x17181c,.31,.24)
function needle(b) {
  b.patch(pointer,[[[-.0032,-.015,.008],[.0032,-.015,.008]],[[-.0012,.061,.008],[.0012,.061,.008]]])
  b.dial(0,0,[[.012,.008],[.012,.013,trim],[.009,.015,rim],[.0001,.015,shadow]],24)
}

function wheelCover(b,estate=false) {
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
  b.patch(estate?saddle:leather,steps(count,section))
  if(!estate)b.patch(thread,[-.011,.011].map(t=>section(t).map(([x,y,z])=>[x*1.005,y*1.005,z*1.035])))
  for(let i=0;i<count;i++) {
    const a=i*2*pi/count
    const point=(theta,r)=>[Math.sin(theta)*r,Math.cos(theta)*r]
    b.line(estate?stitch:thread,...point(a,.156),...point(a+.037,.158),.0228,.0012)
  }
  if(estate){
    b.box(chrome,0,0,.009,.299,.032,.008)
    b.box(walnut,0,0,.013,.295,.025,.005)
    b.dial(0,0,[[.062,.008],[.059,.025,rubber],[.056,.03,chrome],[.052,.032,ash],
      [.049,.032,brass],[.047,.033,walnut],[.0001,.033,walnut]],48)
    label(b,ivory,'ASTRA',0,0,.034,.014)
    return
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
  // Anti-glare silvering preserves the dim road while compressing reflected
  // headlight peaks. Use the existing rear-view texture and render cadence.
  mesh.material.onBeforeCompile=shader=>{
    shader.uniforms.cabNight=night
    shader.fragmentShader='uniform float cabNight;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float peak=max(max(diffuseColor.r,diffuseColor.g),diffuseColor.b);
      vec3 silver=vec3(.88,.95,1.)/(1.+.95*max(peak-.28,0.));
      diffuseColor.rgb*=mix(vec3(1.),silver,cabNight);
    `)
  }
  mesh.name='Driver mirror'
  return mesh
}

export function createCockpit() {
  const object=new T.Group()
  object.name='Cockpit'
  const digits=new Int32Array(3)
  const roadLight=object.userData.roadLight=new T.Vector3()
  const lights={digits:{value:digits},accent:{value:new T.Color()},driveMode:{value:4},grade:{value:0},
    cabNight:night,roadLight:{value:roadLight},wheelUp:{value:new T.Vector2()},needleAxes:{value:new T.Vector4()}}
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
  const panel=shell.mesh(material,'Instrument panel')
  object.add(panel,dials,speedometer,cover,mirror)
  const standard={panel:panel.geometry,cover:cover.geometry,material}
  let estate,lastVariant=-1,lastSpeed=-1,gear=0
  function update(speed,steering,variant,time,roadPitch=0) {
    const mph=Math.abs(speed)*2.236936
    const displayed=Math.round(mph)
    if(displayed!==lastSpeed){
      digits[0]=displayed>=100?segments[Math.floor(displayed/100)]:0
      digits[1]=displayed>=10?segments[Math.floor(displayed/10)%10]:0
      digits[2]=segments[displayed%10]
      lastSpeed=displayed
    }
    if(variant!==lastVariant){
      // Keep the same five meshes, including the live mirror target. Build
      // the alternate trim once, only on the first drive in an estate.
      if(variant===2&&!estate){
        const dash=new Batch(),wheel=new Batch()
        dashboard(dash,true)
        wheelCover(wheel,true)
        estate={panel:dash.geometry(),cover:wheel.geometry(),material:interiorMaterial(lights)}
        estate.material.defines.ASTRA_ESTATE=1
      }
      const kit=variant===2?estate:standard
      panel.geometry=kit.panel
      cover.geometry=kit.cover
      panel.material=cover.material=dials.material=speedometer.material=kit.material
      lights.accent.value.setHex(accents[variant])
      const {x,y,z,yaw}=mirrorPose(variant)
      mirror.position.set(x,y,z)
      mirror.rotation.y=yaw
      lastVariant=variant
      gear=0
    }
    if(variant===2)lights.grade.value=T.MathUtils.clamp(Math.tan(roadPitch),-.30,.30)
    lights.driveMode.value=Math.abs(speed)<.1?4:speed<0?3:5
    const wheel=object.parent?.getObjectByName('Steering wheel')
    cover.rotation.z=wheel ? wheel.rotation.z : -steering*2.5/(1+.06*Math.abs(speed))
    gear=nextGear(variant,speed,gear)
    const rpm=engineRPM(variant,speed,gear,time)
    dials.rotation.z=dialAngle(Math.min(1,rpm/(variant===2?5000:8000)))-pi/2
    speedometer.rotation.z=dialAngle(Math.min(1,mph/120))-pi/2
    if(night.value>0){
      passingLight(object,roadLight)
      lights.wheelUp.value.set(Math.sin(cover.rotation.z),Math.cos(cover.rotation.z))
      lights.needleAxes.value.set(-Math.sin(dials.rotation.z),Math.cos(dials.rotation.z),
        -Math.sin(speedometer.rotation.z),Math.cos(speedometer.rotation.z))
    }
  }
  update(0,0,0,0)
  return {object,update}
}
