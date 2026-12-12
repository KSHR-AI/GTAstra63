import * as T from 'three'

// Sewn signal cloth. Use a single atlas with hems, eyelets and faded salt
// lines, then pull each flag into a shallow, differently tensioned curve.
function sailcloth(surface) {
  const red='#b34230',yellow='#edba61',blue='#2b5066',cream='#f8ecd2'
  return surface(1024,128,c=>{
    const rect=(x,y,w,h,color)=>{
      c.fillStyle=color
      c.fillRect(x,y,w,h)
    }
    for(let i=0;i<8;i++) {
      const x=i*128
      rect(x,0,128,128,[blue,red,yellow,cream,blue,cream,red,cream][i])
      if(i===0||i===2)rect(x+43,0,42,128,i===0?cream:blue)
      if(i===1||i===7)rect(x,48,128,32,i===1?cream:blue)
      if(i===3||i===5) {
        c.fillStyle=i===3?red:blue
        c.beginPath()
        c.arc(x+64,57,27,0,Math.PI*2)
        c.fill()
      }
      if(i===4||i===6) {
        rect(x,0,64,64,i===4?cream:yellow)
        rect(x+64,64,64,64,i===4?cream:yellow)
      }
      rect(x,0,128,11,'#d3c4a7')
      rect(x,10,128,2,'#554538')
      for(let j=0;j<128;j+=3) {
        rect(x+j,0,1,128,'#ffffff18')
        rect(x,j,128,1,'#20171617')
      }
      for(const p of [11,117]) {
        rect(x+p-3,3,6,6,'#948562')
        rect(x+p-2,4,4,4,'#51453e')
      }
    }
  })
}

export function signalFlags(scene,group,surface,cable,bulb) {
  const pos=[],uv=[],weights=[],idx=[],outline=[]
  for(const side of [-1,1])for(let span=0;span<4;span++){
    const point=t=>[side*7,3.61-.436*Math.sin(Math.PI*t),-304.95-(span+t)*14.85]
    for(let i=0;i<16;i++)cable(point(i/16),point((i+1)/16),.013,0x4f463a)
    for(let i=1;i<11;i++)bulb(...point(i/11))
    for(let i=0;i<11;i++) {
      const n=i+span*11+(side===1?0:5)
      const swatch=(n*7+Math.floor(n/3))%8
      const start=pos.length/3
      // At hilltop distances the four outer corners give each pennant
      // its own taper, atlas coordinates and the same flutter phase.
      outline.push(start,start+20,start+4,start+20,start+24,start+4)
      const drop=.53+.19*Math.cos(n*5.9)
      const taper=n%3===1?.17:.944
      for(let y=0;y<=4;y++) for(let x=0;x<=4;x++) {
        const u=x/4,v=y/4
        const t=(i+.5+(u-.5)*.6*(1-v*taper))/11
        const [px,py,pz]=point(t)
        pos.push(px+v*(.225+.137*Math.sin(n+.92*x+1.3*y)),py-v*drop,pz-.17*v)
        uv.push((swatch+.04+.92*u)/8,.986-.965*v)
        weights.push(v)
        const k=start+5*y+x
        if(y && x)idx.push(k-6,k-1,k,k-6,k,k-5)
      }
    }
  }
  const flags=new T.BufferGeometry()
  flags.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  flags.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  flags.setAttribute('tip',new T.Float32BufferAttribute(weights,1))
  flags.setIndex(idx)
  flags.computeVertexNormals()
  const cloth=new T.MeshLambertMaterial({map:sailcloth(surface),side:T.DoubleSide})
  const clock=new T.Uniform(0)
  cloth.onBeforeRender=()=>{clock.value=scene.userData.seconds??scene.userData.skyClock?.value??0}
  cloth.onBeforeCompile=shader=>{
    shader.uniforms.bayTime=clock
    shader.vertexShader='uniform float bayTime; attribute float tip;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
      #include <begin_vertex>
      float phase=bayTime*3.2+position.z*1.25;
      float flutter=sin(phase)+.27*sin(2.21*phase+5.*tip);
      transformed.x+=tip*.128*flutter;
      transformed.y+=tip*.074*flutter;
      transformed.z+=tip*.046*cos(1.64*phase);`)
  }
  const mesh=new T.Mesh(flags,cloth)
  mesh.name='Hyde signal bunting'
  mesh.receiveShadow=true
  group.add(mesh)
  const far=new T.BufferGeometry()
  for(const [name,attribute] of Object.entries(flags.attributes))far.setAttribute(name,attribute)
  far.setIndex(outline)
  return close=>{mesh.geometry=close?flags:far}
}
