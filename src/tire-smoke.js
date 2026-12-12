import * as T from 'three'
import {axle,track} from './car-model.js'
import {night} from './daylight.js'

// A repeating, trilinearly filtered field shared by the entire trail.
// Sample it in the expanding volume's frame, independent of camera angle.
function turbulence(){
  const n=32,bytes=new Uint8Array(n**3)
  let seed=5143
  for(let i=0;i<bytes.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    bytes[i]=seed>>>24
  }
  const field=new T.Data3DTexture(bytes,n,n,n)
  field.format=T.RedFormat
  field.wrapS=field.wrapT=field.wrapR=T.RepeatWrapping
  field.minFilter=field.magFilter=T.LinearFilter
  field.needsUpdate=true
  return field
}

// The box only bounds the fragments. Integrate through a soft ellipsoid
// using the chord length and two samples of moving, irregular density.
function smokeMaterial(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{eddy:{value:turbulence()},night},
    vertexShader:`
      attribute vec4 origin,plume,sweep;
      varying vec3 localPoint,localEye;
      varying vec3 state;
      void main(){
        // Sweep each new puff along the wheel's path on the road, including
        // the grade. It loses its forward stretch as turbulent air takes over.
        vec3 forward=sweep.xyz;
        vec3 across=normalize(vec3(forward.z,0.,-forward.x));
        mat3 axes=mat3(across,cross(forward,across),forward);
        vec3 size=vec3(origin.w,plume.x,origin.w+sweep.w);
        localPoint=position;
        localEye=((cameraPosition-origin.xyz)*axes)/size;
        float distanceToEye=length(cameraPosition-origin.xyz);
        float fade=smoothstep(.8,2.6,distanceToEye)*(1.-smoothstep(24.,47.,distanceToEye));
        state=vec3(plume.y*fade,plume.zw);
        gl_Position=projectionMatrix*viewMatrix*vec4(origin.xyz+axes*(position*size),1.);
      }`,
    fragmentShader:`
      uniform highp sampler3D eddy;
      uniform float night;
      varying vec3 localPoint,localEye;
      varying vec3 state;
      void main(){
        vec3 ray=normalize(localPoint-localEye);
        vec3 centre=localPoint-ray*dot(localPoint,ray);
        float chord=1.-dot(centre,centre);
        if(chord<=0.)discard;
        vec3 p=centre+vec3(.13*state.y,-.32*state.y,state.z);
        float folds=texture(eddy,p*.089).r;
        float wisps=texture(eddy,p*.226+.075*folds).r;
        float density=.69*folds+.31*wisps;
        float fringe=smoothstep(.13,.83,density+.52*chord-.24);
        float alpha=state.x*sqrt(chord)*fringe*(.47+.79*density);
        vec3 tint=mix(vec3(.46,.501,.55),vec3(.062,.077,.106),night);
        gl_FragColor=vec4(tint*(.92+.14*centre.y+.17*folds),alpha);
        #include <colorspace_fragment>
      }`
  })
}

