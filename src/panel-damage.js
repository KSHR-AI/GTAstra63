import { BufferAttribute, BufferGeometry, MathUtils } from 'three'
import { axle, radius } from './car-model.js'

// The original panel coordinates stay attached to the bent metal. In
// particular this keeps the registration, timber and lens optics aligned.
// Three selects USE_COLOR_ALPHA only for the four-channel damaged meshes.
export function panelWear(shader) {
  shader.vertexShader=`
    #ifdef USE_COLOR_ALPHA
      attribute vec3 factoryPanel;
    #endif
  `+shader.vertexShader.replace('vPanel = position;',`
    #ifdef USE_COLOR_ALPHA
      vPanel = factoryPanel;
    #else
      vPanel = position;
    #endif
  `)
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    #ifdef USE_COLOR_ALPHA
      diffuseColor.a = opacity;
    #endif
  `).replace('float roughnessFactor = vFinish.x + dirt*.38;',`
    float roughnessFactor = vFinish.x + dirt*.38;
    #ifdef USE_COLOR_ALPHA
      float scar = vColor.a;
      float bare = 0.;
      if (scar>.035) {
        // Abrasion follows the slide. Long gouges cut through a broader
        // smear of dull primer. Fade out the thin scratches at distance.
        float u = vPanel.x+vPanel.z;
        float v = vPanel.y+.054*u+.013*sin(8.*u+vPanel.y*3.);
        float patchGrain = panelGrain(vec3(10.*u,36.*v,8.*vPanel.z));
        float streak = panelGrain(vec3(6.*u,174.*v,4.*vPanel.x));
        float nick = mix(.5,streak,1.-smoothstep(.006,.024,footprint));
        float cut = .51*patchGrain+.64*nick+.25*(grain-.5)+scar*.53;
        cut *= smoothstep(.02,.24,scar);
        float rim = smoothstep(.83,.94,cut);
        bare = smoothstep(1.036,1.108,cut);
        // Optical lenses and the plate acquire dust, but retain their
        // own colours, including when the brake and marker lamps light.
        if (vFinish.z>.0 || (vFinish.z< -1.5 && vFinish.z> -5.5)) {
          rim *= .20;
          bare = 0.;
        }
        bool wood = vFinish.z< -5.5 && vFinish.z> -7.5;
        vec3 alloy = wood ? vec3(.83,.57,.31) : vec3(.62,.655,.67);
        vec3 exposed = mix(vec3(.031,.026,.024),alloy*(.42+.92*nick),bare);
        diffuseColor.rgb = mix(diffuseColor.rgb*(1.-scar*.34),exposed,rim);
        roughnessFactor = mix(roughnessFactor,.78-.43*bare,max(scar*.79,rim));
        occlusion *= 1.-.29*scar;
        enamel = enamel && rim<.55;
        if (wood) bare = 0.;
      }
    #endif
  `).replace('float metalnessFactor = vFinish.y;',`
    float metalnessFactor = vFinish.y;
    #ifdef USE_COLOR_ALPHA
      metalnessFactor = mix(metalnessFactor,.73,bare);
    #endif
  `)
}

const {smoothstep,clamp}=MathUtils
const originals=new WeakMap()

function contact({x,z,force}) {
  const end=Math.abs(z)>1.92
  return {
    end, sign:Math.sign(end?z:x),
    centre:end?clamp(x,-.82,.82):z,
    span:(end ? .50 : .56)+force*.54,
    force,
  }
}

// Split long edges only where they could cross a dent. All the mesh's
// adjacent faces must agree to split an edge, including on narrow strips
// of brightwork. Reuse its midpoint so the normals still meet smoothly.
function refine(source,marks,ox,oz,step) {
  const {position,color,finish}=source.attributes
  const p=Array.from(position.array),t=source.index.array
  const edges=new Map(),indices=[],parent=[]
  function length(a,b) {
    const x=p[a*3],y=p[a*3+1],z=p[a*3+2]
    const u=p[b*3],v=p[b*3+1],w=p[b*3+2]
    const size=Math.max(Math.abs(x-u),Math.abs(y-v),Math.abs(z-w))
    if(Math.min(y,v)>1.03)return 0
    // The raised lettering clears the plate face by only two millimetres.
    const plate=step<.1 && Math.max(Math.abs(x),Math.abs(u))<.25 &&
      Math.min(z,w)>2.19 && Math.min(y,v)>.49 && Math.max(y,v)<.76
    if(size<(plate ? .04 : step))return 0
    // The lower apron and floor pan need fewer cuts than the upper
    // deck, whose silhouette and reflections resolve much tighter folds.
    if(!plate && Math.min(y,v)<.7 && Math.min(Math.abs(z+oz),Math.abs(w+oz))>2.05 && size<.118)return 0
    if(Math.max(Math.abs(x+ox),Math.abs(u+ox))<.745 && Math.max(y,v)<.68 && size<.20 &&
      Math.max(Math.abs(z+oz),Math.abs(w+oz))<2.14)return 0
    for(const m of marks) {
      const lo=m.end?x+ox:z+oz,hi=m.end?u+ox:w+oz
      if(Math.min(lo,hi)>m.centre+m.span || Math.max(lo,hi)<m.centre-m.span)continue
      if(m.end ? Math.max(z*m.sign,w*m.sign)+oz*m.sign>1.22 :
        Math.max(x*m.sign,u*m.sign)+ox*m.sign>.79)return size
    }
    return 0
  }
  function face(a,b,c,ab,bc,ca) {
    if(!ab && !bc && !ca) {
      indices.push(a,b,c)
      return
    }
    // Cycle the longest edge to AB without reversing the winding.
    if(bc>ab && bc>=ca) [a,b,c,bc,ca]=[b,c,a,ca,ab]
    else if(ca>ab && ca>bc) [a,b,c,bc,ca]=[c,a,b,ab,bc]
    const key=Math.min(a,b)*1048576+Math.max(a,b)
    let d=edges.get(key)
    if(d===undefined) {
      d=p.length/3
      edges.set(key,d)
      parent.push(parent[a]??a)
      for(let j=0;j<3;j++)p.push((p[3*a+j]+p[3*b+j])*.5)
    }
    const dc=length(d,c)
    face(a,d,c,length(a,d),dc,ca)
    face(d,b,c,length(d,b),bc,dc)
  }
  parent.length=position.count
  for(let i=0;i<t.length;i+=3) {
    const a=t[i],b=t[i+1],c=t[i+2]
    face(a,b,c,length(a,b),length(b,c),length(c,a))
  }
  const g=new BufferGeometry()
  const n=p.length/3,rgba=step<.1?4:3
  const colors=new BufferAttribute(new Float32Array(n*rgba),rgba)
  const finishes=new BufferAttribute(new Float32Array(n*3),3)
  // Each original patch has one constant colour and finish tag.
  for(let i=0;i<n;i++){
    const j=parent[i]??i
    colors.setXYZ(i,color.getX(j),color.getY(j),color.getZ(j))
    finishes.copyAt(i,finish,j)
  }
  g.setIndex(indices)
  g.setAttribute('position',new BufferAttribute(new Float32Array(p),3))
  if(rgba===4)g.setAttribute('factoryPanel',g.attributes.position.clone())
  g.setAttribute('color',colors)
  g.setAttribute('finish',finishes)
  return g
}

function crush(g,marks,ox,oz,estate) {
  const {position:p,color}=g.attributes
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)+ox,y=p.getY(i),z=p.getZ(i)+oz
    if(y>1.03)continue
    const along=Math.abs(z),wide=Math.abs(x)
    const arch=Math.hypot(along-axle,Math.max(y-radius,0))
    // Leave a running clearance at full droop and keep the glass seals
    // fixed. The estate's tailgate has only a short lip below its glass.
    const well=smoothstep(wide,.57,.715)
    const height=y-.52
    let dx=0,dy=0,dz=0,wear=0
    for(const m of marks){
      const u=(m.end?x:z)-m.centre
      if(Math.abs(u)>=m.span)continue
      const w=(1-smoothstep(Math.abs(u),0,m.span))*m.force
      if(m.end){
        if(z*m.sign<1.22)continue
        const back=z>0
        const deck=back?(estate?2.004:1.68):1.22
        const top=smoothstep(y,.57,.87)
        const start=1.38+top*(deck-1.38)
        const depth=smoothstep(along,start,2.16)
        const crest=back?(estate?2.09:1.97):1.79
        const buckle=along-crest+.188*u-.109*Math.abs(u)
        const ridge=Math.max(0,1-Math.abs(buckle)/(back ? .17 : .31))*smoothstep(along,start,start+.086)
        const fold=Math.abs(u+.32*height-.087)
        const lip=1-smoothstep(y,.41,.55)
        const crease=lip*Math.max(0,1-fold/.155)
        const stroke=w*(1-well*(1-smoothstep(arch,.366,.87)))
        const press=stroke*depth*(1-.43*top)
        const dent=press*((back ? .263 : .334)+.052*crease-.087*height)
        if(dent>Math.abs(dz)){
          dz=-m.sign*dent
          dy=stroke*(top*(ridge*ridge*(back ? .101 : .182)-.067*depth)
            +depth*(.041*crease-.034-.028*u))
        }
        // The hood buckles above a bumper impact. Keep exposed metal
        // mostly on the direct contact and the sharpest part of the fold.
        const abrasion=back ? ridge*.78 : ridge*ridge*.46
        wear=Math.max(wear,stroke*(depth*(.97-.69*top+.24*crease)+abrasion*top))
      }else{
        if(x*m.sign<.79 || y>.86)continue
        const shoulder=1-smoothstep(Math.abs(along-axle),.11,.48)
        const rise=height-.192*shoulder
        const crease=Math.max(0,1-Math.abs(rise+.19*u-.053*Math.abs(u))/.097)
        const inset=w*smoothstep(arch,.36,.447)*smoothstep(wide,.79,.90)*
          (1-smoothstep(Math.abs(rise),.05,.34))*(1-smoothstep(y,.758,.86))
        const dent=inset*(.086+.036*crease)
        if(dent>Math.abs(dx))dx=-m.sign*dent
        wear=Math.max(wear,inset*(.67+.53*crease))
      }
    }
    p.setXYZ(i,p.getX(i)+dx,p.getY(i)+dy,p.getZ(i)+dz)
    if(color.itemSize===4)color.setW(i,Math.min(1,wear))
  }
  g.computeVertexNormals()
  g.computeBoundingBox()
  g.computeBoundingSphere()
}

// Always start with the pristine mesh. Each car owns only the current
// deformation, so restoring a save and repairing never accumulate error.
export function applyPanelDamage(obj,marks) {
  const {cabin}=obj.userData
  const impacts=marks.map(contact)
  const estate=!!cabin.material.defines.ASTRA_ESTATE
  function update(mesh,step,ox=0,oz=0) {
    const original=originals.get(mesh)
    if(original){
      mesh.geometry.dispose()
      mesh.geometry=original
      originals.delete(mesh)
    }
    if(!impacts.length)return
    if(ox && !impacts.some(m=>!m.end && ox*m.sign>0 && Math.abs(m.centre)<.82+m.span))return
    originals.set(mesh,mesh.geometry)
    mesh.geometry=refine(mesh.geometry,impacts,ox,oz,step)
    crush(mesh.geometry,impacts,ox,oz,estate)
  }
  update(cabin,.078)
  for(const door of cabin.children){
    if(door.name==='Left door' || door.name==='Right door')update(door,.078,door.position.x,door.position.z)
  }
  update(obj.levels[1].object,.19)
  update(obj.levels[2].object,.36)
}
