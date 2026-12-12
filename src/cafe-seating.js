import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

const {PI,cos,sin}=Math
const walnut=0x543327,dark=0x321f1c,brass=0xd9a758,bronze=0x79502e
const claret=0x853431,wine=0x552527,ivory=0xffedcb,green=0x345850
const surface=.754

// Sections run up the outside and return down the inside of each vessel.
function turn(kit,finish,color,x,z,section,n=16){
  const points=section.map(([radius,y])=>new T.Vector2(radius,y))
  kit.add(finish,color,new T.LatheGeometry(points,n).translate(x,0,z))
}

function booth(kit,side){
  const x=u=>u*side
  const {box,cyl}=kit,z=-2.635
  // Recessed kick plate, veneered apron, brass stringing and end posts.
  box('wood',dark,x(4.427),.077,z,.714,.154,3.054)
  box('wood',walnut,x(4.408),.249,z,.775,.23,3.104)
  box('wood',dark,x(4.401),.337,z,.798,.042,3.108)
  box('brass',brass,x(4.014),.176,z,.015,.014,3.088)
  box('wood',dark,x(4.728),.801,z,.146,.905,3.104)
  box('wood',walnut,x(4.674),1.223,z,.242,.069,3.11)
  box('brass',brass,x(4.548),1.22,z,.012,.014,3.078)
  for(const end of [-1,1]){
    const u=z+1.52*end
    box('wood',walnut,x(4.654),.791,u,.244,.91,.064,0,0,-.056*side)
    box('brass',brass,x(4.681),1.251,u,.246,.032,.074)
    const pad=new RoundedBoxGeometry(.675,.138,1.536,1,.043)
    pad.translate(x(4.307),.421,z+end*.773)
    kit.add('leather',claret,pad)
    cyl('leather',wine,x(3.968),.409,z+end*.773,.005,.005,1.467,6,PI/2)
  }
  // Slightly reclined individual velvet channels with inset brass tacks.
  for(let i=-7;i<=7;i++){
    const u=z+i*.202
    const roll=new RoundedBoxGeometry(.182,.784,.203,1,.063)
    roll.rotateZ(-.102*side).translate(x(4.607),.83,u)
    kit.add('leather',i%3===0?0x903b36:0x8b3835,roll)
    cyl('brass',bronze,x(4.497),.665,u,.013,.016,.011,8,0,0,side*PI/2)
  }
}

function bentwood(kit,x,z,angle){
  // The seat faces local +X. Both rear legs continue into a single
  // steam-bent bow, with an inset heart-shaped support and a low stretcher.
  const at=([u,y,v])=>[x+u*cos(angle)+v*sin(angle),y,z-u*sin(angle)+v*cos(angle)]
  const rail=(r,points)=>{
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...at(p))))
    kit.add('wood',walnut,new T.TubeGeometry(curve,Math.ceil(points.length*1.4),r,7,false))
  }
  const leg=s=>[[-.239,.019,s*.177],[-.199,.224,s*.158],
    [-.169,.43,s*.139],[-.218,.629,s*.193],[-.239,.754,s*.204]]
  const arc=[]
  for(let i=1;i<12;i++){
    const a=i*PI/12
    arc.push([-.239-.032*sin(a),.754+.17*sin(a),-.204*cos(a)])
  }
  rail(.019,[...leg(-1),...arc,...leg(1).reverse()])
  for(const s of [-1,1]){
    rail(.018,[[.194,.019,.156*s],[.161,.252,.139*s],[.146,.412,.13*s]])
    for(const u of [-.238,.194]){
      const [a,,b]=at([u,0,s*(u<0?.177:.156)])
      kit.cyl('brass',bronze,a,.023,b,.021,.018,.046,8)
    }
  }
  rail(.014,[
    [-.191,.428,-.081],[-.207,.535,-.094],[-.221,.637,-.146],
    [-.235,.708,-.139],[-.245,.749,-.096],[-.249,.762,-.05],[-.25,.741,0],
    [-.249,.762,.05],[-.245,.749,.096],[-.235,.708,.139],
    [-.221,.637,.146],[-.207,.535,.094],[-.191,.428,.081]
  ])
  const hoop=new T.TorusGeometry(.226,.012,6,20)
  hoop.rotateX(PI/2).translate(x,.205,z)
  kit.add('wood',walnut,hoop)
  turn(kit,'wood',walnut,x,z,[[0,.381],[.205,.381],[.223,.397],[.226,.43],[.212,.442],[0,.442]],24)
  turn(kit,'brass',brass,x,z,[[.223,.404],[.225,.41]],24)
  turn(kit,'leather',0x647c69,x,z,[[.207,.437],[.209,.452],[.194,.47],[.137,.475],[0,.478]],24)
}

