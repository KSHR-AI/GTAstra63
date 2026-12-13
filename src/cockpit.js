import * as T from 'three'
import {doorFront,doorRear,mirrorPose} from './car-model.js'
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
const accents=[0xffae53,0x91e7ff,0xc3eead,0xffad49]
const segments=[0x3f,0x06,0x5b,0x4f,0x66,0x6d,0x7d,0x07,0x7f,0x6f]

function finish(rgb,roughness=.5,metal=0,lamp=0) {
  return [...new T.Color(rgb).toArray(),roughness,metal,lamp]
}
const leather=finish(0x393638,.55,0,-1),rubber=finish(0x22252b,.65,0,-1)
const hide=finish(0x302d2e,.46,0,-1),welt=finish(0x18191c,.45,0,-1)
const soft=finish(0x302e2d,.6),rim=finish(0x74767b,.27,.65),bright=finish(0xcecaca,.2,.83)
const trim=finish(0x212228,.32,.14),shadow=finish(0x07090d,.82),face=finish(0x10151b,.55)
const thread=finish(0xb69371,.61),satin=finish(0x514c49,.46,.58)
const white=finish(0xf7f1db,.55,0,.49),red=finish(0xfc4432,.52,0,.78)
const backlit=finish(0xe8e2d5,.36,0,2), pointer=finish(0xff451d,.27,.12,1.16)
const walnut=finish(0x794228,.34,0,-2),ash=finish(0xd5ac72,.42,0,-3)
const saddle=finish(0x664433,.7,0,-1),stitch=finish(0xd9ad77,.7)
const ivory=finish(0xffe6b4,.65,0,.19),ink=finish(0x241f20,.71),oxide=finish(0xa52312,.66)
const chrome=finish(0xede4d2,.23,.73),brass=finish(0xcca16b,.31,.57)
const slate=finish(0x283139,.51,0,-1),cream=finish(0xffefd4,.6,0,-1)
const amber=finish(0xf9a645,.46),bronze=finish(0xc29d76,.27,.74)
// The standard kit is shared with the sedan. These tags select its coupe
// upholstery while preserving the original finish channels for the sedan.
const upholstery=(mat,id)=>[...mat.slice(0,5),id]
const standardTrim={
  dash:upholstery(leather,-5),wheel:upholstery(hide,-7),door:upholstery(leather,-9),
  yarn:upholstery(thread,-8),hood:upholstery(leather,-6),
}
const estateTrim={dash:saddle,wheel:saddle,yarn:stitch,estate:true}
const roadsterTrim={dash:slate,wheel:slate,yarn:amber,roadster:true}
const steps=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))

