import * as T from 'three'
import {night} from './daylight.js'
import {block,parks} from './world.js'
import {driveHalfWidth,isDrive,pathCenter,windingCenter} from './street-surface.js'
import {atCafe} from './cafe-layout.js'
import {atPaloma} from './paloma-layout.js'

const {smoothstep,lerp}=T.MathUtils
const prints=12,beads=128,life=1.58

function paved(x,z){
  if(atCafe(x,z)||atPaloma(x,z))return false
  const a=block(x),b=block(z)
  if(Math.max(Math.abs(x-a),Math.abs(z-b))>18 || !parks.has(a+','+b))return true
  if(isDrive(a,b))return Math.abs(x-windingCenter(z))<=driveHalfWidth
  return a===30 && Math.abs(x-pathCenter(a,z-b))<=2
}

// Read the same two scales of hollows as wet-paving at the point of
// impact. The map is RG8 with repeating edges and bilinear filtering.
function sample(image,u,v,channel){
  if(!image)return .5
  const {data,width,height}=image
  const x=(u-Math.floor(u))*width-.5,z=(v-Math.floor(v))*height-.5
  const i=Math.floor(x),j=Math.floor(z)
  const a=2*((i+width)%width)+channel,b=2*((i+1)%width)+channel
  const t=2*width*((j+height)%height),s=2*width*((j+1)%height)
  return lerp(lerp(data[t+a],data[t+b],x-i),lerp(data[s+a],data[s+b],x-i),z-j)/255
}

function pooling(image,x,z,wet,gradeX,gradeZ){
  const u=.039*x-.022*z,v=.022*x+.039*z
  const r=.083*x+.059*z,t=-.059*x+.083*z
  let depth=.73*sample(image,u,v,0)+.27*sample(image,r,t,0)+.21*(sample(image,r,t,1)-.5)
  const dx=Math.abs(x-Math.round(x/60)*60),dz=Math.abs(z-Math.round(z/60)*60)
  const across=Math.min(dx,dz),along=Math.max(dx,dz)
  if(across<8 && z> -286){
    const bank=smoothstep(across,6.3,7.92)*smoothstep(along,7.9,9.7)
    const grain=sample(image,u,v,1)-.5
    depth+=bank*(.19+.55*grain-.28*(1-smoothstep(Math.abs(along-15),.18,1.15)))
    const rut=Math.min(Math.abs(across-2.1),Math.abs(across-3.75))+.07*grain
    depth+=.07*(1-smoothstep(rut,.11,.46))-.155*(1-smoothstep(rut,.065,.205))
  }else depth-=.042
  const level=smoothstep(1/Math.hypot(1,gradeX,gradeZ),.959,.998)
  return smoothstep(depth+.302*wet,.786,.896)*(.26+.74*level)
}

