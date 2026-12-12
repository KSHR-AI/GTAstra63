import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {colony} from './sea-lion-model.js'
import {seaLionCalls,seaLionCycle,seaLionSplashes} from './sea-lion-cues.js'

const X=14.2,Z=-358.8
const {sin,cos,PI}=Math
const {smoothstep,lerp}=T.MathUtils

// Poses are relative to the upper faces of the timber, in metres.
const animals=[
  {x:-.38,z:1.42,yaw:-2.28,size:1.12,coat:0x664335,upright:1,bulk:1.13},
  {x:-1.41,z:-.31,yaw:-1.54,size:.91,coat:0xb07c57,upright:.095,bulk:.97},
  {x:-.20,z:-2.01,yaw:2.84,size:1.07,coat:0x926247,upright:.87,bulk:1.03},
  {x:.57,z:-.455,yaw:-.25,size:.85,coat:0x543f39,upright:.04,bulk:1},
  {x:1.15,z:1.87,yaw:1.24,size:.93,coat:0xbe8966,upright:.52,bulk:.96},
  {x:1.27,z:-2.56,yaw:1.95,size:1.02,coat:0x715045,upright:.12,bulk:1.04},
  {x:-1.08,z:3.28,yaw:PI,size:.86,coat:0x503d38,upright:.02,bulk:.97}
]