const capacity=128
const {smoothstep,clamp}=T.MathUtils
export function tireSmoke(scene,ground){
  const box=new T.BoxGeometry(2,2,2)
  const geometry=new T.InstancedBufferGeometry()
  geometry.setAttribute('position',box.attributes.position)
  geometry.setIndex(box.index)
  const stream=name=>{
    const attr=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4)
    attr.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute(name,attr)
    return attr
  }
  const origin=stream('origin'),plume=stream('plume'),sweep=stream('sweep')
  const mesh=new T.Mesh(geometry,smokeMaterial())
  mesh.name='Tire smoke'
  mesh.frustumCulled=false
  mesh.renderOrder=2
  scene.add(mesh)

  const puffs=Array.from({length:capacity},()=>({}))
  const contact=new T.Vector3(),last=new T.Vector3(),up=new T.Vector3()
  let previous,clock,cursor,active,credit,seed
  function clear(){
    mesh.visible=false
    geometry.instanceCount=cursor=0
    active=false
    previous=null
    clock=-Infinity
    seed=8523
    credit=1
    for(const puff of puffs)puff.end=-Infinity
  }
  clear()
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  function emit(car,time,amount,vx,vz){
    const {p,a,obj}=car
    const heights=obj.userData.wheelHeights
    up.set(0,1,0).applyQuaternion(obj.quaternion)
    const c=Math.cos(a),s=Math.sin(a)
    for(let i=0;i<2;i++){
      const side=i*2-1
      // RL, RR share the car's sprung wheel offsets, not the lean of
      // the passenger cabin. Matrices may still be from the last render.
      contact.set(side*track,heights?.[2+i]??0,axle).applyQuaternion(obj.quaternion).add(p)
      const puff=puffs[cursor]
      cursor=(cursor+1)%capacity
      puff.x=contact.x
      puff.y=ground(contact.x,contact.z)+.07
      puff.z=contact.z
      puff.birth=time
      puff.life=1.46+.61*random()
      puff.end=time+puff.life
      puff.noise=29*random()
      puff.amount=amount*(.124+.064*random())
      const outward=side*(.64+random()*1.14)
      puff.vx=.15*vx+c*outward
      puff.vz=.15*vz+s*outward
      puff.lift=.22+.29*random()
      puff.spread=.42+.25*random()
      puff.drift=.15+.42*random()
      puff.slopeX=-up.x/up.y
      puff.slopeZ=-up.z/up.y
      const vy=vx*puff.slopeX+vz*puff.slopeZ
      const pace=Math.hypot(vx,vy,vz)
      puff.dx=pace?vx/pace:0
      puff.dy=pace?vy/pace:0
      puff.dz=pace?vz/pace:1
      puff.stretch=Math.min(.78,pace*.02)
    }
    active=true
  }

  function step(car,time,gripLoss,wet,reduced){
    if(reduced||wet>=.89){
      if(active)clear()
      return
    }
    if(time<clock)clear()
    if(time===clock)return
    const dt=time-clock
    clock=time
    const dry=1-smoothstep(wet,.08,.89)
    if(car && gripLoss>.035 && dry>.001){
      const continuous=car===previous && dt<.1
      const vx=continuous?(car.p.x-last.x)/dt:0
      const vz=continuous?(car.p.z-last.z)/dt:0
      const pace=Math.hypot(vx,vz)
      const amount=smoothstep(gripLoss,.035,.89)
      if(!continuous)credit=1
      else credit+=dt*(10+20*smoothstep(pace,0,15))*(.48+.52*amount)
      if(credit>=1){
        credit-=1
        // Never connect a jump between saved positions with a long streak.
        emit(car,time,amount,pace<65?vx:0,pace<65?vz:0)
      }
      last.copy(car.p)
      previous=car
    }else previous=null

    if(!active)return
    let n=0
    for(const puff of puffs){
      if(puff.end<=time)continue
      const t=time-puff.birth,u=t/puff.life
      // Drag sheds the initial wheel velocity quickly. The common bay
      // breeze carries the lighter strands away after the car has gone.
      const drag=(1-Math.exp(-3.4*t))*.294
      const dx=puff.vx*drag+t*puff.drift
      const dz=puff.vz*drag-t*.13
      const rise=t*(puff.lift+.138*t)
      const grade=(dx*puff.slopeX+dz*puff.slopeZ)*(1-u)
      const radius=.173+puff.spread*t+.13*drag
      const height=.094+.84*(radius-.173)
      const fade=(.48+.52*smoothstep(t,0,.082))*(1-smoothstep(u,.08,1))
      origin.setXYZW(n,puff.x+dx,puff.y+rise+grade,puff.z+dz,radius)
      sweep.setXYZW(n,puff.dx,puff.dy,puff.dz,puff.stretch*(1-smoothstep(t,.08,.75)))
      plume.setXYZW(n,height,puff.amount*fade*dry,t,puff.noise)
      n++
    }
    geometry.instanceCount=n
    active=n>0
    mesh.visible=active&&dry>.001
    if(mesh.visible)origin.needsUpdate=plume.needsUpdate=sweep.needsUpdate=true
  }
  return {step,clear}
}