// Shoe coordinates are in metres, positive towards the toe and outside
// edge. Leave the arch open, then let water refill the grooves from the
// perimeter. At a distance the tread cuts blend into a soft contact mark.
function surface(weather){
  const geometry=new T.BufferGeometry()
  const buffer=new T.InterleavedBuffer(new Float32Array(prints*9*9),9)
  buffer.setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',new T.InterleavedBufferAttribute(buffer,3,0))
  geometry.setAttribute('uv',new T.InterleavedBufferAttribute(buffer,2,3))
  geometry.setAttribute('stamp',new T.InterleavedBufferAttribute(buffer,4,5))
  const indices=[]
  for(let k=0;k<prints;k++)for(let j=0;j<2;j++)for(let i=0;i<2;i++){
    const a=k*9+j*3+i
    indices.push(a,a+3,a+1,a+1,a+3,a+4)
  }
  geometry.setIndex(indices)
  const mirror=weather?.pavement
  const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{
      seconds:{value:0},water:{value:0},night,hollows:weather?.hollows??{value:null},
      streetMirror:mirror?.image??{value:null},streetProjection:mirror?.projection??{value:new T.Matrix4()},
      mirrorStrength:mirror?.strength??{value:0}
    },
    vertexShader:`
      uniform float seconds,water;
      attribute vec4 stamp;
      varying vec3 world;
      varying vec4 hit;
      varying vec2 sole;
      void main(){
        world=position;
        sole=uv;
        float age=seconds-stamp.x;
        float fade=min(water,stamp.w)*(1.-smoothstep(8.,14.,distance(cameraPosition,world)));
        hit=vec4(age,stamp.yz,fade);
        gl_Position=age>=${life}?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float night,mirrorStrength;
      uniform mat4 streetProjection;
      uniform sampler2D hollows,streetMirror;
      varying vec3 world;
      varying vec4 hit;
      varying vec2 sole;
      void main(){
        float age=hit.x,force=hit.y,pool=hit.z;
        vec2 p=sole;
        vec2 pixel=fwidth(p);
        vec2 grain=texture2D(hollows,world.xz*.112).rg-.5;
        float wear=grain.y*.013;
        float arch=1.-smoothstep(.0,.057,abs(p.y+.022));
        float across=abs(p.x-.013*arch);
        float cap=max(0.,abs(p.y)-.084);
        float rim=length(vec2(across,cap))+.021*arch-.057+wear;
        float aa=.004+.48*max(pixel.x,pixel.y);
        float ink=1.-smoothstep(-aa,aa,rim+.014*age*age);
        float tread=cos(238.*(p.y-.34*abs(p.x)));
        float cuts=smoothstep(.25,.9,tread)*(1.-smoothstep(.006,.027,pixel.y));
        float refill=1.-smoothstep(.25,${life},age+.29*pool+.37*(grain.x+.5));
        float printShade=ink*(.73-.46*cuts+.28*grain.y)*(1.-.71*arch);
        printShade*=refill*(1.-.21*pool);
        float lip=1.-smoothstep(.001,.005+aa,abs(rim-.005));
        lip*=smoothstep(.01,.24,grain.y)*refill;
        // A short wave train leaves the heel first. Irregular depth
        // interrupts the reflected sky and breaks the advancing front.
        vec2 q=vec2(p.x,sign(p.y)*max(0.,abs(p.y)-.066));
        float radius=.055+(.25+.22*force)*age*(2.13-1.28*age);
        float phase=length(q)-radius+.037*grain.x+wear+.11*p.y;
        vec2 slope=vec2(dFdx(phase),dFdy(phase));
        float width=.024+.58*length(slope);
        float front=phase/width;
        float crest=sin(front*2.45)*(1.-smoothstep(.08,1.37,abs(front)));
        float tail=.46*sin(front*2.45)*(1.-smoothstep(.07,1.31,abs(front+2.5)));
        float wave=(crest+tail)*smoothstep(.29,.76,.48+grain.y+grain.x*.59);
        wave*=smoothstep(0.,.045,age)*(1.-smoothstep(.082,.72,age))*(.52+.47*force);
        vec3 sky=mix(vec3(.42,.51,.58),vec3(.058,.084,.13),night);
        if(mirrorStrength>0. && abs(wave)>.002){
          vec4 clip=streetProjection*vec4(world,1.);
          vec2 screen=.5+.5*clip.xy/max(.001,clip.w);
          vec2 warp=vec2(.02,-.036)*wave*slope/max(.001,length(slope));
          vec3 localScene=textureLod(streetMirror,screen+warp,1.15).rgb;
          sky=mix(sky,localScene,.64*mirrorStrength);
        }
        float shine=.21*max(0.,wave)+.071*lip;
        float shade=printShade+.39*max(0.,-wave);
        float alpha=shade+shine;
        gl_FragColor=vec4(sky*shine/max(.0001,alpha),min(.93,alpha*hit.w));
        #include <colorspace_fragment>
      }`
  }))
  mesh.name='Wet shoe prints and ripples'
  mesh.renderOrder=-2
  return mesh
}

// Give each bead a short, soft exposure in its projected direction of
// travel. A pinpoint reflection at the leading end catches the skylight.
function spray(){
  const geometry=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  for(const key of ['origin','motion']){
    const attr=new T.InstancedBufferAttribute(new Float32Array(beads*4),4)
    geometry.setAttribute(key,attr.setUsage(T.DynamicDrawUsage))
  }
  const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{night},
    vertexShader:`
      attribute vec4 origin,motion;
      varying vec2 q;
      varying float strength;
      void main(){
        vec3 p=(viewMatrix*vec4(origin.xyz,1.)).xyz;
        vec3 v=mat3(viewMatrix)*motion.xyz;
        vec2 velocity=v.xy+p.xy*v.z/max(.1,-p.z);
        float speed=length(velocity);
        vec2 axis=speed>.001?velocity/speed:vec2(0.,1.);
        q=position.xy;
        float radius=origin.w+.00067*length(p);
        vec2 streak=q*vec2(radius,radius+.008*speed);
        p.xy+=mat2(axis.y,-axis.x,axis.x,axis.y)*streak;
        strength=motion.w*(1.-smoothstep(8.,14.,length(p)));
        gl_Position=projectionMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float night;
      varying vec2 q;
      varying float strength;
      void main(){
        float glint=1.-smoothstep(.02,.48,length(q-vec2(-.17,.29)));
        vec3 sky=mix(vec3(.53,.62,.69),vec3(.115,.16,.21),night);
        float tail=smoothstep(-1.,.55,q.y);
        float alpha=strength*(.51+.49*tail)*(1.-smoothstep(.05,1.,dot(q,q)));
        gl_FragColor=vec4(sky*(.47+.24*tail+1.21*glint),alpha);
        #include <colorspace_fragment>
      }`
  }))
  mesh.name='Footfall spray'
  mesh.renderOrder=2
  return mesh
}

