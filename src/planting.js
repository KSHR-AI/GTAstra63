import * as T from 'three'

const PI = Math.PI

// Share this clock across the planted beds and the palm crowns. Flex the tips
// more than the roots and let a wind front travel along the street.
function foliage(map) {
  const material = new T.MeshLambertMaterial({
    map, alphaTest: .31, side: T.DoubleSide, alphaToCoverage: true
  })
  const seconds = new T.Uniform(0)
  material.onBeforeRender = (_,scene) => {
    seconds.value = scene.userData.seconds ?? scene.userData.skyClock?.value ?? performance.now() / 1000
  }
  material.onBeforeCompile = shader => {
    shader.uniforms.breezeTime = seconds
    shader.vertexShader = 'uniform float breezeTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `
      #include <begin_vertex>
      float phase = dot(instanceMatrix[3].xz, vec2(.27, .14)) + breezeTime * 1.8;
      float gust = sin(phase) + .35 * sin(phase * 2.1 + position.x * 2.0);
      transformed.x += .026 * uv.y * gust;
      transformed.y += .014 * uv.y * sin(phase + uv.y + 1.) * gust;
      `)
  }
  return material
}

function bough(paint, random) {
  const map = paint(512,512,ctx => {
    // Split the canopy into forks. Paint shaded leaves first so the outer
    // leaves catch the light, and let sky show through between the tips.
    for(let i=0; i<38; i++) {
      const a = i*2.4
      const d = Math.sqrt(random())*180
      const x = 256+Math.cos(a)*d, y = 240+Math.sin(a)*d
      ctx.strokeStyle = '#453c2c'
      ctx.lineWidth = 1.2 + 2*random()
      ctx.beginPath()
      ctx.moveTo(256,499)
      ctx.quadraticCurveTo(245,324,x,y)
      ctx.stroke()
      for(let j=0; j<116; j++) {
        const angle = j*2.4
        const r = Math.sqrt(random())*63
        const lx = x + Math.sin(angle)*r, ly = y + Math.cos(angle)*r
        const light = 13 + 18*(1-ly/512) + 22*random()**3 + r*.085
        ctx.fillStyle = 'hsl('+(69+random()*23)+' 37% '+light+'%)'
        ctx.beginPath()
        ctx.ellipse(lx,ly,5+random()*7,2.5+random()*3,angle,0,PI*2)
        ctx.fill()
      }
    }
  })
  const g = new T.PlaneGeometry(2,2,2,2)
  const p = g.attributes.position
  for(let i=0; i<p.count; i++) p.setZ(i, .38*(1-p.getX(i)**2-p.getY(i)**2))
  g.computeVertexNormals()
  return [g, foliage(map)]
}

function meadow(paint, random) {
  const map = paint(256,256,ctx => {
    for(let i=0; i<190; i++) {
      const x = random()*190+33
      const tip = x+(random()-.45)*60
      const y = 35+random()*160
      ctx.fillStyle = ['#748536','#71874b','#bfbd68','#34592b'][i%4]
      ctx.beginPath()
      ctx.moveTo(x-3,256)
      ctx.quadraticCurveTo(x,y+10,tip,y)
      ctx.quadraticCurveTo(x+10,y+40,x+3,256)
      ctx.fill()
      if (i%9===0) {
        ctx.fillStyle = i%2 ? '#ff941b' : '#ffcf39'
        ctx.beginPath()
        ctx.ellipse(tip,y,7,9,(tip-x)/34,0,PI*2)
        ctx.fill()
      }
    }
    const shade = ctx.createLinearGradient(0,84,0,256)
    shade.addColorStop(0,'#17260d00')
    shade.addColorStop(1,'#0a1905cc')
    ctx.globalCompositeOperation='source-atop'
    ctx.fillStyle=shade
    ctx.fillRect(0,0,256,256)
  })
  return [new T.PlaneGeometry(1,1),foliage(map),false,92]
}

// The leaves of a date palm fold down about the central rib. Broken tips
// and gaps let slivers of sunlight pass through the crown.
function frond(paint, random) {
  const map = paint(256,768,ctx => {
    ctx.fillStyle = '#af9650'
    ctx.beginPath()
    ctx.moveTo(120,768)
    ctx.lineTo(128,7)
    ctx.lineTo(136,768)
    ctx.fill()
    for(const dir of [-1,1]) for(let i=0; i<78; i++) {
      if(random()<.046)continue
      const t = i/78
      const y = 702-t*650+random()*5
      const x = 128+dir*(79+random()*45)*Math.sin(PI*t**.82)**.56
      const tip = y-(32+random()*62)*(1-t**5)
      const bend = y-5-random()*30
      ctx.fillStyle = 'hsl('+(61+random()*28)+' 42% '+(17+14*t+random()*26)+'%)'
      ctx.beginPath()
      ctx.moveTo(128,y)
      ctx.quadraticCurveTo((128+x)/2,bend,x,tip)
      ctx.quadraticCurveTo((128+x)/2,bend+9+random()*4,128,y+10)
      ctx.fill()
      ctx.strokeStyle='#ffe58b85'
      ctx.lineWidth=1
      ctx.beginPath()
      ctx.moveTo(128,y+2)
      ctx.quadraticCurveTo((128+x)/2,bend+1,x,tip)
      ctx.stroke()
    }
  })
  const g = new T.PlaneGeometry(1,1,2,7)
  const p = g.attributes.position
  for(let i=0; i<p.count; i++) {
    const t = p.getY(i)+.5, x=p.getX(i)
    p.setXYZ(i, x*1.34+.12*Math.sin(5*t)*t,
      4.86*t-5.95*t*t-Math.abs(x)*1.12,t*(6-t*1.65))
  }
  g.computeVertexNormals()
  return [g,foliage(map)]
}

function palmBark(paint, random) {
  return paint(256,1024,c=>{
    c.fillStyle='#48352a'
    c.fillRect(0,0,256,1024)
    for(let j=37;j>=-1;j--)for(let i=-1;i<10;i++){
      const x=(i+(j&1)*.5)*32, y=29*j
      const h=21+random()*13
      c.fillStyle='hsl('+(22+random()*13)+' 26% '+(32+random()*22)+'%)'
      c.beginPath()
      c.moveTo(x,y)
      c.lineTo(x+random()*4,y+20)
      c.lineTo(x+17,y+h+9)
      c.lineTo(x+31,y+18)
      c.lineTo(x+32,y)
      c.fill()
      c.strokeStyle='#37271fb0'
      c.lineWidth=2
      c.stroke()
      c.fillStyle='#ddbe8955'
      for(let k=0;k<12;k++)c.fillRect(x+random()*27,y+random()*16,2,random()*14)
    }
  })
}

function treeWell(paint, random) {
  return paint(256,256,c=>{
    c.fillStyle='#514337'
    c.fillRect(0,0,256,256)
    for(let i=0;i<2000;i++){
      c.fillStyle=['#81664e','#b88a58','#342923','#675138'][i%4]
      c.fillRect(random()*256,random()*256,random()*13,random()*4)
    }
    const shade=c.createRadialGradient(128,128,28,128,128,133)
    shade.addColorStop(0,'#160d08e6')
    shade.addColorStop(.6,'#120a031f')
    shade.addColorStop(1,'#130d08af')
    c.fillStyle=shade
    c.fillRect(0,0,256,256)
    c.strokeStyle='#27211f'
    c.lineWidth=13
    c.strokeRect(0,0,256,256)
    c.strokeStyle='#a4947e'
    c.lineWidth=3
    c.strokeRect(3,3,250,250)
  })
}

export function planting({batch, paint, random, height, contact, onSlope, cone, crown}) {
  const leaves = batch(...frond(paint,random))
  const branch = batch(...bough(paint,random))
  const poppies = batch(...meadow(paint,random))
  const trunk = batch(new T.CylinderGeometry(.205,.31,1,10,1,true),
    new T.MeshLambertMaterial({map:palmBark(paint,random)}))
  const well = batch(new T.PlaneGeometry(1,1).rotateX(-PI/2),
    new T.MeshLambertMaterial({map:treeWell(paint,random)}),false,118)

  function shrub(x,y,z,r,color) {
    const angle=random()*PI
    for(let i=0;i<4;i++) {
      const a=angle+i*PI/2
      branch(x+Math.sin(a)*r*.28,y,z+Math.cos(a)*r*.28,
        r,r*.86,r,color,a,.25+random()*.65,random()-.5,i>1)
    }
  }

  function tree(x,z,palm,size=1,park=false) {
    const y=height(x,z)+.15
    contact(x,z,park?3.4:2.65,park ? .018 : 0)
    if(!park)onSlope(well,x,z,1.32,.012)
    if(palm) {
      const h=(7.1+random()*2.55)*size
      const lean=(random()-.5)*.16
      const tip=x-Math.sin(lean)*h
      trunk((x+tip)/2,y+h/2-.07,z,size,h+.3,size,0xdbc5a8,0,0,lean)
      crown(tip,y+h-.32,z,.55,.88,.55,0x67513a)
      for(let i=0;i<27;i++) {
        const s=(.69+random()*.25)*size
        leaves(tip,y+h,z,s*1.15,s,s,i<8?0xfff8c6:i<18?0xc8cd99:i<24?0x949471:0xb77848,
          i*2.4+h,i*.072-1.03+.18*random(),(random()-.5)*.7,i%2===1)
      }
    } else {
      const h=(3.85+random()*1.3)*size
      const wood=0x514339
      cone(x,y+h/2-.1,z,.45*size,h+.2,.45*size,wood)
      cone(x,y+.24,z,.62*size,.77,.62*size,0x40382f)
      const color=[0xc2c997,0xe2d589,0xe0e6ad,0xa4c2a2][Math.floor(random()*4)]
      for (let i=0;i<4;i++) {
        const a=i*2.1+h
        const r=(1.24+random()*.51)*size
        const dx=i===3?0:Math.sin(a)*size
        const dz=i===3?0:Math.cos(a)*size
        const top=y+h+(i===3?size*1.45:random()*size*.72)
        if(i<3) {
          cone(x+dx*.54,y+h-size*.55,z+dz*.54,.22*size,2.12*size,.22*size,wood,a,.64)
          cone(x+dx*.98,top-.51*size,z+dz*.98,.128*size,1.78*size,.128*size,wood,a+1.5,.38,0,true)
        }
        shrub(x+dx,top,z+dz,r,color)
      }
    }
  }

  function border(x,z,count) {
    for(let i=0;i<count;i++){
      const a=i*2.4,r=.32+random()*.19
      const fx=x+Math.sin(a)*r,fz=z+Math.cos(a)*r
      const h=.23+random()*.36
      poppies(fx,height(fx,fz)+.11+h/2,fz,.52,h,.52,0xfff0cd,a,.18)
    }
  }

  // Keep a clear view of the bay through the centre of each garden.
  for (const side of [-1,1]) for (const z of [-30,-90]) {
    const x=30*side
    for (const [dx,dz] of [[13,-12],[14,-5],[14,5],[13,12],[-14,-11],[-13,9]]) {
      const cx=x+dx*side+random()-.5,cz=z+dz
      tree(cx,cz,dx===13,dx>0?1.45:.86,true)
      for(let i=0;i<8;i++) {
        const sx=cx+random()*3.5-1.75,sz=cz+random()*5-2.5
        const radius=.6+random()*.8
        if(Math.abs(sx-x)<10.5+radius)continue
        shrub(sx,height(sx,sz)+radius*.52,sz,radius,i%2?0xb7be86:0x89a788)
        contact(sx,sz,radius*2,.018)
      }
      for(let i=0;i<43;i++) {
        const a=random()*2*PI,r=2+random()*2.4
        const fx=cx+Math.cos(a)*r*.46,fz=cz+Math.sin(a)*r
        if(Math.abs(fx-x)<11)continue
        const h=.36+random()*.55
        poppies(fx,height(fx,fz)+.1+h/2,fz,.92,h,.92,0xffffff,a,.12)
      }
    }
  }
  return {tree,border}
}
