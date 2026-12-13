import * as T from 'three'
import {night} from './daylight.js'
import {height} from './street-surface.js'

// The selected vehicle projects into the actual material of each receiver.
// Keep uniforms live across switches of camera, vehicle and graphics preset.
const projector={value:new T.Matrix4()}
const beam={value:new T.Vector3()} // power, steering, colour temperature
const person={value:new T.Vector3()}
const blocker={value:new T.Vector3()}
const emitter={value:new T.Vector3()}
// Pair centres in chassis space, from the coupe, sedan, wagon and roadster lenses.
const lampsAt=[[.604,.558,2.225],[.59,.607,2.228],[.607,.65,2.247],[.602,.572,2.225]]
const bumper=2.22
const uniforms={lampProjector:projector,lampBeam:beam,lampWalker:person,lampBlocker:blocker,
  lampEmitter:emitter,lampDark:night}

// A cut-off below the horizon keeps the light off upper floors. Two separate
// reflector bowls each cast a soft shadow from the pedestrian or lead car.
const pattern=`
  float lampOcclusion(vec2 point,float source,vec3 obstacle) {
    if(obstacle.y<=0. || point.y<=obstacle.y) return 1.;
    float fraction=obstacle.y/point.y;
    float d=abs(mix(source,point.x,fraction)-obstacle.x);
    float blur=.045+.16*(1.-fraction);
    return smoothstep(obstacle.z-blur,obstacle.z+blur,d);
  }
  float lampLobe(float x,float t) {
    float width=.49+t*.295;
    float u=abs(x)/width;
    float spread=1.-smoothstep(.09,1.74,u);
    float core=1.-smoothstep(.02,.86,u);
    // Narrow hot spot inside the fluted glass's broader fan. Leave the
    // two cores legible from the driver's eye, beyond the hood line.
    float focus=1.-smoothstep(.08,.59+.103*t,abs(x));
    return .36*spread+.25*core+.99*focus;
  }
  float beamFan(float x,float t,float dark) {
    if(dark<=0.)return lampLobe(x,t);
    float u=abs(x)/(.54+.29*t);
    float low=.70*(1.-smoothstep(.06,1.52,u))+.30*(1.-smoothstep(.02,.88,u));
    return dark>=1.?low:mix(lampLobe(x,t),low,dark);
  }
  vec3 lampColour(float cool) {
    return mix(vec3(1.,.736,.409),vec3(.847,.939,1.),cool);
  }
`
const projection=`
  uniform mat4 lampProjector;
  uniform vec3 lampBeam;
  uniform vec3 lampWalker, lampBlocker, lampEmitter;
  uniform float lampDark;
  ${pattern}
  vec3 lampIrradiance(vec3 w,vec3 n) {
    vec3 p=(lampProjector*vec4(w,1.)).xyz;
    float t=-p.z-mix(2.225,lampEmitter.z,lampDark);
    if(t<=0. || t>32. || abs(p.x)>1.25+.73*t)return vec3(0.);
    float level=p.y-mix(.59,lampEmitter.y,lampDark);
    float aim=level/(t+.63);
    if(aim> .115 || aim< -.69)return vec3(0.);
    float offset=p.x-lampBeam.y*t;
    // The right hand shoulder gets a little more reach on a two-way road.
    float stepUp=.018*smoothstep(.02,.17,offset/(t+1.));
    float cutoff=1.-smoothstep(-.029+stepUp,.012+stepUp,aim);
    float veil=(1.-smoothstep(.01,.115,aim))*.049;
    float vertical=smoothstep(-.69,-.17,aim)*(.945*cutoff+veil);
    float falloff=(1.-smoothstep(21.,32.,t))/(1.+.0039*t*t);
    vec2 surface=vec2(p.x,t);
    float axle=mix(.61,lampEmitter.x,lampDark);
    float lx=offset+axle+.031*t,rx=offset-axle-.054*t;
    float left=beamFan(lx,t,lampDark);
    float right=beamFan(rx,t,lampDark);
    left*=lampOcclusion(surface,-axle,lampWalker)*lampOcclusion(surface,-axle,lampBlocker);
    right*=lampOcclusion(surface,axle,lampWalker)*lampOcclusion(surface,axle,lampBlocker);
    vec3 axis=mat3(lampProjector)*(n*mat3(viewMatrix));
    vec3 incident=normalize(vec3(-p.x,-level,t));
    float facing=max(0.,dot(incident,axis));
    float strength=(left+right)*vertical*falloff*lampBeam.x;
    // Beam intensity rises towards the horizon to compensate for grazing
    // angles on the pavement. Upright, front-facing objects catch it too.
    float roadFill=mix(.84,mix(.46,1.11,smoothstep(2.,13.,t)),lampDark);
    return lampColour(lampBeam.z)*strength*(roadFill*max(axis.y,0.)+1.58*facing);
  }
`