export function footWater(scene,ground,weather=scene.userData.weather){
  const marks=surface(weather),drops=spray()
  marks.frustumCulled=drops.frustumCulled=false
  scene.add(marks,drops)
  const {position,uv,stamp}=marks.geometry.attributes
  const {origin,motion}=drops.geometry.attributes
  const {seconds,water}=marks.material.uniforms
  const particles=Array.from({length:beads},()=>({}))
  let seed,cursor,count,end
  function clear(){
    seed=19581
    cursor=count=end=seconds.value=0
    marks.visible=drops.visible=false
    marks.geometry.setDrawRange(0,0)
    drops.geometry.instanceCount=0
    for(const d of particles)d.active=false
  }
  clear()
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }

  function strike({x,y,z,a,side,impact,speed,wet,landing,reduced}){
    if(reduced||wet<=.36){
      if(end)clear()
      return
    }
    if(!paved(x,z))return
    const c=Math.cos(a),s=Math.sin(a)
    // Keep the patch on the side of a raised curb that took the weight.
    // At lowered crossings follow the continuous ramp through the seam.
    function reach(dx,dz){
      const center=dx?x:z
      const street=Math.round(center/60)*60
      const edge=dz&&Math.abs(z+286)<.58?-286:street+(center<street?-8:8)
      const gap=(edge-center)*(dx||dz)
      if(gap<0||gap>.58)return .58
      const lip=ground(x+(gap+.0005)*dx,z+(gap+.0005)*dz)
      const near=Math.max(0,gap-.0005)
      return Math.abs(lip-ground(x+near*dx,z+near*dz))>.012?near:.58
    }
    const left=reach(-1,0),right=reach(1,0),back=reach(0,1),front=reach(0,-1)
    const gx=(ground(x+right,z)-ground(x-left,z))/(left+right)
    const gz=(ground(x,z+back)-ground(x,z-front))/(front+back)
    const pool=pooling(weather?.hollows?.value?.image,x,z,wet,gx,gz)
    const force=Math.min(1,.12+.041*speed+.095*impact+(landing?.2:0))
    const film=smoothstep(wet,.36,.94)
    const amount=film*(.61+.39*pool)
    const slot=count++%prints
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const dx=i*(i<0?left:right),dz=j*(j<0?front:back)
      const n=slot*9+(j+1)*3+i+1
      position.setXYZ(n,x+dx,ground(x+dx,z+dz)+.017,z+dz)
      uv.setXY(n,side*(dx*c+dz*s),dx*s-dz*c)
      stamp.setXYZW(n,seconds.value,force,pool,amount)
    }
    position.data.needsUpdate=true
    marks.geometry.setDrawRange(0,24*Math.min(prints,count))
    marks.visible=true
    end=seconds.value+life

    // Water squeezed out along both sides leaves the outer edge more
    // freely. The trailing heel throws a longer fan during a sprint.
    const n=Math.round((21+48*force)*amount)
    for(let i=0;i<n;i++){
      const d=particles[cursor]
      cursor=(cursor+1)%beads
      const flank=side*(i%3?1:-1)
      const along=(random()-.55)*.21
      const dx=c*flank*.053+s*along,dz=s*flank*.053-c*along
      const spread=(.68+.97*force)*(.51+.76*random())
      const outward=flank*spread
      const forward=spread*(along*6+1.11*(random()-.5))-speed*(.055-.56*along)
      d.x=x+dx
      d.z=z+dz
      d.y=y+.014+gx*dx+gz*dz
      d.vx=c*outward+s*forward
      d.vz=s*outward-c*forward
      d.lift=(.95+1.01*force)*(.39+.63*random())
      d.vy=d.lift+gx*d.vx+gz*d.vz
      d.radius=.003+.007*random()**2
      d.opacity=(.37+.47*random())*amount
      d.active=true
      d.age=0
    }
    drops.visible=true
    step(0,wet)
  }

  function step(dt,wet,reduced){
    if(!end)return
    seconds.value+=dt
    if(reduced||wet<=.36||seconds.value>=end)return clear()
    water.value=smoothstep(wet,.36,.94)
    if(!drops.visible)return
    let n=0
    for(const d of particles){
      if(!d.active)continue
      const t=d.age+=dt
      const x=d.x+d.vx*t,z=d.z+d.vz*t,y=d.y+(d.vy-4.905*t)*t
      if(t>=.22*d.lift||y<ground(x,z)){d.active=false;continue}
      const fade=1-smoothstep(t,.09*d.lift,.22*d.lift)
      origin.setXYZW(n,x,y,z,d.radius)
      motion.setXYZW(n++,d.vx,d.vy-9.81*t,d.vz,fade*d.opacity*water.value)
    }
    drops.geometry.instanceCount=n
    drops.visible=n>0
    if(n)origin.needsUpdate=motion.needsUpdate=true
  }
  return {strike,step,clear}
}
