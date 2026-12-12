import * as T from 'three'
import {axle,track} from './car-model.js'
import {night} from './daylight.js'

// One pair of quads per tick. Even at a continuous 60 Hz slide, the
// oldest rubber has finished fading before the ring turns over.
const capacity=720,life=11,halfWidth=.109,stride=7
const pair=8*stride

function rubber(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    blending:T.MultiplyBlending,premultipliedAlpha:true,
    uniforms:{wear:{value:0},wet:{value:0},night},
    vertexShader:`
      attribute vec2 deposit;
      uniform float wear;
      varying vec2 trail;
      varying float pressure;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        trail=uv;
        pressure=deposit.y*(1.-smoothstep(2.,${life}.,wear-deposit.x))
          *(1.-smoothstep(32.,65.,length(p.xyz)));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 trail;
      varying float pressure;
      uniform float wet,night;
      float grain(vec2 p){
        vec2 cell=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        vec4 h=fract((cell.x+cell.y*113.)* .1031+vec4(0.,.1031,11.6503,11.7534));
        h*=h+33.33;
        h=fract((h+h)*h);
        vec2 row=mix(h.xz,h.yw,f.x);
        return mix(row.x,row.y,f.y);
      }
      void main(){
        // Metres across and along the swept patch. The three drainage
        // channels line up with the tread section in wheelGeometry.
        float x=abs(trail.x);
        vec2 pixel=fwidth(trail);
        float aa=max(.0015,pixel.x*.55);
        float channel=min(x,abs(x-.051));
        float groove=1.-smoothstep(.005-aa,.005+aa,channel);
        float fleck=grain(trail*vec2(167.,19.));
        float scrub=grain(trail*vec2(29.,2.1));
        float edge=.094+.018*(scrub-.5);
        float shoulder=1.-smoothstep(edge-.018-aa,edge+.009+aa,x);
        float grainFade=1.-smoothstep(.003,.013,pixel.x);
        float cuts=cos(79.*x+trail.y*116.)*(1.-smoothstep(.013,.046,pixel.y));
        float ink=.86+.31*(scrub-.5)+grainFade*(.46*(fleck-.5)-.12*cuts);
        ink*=1.-.64*groove*(1.-smoothstep(.007,.022,pixel.x));
        // Multiply the road, including its lighting, seams and reflections.
        float amount=pressure*shoulder*ink*(1.-.31*wet)*(1.-.12*night);
        gl_FragColor=vec4(1.-vec3(.68,.66,.62)*amount,1.);
        #include <colorspace_fragment>
      }`
  })
}

