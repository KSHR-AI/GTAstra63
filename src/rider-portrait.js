import {BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, MathUtils, Mesh,
  SphereGeometry, TorusGeometry, BoxGeometry} from 'three'
import {person} from './person.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {jacketMaterial, surfaces} from './character-surface.js'

const {sin,cos,PI,abs,exp}=Math
const {smoothstep}=MathUtils
const bell=(x,y=0)=>exp(-x*x-y*y)
const tag=name=>Math.round(surfaces[name][1]*255)

// A closed ring with a varying height around its circumference. Radius and
// elevation are in millimetres, angle zero faces the front of the actor.
function rings(rows,n,sample){
  const xyz=[],shade=[],indices=[]
  for(const [j,row] of rows.entries()){
    for(let i=0;i<n;i++){
      const [x,y,z,l]=sample(row,i*2*PI/n,i)
      xyz.push(.001*x,.001*y,.001*z)
      shade.push(l,l,l)
      if(j){
        const p=(j-1)*n+i,q=(j-1)*n+(i+1)%n
        indices.push(p,p+n,q+n,p,q+n,q)
      }
    }
  }
  const g=new BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position',new Float32BufferAttribute(xyz,3))
  g.setAttribute('color',new Float32BufferAttribute(shade,3))
  g.computeVertexNormals()
  return g
}

function neck(source,moth){
  // Keep the jacket, remove only the original neck from this private copy.
  const garment=source.clone()
  const {surface}=garment.attributes
  const keep=source.index.array.filter(i=>Math.round(surface.getY(i)*255)!==tag('skin'))
  garment.setIndex(new BufferAttribute(keep,1))
  const skin=rings([
    [554,89,85,0,.25],[573,79,74,-6,.29],[589,67,67,-11,.44],
    [601,60,60,-12,.51],[613,58,58,-14,.57],[623,57,57,-17,.56],
    [637,56,57,-20,.43],[658,59,61,-26,.36],[684,62,65,-31,.39],
    [704,61,61,-35,.31],[723,43,41,-36,.22]
  ],32,([y,w,d,z,light],a)=>{
    const u=Math.min(a,2*PI-a),rise=smoothstep(y,562,696)
    const tendon=bell((u-.63-.93*rise)/.28)
    const throat=bell(u/.43,(y-615)/7)
    const back=bell((u-PI)/1.17)
    const line=bell((u-.37-.93*rise)/.21)
    const r=5*tendon+4*throat+back*(12-16*rise)
    const l=light*(1+.21*tendon-.18*line-.26*back-.38*rise*cos(a))
    return [(w+r)*sin(a)*(moth?1:.94),y,z-(d+r)*cos(a),l]
  })
  // Turn the ribbed inside of the collar down around the base of the
  // throat. Leave a shallow V at the zip and more height at the nape.
  const collar=rings([[551,108,.46],[569,121,.52],[577,125,.76],[582,125,1],
    [591,118,.83],[596,116,1.1],[601,111,1.18],[603,104,.88],
    [600,94,.48],[592,79,.22],[583,60,.13]],36,([level,r,l],a)=>{
    const side=1-cos(a),gap=bell(side/.09)
    const h=smoothstep(level,553,603)
    const lift=h*(side*10-12*gap+1.7*sin(5*a))
    return [r*sin(a),level+lift,-12-.94*r*cos(a),l*(1-.44*gap)]
  })
  return mergeGeometries([garment,finished(skin,'skin',moth?0xbd8060:0xe1a281),
    finished(collar,'knit',moth?0x2b3945:0x64333c)])
}