function pontoon(scene,water,deck){
  const planks=[],piles=[]
  // Reuse the pier's cedar atlas, including grain, knots and nail heads.
  const map=scene.getObjectByName('Hyde Street Pier')?.children.find(
    m=>m.geometry?.name==='Pier decking')?.material.map
  function part(g,x,y,z,hex,board=-1,fixed=false){
    const c=new T.Color(hex),uv=g.getAttribute('uv')
    const colors=[]
    for(let i=0;i<uv.count;i++){
      colors.push(c.r,c.g,c.b)
      if(board>=0)uv.setXY(i,uv.getX(i),1-(board%32+.97-uv.getY(i)*.94)/32)
      else uv.setXY(i,.43+uv.getX(i)*.14,.168+uv.getY(i)*.012)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    const batch=fixed?piles:planks
    batch.push(g.translate(x,y,z))
  }
  const box=(x,y,z,w,h,d,color,row)=>part(new T.BoxGeometry(w,h,d),x,y,z,color,row)
  box(0,-.245,0,4.38,.30,8.32,0x795d47)
  for(let i=0;i<40;i++){
    const tint=new T.Color(0xede8de).multiplyScalar(.92+.07*cos(13*i))
    box(0,-.053,i*.21-4.095,4.5,.106,.204,tint,13*i)
  }
  for(const s of [-1,1]){
    box(s*1.38,-.49,0,1.54,.54,8.22,0x32454a)
    box(s*2.19,-.207,0,.14,.212,8.39,0xad9986)
    box(0,-.217,s*4.14,4.5,.22,.156,0x978a7b,6)
    for(const z of [-3.94,-1.73,1.53,3.89]){
      box(s*2.267,-.195,z,.024,.22,.133,0x4c5d60)
      for(const h of [-.125,-.256])
        part(new T.CylinderGeometry(.021,.021,.022,7).rotateZ(PI/2),s*2.285,h,z,0xb9bcad)
    }
    for(const z of [-3.07,.78]){
      const tire=new T.TorusGeometry(.218,.074,6,20).rotateY(PI/2)
      part(tire,2.286*s,-.321,z,0x262930)
      box(2.283*s,-.106,z,.056,.171,.063,0xe1c193)
    }
    // Sliding steel collars keep the float captive on fixed guide piles.
    const z=3.31*s
    for(const [h,r,l,col] of [[.43,.151,1.76,0x594338],[.05,.16,.32,0x354038],
      [1.14,.157,.066,0x416064],[1.286,.172,.115,0xd5c8a5]]){
      part(new T.CylinderGeometry(r,r,l,12),2.56,h,z,col,-1,true)
    }
    part(new T.TorusGeometry(.292,.044,6,20).rotateX(PI/2),2.56,-.14,z,0x758687)
    for(const a of [-1,1])box(2.32,-.141,z+.199*a,.22,.087,.082,0x53666a)
  }
  for(const [parent,items,name] of [[water,piles,'Guide piles'],[deck,planks,'Cedar pontoon']]){
    const mesh=new T.Mesh(mergeGeometries(items),new T.MeshStandardMaterial({
      vertexColors:true,map:parent===deck?map??null:null,roughness:.8
    }))
    mesh.name=name
    mesh.castShadow=mesh.receiveShadow=true
    parent.add(mesh)
  }
}

// Soft occlusion under belly and foreflippers follows the rocking deck.
// Clip at the edge so it disappears naturally during the slide into the bay.
function contact(deck){
  const g=new T.PlaneGeometry(2,2).rotateX(-PI/2)
  const mesh=new T.InstancedMesh(g,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 p,board;
      void main(){
        p=position.xz;
        vec4 here=instanceMatrix*vec4(position,1.);
        board=here.xz;
        gl_Position=projectionMatrix*modelViewMatrix*here;
      }`,
    fragmentShader:`
      varying vec2 p,board;
      void main(){
        if(abs(board.x)>2.25||abs(board.y)>4.2)discard;
        float core=length((p-vec2(clamp(p.x,-.47,.31),0.))*vec2(1.7,1.45));
        float flippers=length((p-vec2(-.02,0.))*vec2(3.6,1.));
        float occlusion=.7*(1.-smoothstep(.1,.94,core));
        occlusion+=.21*(1.-smoothstep(.6,1.,flippers));
        gl_FragColor=vec4(.009,.006,.008,occlusion);
        #include <colorspace_fragment>
      }`
  }),animals.length)
  mesh.name='Sea lion contact shadows'
  mesh.boundingSphere=new T.Sphere(new T.Vector3(),6)
  deck.add(mesh)
  const pose=new T.Object3D()
  return (i,x,z,yaw,size)=>{
    pose.position.set(x,.004,z)
    pose.rotation.y=yaw
    pose.scale.set(size*1.43,1,size*.75)
    pose.updateMatrix()
    mesh.setMatrixAt(i,pose.matrix)
    mesh.instanceMatrix.needsUpdate=true
  }
}

// Times, lateral and longitudinal position, height of belly in deck space,
// pitch and yaw. Interpolate with velocities from adjacent timed poses.
const swim=[
  [6.16,-1.08,3.28,0,0,PI],
  [6.53,-1.24,3.28,0,0,PI],
  [6.93,-1.93,3.28,0,-.018,PI],
  [7.13,-2.33,3.28,-.03,-.31,PI],
  [7.47,-3.02,3.28,-.47,-.66,PI],
  [7.94,-3.74,3.06,-1.15,-.38,2.35],
  [8.44,-3.81,2.63,-1.16,-.09,PI/2],
  [9.75,-3.76,1.03,-.82,.085,PI/2],
  [10.2,-3.76,.5,-.635,.13,PI/2],
  [11.58,-3.66,-1.52,-.611,.016,1.66],
  [13.38,-4.08,-4.03,-.69,-.23,1.48],
  [14.11,-3.95,-4.88,-1.08,-.16,.16],
  [14.7,-3.58,-4.27,-.68,.29,-1.31],
  [15.46,-3.59,-3.22,-.61,.03,-1.56],
  [17.73,-3.87,.21,-.65,.02,-1.63],
  [19.04,-3.96,2.36,-.83,-.14,-1.29],
  [19.66,-3.69,3.1,-.84,.32,-.6],
  [20.02,-3.15,3.28,-.42,.54,-.08],
  [20.31,-2.57,3.28,-.017,.32,0],
  [20.66,-1.91,3.28,.011,.011,0],
  [21.36,-.86,3.28,0,0,0],
  [21.94,-.66,3.28,0,0,.65],
  [22.65,-.87,3.18,0,0,2.27],
  [23.28,-1.08,3.28,0,0,PI]
]
function swimPath(t,p){
  if(t<swim[0][0]||t>=swim.at(-1)[0])return false
  let i=0
  while(swim[i+1][0]<=t)i++
  const a=swim[Math.max(0,i-1)],b=swim[i],c=swim[i+1],d=swim[Math.min(swim.length-1,i+2)]
  const dt=c[0]-b[0],u=(t-b[0])/dt
  for(let k=1;k<=5;k++){
    const left=a===b?0:(c[k]-a[k])*dt/(c[0]-a[0])
    const right=c===d?0:(d[k]-b[k])*dt/(d[0]-b[0])
    p[k]=lerp(b[k],c[k],u*u*(3-2*u))+u*(1-u)*((1-u)*left-u*right)
  }
  return true
}

// Draw directly on the bay surface. The broken dark reflection spreads
// toward the eye while a paired bow wave trails the surfacing swimmer.
function wash(water){
  const swimmer=new T.Vector4(),splash=new T.Vector3(),clock={value:0}
  const mesh=new T.Mesh(new T.PlaneGeometry(14,16).rotateX(-PI/2),new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    uniforms:{swimmer:{value:swimmer},splash:{value:splash},clock},
    vertexShader:`
      varying vec2 p,eye;
      void main(){
        p=position.xz;
        eye=cameraPosition.xz-modelMatrix[3].xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p,eye;
      uniform vec4 swimmer;
      uniform vec3 splash;
      uniform float clock;
      void main(){
        float a=sin(8.*p.x+5.*p.y-clock*2.4);
        float b=sin(5.*p.x-16.*p.y+clock*3.+a);
        float c=cos(33.*p.x+24.*p.y-5.*clock+b*2.);
        float chop=.5*a+.28*b+.22*c;
        vec2 q=abs(p+.12*chop)-vec2(2.24,4.17);
        float edge=length(max(q,vec2(0.)));
        vec2 dir=normalize(eye-p);
        vec2 shadow=abs(p-dir*(1.29+.59*chop)+.45*chop)-vec2(2.08,4.14);
        float shade=.65*(1.-smoothstep(0.,1.6,edge));
        shade+=.27*(1.-smoothstep(-.22,.41,max(shadow.x,shadow.y)));
        vec2 fish=p-swimmer.xy;
        float along=dot(fish,vec2(cos(swimmer.z),-sin(swimmer.z)));
        float across=dot(fish,vec2(sin(swimmer.z),cos(swimmer.z)));
        float envelope=length(vec2((along+.4)*.46,across)+.13*chop);
        shade+=.5*swimmer.w*(1.-smoothstep(.08,.62,envelope));
        float crest=abs(across)-.35+.37*along+.106*chop;
        float wake=(1.-smoothstep(.01,.17,abs(crest)))*(1.-smoothstep(0.,2.46,-along));
        wake*=1.-smoothstep(.31,.91,along);
        float ripples=length(fish+.053*chop);
        wake+=.43*pow(max(0.,cos(21.*ripples-8.*clock)),5.)*(1.-smoothstep(.22,1.28,ripples));
        float r=length(p-splash.xy+.107*chop)-1.07*splash.z;
        float wave=(1.-smoothstep(.03,.32,abs(r)))*(1.-smoothstep(.13,2.,splash.z));
        float foam=(wake*swimmer.w+1.37*wave+.25*(1.-smoothstep(0.,.39,edge)));
        foam*=smoothstep(-.34,.79,chop+.28*c);
        float alpha=clamp(shade+foam,0.,.84);
        alpha*=1.-smoothstep(6.38,7.,max(abs(p.x),abs(p.y)-1.));
        vec3 color=mix(vec3(.006,.019,.024),vec3(.67,.82,.87),smoothstep(.0,.71,foam));
        gl_FragColor=vec4(color,alpha);
        #include <colorspace_fragment>
      }`
  }))
  mesh.position.y=.003
  mesh.renderOrder=2
  mesh.name='Pontoon shadow and ripples'
  water.add(mesh)
  const spray=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshStandardMaterial({color:0xcce6e9,roughness:.19}),38)
  spray.name='Sea spray'
  spray.boundingSphere=new T.Sphere(new T.Vector3(),7.8)
  water.add(spray)
  const pose=new T.Object3D()
  return (time,t,x,z,yaw,visible)=>{
    clock.value=time
    swimmer.set(x,z,yaw,visible)
    splash.set(0,0,10)
    for(const [phase,u,v] of seaLionSplashes){
      if(phase<=t)splash.set(u-X,v-Z,t-phase)
    }
    let count=0
    if(splash.z<.96)for(let i=0;i<spray.instanceMatrix.count;i++){
      const age=splash.z-.085*(1+sin(i*5)),power=2.54+1.22*sin(i*8)
      const h=age*(power-4.91*age)
      if(h<=0)continue
      const r=(.11+age*(1.07+.77*cos(2*i))),size=.023+.013*sin(i*4)
      pose.position.set(splash.x+r*cos(i*2.4),h,splash.y+r*sin(i*2.4))
      pose.scale.set(size,size*(1.13+Math.abs(power-9.82*age)*.39),size)
      pose.updateMatrix()
      spray.setMatrixAt(count++,pose.matrix)
    }
    spray.visible=count>0
    spray.count=count
    if(count)spray.instanceMatrix.needsUpdate=true
  }
}

export function seaLions(scene){
  const water=new T.Group(),deck=new T.Group()
  water.name='Hyde Street sea lions'
  water.position.set(X,-1,Z)
  deck.name='Floating haul-out'
  scene.add(water)
  water.add(deck)
  pontoon(scene,water,deck)
  const {skin,distant,rigs}=colony(animals)
  deck.add(skin,distant)
  const press=contact(deck),wake=wash(water),p=[],swimmer=new T.Vector3()
  function move(time){
    const t=time%seaLionCycle
    deck.position.y=.45+.039*sin(1.83*time)+.014*sin(3.4*time)
    deck.rotation.set(.008*cos(time*1.77),0,.014*sin(time*1.58))
    deck.updateMatrix()
    for(let i=0;i<animals.length;i++){
      let {x,z,size,yaw,upright}=animals[i]
      const {root,chest,head,jaw,fins,feet,eyes}=rigs[i]
      const a=time*(1.24+.08*i)+i*2.76
      const attention=.57*a+i*.83
      const glance=smoothstep(sin(attention),-.32,.45)-smoothstep(sin(attention+1.8),.57,.94)
      let bark=0
      if(i===0||i===2)for(const [phase,,v] of seaLionCalls){
        if((v>Z)!==(i===0))continue
        const dt=t-phase
        bark=Math.max(bark,smoothstep(dt,-.09,.06)*(1-smoothstep(dt,.18,.39)))
      }
      const roll=i===3?smoothstep(.5+.5*sin(.63*time-1),.52,.97):0
      let height=0,pitch=0,paddle=0,lift=0
      if(i===animals.length-1){
        lift=smoothstep(t,5.23,6.05)*(1-smoothstep(t,6.25,6.81))
        if(swimPath(t,p)){
          x=p[1];z=p[2];height=p[3];pitch=p[4];yaw=p[5]
          paddle=smoothstep(t,7.1,7.74)*(1-smoothstep(t,20.03,20.62))
          // Keep the swimmer independent of deck heave once clear.
          swimmer.set(x,0,z).applyMatrix4(deck.matrix)
          height+=paddle*(.45-swimmer.y+.044*sin(time*4.46))
          pitch+=paddle*.071*cos(time*4.46)
          yaw+=paddle*.051*sin(time*4.46)
        }
        const breaking=smoothstep(height,-.96,-.72)*smoothstep(t,7.12,7.32)*(1-smoothstep(t,20.07,20.33))
        wake(time,t,x,z,yaw,breaking)
      }
      press(i,x,z,yaw,size)
      root.position.set(x,height+size*.27,z)
      root.rotation.set(.28*paddle*sin(a*1.44),yaw,pitch,'YZX')
      root.scale.setScalar(size)
      // A lifted rib cage rolls to one side. Keep the supporting forelimb
      // folded in and raise the free flipper into the air.
      chest.rotation.set(.95*roll,.044*sin(a*.45)+.07*paddle*sin(a*3),
        .013*sin(a)+.103*bark+.09*paddle*cos(a*3)+.24*lift,'YZX')
      chest.scale.set(1,1+.037*sin(a),1+.016*sin(a-.24))
      head.rotation.set(.065*sin(a*.71)-.37*roll,(.22+.17*upright)*glance+.027*sin(a),
        .087*cos(a*.82)+.16*upright+.21*bark+.23*paddle+.21*lift)
      jaw.rotation.z=-.61*bark
      const blink=smoothstep(cos(a*.91+.4*sin(a*.36)),.988,.999)
      const nap=i===1||i===5 ? smoothstep(sin(.55*a),-.08,.52) : 0
      eyes.scale.y=1-.91*Math.max(blink,nap)
      for(let j=0;j<2;j++){
        const s=j*2-1
        const stretch=smoothstep(sin(a*.68+s*2.3),.87,1)
        fins[j].rotation.set(-s*(.22*stretch+.033*sin(a)+paddle*(.34+.43*sin(a*3)))+
          (j? -1.87:.44)*roll,s*(.11*stretch+.51*paddle*cos(a*3)),.008*cos(a)-.071*bark-.038*roll-.16*lift)
        feet[j].rotation.set(-s*(.31*stretch+.09*paddle),s*.19*paddle*sin(a*3),-.11*stretch+.19*paddle*sin(a*3-.72))
      }
    }
    water.updateMatrixWorld(true)
  }
  move(0)
  let last=0
  const previous=scene.onBeforeRender
  scene.onBeforeRender=function(renderer,scene,camera,...rest){
    previous.call(this,renderer,scene,camera,...rest)
    const d=camera.position.distanceToSquared(water.position)
    water.visible=d<130**2
    if(!water.visible)return
    // Compare distance in focal-length units so binocular magnification
    // keeps the fine silhouette even from a more distant stand.
    const focal=Math.abs(camera.projectionMatrix.elements[5])
    const limit=(skin.visible?33:29)*Math.max(1,focal/2.4)
    skin.visible=d<limit*limit
    distant.visible=!skin.visible
    const seconds=scene.userData.seconds??scene.userData.skyClock?.value??0
    const time=distant.visible?Math.floor(seconds*12)/12:seconds
    if(time!==last){move(time);last=time}
  }
  return water
}
