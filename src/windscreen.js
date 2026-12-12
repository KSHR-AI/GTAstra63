import * as T from 'three'
import {night} from './daylight.js'

const cycle=1.45
export function windscreenPhase(time,rain){
  return rain>.001 ? time/cycle%1 : 0
}

const width=1.53,height=.72
const pivots=[-.615,.059],base=.013,inner=.088,outer=.658
const park=.039,travel=1.65

// Sample the original curved pane. Door glass is on the hinges and all
// other windows in this mesh are behind the centre of the car.
function curvedPane(parts){
  const glass=parts.cabin.children.find(m=>m.material===parts.windowGlass)
  const positions=glass.geometry.attributes.position
  const rows=[]
  for(let i=0;i<positions.count;i++){
    const p=new T.Vector3().fromBufferAttribute(positions,i)
    if(p.z>=0)continue
    if(!rows.length || p.x<rows.at(-1).at(-1).x)rows.push([])
    rows.at(-1).push(p)
  }
  const cols=rows[0].length-1,last=rows.length-1
  const temp=new T.Vector3()
  return function point(out,x,y){
    const u=T.MathUtils.clamp(.5+x/width,0,1)*cols,v=T.MathUtils.clamp(y/height,0,1)*last
    const i=Math.min(cols-1,Math.floor(u)),j=Math.min(last-1,Math.floor(v))
    temp.lerpVectors(rows[j+1][i],rows[j+1][i+1],u-i)
    return out.lerpVectors(rows[j][i],rows[j][i+1],u-i).lerp(temp,v-j)
  }
}

// Invert the linkage once per drop. The return stroke passes the same
// point at 1 - phase, even when a rendered frame skipped over the blade.
function crossing(x,y){
  for(const pivot of pivots){
    const dx=x-pivot,dy=y-base,r=Math.hypot(dx,dy)
    if(r<inner||r>outer)continue
    const t=(Math.atan2(dy,dx)-park)/travel
    if(t>=0&&t<=1)return Math.acos(1-2*t)/(2*Math.PI)
  }
  return -1
}