// Reuse the already-built high resolution topology and expression deltas.
// The player has a separate hair surface packed at the end of the mesh.
// Copy just the facial vertices, leaving the shared buffers untouched.
function portrait(moth){
  const source=person().getObjectByName('head').children.find(m=>m.isMesh).geometry
  const g=new BufferGeometry()
  const surface=source.attributes.surface
  let n=0
  while(n<surface.count&&Math.round(surface.getY(n)*255)!==tag('curl'))n++
  function copy(attr){
    const result=new BufferAttribute(attr.array.slice(0,n*attr.itemSize),attr.itemSize,attr.normalized)
    result.name=attr.name
    return result
  }
  for(const key of ['position','color','uv','surface'])g.setAttribute(key,copy(source.attributes[key]))
  g.setIndex(new BufferAttribute(source.index.array.filter(i=>i<n),1))
  const poses=g.morphAttributes.position=source.morphAttributes.position.map(copy)
  const {position:p,color:rgb}=g.attributes
  const base=new Color(moth?0xbd8060:0xe1a281),pigment=new Color(moth?0x281d20:0x54231a)
  const original=new Color(0xb47659)
  const tone=new Color(base.r/original.r,base.g/original.g,base.b/original.b)
  const tint=new Color(),plain=new Color(),lip=new Color(1.39,1.06,1.09),iris=new Color(.74,1.81,1.47)
  for(let i=0;i<n;i++){
    const kind=Math.round(surface.getY(i)*255)
    const x=p.getX(i)*1000,y=p.getY(i)*1000,z=-p.getZ(i)*1000
    const u=abs(x),side=Math.sign(x)
    const jaw=1-smoothstep(y,20,90),front=smoothstep(z,12,75)
    const cheek=bell((u-56)/32,(y-100)/24)
    const nose=bell(u/19,(y-99)/15)
    const hollow=bell((u-41)/28,(y-131)/12)
    const mouth=bell(u/39,(y-55)/18)
    // Moth has a heavier jaw and aquiline profile, Crumb a high
    // cheek, short raised nose, wider mouth and softly pointed chin.
    const width=moth?1.02-.043*jaw:.982-.18*jaw
    const spread=front*(moth?-.5:1.3)*bell((u-41)/29,(y-135)/25)
    const across=x*(width+(moth?0:.078)*mouth)+side*spread+(moth?.63:-.46)*mouth
    const height=y-(moth?3:-3)*jaw+front*((moth?-1.2:2)*nose+1.4*mouth+
      (moth?0:3.3)*bell((u-51)/29,(y-150)/11))
    const depth=z+front*((moth?2:-4)*nose+(moth?3:5)*cheek+
      (moth?2:4)*mouth-1.2*hollow+(moth?3:1)*bell(u/30,(y-23)/12))
    p.setXYZ(i,across*.001,height*.001,-depth*.001)
    // Translate all three targets with their corresponding rest vertex.
    for(const pose of poses)pose.setXYZ(i,pose.getX(i)+.001*(across-x),
      pose.getY(i)+.001*(height-y),pose.getZ(i)-.001*(depth-z))
    tint.fromBufferAttribute(rgb,i)
    if(kind===tag('skin')){
      tint.multiply(tone)
      if(!moth)g.attributes.surface.setW(i,.13)
      const noise=sin(17*x+19*y)*cos(14*x-y)
      if(moth){
        const whiskers=bell(u/32,(y-69+.18*u)/6)*(1-.55*bell(u/6))
        const beard=smoothstep(54+u*.46+2*sin(.27*x)-y,2,23)*(1-.74*bell(u/32,(y-53)/20))
        const fade=smoothstep(u,74,103)*(1-smoothstep(y,91,137))
        tint.lerp(pigment,(.78+.09*noise)*Math.max(whiskers,beard,fade))
      }else{
        plain.copy(base).multiplyScalar(.83+.046*noise-.22*bell(u/22,(y-37)/7))
        const blend=1-smoothstep(y,60+u*.16,79+u*.16)
        tint.lerp(plain,blend*(.62+.38*front))
        tint.lerp(pigment,Math.max(0,noise-.56)*cheek)
      }
      tint.multiplyScalar(1-.33*smoothstep(y,151,187)-.22*(1-smoothstep(y,4,20)))
    }else if(kind===tag('ear'))tint.multiply(tone)
    else if(kind===tag('lip')&&!moth)tint.multiply(lip)
    else if(kind===tag('iris')&&!moth)tint.multiply(iris)
    rgb.setXYZ(i,tint.r,tint.g,tint.b)
  }
  g.computeVertexNormals()
  const scratch=new BufferGeometry().setIndex(g.index)
  g.morphAttributes.normal=poses.map(pose=>{
    scratch.setAttribute('position',pose)
    scratch.computeVertexNormals()
    return scratch.attributes.normal.clone()
  })
  return g
}