let grainMap
function upholsteryGrain(){
  if(grainMap)return grainMap
  const size=256,cells=32
  // Periodic, irregular embossing. Store the height and both slopes so
  // mipmaps can average the relief as it recedes under the windscreen.
  let seed=23979
  const centres=Array.from({length:cells*cells*2},()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return .16+.68*(seed/4294967296)
  })
  const heights=new Float32Array(size*size)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x*cells/size,v=y*cells/size
    const bx=Math.floor(u),by=Math.floor(v)
    let closest=Infinity,next=Infinity
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const cx=bx+dx,cy=by+dy
      const index=((cy+cells)%cells*cells+(cx+cells)%cells)*2
      const d=(cx+centres[index]-u)**2+(cy+centres[index+1]-v)**2
      if(d<closest){next=closest;closest=d}
      else if(d<next)next=d
    }
    const gap=Math.sqrt(next)-Math.sqrt(closest)
    heights[y*size+x]=T.MathUtils.smoothstep(gap,.015,.39)
  }
  const pixels=new Uint8Array(size*size*4)
  const sample=(x,y)=>heights[((y+size)%size)*size+(x+size)%size]
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4
    pixels[i]=255*sample(x,y)
    pixels[i+1]=128+126*(sample(x+1,y)-sample(x-1,y))
    pixels[i+2]=128+126*(sample(x,y+1)-sample(x,y-1))
    pixels[i+3]=255
  }
  grainMap=new T.DataTexture(pixels,size,size)
  grainMap.wrapS=grainMap.wrapT=T.RepeatWrapping
  grainMap.magFilter=T.LinearFilter
  grainMap.minFilter=T.LinearMipmapLinearFilter
  grainMap.generateMipmaps=true
  grainMap.anisotropy=4
  grainMap.needsUpdate=true
  return grainMap
}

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
  // Standard kit only. Fit the coupe and sedan inserts to opposite
  // ends of the shared index buffer, keeping both variants to one draw.
  inserts=[[],[]]
  insert(variant,build){
    const common=this.indices
    this.indices=this.inserts[variant]
    build()
    this.indices=common
  }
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
      if(radius===0){
        // Finish a closed dial with one centre vertex and a triangle fan.
        const start=this.positions.length/3
        this.patch(mat,[[...last,[x,y,z]]])
        for(let i=0;i<count;i++)this.indices.push(start+i,start+i+1,start+count+1)
        return
      }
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
    const [coupe,sedan]=this.inserts
    if(coupe.length||sedan.length){
      g.setIndex(coupe.concat(this.indices,sedan))
      g.userData.trimRanges=[[0,coupe.length+this.indices.length],[coupe.length,this.indices.length+sedan.length]]
    }else g.setIndex(this.indices)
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
    shader.vertexShader=vary+`
      attribute vec3 surface;
      uniform float grade, spectrum[20];
      uniform bool radioOn, coupeCabin;
      uniform int digits[3], gearSegments;
    `+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vSurface = surface;
        vLocal = position;
        // The Alta clusters the active numerals around the centreline.
        // Retract unused segments so they cannot cover a lit stroke.
        if (coupeCabin && surface.z >= 10. && surface.z < 31.) {
          int segment = int(surface.z)-10;
          if ((digits[segment/7] & (1 << (segment%7))) == 0) transformed = vec3(0.);
          else if (digits[0] == 0) transformed.x -= digits[1] == 0 ? .024 : .012;
        } else if (surface.z >= 52.) {
          if ((gearSegments & (1 << (int(surface.z)-52))) == 0) transformed = vec3(0.);
          vSurface.z = 2.;
        } else if (surface.z >= 32.) {
          // Move the Cabrillo meter's upper edge in the console plane.
          int band = int(surface.z) - 32;
          if (radioOn && position.y > .719)
            transformed.yz += vec2(.94275,-.33349) * (.032 * spectrum[band]);
          vSurface.z = radioOn ? 2. : 6.;
        } else if (surface.z == 6. && radioOn) {
          vSurface.z = 2.;
        }
        #ifdef ASTRA_ESTATE
          // Slider travels 30 mm per ten percent of road grade.
          if (surface.z < -3.5) transformed.x += .30 * grade;
        #endif
      `)
    shader.fragmentShader=vary+`
      uniform int digits[3],driveMode;
      uniform float cabNight;
      uniform bool coupeCabin;
      uniform sampler2D upholsteryMap;
      uniform vec3 accent,roadLight;
      uniform vec2 wheelUp;
      uniform vec4 needleAxes;
      uniform mat4 cabWorld;
      vec2 upholsteryProjection(vec3 p,bool grip) {
        return grip ? p.xy+p.z*vec2(.42,.61) : vec2(p.x,p.z+.8*p.y);
      }
    `+
      shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float circuit = vSurface.z;
        // Interpolation can round even a constant tag across a triangle.
        int materialId = int(floor(.5-circuit));
        bool vinyl = coupeCabin && materialId == 5;
        bool pad = coupeCabin && materialId == 6;
        bool grip = coupeCabin && materialId == 7;
        bool yarn = coupeCabin && materialId == 8;
        bool door = coupeCabin && materialId == 9;
        bool bolster = coupeCabin && materialId == 10;
        bool upholstery = vinyl || pad || grip || door || bolster;
        if (materialId >= 5) circuit = materialId == 8 ? 0. : -1.;
        // Emboss the hide in part space. Project the slope of each pebble
        // into screen space and filter it out where the surface recedes.
        vec3 dx = dFdx(vLocal), dy = dFdy(vLocal);
        float footprint = max(length(dx),length(dy));
        float grain = 0.;
        vec2 relief = vec2(0.);
        float contact = 1.;
        float roughnessBias = 0.;
        float sheenScale = 1.;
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
        if (upholstery) {
          // Use metre-scale projections on the dash and the rotating rim.
          // Both axes use the same repeat length, in metres.
          float repeatLength = vinyl ? .070 : pad ? .124 : .092;
          vec2 uv = upholsteryProjection(vLocal,grip)/repeatLength;
          vec2 du = upholsteryProjection(dx,grip)/repeatLength;
          vec2 dv = upholsteryProjection(dy,grip)/repeatLength;
          if(door){
            uv = vec2(vLocal.z,vLocal.y+abs(vLocal.x))/.094;
            du = vec2(dx.z,dx.y+sign(vLocal.x)*dx.x)/.094;
            dv = vec2(dy.z,dy.y+sign(vLocal.x)*dy.x)/.094;
          }
          vec3 emboss = textureGrad(upholsteryMap,uv,du,dv).rgb;
          grain = (emboss.r-.62)*(vinyl ? .14 : pad ? .36 : .23);
          diffuseColor.rgb *= 1.+grain;
          vec2 slope = emboss.gb-vec2(128./255.);
          relief = vec2(dot(slope,du),dot(slope,dv))*(vinyl ? .045 : pad ? .19 : .115)
            /max(.0001,max(length(du),length(dv)));
          if (door || bolster) {
            float shoulder = smoothstep(.796,.858,vLocal.y);
            // The glovebox roll and vent returns shade the inlay at their edges.
            float ledge = smoothstep(.69,.715,vLocal.y)*(1.-smoothstep(.744,.786,vLocal.y));
            float rail = 1.-smoothstep(.001,.013,abs(vLocal.y-.799));
            diffuseColor.rgb *= door ? mix(vec3(3.6,1.21,.69),vec3(2.4,.94,.61),shoulder) : vec3(3.1,1.76,1.21);
            contact = (.62+.27*shoulder)*(1.-.29*rail);
            if(bolster)contact *= .58+.42*ledge;
            roughnessBias = .1;
            sheenScale = .51;
          } else if (vinyl) {
            float seam = -.483-.037*pow(abs(vLocal.x)/.768,4.);
            float join = 1.-smoothstep(.001,.018,abs(vLocal.z-seam));
            float windscreen = smoothstep(-.79,-.70,vLocal.z);
            float underHood = 1.-smoothstep(.255,.335,abs(vLocal.x+.4));
            contact = (.51+.49*windscreen)*(1.-.34*join)
              *(1.-.34*underHood*(1.-smoothstep(-.65,-.47,vLocal.z)));
            // A darker crash pad above a narrow, saddle-coloured roll.
            float roll = smoothstep(-.54,-.462,vLocal.z)*smoothstep(.766,.812,vLocal.y);
            diffuseColor.rgb *= mix(vec3(.36,.4,.42),vec3(6.8,1.94,.76),roll);
            float edgeShade = smoothstep(.14,.22,vLocal.x)*(1.-smoothstep(.57,.71,vLocal.x));
            contact *= .73+.22*edgeShade;
            roughnessBias = .21;
            sheenScale = .42;
          } else if (pad) {
            float lip = smoothstep(-.492,-.392,vLocal.z);
            contact = mix(.76,1.,smoothstep(.68,.89,vLocal.y))*(1.-.25*lip);
            float brow = smoothstep(-.446,-.408,vLocal.z);
            diffuseColor.rgb *= mix(vec3(.53,.54,.56),vec3(6.8,1.74,.68),brow);
            float fold=1.-smoothstep(.001,.012,abs(vLocal.z+.398));
            contact *= mix(.84,1.,brow)*(1.-.32*fold);
            roughnessBias = .137-.042*brow;
            sheenScale = .46;
          } else {
            float held = smoothstep(.41,.92,abs(vLocal.x)/.169);
            float roll = smoothstep(.155,.172,length(vLocal.xy));
            contact = mix(.58,1.,roll);
            roughnessBias = .078-.16*held*roll;
            sheenScale = .56+.48*held*roll;
            diffuseColor.rgb *= vec3(.62,.56,.52)*(1.+.13*held*roll);
            // Perforations travel with the grip. Fade at sub-pixel scale.
            vec2 cell = vLocal.xy/.005;
            cell.x += .5*mod(floor(cell.y),2.);
            float hole = 1.-smoothstep(.10,.31,length(fract(cell)-.5));
            contact *= 1.-.56*hole*held*(1.-smoothstep(.001,.0027,footprint));
          }
        } else if (circuit < -.5) {
          vec3 cell = mat3(.19,.8,.6, -.8,.36,-.48, -.6,-.48,.64)*vLocal*346.;
          vec3 seed = fract(floor(cell)*vec3(.1031,.103,.0973));
          seed += dot(seed, seed.yzx+33.33);
          vec3 fleck = fract((seed.xxy+seed.yzz)*seed.zyx)-.5;
          vec3 delta = fract(cell)-.5+.64*fleck;
          float visibility = 1.-smoothstep(.001,.0046,footprint);
          float ridge = 1.-smoothstep(.055,.39,dot(delta,delta));
          grain = (.37*(ridge-.32)+.36*fleck.x)*visibility;
          diffuseColor.rgb *= 1.+grain;
          relief = vec2(dot(delta,dx),dot(delta,dy))*(.14*visibility*ridge/max(.0001,footprint));
        } else if (circuit > 1.5) {
          int id = int(circuit+.5);
          bool on = id==2 || id==driveMode;
          if (id>=10) on = (digits[(id-10)/7] & (1 << ((id-10)%7))) != 0;
          diffuseColor.rgb *= on ? accent : vec3(.018);
          if(coupeCabin && on && id>=3)totalEmissiveRadiance += accent*(id>=10 ? .42 : .34);
          if (on) totalEmissiveRadiance += accent * (id>=10 ? mix(1.3,.56,cabNight) : mix(.74,.31,cabNight));
          else if (id<10) totalEmissiveRadiance += accent*.032*cabNight;
        } else if (yarn) {
          // Fine twisted yarn with a muted dye and a lit ridge. Fade the
          // fibres out before the stitch becomes narrower than a pixel.
          float fibre = cos(2870.*dot(vLocal,vec3(.79,.36,.49)));
          float resolve = 1.-smoothstep(.00035,.00088,footprint);
          diffuseColor.rgb *= vec3(2.,1.59,.99)*(1.+.18*fibre*resolve);
          contact = .86;
        } else {
          totalEmissiveRadiance += diffuseColor.rgb*circuit*mix(1.,.39,cabNight);
        }
      `).replace('#include <roughnessmap_fragment>','float roughnessFactor = vSurface.x + .17*grain + roughnessBias;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor = vSurface.y;')
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        normal=normalize(normal+vec3(relief,0.));
      `)
      .replace('#include <opaque_fragment>',`
        // Broad window returns in cabin coordinates. All parts share this
        // frame, even the moving wheel and needles. No reflection capture.
        vec3 eye=normalize(vViewPosition);
        float edge=1.-max(0.,dot(normal,eye));
        vec3 n=normal*mat3(viewMatrix)*mat3(cabWorld);
        vec3 ray=reflect(-eye,normal)*mat3(viewMatrix)*mat3(cabWorld);
        float front=smoothstep(.0,.27,ray.y)*smoothstep(.22,.58,-ray.z)*(1.-smoothstep(.64,.95,ray.y));
        float side=smoothstep(.44,.85,abs(ray.x))*(1.-smoothstep(.23,.62,abs(ray.y-.17)));
        float aperture=max(front,side);
        vec3 sodium=vec3(1.,.57,.23)*roadLight.z*cabNight;
        vec3 sky=mix(vec3(.064,.079,.104),vec3(.012,.021,.039),cabNight);
        vec3 reflected=vSurface.y*((.48+1.55*aperture+.78*abs(n.y))*sky+.078*sodium);
        if(circuit<-.5){
          float sheen=.055+.26*max(n.y,0.)+.28*edge*edge+.38*aperture;
          reflected+=(sky*sheen+sodium*(.013+.028*aperture))*(1.+.73*grain)*sheenScale;
        }
        if(abs(vLocal.z)<.06 && abs(vLocal.x)<.22){
          if(circuit<.5){
            // Wheel vertices rotate in their own frame. Keep the glints
            // on the upper and inner edges as the wheel passes through them.
            float h=dot(vLocal.xy,wheelUp);
            float x=dot(vLocal.xy,vec2(wheelUp.y,-wheelUp.x));
            float rim=length(vLocal.xy);
            float upper=smoothstep(-.08,.14,h);
            float across=1.-smoothstep(.015,.16,abs(x-.36*roadLight.x));
            reflected+=(sky*.4+.105*sodium*across)*upper*(.13+.87*edge);
            if(coupeCabin && vSurface.y>.2){
              // Directional return from the rolled alloy, fixed to the
              // upper window even when the drilled spokes turn.
              float rimLight = smoothstep(.018,.057,rim)*(1.-smoothstep(.119,.152,rim));
              float rimFace=1.-smoothstep(.055,.058,rim);
              float sweep=smoothstep(-.022,.036,h+.4*x);
              reflected += vec3(.125,.093,.061)*rimLight*(.23+.77*upper)*(.85+.4*aperture)*(1.-.86*rimFace);
              float inset=1.-smoothstep(.001,.003,abs(rim-.041));
              float machined=smoothstep(.039,.043,rim)*(1.-smoothstep(.054,.056,rim));
              contact *= 1.-.47*inset;
              contact *= 1.-machined*(.78-.41*sweep);
              reflected+=sky*.4*sweep*rimFace;
            }
            reflected+=accent*.023*cabNight*(1.-smoothstep(.145,.17,rim))*upper;
          }
        }else if(vLocal.x<-.235 && vLocal.x>-.565){
          vec3 p=vLocal-vec3(-.4,.781,-.387);
          vec2 dial=vec2(p.x-(p.x<0.?-.094:.094),dot(p.yz,vec2(.9341,-.35695))+.007);
          float radius=length(dial);
          float depth=dot(p.yz,vec2(.35695,.9341));
          if(coupeCabin && abs(p.x)<.036 && depth>.019 && depth<.021 && circuit<.01){
            // Amber spill on the smoked glass stays inside the bezel.
            float pool = 1.-smoothstep(.006,.043,length(vec2(p.x,dial.y-.061)));
            reflected += accent*(.004+.027*cabNight)*pool;
          }
          if(radius<.060 && abs(depth)<.019){
            if(coupeCabin){
              // The luminous ring sits between the scale and the numerals.
              float rehaut=smoothstep(.033,.048,radius);
              float well=1.-smoothstep(.048,.052,radius);
              if(circuit<.01 && vSurface.y<.1)outgoingLight*=.43+.39*rehaut;
              reflected+=accent*(.011+.049*cabNight)*rehaut*well;
              float ring=1.-smoothstep(.0003,.0018,abs(radius-.039));
              reflected+=accent*(.089+.14*cabNight)*ring;
              if(circuit>1.5)outgoingLight += vec3(.27,.23,.18)*cabNight;
              if(circuit>.01)outgoingLight += diffuseColor.rgb*.12*cabNight;
            }
            float bezel=1.-smoothstep(.002,.014,abs(radius-.052));
            reflected+=accent*cabNight*bezel*(.014+.074*vSurface.y);
            // The domed cover catches a curved strip of windscreen and
            // a moving lamp. Keep the etched scale legible in the shade.
            vec2 uv=dial/.051;
            float bevel=smoothstep(.78,1.,length(uv));
            float stripe=uv.y-.36+.27*uv.x+.28*dot(uv,uv);
            float glint=1.-smoothstep(.04,.37,abs(stripe));
            float lamp=1.-smoothstep(.07,.55,abs(uv.x-1.8*roadLight.x+.17*uv.y));
            reflected+=sky*(glint*.4+bevel*.22)+sodium*lamp*(.016+.071*glint);
            if(radius<.052){
              // A low, blurred return from the needle on the glazed dial.
              vec2 axis=p.x<0. ? needleAxes.xy : needleAxes.zw;
              vec2 ghost=dial+vec2(.001,.003);
              float gap=length(ghost-axis*clamp(dot(ghost,axis),.005,.045));
              float trace=1.-smoothstep(.0005,.006,gap);
              outgoingLight*=1.-.32*trace*(1.-cabNight);
              reflected+=vec3(.093,.012,.003)*trace*cabNight;
              #ifdef ASTRA_ESTATE
                // The original cream enamel is lit by bulbs under the lip.
                reflected+=diffuseColor.rgb*vec3(.11,.069,.025)*(.62+bezel)*cabNight;
              #else
                reflected+=accent*(.003+.009*bezel)*cabNight;
              #endif
            }
          }
        }
        if(upholstery && !grip){
          // Damp the broad solar highlight on the matte upper panels.
          outgoingLight -= reflectedLight.directSpecular*(pad ? .46 : .58);
          reflected += vec3(.011,.005,.002)*cabNight*smoothstep(.78,.876,vLocal.y);
        }
        outgoingLight=(outgoingLight+reflected)*contact;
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
  L:'060040',T:'0646 2620',E:'46060040 0333',F:'000646 0333',G:'4616050110404323',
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
function instrument(b,x,tach,{estate,roadster}){
  b.dial(x,0,estate?[
    [.080,-.008],[.080,.006,rubber],[.079,.011,satin],[.077,.014,chrome],
    [.074,.015,brass],[.072,.014,chrome],[.070,.007,rim],[.069,.005,shadow],
    [.066,.004,brass],[0,.004,ivory]
  ]:[
    [.079,-.008],[.079,.008,rubber],[.077,.012,trim],[.076,.014,rim],[.074,.015,bright],
    [.072,.014,chrome],[.071,.007,roadster?bronze:satin],[.069,.005,shadow],[.067,.004,roadster?backlit:rim],[0,.004,face]
  ],72)
  const count=tach?(estate?25:40):60
  const width=estate ? .003 : .002, size=estate ? .0105 : .0094
  for(let j=0;j<=count;j++){
    const a=dialAngle(j/count),dx=Math.cos(a),dy=Math.sin(a)
    const main=j%5===0,hot=tach && j>=(estate?19:roadster?38:33)
    const mat=estate?(hot?oxide:ink):hot?red:main?backlit:white
    const r=main ? .053 : .059
    b.line(mat,x+dx*r,dy*r,x+dx*.065,dy*.065,.0048,main ? width : .00091)
    if(main && (tach || j%10===0))label(b,mat,String(j*(tach ? .2 : 2)),x+dx*.042,dy*.042,.0054,size)
  }
  label(b,estate?ink:white,tach?'RPM':'MPH',x,-.022,.005,.007)
  if(!tach)return
  label(b,estate?ink:white,'X1000',x,-.033,.005,.0046)
  const span=estate ? .24 : roadster ? .05 : .20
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

// Fold the skin over the stock dash and sew a second strip into the
// return. Each thread follows the local curvature of the padded edge.
function binnacle(b,{estate,dash,yarn,hood:upholsteredHood}){
  const half=estate ? .273 : .282
  const hood=steps(32,t=>{
    const a=(t-.5)*pi
    const x=half*Math.sin(a)
    const y=.808+.098*Math.pow(Math.max(0,Math.cos(a)),estate ? .19 : .26)
    return [x,y]
  })
  hood[0]=[-half,.807]
  hood[32]=[half,.807]
  hood.unshift([-half,.674])
  hood.push([half,.674])
  function section([x,y],depth,fold){
    const edge=Math.max(0,Math.min(1,(Math.abs(x)-.23)/.052))
    return [-.4+x-fold*Math.sign(x)*edge,y-fold*(1.-edge*.8),depth-.013*edge]
  }
  // The aft lip returns into the shadow around the gauge plate.
  b.patch(upholsteredHood??dash,hood.map(p=>[
    section(p,-.68,.062),section(p,-.609,.006),section(p,-.523,0),
    section(p,-.455,.001),section(p,-.425,.004),section(p,-.402,.012),
    section(p,-.394,.019),section(p,-.392,.023)
  ]))
  b.patch(welt,hood.map(p=>[section(p,-.392,.023),section(p,-.391,.028),section(p,-.398,.034)]))
  b.patch(rubber,hood.map(p=>[section(p,-.398,.034),section(p,-.455,.038)]))
  for(let i=2;i<hood.length-3;i++){
    const a=hood[i],d=hood[i+1]
    const n=Math.ceil(Math.hypot(d[0]-a[0],d[1]-a[1])/.009)
    const along=t=>[a[0]+(d[0]-a[0])*t,a[1]+(d[1]-a[1])*t]
    for(let k=0;k<n;k++){
      b.patch(yarn,[along((k+.1)/n),along((k+.77)/n)].map(p=>[
        section(p,-.399,.0127),section(p,-.397,.0143)
      ]))
    }
  }
}

function dashboard(b,style,doorRanges) {
  const {estate,roadster,dash,yarn}=style
  // Padded dashboard lip and contrasting saddle stitch parallel to the seam.
  const lip=[[-.783,.823],[-.694,.844],[-.552,.846],[-.505,.841],[-.47,.828],[-.456,.802],[-.455,.661],[-.504,.642]]
  b.patch(dash,steps(18,t=>lip.map(([z,y])=>[(t-.5)*1.536,y,z-.037*(2*t-1)**4])))
  // Seal the gap to the windscreen and form the shallow defroster trough.
  b.patch(rubber,steps(30,t=>{
    const x=(t*2-1)*.804
    const h=roadster?.863+.013*(1-(2*t-1)**2):.887+.025*(1-(2*t-1)**2)
    return [[x,h,-.806],[x,h-.006,-.774],[x,roadster?.851:.862,-.734],[x,.841,-.69],[x,.794,-.65]]
  }))
  if(!roadster)for(const s of [-1,1]) {
    const start=b.positions.length
    // The rear edge becomes visible over the driver's shoulder on exit.
    // Wrap the padded lip back into the door card just before its latch.
    const end=doorRear-.024
    const section=(z,roll=0)=>[[s*.803,.893-.04*roll,z],[s*(.771+.021*roll),.882-.04*roll,z],
      [s*(.747+.039*roll),.852-.027*roll,z],[s*(.74+.041*roll),.756,z],[s*(.763+.018*roll),.705,z]]
    b.patch(style.door??leather,[...steps(8,t=>section(T.MathUtils.lerp(doorFront+.017,end-.045,t))),
      section(end-.016,.24),section(end-.005,.56),section(end,1)])
    const front=doorFront+.027,rear=end-.05,center=(front+rear)/2,width=rear-front
    b.box(estate?ash:satin,s*.739,.792,center,.009,.012,width)
    if(estate){
      b.box(walnut,s*.741,.773,center,.009,.028,width)
      b.box(chrome,s*.739,.757,center,.009,.004,width)
    }
    if(style===standardTrim)b.insert(0,()=>altaDoor(b,s,front,rear))
    doorRanges.push([start,b.positions.length])
    b.box(shadow,s*.758,.697,-.721,.106,.337,.102)
  }
  const seam=x=>-.483-.037*(x/.768)**4
  b.patch(welt,steps(32,t=>{
    const x=(t-.5)*1.516,z=seam(x)
    return [[x,.838,z-.006],[x,.837,z-.004],[x,.835,z]]
  }))
  for(let i=0;i<155;i++) {
    const x=(i-77)*.0097
    b.patch(yarn,[x-.003,x+.003].map(u=>[
      [u,.8346,seam(u)+.002],[u,.8339,seam(u)+.0035]
    ]))
  }
  if(!roadster){
    b.box(rim,0,.78,-.45,1.527,.009,.009)
    b.box(satin,0,.693,-.45,1.49,.018,.012)
  }
  // Windscreen demisters, centre vents and knurled thumb wheels.
  for(const side of [-1,1]) {
    b.box(shadow,side*.335,.846,-.685,.436,.006,.044)
    for(let i=0;i<18;i++)b.box(soft,side*.335+(i-8.5)*.023,.85,-.685,.004,.005,.038)
  }
  binnacle(b,style)
  if(estate)return estateDashboard(b)
  if(roadster)roadsterDashboard(b)
  else {
    b.insert(0,()=>altaDashboard(b))
    b.insert(1,()=>standardDashboard(b))
  }
  b.frame=cluster
  b.box(face,0,-.006,-.013,.486,.203,.025)
  b.frame=gaugeFrame
  instrument(b,-spacing/dialScale,true,style)
  instrument(b,spacing/dialScale,false,style)
  if(!roadster)b.insert(0,()=>altaDisplay(b))
  b.frame=cluster.clone().multiply(new T.Matrix4().makeTranslation(0,.026,0))
  if(roadster)speedWindow(b)
  else b.insert(1,()=>speedWindow(b))
  b.frame=null
}

// Keep the door returns in the panel draw. Only their vertex ranges change
// as the doors swing. Rebuild from the closed pose so repeated trips and
// switching cars halfway through a swing cannot accumulate drift.
function panelKit(style=standardTrim){
  const batch=new Batch(),doorRanges=[]
  dashboard(batch,style,doorRanges)
  const panel=batch.geometry()
  const {position,normal}=panel.attributes
  const v=new T.Vector3()
  panel.computeBoundingSphere()
  const strips=doorRanges.map(([start,end])=>{
    const points=position.array.slice(start,end),normals=normal.array.slice(start,end)
    let angle=0
    return door=>{
      const opening=door?.rotation.y??0
      if(opening===angle)return
      angle=opening
      if(opening){
        for(let i=0;i<points.length;i+=3){
          v.fromArray(points,i).sub(door.position).applyQuaternion(door.quaternion).add(door.position)
          v.toArray(position.array,start+i)
          panel.boundingSphere.expandByPoint(v)
          v.fromArray(normals,i).applyQuaternion(door.quaternion).toArray(normal.array,start+i)
        }
      }else{
        position.array.set(points,start)
        normal.array.set(normals,start)
      }
      for(const attribute of [position,normal]){
        attribute.addUpdateRange(start,end-start)
        attribute.needsUpdate=true
      }
    }
  })
  return {panel,strips}
}

// The exterior shell supplies the door cards, console and lower dash.
// Lay a stitched leather return and a continuous light strip over the
// glovebox. The centre stack tilts towards the driver's eye.
function roadsterDashboard(b){
  b.patch(cream,steps(12,t=>{
    const x=(t-.5)*1.518
    return [[x,.772,-.445],[x,.741,-.442],[x,.701,-.444],[x,.649,-.462],[x,.609,-.485]]
  }))
  b.box(bright,0,.786,-.446,1.519,.017,.011)
  b.box(trim,0,.774,-.445,1.519,.01,.009)
  b.box(backlit,0,.774,-.44,1.518,.002,.003)
  b.line(satin,.203,.675,.54,.675,-.45,.002)
  b.box(bright,.373,.68,-.446,.106,.009,.012)
  // Turbine vents with a recessed black throat and a bright fin lever.
  function vent(x,y,z,r){
    b.dial(x,y,[[r,z-.028],[r,z-.006,trim],[r-.002,z,bright],
      [r-.006,z+.001,bronze],[r-.009,z-.01,rim],[0,z-.01,shadow]],24)
    for(let i=-2;i<=2;i++){
      const v=r*.31*i,u=Math.sqrt((r-.01)**2-v*v)
      b.line(rim,x-u,y+v,x+u,y+v,z-.005,.003)
    }
    b.box(chrome,x,y,z,.032,.006,.006)
  }
  for(const x of [-.691,.679])vent(x,.739,-.416,.059)
  b.frame=new T.Matrix4().makeRotationX(-.34).setPosition(.01,.741,-.392)
  b.box(slate,0,-.027,-.03,.268,.226,.051)
  b.box(bright,0,.018,-.005,.249,.117,.007)
  b.box(shadow,0,.018,-.001,.244,.112,.006)
  // The tuner retains its preset when off. Circuit 6 lights up on reception.
  label(b,white,'FM',-.088,.045,.003,.011)
  label(b,backlit,'97',-.026,.038,.003,.036)
  b.line(backlit,.007,.02,.007,.025,.003,.005)
  label(b,backlit,'3',.028,.038,.003,.036)
  label(b,finish(0xffffff,.5,0,6),'ST',.087,.045,.003,.014)
  for(let j=0;j<20;j++){
    const x=(j-9.5)*.0105
    b.line(finish(0xffffff,.5,0,32+j),x,-.027,x,-.023,.004,.0062)
  }
  for(const s of [-1,1])vent(s*.078,-.09,.005,.047)
  b.dial(0,-.09,[[.023,-.005],[.022,.009,rim],[.02,.01,chrome],
    [.019,.022,rubber],[.017,.023,bright],[0,.024,trim]],24)
  b.line(backlit,0,-.078,0,-.074,.025,.002)
  b.frame=null
}

// Rounded stamped surrounds, with a polished return down into the recess.
const nickel=finish(0xd6c7ac,.32,.73)
const gunmetal=finish(0x343339,.39,.45)
const fascia=finish(0x492e22,.55,0,-10)
const enamel=finish(0x090d12,.41,.07)
const inlay=finish(0xffa138,.32,.37,.52)
function surround(b,x,y,z,w,h,r){
  const ring=(inset,d)=>{
    const u=w/2-inset,v=h/2-inset,k=r-inset*.5
    return [[u-k,v],[u,v-k],[u,k-v],[u-k,-v],[k-u,-v],[-u,k-v],[-u,v-k],[k-u,v],[u-k,v]]
      .map(([a,c])=>[x+a,y+c,z+d])
  }
  b.patch(gunmetal,[ring(0,-.009),ring(.002,0)])
  b.patch(nickel,[ring(.002,0),ring(.004,.001)])
  b.patch(trim,[ring(.004,.001),ring(.007,-.007)])
  b.line(enamel,x-w/2+.004,y,x+w/2-.004,y,z-.007,h-.008)
}

function altaDisplay(b){
  // Stand proud of the column shroud so the shift readout clears
  // its top edge even at the bottom of the numerals.
  b.frame=cluster.clone().multiply(new T.Matrix4().makeTranslation(0,.0295,.012))
  surround(b,0,.021,.015,.084,.091,.011)
  // Segments terminate in points at the joints. The larger
  // three places read MPH, the small fourth one follows the gearbox.
  function digit(x,y,w,h,thickness,id){
    const line=(a,c,u,v)=>{
      const dx=Math.sign(u-a)*thickness,dy=Math.sign(v-c)*thickness
      const end=(i,j,s)=>[[i+dx*s-dy,j+dy*s+dx,.012],[i,j,.012],[i+dx*s+dy,j+dy*s-dx,.012]]
      b.patch(finish(0xffffff,.55,0,id++),[end(a,c,1),end(u,v,-1)])
    }
    line(x-w,y+h,x+w,y+h)
    line(x+w,y+h,x+w,y)
    line(x+w,y,x+w,y-h)
    line(x+w,y-h,x-w,y-h)
    line(x-w,y-h,x-w,y)
    line(x-w,y,x-w,y+h)
    line(x-w,y,x+w,y)
  }
  label(b,white,'MPH',0,.052,.012,.009)
  for(let i=0;i<3;i++)digit((i-1)*.024,.024,.008,.0165,.0024,10+i*7)
  b.line(satin,-.031,.0025,.031,.0025,.011,.0013)
  for(let i=0;i<3;i++)label(b,finish(0xffffff,.5,0,3+i),'RND'[i],i*.018-.026,-.0055,.012,.011)
  digit(.024,-.0055,.0037,.006,.0013,52)
}

// Wrap the stitched belt rail into both door releases. The panel kit
// includes these parts in the existing hinged vertex ranges.
function altaDoor(b,s,front,rear){
  const rail=(mat,section)=>b.patch(mat,[front,rear].map(z=>section.map(([x,y])=>[s*x,y,z])))
  rail(fascia,[[.746,.818],[.736,.811],[.735,.797],[.738,.79]])
  rail(nickel,[[.736,.796],[.734,.794],[.735,.792]])
  rail(welt,[[.747,.857],[.744,.852],[.744,.85]])
  b.box(gunmetal,s*.731,.745,-.29,.019,.049,.17)
  b.box(shadow,s*.72,.745,-.29,.004,.041,.16)
  b.patch(nickel,[[.718,-.365],[.71,-.349],[.708,-.246],[.718,-.227]].map(([x,z])=>
    [[s*(x+.006),.736,z],[s*x,.742,z],[s*x,.754,z],[s*(x+.01),.758,z]]))
  b.box(oxide,s*.716,.746,-.222,.006,.013,.008)
}

function altaDashboard(b){
  // The column return is normally in deep shadow beneath the instruments.
  b.patch(finish(0x19181b,.96),[-.382,-.338,-.302].map(z=>[
    [-.451,.759,z],[-.445,.798,z],[-.4,.801,z],[-.355,.798,z],[-.349,.759,z]
  ]))
  // The rolled lower edge continues across the glovebox and into the doors.
  b.patch(fascia,[-.75,.75].map(x=>[[x,.789,-.454],[x,.784,-.439],
    [x,.774,-.433],[x,.7,-.433],[x,.685,-.44],[x,.675,-.454]]))
  b.line(nickel,-.748,.782,.748,.782,-.436,.003)
  // A narrow shadow under the front roll, above the pair of vents.
  b.line(welt,-.14,.788,.14,.788,-.439,.006)
  b.line(inlay,.14,.779,.624,.779,-.435,.002)
  b.line(nickel,.14,.695,.624,.695,-.433,.002)
  b.line(welt,.155,.737,.605,.737,-.429,.078)
  b.box(fascia,.38,.737,-.428,.445,.073,.005)
  b.line(trim,.332,.763,.428,.763,-.423,.017)
  b.box(nickel,.38,.767,-.419,.084,.007,.006)
  label(b,nickel,'ALTA',.53,.729,-.424,.019)
  for(let i=0;i<3;i++)b.line([inlay,oxide,chrome][i],.45+i*.009,.719,.458+i*.009,.739,-.424,.006)
  for(const x of [-.697,-.072,.072,.674]){
    const width=x<-.65?.092:.132
    surround(b,x,.736,-.414,width,.084,.012)
    for(let j=-2;j<=2;j++){
      const y=.736+.013*j
      b.patch(trim,[x-width/2+.009,x+width/2-.009].map(u=>[
        [u,y-.002,-.423],[u,y-.002,-.414],[u,y+.001,-.413],[u,y+.003,-.421]
      ]))
    }
    b.box(gunmetal,x,.736,-.41,.039,.012,.009)
    b.line(nickel,x-.016,.738,x+.016,.738,-.404,.003)
    for(let j=-2;j<=2;j++)b.line(rim,x+j*.005,.731,x+j*.005,.735,-.404,.0016)
  }
  // The mechanical preset stays at 97.3 FM, even when switched off.
  b.frame=new T.Matrix4().makeRotationX(-.28).setPosition(.006,.637,-.401)
  b.box(rubber,0,0,-.034,.305,.104,.062)
  surround(b,0,0,.006,.301,.097,.012)
  for(const x of [-.11,.11]){
    b.dial(x,0,[[.033,-.003],[.033,.006,satin],[.03,.009,nickel],
      [.029,.022,rubber],[.027,.024,bright],[.024,.024,trim],[0,.025,gunmetal]],16)
    b.line(ivory,x-.009,.012,x-.014,.021,.026,.0025)
    for(let i=-3;i<=3;i++){
      const a=i*.59
      b.line(white,x+.035*Math.sin(a),.035*Math.cos(a),x+.039*Math.sin(a),.039*Math.cos(a),.001,.0018)
    }
  }
  label(b,white,'FM',-.048,.015,.001,.011)
  label(b,ivory,'97',-.005,.015,.001,.018)
  b.line(ivory,.012,.006,.012,.01,.001,.003)
  label(b,ivory,'3',.026,.015,.001,.018)
  for(let j=-10;j<=10;j++)b.line(brass,j*.006,-.024,j*.006,j%5===0?-.008:-.016,.001,.0017)
  b.line(red,-.0042,-.029,-.0042,-.005,.002,.0025)
  b.frame=null
}

function altaHub(b){
  // Dished third spoke, concentric horn ring and a fired enamel summit crest.
  b.patch(rim,[[.045,.032],[.078,.023],[.151,.018]].map(([y,w])=>
    [[-w,-y,.004],[.005-w,-y,.017],[w-.005,-y,.017],[w,-y,.004]]))
  b.patch(trim,[[.051,.02],[.132,.009]].map(([y,w])=>[[-w,-y,.018],[w,-y,.018]]))
  b.dial(0,0,[[.062,.004],[.059,.019,rubber],[.057,.024,nickel],[.055,.026,gunmetal],
    [.04,.027,gunmetal],[.038,.029,bright],[.033,.035,rubber],
    [.031,.035,nickel],[0,.036,enamel]],32)
  for(let i=0;i<6;i++){
    const a=i*pi/3,x=.048*Math.sin(a),y=.048*Math.cos(a)
    b.dial(x,y,[[.0046,.026],[.0036,.029,bright],[0,.029,trim]],6)
  }
  for(const s of [-1,1]){
    b.patch(inlay,[[[0,.022,.037],[0,.011,.037]],[[s*.021,-.003,.037],[s*.013,-.003,.037]]])
    b.line(nickel,s*.003,.003,s*.01,-.004,.037,.003)
  }
  label(b,finish(0xece8db,.33,.57,.22),'ALTA',0,-.014,.037,.0105)
}

function standardDashboard(b){
  for(const x of [-.704,-.074,.074,.67]) {
    const width=x<-.65?.091:.125
    b.box(rim,x,.737,-.449,width,.082,.02)
    b.box(shadow,x,.737,-.437,width-.005,.077,.012)
    for(let j=0;j<6;j++){
      const y=.706+.012*j
      b.patch(trim,[x-width/2+.005,x+width/2-.005].map(u=>[
        [u,y-.001,-.437],[u,y-.002,-.426],[u,y+.001,-.425],[u,y+.004,-.433]
      ]))
    }
    b.box(soft,x,.744,-.424,.031,.011,.006)
    b.box(bright,x,.745,-.42,.026,.0025,.002)
  }
  b.box(grille,0,.64,-.447,.302,.099,.029)
  for(const x of [-.112,.112]){
    b.dial(x,.641,[[.033,-.44],[.033,-.425,satin],[.031,-.424,chrome],
      [.03,-.412,rubber],[.029,-.41,bright],[.027,-.409,trim],[0,-.409,soft]],32)
    b.box(white,x,.661,-.408,.002,.01,.002)
  }
  b.box(shadow,0,.64,-.432,.151,.06,.005)
  for(let i=0;i<17;i++)b.box(i<8?backlit:rim,(i-8)*.0078,.64,-.428,.003,i%4===0?.022:.011,.002)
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
      b.dial(x,y,[[.005,.002],[.004,.004,chrome],[0,.004,satin]],12)
      b.line(shadow,x-.002,y-.002,x+.002,y+.002,.0044,.0012)
    }
  }
  b.box(brass,0,.046,.003,.068,.097,.006)
  b.frame=gaugeFrame
  instrument(b,-spacing/dialScale,true,estateTrim)
  instrument(b,spacing/dialScale,false,estateTrim)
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
      [.018,.028,shadow],[.018,.044,rubber],[.016,.047,chrome],[.013,.047,rim],[0,.048,trim]],32)
    b.line(ivory,x,-.027,x,-.021,.049,.002)
  }
  b.frame=null
}