function beads(point,weather,phase,roadLight){
  // Sparse quads keep fragment work proportional to the wet area. All
  // variation is seeded locally so car changes don't perturb the world.
  let seed=637
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  const positions=[],corners=[],drops=[],down=[],indices=[]
  const p=new T.Vector3(),slide=new T.Vector3()
  for(let j=0;j<28;j++)for(let i=0;i<58;i++){
    const x=width*((i+.5+(random()-.5)*.82)/58-.5)
    const y=height*(j+.5+(random()-.5)*.82)/28
    const r=Math.min(.0016+.0057*random()**2,width/2-Math.abs(x),y,height-y)
    const k=positions.length/3,pass=crossing(x,y),offset=random(),flow=random()
    const run=Math.min(y-r,.04)*Math.max(0,(flow-.82)/.18)
    point(slide,x,y-run).sub(point(p,x,y))
    for(const u of [-1,1])for(const v of [-1,1]){
      point(p,x+u*r,y+v*r)
      positions.push(p.x,p.y,p.z)
      down.push(slide.x,slide.y,slide.z)
      corners.push(u,v)
      drops.push(pass,offset,flow)
    }
    indices.push(k,k+2,k+3,k,k+3,k+1)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(corners,2))
  geometry.setAttribute('drop',new T.Float32BufferAttribute(drops,3))
  geometry.setAttribute('slide',new T.Float32BufferAttribute(down,3))
  geometry.setIndex(indices)
  const material=new T.ShaderMaterial({
    uniforms:{rain:weather.rain,time:weather.time,phase,cabNight:night,roadLight},
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      attribute vec3 drop,slide;
      uniform float time,rain,phase;
      varying vec2 local;
      varying float opacity,facet;
      void main(){
        float life=fract(time*(.32+.45*drop.y)+drop.z);
        float age=min(fract(phase-drop.x),fract(phase+drop.x));
        float growth=drop.x<0. ? 1. : smoothstep(.025,.15,age-.49*drop.y*drop.y);
        float size=.54+.46*smoothstep(.0,.38,life);
        facet=drop.y;
        local=uv*vec2(1.15+.22*drop.y,1.)/size;
        opacity=growth*smoothstep(0.,.07,life)*(1.-smoothstep(.86,1.,life));
        opacity*=smoothstep(.0,.35,rain)*smoothstep(-.21,.05,rain-drop.y);
        vec3 pos=position+slide*smoothstep(.46,1.,life);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
      }
    `,
    fragmentShader:`
      varying vec2 local;
      varying float opacity,facet;
      uniform float cabNight;
      uniform vec3 roadLight;
      void main(){
        vec2 q=local;
        q.x*=1.+.11*q.y;
        float r=length(q);
        float aa=clamp(fwidth(r)*.45,.055,.35);
        float cover=1.-smoothstep(.95-aa,.95+aa,r);
        // The lens turns the bright sky into a crescent below a dark
        // upper rim. A small glint catches the sky on the outer surface.
        vec2 source=vec2(-.28,.44)+cabNight*(roadLight.xy+vec2(.18,.0));
        float glint=1.-smoothstep(.06,.27+aa,length(q-source));
        float light=smoothstep(.12,.77,-q.y);
        float edge=smoothstep(.32,.81,r);
        vec3 shade=mix(vec3(.012,.03,.055),vec3(.86,1.,1.19),light);
        shade+=vec3(1.7)*glint;
        // After dusk the lower crescent carries only a little sky. Reflected
        // lamps travel over the bead with the car, brightening larger facets.
        vec3 moon=mix(vec3(.003,.005,.011),vec3(.037,.064,.104),light);
        vec3 lamp=vec3(1.,.61,.27)*roadLight.z*(.38+.62*facet);
        moon+=lamp*light*.21+glint*(vec3(.11,.16,.23)+lamp*.89);
        shade=mix(shade,moon,cabNight);
        float alpha=cover*opacity*(.085+.46*edge+.58*glint);
        gl_FragColor=vec4(shade,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Rain beads'
  mesh.renderOrder=20
  return mesh
}

// Lay each blade, its sprung support and the short crank against the glass.
// The whole pair uses one dynamic position buffer and a fixed colour buffer.
function wipers(point,roadLight){
  const bars=[],colors=[],indices=[]
  function strip(pivot,start,end,a,b,width,paint,n){
    const color=new T.Color(paint)
    for(let i=0;i<=n;i++){
      const k=bars.length,t=i/n
      for(const sign of [-1,1]){
        bars.push([pivot,start+(end-start)*t,a+(b-a)*t+sign*width/2])
        colors.push(color.r,color.g,color.b)
      }
      if(i)indices.push(k-2,k-1,k+1,k-2,k+1,k)
    }
  }
  for(const pivot of pivots){
    strip(pivot,inner,outer,0,0,.010,0x14171b,18)
    strip(pivot,inner,outer,.005,.005,.0018,0x565f65,18)
    strip(pivot,0,.22,0,.024,.009,0x22262b,6)
    strip(pivot,.22,.38,.024,.006,.008,0x252a2f,5)
    strip(pivot,.22,.38,.029,.011,.0015,0x697076,5)
    strip(pivot,.365,.395,.011,.011,.008,0x101317,2)
    strip(pivot,-.012,.021,0,0,.023,0x17191d,2)
  }
  const geometry=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(bars.length*3),3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}))
  // Use the same live light sample as the glass. The glass and its wipers
  // update before the camera finishes positioning the cockpit.
  mesh.material.onBeforeCompile=shader=>{
    shader.uniforms.roadLight=roadLight
    shader.uniforms.cabNight=night
    shader.fragmentShader='uniform vec3 roadLight; uniform float cabNight;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 steel=vec3(.16,.2,.27)+roadLight.z*vec3(.54,.32,.14);
        diffuseColor.rgb*=mix(vec3(1.),steel,cabNight);
      `)
  }
  mesh.frustumCulled=false
  mesh.name='Wiper arms'
  const p=new T.Vector3()
  function move(phase){
    const a=park+.5*travel*(1-Math.cos(2*Math.PI*phase))
    const c=Math.cos(a),s=Math.sin(a)
    for(let i=0;i<bars.length;i++){
      const [pivot,r,d]=bars[i]
      point(p,pivot+r*c-d*s,base+r*s+d*c)
      pos.setXYZ(i,p.x,p.y,p.z+.002)
    }
    pos.needsUpdate=true
  }
  return {mesh,move}
}

export function createWindscreen(parts,weather){
  const object=new T.Group()
  object.name='Wet windscreen'
  const phase={value:0},roadLight={value:new T.Vector3()}
  const point=curvedPane(parts),arms=wipers(point,roadLight)
  object.add(arms.mesh,beads(point,weather,phase,roadLight))
  function update(){
    phase.value=windscreenPhase(weather.time.value,weather.rain.value)
    if(object.parent?.userData.roadLight)roadLight.value=object.parent.userData.roadLight
    arms.move(phase.value)
  }
  return {object,update}
}