function bistro(kit,x,z){
  const y=surface
  turn(kit,'metal',0x293a37,x,z,[
    [0,0],[.241,0],[.246,.022],[.239,.036],[.188,.048],
    [.121,.064],[.085,.089],[.058,.159],[.043,.174],[.043,.58],
    [.056,.611],[.101,.656],[.231,.677],[.23,.693],[0,.693]
  ],20)
  turn(kit,'brass',brass,x,z,[[.246,.02],[.245,.029],[.24,.036]],20)
  turn(kit,'brass',bronze,x,z,[[.057,.153],[.062,.165],[.062,.178],[.049,.191],[.044,.209]],16)
  turn(kit,'brass',brass,x,z,[[.044,.565],[.051,.573],[.051,.596],[.047,.603]],16)
  turn(kit,'brass',brass,x,z,[[.225,.696],[.414,.695],[.429,.701],[.432,.718],[.42,.722]],32)
  turn(kit,'marble',0xf3e9d7,x,z,[[0,.716],[.427,.716],[.436,.723],[.436,.746],[.428,y],[0,y]],32)
}

function cup(kit,x,z,side,milky){
  const y=surface
  turn(kit,'ceramic',ivory,x,z,[[.03,y],[.084,y+.01],[.086,y+.016],[.039,y+.009],[0,y+.009]],16)
  turn(kit,'ceramic',green,x,z,[[.077,y+.015],[.081,y+.016]],16)
  turn(kit,'ceramic',ivory,x,z,[
    [.026,y+.008],[.028,y+.016],[.044,y+.032],[.051,y+.076],
    [.048,y+.08],[.044,y+.078],[.042,y+.053],[0,y+.01]
  ],16)
  turn(kit,'ceramic',claret,x,z,[[.0502,y+.068],[.051,y+.073]],16)
  kit.tube('ceramic',ivory,.0058,[
    [x,y+.066,z+side*.044],[x,y+.068,z+side*.061],[x,y+.061,z+side*.072],
    [x,y+.046,z+side*.072],[x,y+.033,z+side*.061],[x,y+.03,z+side*.041]
  ],6)
  turn(kit,'matte',milky?0xc18b5a:0x4b231a,x,z,[[.045,y+.071],[0,y+.071]],16)
  if(milky){
    for(let i=0;i<3;i++)for(const s of [-1,1]){
      kit.oval('matte',0xffe7bf,x+.013*(i-1),y+.071,z+s*(.012-.003*i),.014,.002,.031-.006*i,0,s*.48,0)
    }
  }
}

function pastry(kit,x,z){
  const y=surface
  turn(kit,'ceramic',ivory,x,z,[[.057,y],[.112,y+.012],[.11,y+.017],[.073,y+.009],[0,y+.009]],20)
  turn(kit,'ceramic',green,x,z,[[.102,y+.016],[.105,y+.0168]],20)
  // The rolled dough tapers at the horns and swells between folds.
  const dough=new T.TorusGeometry(1,1,8,24,2.82)
  const {position}=dough.attributes
  for(let j=0;j<=8;j++)for(let i=0;i<=24;i++){
    const t=i/24,a=(t-.5)*2.82,b=j*PI/4
    const r=(.005+.032*sin(PI*t))*(i%4===2?.82:1)
    const radial=.067+r*cos(b)
    position.setXYZ(j*25+i,x+sin(a)*radial,y+.01+r*(1+sin(b)),z-.043+cos(a)*radial)
  }
  dough.computeVertexNormals()
  kit.add('matte',0xd99141,dough)
}

function flowers(kit,x,z,variant){
  const y=surface
  turn(kit,'ceramic',variant%2?green:0xbd6652,x,z,[
    [.042,y],[.056,y+.048],[.051,y+.078],[.023,y+.107],[.021,y+.146],[0,y+.146]
  ],14)
  turn(kit,'brass',brass,x,z,[[.021,y+.133],[.023,y+.138],[.023,y+.147]],14)
  for(let i=0;i<4;i++){
    const a=i*2.4+variant,r=i===0?.013:.069
    const u=x+r*cos(a),v=z+r*sin(a),h=y+.304-i*.019
    const bend=[x+r*.46*cos(a),y+.201,z+r*.46*sin(a)]
    kit.tube('matte',0x42643f,.003,[[x,y+.142,z],bend,[u,h,v]],4)
    kit.oval('matte',i%2?0x567c4c:0x334c38,bend[0]+.024*cos(a),bend[1]+.021,bend[2]+.024*sin(a),
      .074,.014,.032,0,-a,.65)
    const bloom=new T.LatheGeometry([[0,-.014],[.021,-.002],[.035,.021],[.029,.02],[.012,.006],[0,.007]]
      .map(pair=>new T.Vector2(...pair)),12)
    const p=bloom.attributes.position
    for(let j=0;j<p.count;j++)if(p.getY(j)>.01){
      const lobe=Math.floor(j/6)%2
      p.setXYZ(j,p.getX(j)*(1-.15*lobe),p.getY(j)-.012*lobe,p.getZ(j)*(1-.15*lobe))
    }
    bloom.computeVertexNormals()
    const normals=bloom.attributes.normal
    for(let j=0;j<p.count;j+=6){
      normals.setXYZ(j,0,-1,0)
      normals.setXYZ(j+5,0,1,0)
    }
    bloom.rotateZ(-r*5).rotateY(-a).translate(u,h,v)
    const colors=variant%2?[0xe85e3d,0xf7bb59,0xe28331,0xeec881]:[0xffd19b,0xe76540,0xffbf89,0xf2ab46]
    kit.add('matte',colors[i],bloom)
    kit.cyl('matte',0xffc743,u,h+.011,v,.011,.008,.014,6)
  }
}

