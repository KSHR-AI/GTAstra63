import * as T from 'three'
import {night} from './daylight.js'

const {smoothstep,clamp}=T.MathUtils
const capacity=128,up=new T.Vector3(0,1,0)

// A twisted strip, torn off obliquely. Separate face normals let the crease
// pick up the street reflection for just part of a tumble.
function fragments(){
  const a=[-.5,0,-.28],b=[.21,0,-.5],c=[.5,.09,.08],d=[-.33,.12,.5],e=[-.08,.16,-.06]
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([...a,...e,...b,...b,...e,...c,...c,...e,...d,...d,...e,...a],3))
  g.computeVertexNormals()
  const mesh=new T.InstancedMesh(g,new T.MeshStandardMaterial({
    side:T.DoubleSide,metalness:.4,roughness:.38
  }),capacity)
  mesh.name='Impact fragments'
  mesh.setColorAt(0,new T.Color())
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.instanceColor.setUsage(T.DynamicDrawUsage)
  mesh.receiveShadow=true
  return mesh
}

// Share the translucent pass. A nonzero sweep draws a short exposure along
// the spark's actual velocity, otherwise the quad carries airborne road dust.
function haze(){
  const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  for(const name of ['origin','sweep']){
    const attr=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4)
    g.setAttribute(name,attr.setUsage(T.DynamicDrawUsage))
  }
  const mesh=new T.Mesh(g,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{night},
    vertexShader:`
      attribute vec4 origin,sweep;
      varying vec2 q;
      varying float opacity,trail;
      void main(){
        vec3 p=(viewMatrix*vec4(origin.xyz,1.)).xyz;
        vec3 v=mat3(viewMatrix)*sweep.xyz;
        q=position.xy;
        opacity=sweep.w*smoothstep(.34,1.5,length(p))*(1.-smoothstep(27.,52.,length(p)));
        trail=length(v);
        if(trail>0.){
          vec2 axis=v.xy+v.z*p.xy/max(.2,-p.z);
          axis=length(axis)>.0001?normalize(axis):vec2(0.,1.);
          p+=v*(q.y-1.)*.5;
          p.xy+=mat2(axis.y,-axis.x,axis.x,axis.y)*q*origin.w;
        }else p.xy+=q*origin.w*vec2(1.,.76);
        gl_Position=projectionMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float night;
      varying vec2 q;
      varying float opacity,trail;
      void main(){
        if(trail>0.){
          float hot=smoothstep(-1.,.86,q.y);
          float edge=abs(q.x);
          float core=1.-smoothstep(.05,.52,edge);
          float glow=1.-smoothstep(.0,1.,edge);
          vec3 tint=mix(vec3(1.,.21,.034),vec3(1.55,.87,.34),hot);
          float alpha=(.79*core+.21*glow)*(.12+.88*hot)*(1.-smoothstep(.64,1.,abs(q.y)));
          gl_FragColor=vec4(tint,opacity*alpha);
        }else{
          float billow=sin(6.*q.x+sin(9.*q.y))*cos(5.*q.y+sin(7.*q.x));
          float density=1.-smoothstep(.0,1.,dot(q,q)+.105*billow);
          vec3 tint=mix(vec3(.49,.44,.37),vec3(.064,.072,.092),night);
          gl_FragColor=vec4(tint,opacity*density*density);
        }
        #include <colorspace_fragment>
      }`
  }))
  mesh.name='Impact dust and sparks'
  mesh.renderOrder=2
  return mesh
}

