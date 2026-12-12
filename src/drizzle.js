import * as T from 'three'
import {ground,wall} from './world.js'
import {atCafe,cafeX,cafeZ} from './cafe-layout.js'
import {atPaloma,houseX,houseZ} from './paloma-layout.js'
import {track,axle} from './car-model.js'

const lanes=4
const drops=13824, hits=1536

// One instanced quad per particle. Keep a stable sample order so Air can
// draw a prefix of the same storm, and seeking a replay needs no warmup.
function particles(scene,name,count,uniforms,vertex,fragment) {
  let seed=53781
  const samples=new Float32Array(4*count)
  for(let i=0;i<samples.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    samples[i]=seed/4294967296
  }
  const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  g.setAttribute('sampleSeed',new T.InstancedBufferAttribute(samples,4))
  g.instanceCount=count
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,
    vertexShader:`
      uniform float seconds, rain, wet, strength, air, eyeGap;
      attribute vec4 sampleSeed;
      varying vec2 q;
      varying vec2 energy;
      ${vertex}`,
    fragmentShader:`
      varying vec2 q;
      varying vec2 energy;
      void main(){
        ${fragment}
        gl_FragColor=vec4(vec3(.42,.50,.56),alpha);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(g,material)
  mesh.name=name
  mesh.frustumCulled=mesh.visible=false
  mesh.renderOrder=2
  scene.add(mesh)
  return mesh
}

// Wrap in world space, beyond the fade on every edge. The integral of
// the wind moves the rain continuously without carrying it with the eye.
// Use the same velocity for the brief shutter trail, relative to the car.
const falling=`
  uniform vec2 driving;
  uniform vec2 cabin;
  void main(){
    vec4 seed=sampleSeed;
    vec3 box=vec3(44.,26.,44.);
    float phase=seconds*.88+seed.z*1.1;
    vec3 drift=vec3(1.84+.52*seed.x,-6.6-3.8*seed.w,.74+.37*seed.y);
    vec3 wind=vec3(.71,.0,.32);
    vec3 center=mod((seed.xyz+.5)*box+drift*seconds+wind*sin(phase)-cameraPosition,box)-box*.5;
    float d=length(center);
    float fade=smoothstep(eyeGap,eyeGap+2.8,d)*(1.-smoothstep(12.,22.,d));
    fade*=1.-smoothstep(9.,13.,abs(center.y));
    fade*=smoothstep(2.55,3.2,length(cameraPosition.xz+center.xz-cabin));
    vec2 local=cameraPosition.xz+center.xz-vec2(${cafeX},${cafeZ});
    if(local.x>0. && local.x<8.7 && abs(local.y)<4.82)fade=0.;
    vec2 hall=cameraPosition.xz+center.xz-vec2(${houseX},${houseZ});
    if(min(hall.x,hall.y)>0. && max(hall.x,hall.y)<9.86 && hall.x+hall.y>2.)fade=0.;
    if(fade<=.001){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    vec3 velocity=drift+wind*(.88*cos(phase));
    velocity.xz-=driving;
    vec3 path=mat3(viewMatrix)*velocity;
    vec3 view=mat3(viewMatrix)*center;
    vec2 axis=path.xy+path.z*view.xy/max(.25,-view.z);
    vec2 crossTrail=vec2(axis.y,-axis.x)*inversesqrt(max(.001,dot(axis,axis)));
    float shutter=(.020+.008*seed.y+.004*air)*(.82+.18*rain);
    q=position.xy;
    view+=path*(q.y*.5*shutter);
    float radius=(.004+.0048*seed.w)+d*(.00064+.00023*air);
    view.xy+=crossTrail*q.x*radius;
    gl_Position=projectionMatrix*vec4(view,1.);
    energy=vec2(fade*strength*rain*(.114+.154*seed.w+.064*air)
      /(1.+d*.032+length(driving)*.018),0.);
  }
`
const streak=`
  float profile=(1.-smoothstep(.0,1.,abs(q.x)))*(1.-smoothstep(.26,1.,abs(q.y)));
  float alpha=energy.x*profile;
`

// Anchor the splash at the actual sidewalk or asphalt, then draw the
// rising beads and a shallow ellipse receding along the surface. Different
// intervals and missed beats keep repeated hits from pulsing in unison.
const contact=`
  attribute vec3 foot;
  void main(){
    float cycles=seconds*(.42+sampleSeed.w*.41)+sampleSeed.z*7.;
    float age=fract(cycles)*6.;
    float toss=fract(floor(cycles)*.61803+sampleSeed.x*11.);
    vec3 view=(viewMatrix*vec4(foot,1.)).xyz;
    float range=length(foot.xz-cameraPosition.xz);
    float fade=smoothstep(2.,3.5,range)*(1.-smoothstep(8.,12.,range));
    if(age>=1.||toss>.83||fade<.001||foot.y< -50.){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    float scale=.036+.041*sampleSeed.y;
    q=position.xy;
    q.x*=toss>.4?-1.:1.;
    view.xy+=scale*vec2(q.x,q.y*.74+.45);
    energy=vec2(strength*rain*fade*(.22+.17*sampleSeed.x+.12*air),age);
    gl_Position=projectionMatrix*vec4(view,1.);
  }
`
const splash=`
  float t=energy.y;
  float y=q.y*.74+.45;
  float x=abs(q.x);
  float radius=.14+.78*t;
  float wave=abs(length(vec2(q.x,y*4.5))-radius);
  float ring=1.-smoothstep(.036,.145,wave);
  float arc=t*(1.-t);
  vec2 bead=vec2(q.x-.54*radius,y-2.78*arc);
  vec2 fleck=vec2(q.x+.32*radius,y-1.51*arc);
  float mist=.69*(1.-smoothstep(.012,.196,length(bead)))
    +.35*(1.-smoothstep(.0,.183,length(fleck)));
  float alpha=energy.x*(.47*ring+mist)*smoothstep(.0,.10,t)*(1.-t*t);
`

function contactPoints(mesh) {
  const attr=new T.InstancedBufferAttribute(new Float32Array(3*hits),3)
  attr.setUsage(T.DynamicDrawUsage)
  mesh.geometry.setAttribute('foot',attr)
  const samples=mesh.geometry.attributes.sampleSeed
  let previousX,previousZ
  return (camera)=>{
    // Only the outer two metres can wrap. They are always transparent.
    const cx=Math.round(camera.position.x/2)*2,cz=Math.round(camera.position.z/2)*2
    if(cx===previousX&&cz===previousZ)return
    for(let i=0;i<hits;i++){
      const x=samples.getX(i)*28,z=samples.getY(i)*28
      const u=x+28*Math.round((cx-x)/28),v=z+28*Math.round((cz-z)/28)
      if(previousX!==undefined&&Math.abs(u-attr.getX(i))<.001&&Math.abs(v-attr.getZ(i))<.001)continue
      attr.setXYZ(i,u,wall(u,v)||atCafe(u,v)||atPaloma(u,v)?-100:ground(u,v)+.015,v)
    }
    attr.needsUpdate=true
    previousX=cx
    previousZ=cz
  }
}

// A fine ballistic fan at the trailing axle breaks into a broader veil.
// Interpolate the two wheel heights and follow the grade behind the car.
const tire=`
  uniform vec4 origin[${lanes}], trail[${lanes}], contactY[${lanes}];
  uniform int perCar;
  void main(){
    int i=gl_InstanceID/perCar;
    vec4 base=origin[i], frame=trail[i];
    // Seed by vehicle and local particle number so changing the nearest
    // four cars does not restart another vehicle's trail.
    vec4 seed=fract((float(gl_InstanceID%perCar)+base.w)*vec4(.1087,.3171,.6137,.1973));
    seed+=dot(seed,seed.yzwx+33.33);
    seed=fract((seed.xxyz+seed.yzzw)*seed.wzyx);
    float age=fract(seconds*(2.75+1.71*seed.y)+seed.w+base.w);
    float side=mod(float(gl_InstanceID),2.)*2.-1.;
    float speed=base.z;
    float force=smoothstep(1.8,15.,speed);
    float spread=.09+age*(.3+.48*force);
    float along=age*(.71+.29*seed.z);
    float high=age*(1.-age)*(.51+force*2.)*seed.z;
    vec2 xz=base.xy+frame.xy*along+frame.zw*side*(${track}+spread*(seed.x-.09));
    vec2 heights=mix(contactY[i].xy,contactY[i].zw,along);
    float y=mix(heights.x,heights.y,.5+.5*side)+.052+high;
    vec3 view=(viewMatrix*vec4(xz.x,y,xz.y,1.)).xyz;
    float d=length(view);
    float haze=step(.56,seed.y);
    float size=mix(.008+.009*seed.x,.062+age*.30,haze);
    q=position.xy;
    view.xy+=q*size*vec2(1.,.73);
    float fade=smoothstep(1.2,3.,d)*(1.-smoothstep(19.,31.,d));
    energy=vec2(strength*wet*fade*smoothstep(1.8,10.,speed)
      *smoothstep(0.,.11,age)*(1.-age)*mix(.29,.058,haze)*(1.+air*.37),0.);
    gl_Position=projectionMatrix*vec4(view,1.);
  }
`
const spray=`
  float alpha=energy.x*pow(max(0.,1.-dot(q,q)),2.);
`

export function drizzle(scene,cars) {
  const origin=[],trail=[],contactY=[]
  for(let i=0;i<lanes;i++){
    origin.push(new T.Vector4())
    trail.push(new T.Vector4())
    contactY.push(new T.Vector4())
  }
  const uniforms={
    rain:{value:0},wet:{value:0},seconds:{value:0},air:{value:0},strength:{value:1},
    driving:{value:new T.Vector2()},cabin:{value:new T.Vector2()},eyeGap:{value:4},
    origin:{value:origin},trail:{value:trail},contactY:{value:contactY},perCar:{value:192}
  }
  const rain=particles(scene,'Windblown rain',drops,uniforms,falling,streak)
  const splashMesh=particles(scene,'Raindrop impacts',hits,uniforms,contact,splash)
  const place=contactPoints(splashMesh)
  const tires=particles(scene,'Tire spray',lanes*192,uniforms,tire,spray)
  const nearest=new Int32Array(lanes),ranges=new Float32Array(lanes)
  return (camera,time,{ride,inside,speed=0,reduced}={})=>{
    const weather=scene.userData.weather
    const air=scene.userData.graphics?.name==='air'
    uniforms.seconds.value=time
    uniforms.rain.value=weather?.rain.value??0
    // The light film left by marine fog does not lift off the tires.
    uniforms.wet.value=T.MathUtils.smoothstep(weather?.wet.value??0,.36,.94)
    uniforms.strength.value=reduced ? .35 : 1
    uniforms.air.value=Number(air)
    const active=uniforms.rain.value>.002
    rain.visible=active
    splashMesh.visible=active&&!reduced
    tires.visible=false
    if(!active&&uniforms.wet.value<.002)return
    uniforms.eyeGap.value=ride?(inside?2.9:2.2):4.32
    uniforms.cabin.value.set(ride?.p.x??10000,ride?.p.z??10000)
    const velocity=ride?speed:0
    uniforms.driving.value.set(Math.sin(ride?.a??0)*velocity,-Math.cos(ride?.a??0)*velocity)
    rain.geometry.instanceCount=air?drops/2:drops
    splashMesh.geometry.instanceCount=air?hits/2:hits
    if(splashMesh.visible)place(camera)
    if(uniforms.wet.value<.002||reduced)return

    let count=0
    if(ride&&Math.abs(speed)>1.8){
      nearest[count]=-1
      ranges[count++]=-1
    }
    for(let i=0;i<cars.length;i++){
      const car=cars[i]
      if(car===ride||!car.auto||!(car.velocity>1.8))continue
      const d=(camera.position.x-car.p.x)**2+(camera.position.z-car.p.z)**2
      if(d>36**2||count===lanes&&d>=ranges[lanes-1])continue
      let slot=Math.min(count,lanes-1)
      while(slot>0&&ranges[slot-1]>d){
        nearest[slot]=nearest[slot-1]
        ranges[slot]=ranges[slot-1]
        slot--
      }
      ranges[slot]=d
      nearest[slot]=i
      count=Math.min(lanes,count+1)
    }
    for(let n=0;n<count;n++){
      const i=nearest[n],car=i<0?ride:cars[i]
      const v=i<0?speed:car.velocity
      const pace=Math.abs(v)
      const {x,z}=car.p
      const sx=Math.cos(car.a),sz=Math.sin(car.a),sign=Math.sign(v)
      const u=x-sign*axle*sz,w=z+sign*axle*sx
      const distance=sign*Math.min(5,.41+.245*pace)
      const dx=-distance*sz,dz=distance*sx
      origin[n].set(u,w,pace,i*.413)
      trail[n].set(dx,dz,sx,sz)
      contactY[n].set(ground(u-sx*track,w-sz*track),ground(u+sx*track,w+sz*track),
        ground(u+dx-sx*track,w+dz-sz*track),ground(u+dx+sx*track,w+dz+sz*track))
    }
    uniforms.perCar.value=air?96:192
    tires.geometry.instanceCount=count*uniforms.perCar.value
    tires.visible=count>0
  }
}
