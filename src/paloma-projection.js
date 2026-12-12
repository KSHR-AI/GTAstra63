import * as T from 'three'

// Local origin at the centre of the lens. Leave the end at the screen
// open so the projected image retains its blacks even from the back row.
function frustum(){
  const points=[],index=[0,2,1,0,3,2]
  for(const [x,y,h,w] of [[0,0,.055,.055],[8.95,-1.6,1.55,3.41]]){
    points.push(x,y-h,-w, x,y+h,-w, x,y+h,w, x,y-h,w)
  }
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    index.push(i,j,i+4,j,j+4,i+4)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setIndex(index)
  return geometry
}

const scatter=`
  uniform vec3 spill;
  uniform float lightsDown;
  vec4 scatter(float strength){
    float light=dot(spill,vec3(.22,.64,.14));
    vec3 tint=.48*spill+vec3(.89,1.24,1.52)*light;
    return vec4(tint,strength*(.75+.25*lightsDown));
  }
`

// Draw only the far surface of the beam. Clip the line back to the eye
// against the lens and the two pairs of sloping sides in one pass.
const beam=`
  varying vec3 p,eye;
  ${scatter}
  vec2 extent(float x){return mix(vec2(.055),vec2(1.55,3.41),x/8.95);}
  vec2 offset(vec3 q){return q.yz+vec2(q.x*(1.6/8.95),0.);}
  void main(){
    vec2 side=sign(offset(eye));
    vec3 inside=max(vec3(p.x,extent(p.x)-side*offset(p)),vec3(0.))+.00001;
    vec3 outside=max(vec3(-eye.x,abs(offset(eye))-extent(eye.x)),vec3(0.));
    vec3 t=inside/(inside+outside);
    vec3 nearPoint=mix(p,eye,min(t.x,min(t.y,t.z)));
    vec3 mid=.5*(p+nearPoint);
    vec2 uv=offset(mid)/extent(mid.x);
    float edge=1.-smoothstep(.71,1.,max(abs(uv.x),abs(uv.y)));
    float rays=.89+.12*sin(uv.x*16.+uv.y*3.)+.075*sin(uv.x*37.-uv.y*5.);
    // Integrate inverse-square falloff along the visible segment.
    float light=length(p-nearPoint)/((.84+p.x)*(.84+nearPoint.x));
    float fade=1.-smoothstep(6.8,8.95,p.x);
    gl_FragColor=scatter(min(.78,light)*edge*rays*fade);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function dust(){
  const points=[],phase=[]
  let seed=419
  const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  for(let i=0;i<224;i++){
    const f=.09+.83*Math.sqrt(random())
    points.push(8.95*f,-1.6*f+(random()-.5)*2.61*f,(random()-.5)*6.04*f)
    phase.push(random()*Math.PI*2,random())
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('phase',new T.Float32BufferAttribute(phase,2))
  return geometry
}

export function palomaProjection(root,spill,lightsDown){
  const clock={value:0}
  const shared={transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{spill:{value:spill},lightsDown,clock}}
  const shaft=new T.Mesh(frustum(),new T.ShaderMaterial({
    ...shared,side:T.BackSide,fragmentShader:beam,
    vertexShader:`
      varying vec3 p,eye;
      void main(){
        p=position;
        eye=(cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`
  }))
  shaft.position.set(.35,3.95,4.93)
  shaft.name='Paloma · projection beam'
  const motes=new T.Points(dust(),new T.ShaderMaterial({
    ...shared,
    vertexShader:`
      uniform float clock;
      attribute vec2 phase;
      varying float glow;
      void main(){
        float t=clock*(.23+.34*phase.y)+phase.x;
        vec3 drift=vec3(.085*cos(t),.106*sin(.79*t),.12*sin(t+phase.x));
        vec4 view=modelViewMatrix*vec4(position+drift,1.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp((6.+8.*phase.y)/max(1.,-view.z),1.5,4.);
        glow=(.24+.42*phase.y)*(.76+.24*sin(2.1*t))*smoothstep(.38,1.4,-view.z);
      }`,
    fragmentShader:`
      varying float glow;
      ${scatter}
      void main(){
        vec2 d=gl_PointCoord*2.-1.;
        gl_FragColor=scatter(glow*(1.-smoothstep(0.,1.,dot(d,d))));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  motes.name='Paloma · dust in the projector light'
  shaft.add(motes)
  root.add(shaft)
  return (time,reducedMotion)=>{
    if(!reducedMotion)clock.value=time
  }
}