export function tireTracks(scene,ground){
  const geometry=new T.BufferGeometry()
  const buffer=new T.InterleavedBuffer(new Float32Array(capacity*pair),stride)
  buffer.setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',new T.InterleavedBufferAttribute(buffer,3,0))
  geometry.setAttribute('uv',new T.InterleavedBufferAttribute(buffer,2,3))
  geometry.setAttribute('deposit',new T.InterleavedBufferAttribute(buffer,2,5))
  // Repeat only the indices, so a live range straddling the wrap is
  // still one draw. Each quad owns both ends to allow breaks in the trail.
  const index=new Uint16Array(24*capacity)
  for(let i=0;i<capacity*4;i++){
    const v=(i%(2*capacity))*4
    index.set([v,v+1,v+2,v+2,v+1,v+3],i*6)
  }
  geometry.setIndex(new T.BufferAttribute(index,1))
  const mesh=new T.Mesh(geometry,rubber())
  mesh.name='Rear tire tracks'
  mesh.renderOrder=-2
  mesh.frustumCulled=false
  scene.add(mesh)
  const {uniforms}=mesh.material
  const tires=[-1,1].map(side=>({
    side,point:new T.Vector3(),last:new T.Vector3(),across:new T.Vector3(),
    offset:new T.Vector3(),length:0
  }))
  const data=buffer.array,stamps=new Float64Array(capacity)
  let first,count,wear,time,vehicle,pressure,stamp

  function clear(){
    first=count=wear=0
    time=vehicle=null
    mesh.visible=false
    geometry.setDrawRange(0,0)
    buffer.clearUpdateRanges()
  }
  clear()

  function row(at,point,offset,distance,age,strength){
    for(let side=-1;side<=1;side+=2){
      const x=point.x+side*offset.x,z=point.z+side*offset.z
      data[at++]=x
      data[at++]=ground(x,z)+.017 // Stand just above raised lane paint and rail heads.
      data[at++]=z
      data[at++]=side*halfWidth
      data[at++]=distance
      data[at++]=age
      data[at++]=strength
    }
  }

  function step(car,now,gripLoss=0,wet=0){
    if(time!==null && now<time)clear()
    const dt=time===null?0:now-time
    time=now
    // Integrate wash-off instead of scaling age by the current weather.
    // Dried pavement cannot bring back marks made during a shower.
    wear+=dt*(1+5*wet)
    uniforms.wear.value=wear
    uniforms.wet.value=wet
    while(count && wear-stamps[first]>=life){
      first=(first+1)%capacity
      count--
    }
    mesh.visible=count>0
    geometry.setDrawRange(first*12,count*12)
    if(!car || gripLoss<=.015){
      vehicle=null
      return
    }

    let start=vehicle!==car || dt>.06
    const springs=car.obj.userData.wheelHeights
    for(const tire of tires){
      const {point,last,offset,across,side}=tire
      point.set(side*track,springs?.[side<0?2:3]??0,axle).applyQuaternion(car.obj.quaternion).add(car.p)
      const y=ground(point.x,point.z)
      if(Math.abs(y-point.y)>.1){vehicle=null;return}
      point.y=y
      // Sweep perpendicular to each patch's actual travel, even if the
      // body has yawed far enough to slide broadside or backwards.
      const dx=point.x-last.x,dz=point.z-last.z
      const run=Math.hypot(dx,dz)
      if(run>.95 || Math.abs(point.y-last.y)>.04+.36*run)start=true
      // At speed a raised curb can have the same end-to-end slope as
      // a street. Reject a step in the middle of an otherwise valid span.
      if(!start && Math.abs(ground(last.x+dx*.5,last.z+dz*.5)-(last.y+y)*.5)>.05)start=true
      offset.set(-dz,0,dx).normalize().multiplyScalar(halfWidth)
      if(!start && offset.dot(across)<0)start=true
      const rise=ground(point.x+offset.x,point.z+offset.z)-ground(point.x-offset.x,point.z-offset.z)
      if(Math.abs(rise)>.1){vehicle=null;return}
      offset.multiplyScalar(halfWidth/Math.hypot(halfWidth,rise*.5))
    }
    if(start){
      for(const tire of tires){
        tire.last.copy(tire.point)
        tire.across.set(0,0,0)
        tire.length=0
      }
      vehicle=car
      stamp=wear
      pressure=0
      return
    }
    if(tires.some(t=>t.point.distanceToSquared(t.last)<.025**2))return
    const strength=T.MathUtils.smoothstep(gripLoss,0,1)*(1-.43*wet)
    const slot=(first+count)%capacity
    let at=slot*pair
    for(const tire of tires){
      const {point,last,across,offset}=tire
      if(!tire.length)across.copy(offset)
      row(at,last,across,tire.length,stamp,pressure)
      tire.length+=point.distanceTo(last)
      row(at+2*stride,point,offset,tire.length,wear,strength)
      at+=4*stride
      across.copy(offset)
      last.copy(point)
    }
    pressure=strength
    stamp=stamps[slot]=wear
    if(count===capacity)first=(first+1)%capacity
    else count++
    geometry.setDrawRange(first*12,count*12)
    mesh.visible=true
    // Several ticks may precede a render. Merge consecutive uploads and
    // stop accumulating ranges if a whole lap is simulated offscreen.
    const ranges=buffer.updateRanges
    const tail=ranges.at(-1)
    if(tail && tail.start+tail.count===slot*pair)tail.count+=pair
    else if(ranges.length<2)buffer.addUpdateRange(slot*pair,pair)
    buffer.needsUpdate=true
  }
  return {step,clear}
}