export function impactEffects(scene,ground){
  const chips=fragments(),air=haze()
  chips.frustumCulled=air.frustumCulled=false
  scene.add(chips,air)
  const {origin,sweep}=air.geometry.attributes
  const particles=Array.from({length:capacity},()=>({
    p:new T.Vector3(),v:new T.Vector3(),color:new T.Color(),normal:new T.Vector3()
  }))
  const pose=new T.Object3D()
  let seed,cursor,active
  function clear(){
    seed=7309
    cursor=chips.count=air.geometry.instanceCount=0
    active=chips.visible=air.visible=false
    for(const piece of particles)piece.life=0
  }
  clear()
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }

  function strike({x,y,z,nx,nz,force,scrape=0,color,kind,wet=0,reduced}){
    if(reduced)return clear()
    if(force<.06)return
    const slide=clamp(scrape,-25,25)
    const energy=Math.min(1,force+Math.abs(slide)*.012)
    const dry=1-smoothstep(wet,.12,.93)
    const dust=Math.round((kind==='wall'?8:5)*energy*dry)
    const metal=kind==='car'||kind==='tram'
    const sparks=Math.round((metal?8:5)*smoothstep(energy,.42,1)*(.38+.62*dry))
    const count=dust+sparks+Math.ceil(16*energy)
    for(let i=0;i<count;i++){
      const piece=particles[cursor]
      cursor=(cursor+1)%capacity
      const puff=i<dust,spark=!puff&&i<dust+sparks
      // A head-on strike sheds material around both sides of the bumper.
      // A glancing one entrains much of it along the moving flank.
      const flank=i%2?1:-1
      const offset=flank*random()*(.095+.315*energy)
      const speed=.45+energy
      const spread=spark?2.4+random()*3.7:.5+random()*2.94
      const side=flank*spread*speed+slide*(.13+.21*random())
      const out=(.19+1.64*random())*speed
      piece.p.set(x+.052*nx+offset*nz,y+(random()-.5)*.24,z+.052*nz-offset*nx)
      const lift=(random()*2.66-.52)*speed*(spark?1.45:1)
      piece.v.set(nx*out+nz*side,lift,nz*out-nx*side)
      piece.age=0
      piece.rest=false
      piece.wet=wet
      piece.puff=puff
      piece.spark=spark
      if(puff){
        piece.life=.59+.69*random()
        piece.size=.49+.51*random()
        piece.alpha=(.087+.077*energy)*dry
        piece.v.y=.15+.42*random()
      }else if(spark){
        piece.life=.123+.198*random()
        piece.size=.012+.012*random()
      }else{
        piece.life=(4.1+2.9*random())*(1-.45*wet)
        piece.size=(.035+.09*random()**2)*(.58+.42*energy)
        piece.width=.27+.46*random()
        piece.spin=(random()-.5)*42
        piece.yaw=random()*Math.PI*2
        piece.normal.copy(up)
        piece.color.setHex(i%3===0?0x989a9c:i%3===1?color:0x35373a)
      }
    }
    active=true
    step(0)
  }

  function move(piece,dt){
    const {p,v,normal}=piece
    if(piece.puff){
      const drift=(1-Math.exp(-3.9*dt))/3.9
      p.x+=drift*v.x+.21*dt
      p.z+=drift*v.z-.12*dt
      p.y=Math.max(ground(p.x,p.z)+.12,p.y+dt*v.y)
      v.x*=1-3.9*drift
      v.z*=1-3.9*drift
      return
    }
    // Resolve even a long frame in short ballistic arcs. At contact,
    // separate the normal rebound from the tangential loss to friction.
    while(dt>0&&!piece.rest){
      const h=Math.min(dt,1/60)
      dt-=h
      p.addScaledVector(v,h)
      p.y-=4.905*h*h
      v.y-=9.81*h
      const floor=ground(p.x,p.z)+.017
      if(p.y>floor)continue
      if(piece.spark){piece.life=0;return}
      p.y=floor
      const dx=ground(p.x-.05,p.z)-ground(p.x+.05,p.z)
      const dz=ground(p.x,p.z-.05)-ground(p.x,p.z+.05)
      normal.set(clamp(dx,-.05,.05),.1,clamp(dz,-.05,.05)).normalize()
      const incoming=Math.max(0,-v.dot(normal))
      const bounce=incoming*(.33-.13*piece.wet)
      v.addScaledVector(normal,incoming).multiplyScalar(.56).addScaledVector(normal,bounce)
      piece.rest=bounce<.36
    }
  }

  function step(dt,reduced=false){
    if(!active)return
    if(reduced)return clear()
    let n=0,m=0
    for(const piece of particles){
      if(!piece.life)continue
      piece.age+=dt
      if(piece.age>=piece.life){piece.life=0;continue}
      if(!piece.rest)move(piece,dt)
      if(!piece.life)continue
      const {p,v,age,size}=piece
      const u=age/piece.life
      if(piece.puff){
        origin.setXYZW(m,p.x,p.y,p.z,.13+size*age)
        sweep.setXYZW(m++,0,0,0,piece.alpha*(1-smoothstep(u,.05,1)))
      }else if(piece.spark){
        const shutter=Math.min(.019,age+.002)
        origin.setXYZW(m,p.x,p.y,p.z,size)
        sweep.setXYZW(m++,v.x*shutter,v.y*shutter,v.z*shutter,1-smoothstep(u,.26,1))
      }else{
        const length=size*smoothstep(piece.life-age,0,.58)
        pose.position.copy(p)
        pose.scale.set(length,length*.61,length*piece.width)
        pose.quaternion.setFromUnitVectors(up,piece.normal)
        pose.rotateY(piece.yaw)
        if(!piece.rest)pose.rotateX(piece.spin*age+piece.yaw)
        pose.updateMatrix()
        chips.setMatrixAt(n,pose.matrix)
        chips.setColorAt(n++,piece.color)
      }
    }
    chips.visible=n>0
    chips.count=n
    if(n)chips.instanceColor.needsUpdate=chips.instanceMatrix.needsUpdate=true
    air.visible=m>0
    air.geometry.instanceCount=m
    if(m)origin.needsUpdate=sweep.needsUpdate=true
    active=n+m>0
  }

  return {strike,step,clear}
}