function placeSettings(kit,x,z,side,id){
  const y=surface
  flowers(kit,x+.035*side,z-.248+.019*(id%3),id)
  cup(kit,x-side*.221,z-.032,side,id===0||id===3)
  if(id%2===0)cup(kit,x+side*.237,z+.023,-side,false)
  else pastry(kit,x+side*.162,z+.038)
  // Folded linen and teaspoon at the aisle-side seat.
  const u=x-.182*side,v=z+.216
  kit.box('matte',ivory,u,y+.004,v,.195,.008,.11)
  kit.box('matte',0xe6c7aa,u,y+.01,v+.027,.193,.004,.051)
  kit.box('matte',claret,u,y+.013,v+.036,.19,.002,.006)
  kit.oval('metal',0xdbd3c4,u+.051*side,y+.016,v-.009,.048,.012,.029)
  kit.box('metal',0xdbd3c4,u-.025*side,y+.016,v-.009,.114,.006,.01)
  if(id===0)pastry(kit,x+side*.044,z+.218)
}

// Broad, paddle-shaped leaves in a fan. Each blade twists away from its
// midrib and develops individual ragged edges on the older outer leaves.
function windowPlant(kit,side){
  const x=side*4.054,z=-.704
  turn(kit,'ceramic',green,x,z,[
    [.168,.038],[.181,.052],[.218,.36],[.233,.379],[.233,.431],[.219,.438],[.201,.425],[.201,.37]
  ],24)
  turn(kit,'brass',bronze,x,z,[[.192,0],[.192,.027],[.182,.046],[.162,.05]],24)
  turn(kit,'brass',brass,x,z,[[.234,.388],[.234,.403]],24)
  turn(kit,'matte',dark,x,z,[[.208,.398],[0,.398]],24)
  const greens=[0x385d3c,0x456c40,0x385e48,0x527542,0x65884b]
  for(let i=0;i<12;i++){
    const a=i*2.398+side*.81,c=cos(a),s=sin(a),age=i/11
    const reach=.27+.3*age
    const y=.971-.291*age+.094*cos(8*i)
    const point=(t,w=0)=>{
      const r=reach*(.29+.71*t**1.54)
      return [x+r*c-w*s,y+t*(.891-.586*age)+sin(PI*t)*(.114+.134*age),z+.72*r*s+w*c]
    }
    kit.tube('matte',0x59703a,.009,[[x+.052*c,.39,z+.052*s],[x+.09*c,y*.55+.181,z+.07*s],point(0)],5)
    const xyz=[],colors=[],ids=[]
    // Duplicate the two sides to give the undersides their own normals
    // while keeping a single, opaque material for the whole room.
    for(const back of [false,true]){
      for(let j=0;j<=9;j++){
        const t=j/9,w=(.013+.107*sin(PI*t)**.81)*(1-.18*t)
        for(const u of [-1,-.06,.06,1]){
          const split=age>.5 && (i+j*7+u)%11===0 ? .56 : 1
          const p=point(t,w*u*split)
          p[1]-=w*(.37*Math.abs(u)+.53*u*sin(i+2*t))
          xyz.push(...p)
          const light=(back?.77:1)*(.69+.46*t)*(Math.abs(u)<.1?1.55:1)
          colors.push(light,light,light*.89)
          if(j && u!==-1){
            const n=xyz.length/3-1
            if(back)ids.push(n-5,n-1,n-4,n-4,n-1,n)
            else ids.push(n-5,n-4,n-1,n-4,n,n-1)
          }
        }
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setIndex(ids)
    kit.add('matte',greens[i%5],g)
  }
}

export function cafeSeating(kit){
  for(const side of [-1,1]){
    booth(kit,side)
    windowPlant(kit,side)
    for(const near of [true,false]){
      const id=(side>0?2:0)+(near?0:1)
      const z=near?-1.823:-3.432,x=side*3.678
      bistro(kit,x,z)
      const angle=[PI-.31,PI+.066,.09,-.28][id]
      bentwood(kit,side*[2.781,2.917,2.89,2.83][id],z+[.104,-.016,.062,-.107][id],angle)
      placeSettings(kit,x,z,side,id)
    }
  }
}