const grille=finish(0x17181c,.31,.24)
function needle(b) {
  b.patch(pointer,[[[-.0032,-.015,.008],[.0032,-.015,.008]],[[-.0012,.061,.008],[.0012,.061,.008]]])
  b.dial(0,0,[[.012,.008],[.012,.013,trim],[.009,.015,rim],[0,.015,shadow]],24)
}

function wheelCover(b,{estate,roadster,wheel,yarn}=standardTrim) {
  // A complete three-dimensional rim rotates in the same plane as the
  // stock wheel, including a narrow leather alignment stripe at twelve.
  function section(t) {
    const a=t*2*pi
    // Spend more of the profile on the visible half of the rim.
    return steps(13,u=>{
      const phi=u*13<8 ? pi*u*13/8 : pi*(1+(u*13-8)/5)
      const r=.167+.0232*Math.cos(phi)
      return [r*Math.sin(a),r*Math.cos(a),.024*Math.sin(phi)]
    })
  }
  const count=96
  b.patch(wheel,steps(count,section))
  if(!estate)b.patch(yarn===standardTrim.yarn?thread:yarn,[-.011,.011].map(t=>section(t).map(([x,y,z])=>[x*1.005,y*1.005,z*1.035])))
  // The join is inset from the centre of the grip, with each pair of
  // stitches crossing the leather binding towards the hub.
  const point=(theta,r)=>[Math.sin(theta)*r,Math.cos(theta)*r]
  b.patch(welt,steps(count,t=>[[...point(t*2*pi,.154),.0205],[...point(t*2*pi,.161),.0238]]))
  for(let i=0;i<count;i++) {
    const a=i*2*pi/count
    b.line(yarn,...point(a,.155),...point(a+.033,.159),.0234,.00115)
    b.line(yarn,...point(a+.033,.159),...point(a+.048,.155),.0234,.00115)
  }
  if(roadster){
    // Satin forks, recessed thumb switches and a faceted winged V.
    for(const s of [-1,1]){
      b.patch(bright,[[.042,.03],[.082,.021],[.124,.017],[.149,.015]].map(([u,h])=>
        [[s*u,-h,.005],[s*u,-h+.006,.017],[s*u,h-.005,.018],[s*u,h,.008]]))
      b.box(trim,.094*s,0,.019,.065,.029,.006)
      b.box(satin,.094*s,0,.022,.015,.026,.006)
      for(let i=-2;i<=2;i++)b.line(bright,.088*s,i*.004,.1*s,i*.004,.0252,.001)
      label(b,white,'+',.074*s,0,.023,.009)
      label(b,white,'-',.114*s,0,.023,.009)
      b.patch(bright,[[.043,.047],[.078,.031],[.152,.02]].map(([v,w])=>
        [[s*w,-v,.005],[s*(w-.005),-v,.014],[s*(w-.013),-v,.013],[s*(w-.016),-v,.005]]))
    }
    b.dial(0,0,[[.062,.004],[.061,.02,rubber],[.056,.029,bright],[.053,.03,bronze],
      [.051,.03,trim],[.047,.033,slate],[0,.034,slate]],48)
    for(const s of [-1,1]){
      b.patch(bright,[[[0,-.02,.035],[0,-.011,.037],[0,-.004,.035]],
        [[s*.017,-.003,.035],[s*.02,.004,.037],[s*.014,.009,.035]],
        [[s*.029,.009,.035],[s*.032,.014,.037],[s*.031,.016,.035]]])
      b.line(bronze,0,.002,.01*s,.013,.036,.004)
    }
    return
  }
  if(estate){
    b.box(chrome,0,0,.009,.299,.032,.008)
    b.box(walnut,0,0,.013,.295,.025,.005)
    for(const s of [-1,1])b.dial(s*.122,0,[[.007,.0155],[.006,.017,chrome],[0,.018,brass]],16)
    b.dial(0,0,[[.062,.008],[.059,.025,rubber],[.056,.03,chrome],[.052,.032,ash],
      [.049,.032,brass],[.047,.033,walnut],[0,.033,walnut]],48)
    label(b,ivory,'ASTRA',0,0,.034,.014)
    return
  }
  // Bevelled spokes with rolled metal around the recessed cutouts.
  for(const s of [-1,1]){
    const x=[.051,.093,.149]
    const half=[.022,.016,.014]
    const profile=(height,depth)=>x.map((u,i)=>[s*u,height*half[i],depth])
    b.patch(rim,[profile(-1,.004),profile(-.81,.013),profile(.81,.013)])
    b.patch(bright,[profile(.81,.013),profile(1,.009),profile(1,.003)])
    for(const [u,r] of [[.083,.0105],[.117,.0083]]){
      b.dial(s*u,0,[[r,.013],[r-.0015,.015,bright],[r-.003,.0138,trim],[0,.0135,shadow]],16)
    }
  }
  b.insert(0,()=>{
    // Narrow lines either side of the leather centre mark rotate with it.
    for(const s of [-1,1])b.patch(inlay,[.013,.015].map(t=>
      section(s*t).slice(0,9).map(([x,y,z])=>[x*1.005,y*1.005,z*1.035])))
    altaHub(b)
  })
  b.insert(1,()=>{
    b.dial(0,0,[[.062,.004],[.059,.023,rubber],[.055,.028,rim],[.053,.029,bright],
      [.051,.03,trim],[.048,.032,hide],[.039,.033,hide],[0,.033,hide]],48)
    label(b,finish(0xd6dadf,.21,.54,.21),'ASTRA',0,0,.034,.014)
  })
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
  const lights={digits:{value:digits},gearSegments:{value:0},accent:{value:new T.Color()},driveMode:{value:4},grade:{value:0},
    coupeCabin:{value:false},upholsteryMap:{value:upholsteryGrain()},
    radioOn:{value:false},spectrum:{value:new Float32Array(20)},
    cabNight:night,cabWorld:{value:object.matrixWorld},roadLight:{value:roadLight},
    wheelUp:{value:new T.Vector2()},needleAxes:{value:new T.Vector4()}}
  const material=interiorMaterial(lights)
  const hands=new Batch(),rim=new Batch()
  const standard=panelKit()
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
  const panel=new T.Mesh(standard.panel,material)
  panel.name='Instrument panel'
  object.add(panel,dials,speedometer,cover,mirror)
  standard.cover=cover.geometry
  standard.material=material
  const kits=[standard,standard]
  let lastVariant=-1,lastSpeed=-1,gear=0,lastOpening
  function update(speed,steering,variant,time,roadPitch=0,spectrum=null) {
    lights.coupeCabin.value=variant===0
    lights.radioOn.value=!!spectrum
    if(spectrum)lights.spectrum.value=spectrum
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
      // each alternate trim once, only on the first drive.
      if(!kits[variant]){
        const wheel=new Batch()
        const style=variant===2?estateTrim:roadsterTrim
        wheelCover(wheel,style)
        const surface=style.estate?interiorMaterial(lights):material
        if(style.estate)surface.defines.ASTRA_ESTATE=1
        kits[variant]={...panelKit(style),cover:wheel.geometry(),material:surface}
      }
      const kit=kits[variant]
      if(variant<2){
        for(const geometry of [kit.panel,kit.cover])geometry.setDrawRange(...geometry.userData.trimRanges[variant])
      }
      panel.geometry=kit.panel
      cover.geometry=kit.cover
      panel.material=cover.material=dials.material=speedometer.material=kit.material
      lights.accent.value.setHex(accents[variant])
      lastOpening=undefined
      lastVariant=variant
      gear=0
    }
    // The reflective insert shares the moving shell's pivot. Compute
    // its absolute pose so no drift accumulates across repeated entries.
    const door=object.parent?.getObjectByName('Left door')
    const {strips}=kits[variant]
    strips[0]?.(door)
    strips[1]?.(object.parent?.getObjectByName('Right door'))
    const opening=door?.rotation.y??0
    if(opening!==lastOpening){
      const {x,y,z,yaw}=mirrorPose(variant)
      mirror.position.set(x,y,z)
      if(opening)mirror.position.sub(door.position).applyQuaternion(door.quaternion).add(door.position)
      mirror.rotation.y=yaw+opening
      lastOpening=opening
    }
    if(variant===2)lights.grade.value=T.MathUtils.clamp(Math.tan(roadPitch),-.30,.30)
    lights.driveMode.value=Math.abs(speed)<.1?4:speed<0?3:5
    const wheel=object.parent?.getObjectByName('Steering wheel')
    cover.rotation.z=wheel ? wheel.rotation.z : -steering*2.5/(1+.06*Math.abs(speed))
    gear=nextGear(variant,speed,gear)
    lights.gearSegments.value=variant===0&&speed>=.1?segments[gear+1]:0
    const rpm=engineRPM(variant,speed,gear,time)
    dials.rotation.z=dialAngle(Math.min(1,rpm/(variant===2?5000:8000)))-pi/2
    speedometer.rotation.z=dialAngle(Math.min(1,mph/120))-pi/2
    if(night.value>0)passingLight(object,roadLight)
    lights.wheelUp.value.set(Math.sin(cover.rotation.z),Math.cos(cover.rotation.z))
    lights.needleAxes.value.set(-Math.sin(dials.rotation.z),Math.cos(dials.rotation.z),
      -Math.sin(speedometer.rotation.z),Math.cos(speedometer.rotation.z))
  }
  update(0,0,0,0)
  return {object,update}
}