export function receiveHeadlights(shader) {
  Object.assign(shader.uniforms,uniforms)
  shader.fragmentShader=projection+shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(lampBeam.x>.001){
      vec3 lampReturn=diffuseColor.rgb;
      #ifdef STREET_RUNOFF
        // Coarse stones facing the lamps scatter light back towards the
        // driver even on saturated asphalt. Keep road paint separate.
        float darkStone=1.-smoothstep(.055,.241,max(max(lampReturn.x,lampReturn.y),lampReturn.z));
        lampReturn+=darkStone*(.013+mix(.032,.010,lampDark)*pavingWet+lampReturn*(.38+mix(.64,.40,lampDark)*pavingWet));
      #endif
      outgoingLight+=lampReturn*lampIrradiance(districtPoint,normal);
    }
    #include <opaque_fragment>
  `)
}

// A shared, depth-tested strip for all nearby traffic. Regular instancing
// would place the whole decal on one plane and cut it off at crests. Sample
// the terrain instead, using a common index buffer and a single draw.
const rows=[-3.2,-2.5,-1.5,-.85,-.001,0,.6,1.4,2.3,3.5,5,6.5,8,9.5,11,12.5,14,15.5,17,18.5,20]
const across=4,stride=rows.length*(across+1)
function trafficSpill(capacity) {
  const geometry=new T.BufferGeometry(),indices=[]
  for(let i=0;i<capacity;i++)for(let row=1;row<rows.length;row++){
    if(rows[row]===0)continue
    for(let col=0;col<across;col++){
      const v=i*stride+row*(across+1)+col
      indices.push(v,v-across-1,v+1,v+1,v-across-1,v-across)
    }
  }
  const stream=(name,n)=>{
    const data=new T.BufferAttribute(new Float32Array(capacity*stride*n),n).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute(name,data)
    return data
  }
  const position=stream('position',3),coord=stream('spillCoord',4),walker=stream('spillWalker',2)
  geometry.setIndex(indices)
  const material=new T.ShaderMaterial({
    depthWrite:false,depthTest:true,transparent:true,blending:T.AdditiveBlending,side:T.DoubleSide,
    uniforms:{spillNight:night},
    vertexShader:`
      attribute vec4 spillCoord;
      attribute vec2 spillWalker;
      varying vec4 lamp;
      varying vec2 foot;
      void main(){
        lamp=spillCoord;
        foot=spillWalker;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec4 lamp;
      varying vec2 foot;
      ${pattern}
      uniform float spillNight;
      void main(){
        float x=lamp.x,t=lamp.y;
        float energy=lamp.w;
        if(lamp.z<0.){
          // Four short amber pools, anchored to the same graded road
          // mesh as dipped beams. No scene lights or additional pass.
          vec2 uv=vec2(abs(x)-.72,abs(t)-.23)*vec2(1.26,.62);
          float pool=1.-smoothstep(.04,1.28,length(uv));
          gl_FragColor=vec4(.58,.112,.004,energy*pool*pool);
        }else if(t<0.){
          float dx=abs(x)-.59;
          float red=(1.-smoothstep(.0,.39-.41*t,abs(dx)));
          red*=smoothstep(.0,.51,-t)*(1.-smoothstep(.41,3.2,-t));
          gl_FragColor=vec4(.057,.0012,.0003,energy*red*mix(1.,.31,spillNight));
        }else{
          vec3 body=vec3(foot,.284);
          float lx=x+.61+.031*t,rx=x-.61-.054*t;
          float a=beamFan(lx,t,spillNight)*lampOcclusion(lamp.xy,-.61,body);
          float b=beamFan(rx,t,spillNight)*lampOcclusion(lamp.xy,.61,body);
          float fade=smoothstep(.0,mix(1.9,3.3,spillNight),t)*(1.-smoothstep(11.,20.,t));
          float light=mix(1.,.37,spillNight)*(a+b)*fade/(1.+.014*t*t);
          gl_FragColor=vec4(lampColour(lamp.z)*.076,light*energy);
        }
        #include <colorspace_fragment>
      }`
  })
  material.forceSinglePass=true
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Traffic lamp spill'
  mesh.frustumCulled=false
  mesh.visible=false
  let n=0,count=0
  function append(car,ground,power,primary,player,hazard=false){
    const {obj,p,a,variant}=car
    const {steer,brake}=obj.userData.lamps
    const c=Math.cos(a),s=Math.sin(a)
    const px=player?player.x-p.x:0,pz=player?player.z-p.z:0
    const shift=steer*.38
    const fwd=px*s-pz*c-2.23,side=px*c+pz*s-fwd*shift
    const up=obj.matrixWorld.elements
    const [,lensY,lensZ]=lampsAt[variant]??lampsAt[0]
    const dark=night.value
    for(const t of rows){
      // The projected car goes last so it needs only the first (red)
      // part of this strip. No empty fullscreen pass from the driver seat.
      if(primary && t>=0)break
      if(t!==rows[0] && t!==0)count+=across*6
      const rear=t<0,axial=rear?t-bumper:t+T.MathUtils.lerp(2.23,lensZ,dark)
      const width=rear?1.14-.46*t:1.55+.54*t
      for(let i=0;i<=across;i++){
        const x=(2*i/across-1)*width,offset=x+(rear?0:t*shift)
        const u=offset*c+axial*s,v=offset*s-axial*c
        const X=p.x+u,Z=p.z+v,Y=ground(X,Z)
        // Vertical offset from the tilted chassis. A bank rising into the
        // cutoff goes dark as it would in the projected light.
        const h=up[4]*u+up[5]*(Y-p.y)+up[6]*v
        const level=h-T.MathUtils.lerp(.59,lensY,dark)
        const cutoff=1.-T.MathUtils.smoothstep(level,T.MathUtils.lerp(-.025*t,-.032*t,dark),
          T.MathUtils.lerp(.023*t+.13,.018*t+.08,dark))
        const light=rear ? .22+.78*brake.value : cutoff
        position.setXYZ(n,X,Y+.024,Z)
        coord.setXYZW(n,x,t,hazard?-1:variant===1||variant===3?1:0,hazard?power:power*light)
        walker.setXY(n++,side,fwd)
      }
    }
  }
  function flush(){
    mesh.visible=n>0
    geometry.setDrawRange(0,count)
    for(const attr of [position,coord,walker]){
      if(!n)break
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,n*attr.itemSize)
      attr.needsUpdate=true
    }
    n=count=0
  }
  return {mesh,append,flush}
}

// A car parked facing a building should remain dark. The starting coupe
// keeps its parking lights and beams until the player selects another car.
export function headlights(scene,cars,player,ground=height) {
  const spill=trafficSpill(cars.length)
  const local=new T.Vector3()
  const weather=scene.userData.weather
  let selected=cars[0],parkedAt=Infinity
  if(weather)for(const car of cars){
    const fallback=car.obj.userData.lamps.local
    if(fallback)fallback.value=0
  }
  scene.add(spill.mesh)
  return function update(camera,time,ride) {
    // Leave the lamps on briefly after the driver gets out.
    if(ride){selected=ride;parkedAt=time}
    const active=1.-T.MathUtils.smoothstep(time-parkedAt,7,8.4)
    const storm=weather?T.MathUtils.smoothstep(Math.max(weather.mist.value,weather.rain.value*1.6),.12,.72):0
    const light=night.value+.32*storm*(1.-night.value)
    beam.value.set(0,0,0)
    const walker=ride || !player?.visible ? null : player.position
    if(selected?.obj.visible && active*light>.001){
      const {obj,variant}=selected
      const {steer}=obj.userData.lamps
      obj.userData.cabin.updateWorldMatrix(true,false)
      projector.value.copy(obj.userData.cabin.matrixWorld).invert()
      beam.value.set(active*light,steer*.38,variant===1||variant===3?1:0)
      emitter.value.fromArray(lampsAt[variant]??lampsAt[0])
      const origin=T.MathUtils.lerp(bumper,emitter.value.z,night.value)
      person.value.set(0,0,0)
      blocker.value.set(0,0,0)
      if(walker){
        local.copy(walker).applyMatrix4(projector.value)
        if(local.y<.98 && local.y>-.89)person.value.set(local.x,-local.z-origin,.284)
      }
      let nearest=32
      for(const other of cars){
        if(other===selected || !other.obj.visible)continue
        local.copy(other.p).applyMatrix4(projector.value)
        const t=-local.z-origin
        if(t<1.35 || t>=nearest || Math.abs(local.x-beam.value.y*t)>1.36+.15*t)continue
        if(night.value>.5 && (local.y>1.25+t*.02 || local.y< -1.05-t*.035))continue
        const angle=other.a-selected.a
        const width=.91*Math.abs(Math.cos(angle))+2.1*Math.abs(Math.sin(angle))
        blocker.value.set(local.x,t+1.,width)
        nearest=t
      }
    }
    let selectedPower=0
    for(const car of cars){
      const {obj,p}=car
      const powered=!obj.visible?0:car===selected?active:car.auto?1:0
      const strength=powered*light
      const {lamps}=obj.userData
      lamps.hazard.value=car.hazard||0
      lamps.run.value=powered
      lamps.power.value=powered*night.value
      // A driver's flasher keeps its phase when the camera turns away.
      // The game clock also freezes and resumes it with Photo Mode.
      lamps.signal.value=car.auto && car.signalling && (time/.72+lamps.phase)%1<.5 ? 1 : 0
      if(car.auto && car.velocity<.1)lamps.brake.value=1
      const flashing=obj.visible && lamps.hazard.value>0 && car!==selected
      if(strength<=.001 && !flashing)continue
      const distance=camera.position.distanceToSquared(p)
      if(distance>=84*84)continue
      obj.updateWorldMatrix(true,false)
      const fade=1.-T.MathUtils.smoothstep(distance,55*55,84*84)
      if(car===selected)selectedPower=strength*fade
      else if(flashing)spill.append(car,ground,lamps.hazard.value*fade,false,walker,true)
      else spill.append(car,ground,strength*fade,false,walker)
    }
    if(selectedPower>0)spill.append(selected,ground,selectedPower,true,walker)
    spill.flush()
  }
}