// Pack rider accessories into the same surface channels as the garments.
export function finished(g,kind,paint){
  const {position:p}=g.attributes,n=p.count
  const c=new Color(paint),rgb=[],uv=[],surface=[]
  const data=surfaces[kind].map(x=>Math.round(255*x))
  for(let i=0;i<n;i++){
    const l=g.attributes.color?.getX(i)??1
    rgb.push(c.r*l,c.g*l,c.b*l)
    uv.push((p.getX(i)+.72*p.getZ(i))*3.55,(p.getY(i)-.35*p.getZ(i))*3.55)
    surface.push(...data)
  }
  g.setAttribute('surface',new BufferAttribute(new Uint8Array(surface),4,true))
  g.setAttribute('color',new Float32BufferAttribute(rgb,3))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  return g
}

// Short swept curls for Moth, a tucked wave framing each side of Crumb's
// face. Follow the skull under the brim and draw the ends into the nape.
function hair(moth){
  const xyz=[],indices=[],shade=[]
  const locks=moth?39:43
  for(let i=0;i<locks;i++){
    const a=.91+(2*PI-1.82)*i/(locks-1)
    const side=a<PI?1:-1,d=Math.min(a,2*PI-a)
    if(d>1.4&&d<1.9)continue
    const behind=smoothstep(d,1.55,2.09)
    const temple=bell((d-1.18)/.19)
    const ear=bell((d-1.62)/.24)
    const wave=sin(47*i)*.5+.5
    const length=moth?.028+.048*temple+.105*behind+.015*wave:
      .034+.102*temple+.188*behind+.023*wave
    const root=.186+.012*cos(a)
    const width=.009+.004*wave
    for(let j=0;j<=8;j++){
      const t=j/8
      const bend=sin(PI*t)
      const drift=moth?.084*sin(7*t+i):.11*sin(6*t+d)+.18*t
      const b=a+side*drift*t
      const y=root-t*length
      const r=.101+.008*bend-.018*ear*t+.005*sin(8*t+4*d)*bend-
        (moth?.018:.008)*t*t*behind+.007*wave*bend
      const rx=r*sin(b),rz=.005-1.07*r*cos(b)
      const w=width*(.65+.41*bend-.53*t**5)
      const n=5,first=xyz.length/3-n
      for(let k=0;k<n;k++){
        const u=2*PI*k/n
        const x=w*sin(u),z=w*cos(u)*.8
        xyz.push(rx+x*cos(b)+z*sin(b),y,rz+x*sin(b)-z*cos(b))
        const l=(.62+.48*bend+.13*t)*(.68+.45*wave+.37*cos(u))
        shade.push(l,l,l)
        if(j){
          const p=first+k,q=first+(k+1)%n
          indices.push(p,q+n,p+n,p,q,q+n)
        }
      }
    }
  }
  const g=new BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position',new Float32BufferAttribute(xyz,3))
  g.setAttribute('color',new Float32BufferAttribute(shade,3))
  g.computeVertexNormals()
  return finished(g,'curl',moth?0x302424:0x663225)
}

function hat(moth,cap,detail){
  const rows=[[89,172,.19],[115,166,.38],[124,170,.72],[126,177,1],
    [125,183,.88],[127,186,1],[127,208,1],[125,215,.86],[118,218,.46],
    [116,220,.72],[118,234,.94],[113,254,1],[103,273,.97],
    [86,290,1],[58,303,.92],[27,310,.86],[0,309,.5]]
  const parts=[]
  const wool=rings(detail?rows:rows.filter((_,i)=>i%2===0),detail?96:24,([r,y,tone],a,i)=>{
    const roll=smoothstep(y,212,304),rib=detail?(i%2?1:-1):0
    const dart=roll*bell(sin(3*a)*7)
    const radius=r+(rib-3*dart+1.5*sin(5*a+19*y/1000)+(detail?0:8))*smoothstep(r,0,70)
    const lift=(18*cos(a)+5*sin(3*a))*(1-roll)
    return [radius*sin(a),y+lift+(moth?0:14*roll),4+(moth?23:37)*roll-radius*1.13*cos(a),
      tone*(.96+rib*.178-.36*dart+.054*sin(6*a+31*y/1000))]
  })
  parts.push(finished(wool,'cotton',cap))
  if(!detail)return wool
  const lining=rings([[52,74],[85,96],[112,105],[150,108],[210,108]],32,([y,r],a)=>{
    const u=Math.min(a,2*PI-a),h=smoothstep(y,55,210)
    const trim=1-smoothstep(u,.86,1.32)+.57*bell((u-1.59)/.29)+.24*bell((u-1.88)/.31)
    const height=y+(135*Math.min(1,trim))*(1-h)
    const radius=r+(110-r)*Math.min(1,trim)
    return [radius*sin(a),height,6-1.09*radius*cos(a),.56+.25*h]
  })
  parts.push(finished(lining,'curl',moth?0x281d1a:0x502519),hair(moth))
  for(const s of [-1,1]){
    if(moth)parts.push(finished(new SphereGeometry(.005,8,6).translate(s*.111,.083,0),'hardware',0xcab586))
    else parts.push(finished(new TorusGeometry(.015,.0028,6,18).rotateY(1.3)
      .translate(s*.114,.072,.003),'hardware',0xe6ae58))
  }
  // A woven label above the left temple. Moth's sound bars, Crumb's loaf.
  const angle=1.12
  function tagPiece(color,x,y,w,h,z){
    const piece=new BoxGeometry(w,h,.002).translate(x,y,z).rotateY(angle)
    parts.push(finished(piece,'cotton',color))
  }
  tagPiece(0x272832,0,.199,.04,.039,-.132)
  tagPiece(0xead6ad,0,.2,.035,.035,-.134)
  if(moth){
    for(let i=-2;i<=2;i++)tagPiece(0x2b3945,i*.005,.2,.0025,.022-.007*abs(i),-.136)
  }else{
    tagPiece(0x723c32,0,.2,.023,.011,-.136)
    for(let i=-1;i<=1;i++)tagPiece(0xead6ad,i*.006,.204,.002,.007,-.138)
  }
  return mergeGeometries(parts)
}

// The crowd shares its three LOD caches. Swap only this rider's closest
// meshes after each range transition, before the rigid batch is selected.
export function riderPortrait(head,chest,moth,cap){
  const far=hat(moth,cap,false)
  const wool=new Mesh(far,jacketMaterial())
  wool.name='Watch cap'
  wool.receiveShadow=true
  head.add(wool)
  const face=head.children.find(o=>o.isMesh),coat=chest.children.find(o=>o.isMesh)
  let close
  return ()=>{
    if(!face.geometry.attributes.surface){
      wool.geometry=far
      return
    }
    if(face.geometry===close?.face)return
    close??={face:portrait(moth),coat:neck(coat.geometry,moth),hat:hat(moth,cap,true)}
    wool.geometry=close.hat
    face.geometry=close.face
    coat.geometry=close.coat
  }
}
