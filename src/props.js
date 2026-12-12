import * as T from 'three'

const PI = Math.PI
const north = ['Van Ness', 'Polk', 'Larkin', 'Leavenworth', 'Hyde', 'Jones', 'Taylor', 'Mason', 'Powell']
const east = ['Bay', 'North Point', 'Beach', 'Francisco', 'Chestnut', 'Lombard', 'Greenwich', 'Filbert', 'Union']

function paint(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// A spatially coherent breeze flexes leaves most at their tips without CPU updates per tree.
function foliage(map) {
  const material = new T.MeshLambertMaterial({
    map, alphaTest: .32, side: T.DoubleSide, alphaToCoverage: true
  })
  const seconds = new T.Uniform(0)
  material.onBeforeRender = (_,scene) => { seconds.value = scene.userData.seconds ?? performance.now() / 1000 }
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

// Small branch clusters form an irregular silhouette, including gaps through the canopy.
function bough(random) {
  const map = paint(512, 512, ctx => {
    for (let i = 0; i < 40; i++) {
      const a = i * 2.4
      const r = Math.sqrt(random()) * 177
      const x = 256 + Math.cos(a)*r
      const y = 235 + Math.sin(a)*r
      ctx.strokeStyle = '#524839'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(256, 495)
      ctx.quadraticCurveTo(248, 318, x, y)
      ctx.stroke()
      for (let j=0; j<94; j++) {
        const angle = random()*PI*2
        const d = random()*66
        const lx = x + Math.cos(angle)*d
        const ly = y + Math.sin(angle)*d
        const brightness = 19 + 26*(1-ly/512) + random()*19 + d*.1
        ctx.fillStyle = 'hsl('+(74+random()*28)+' 42% '+brightness+'%)'
        ctx.beginPath()
        ctx.ellipse(lx, ly, 6+random()*8, 4+random()*3, angle, 0, PI*2)
        ctx.fill()
      }
    }
  })
  const g = new T.PlaneGeometry(2,2,2,2)
  const p = g.attributes.position
  for(let i=0; i<p.count; i++) {
    p.setZ(i, .3*(1-p.getX(i)**2-p.getY(i)**2))
  }
  g.computeVertexNormals()
  return [g, foliage(map)]
}

function meadow(random) {
  const map = paint(256, 256, ctx => {
    for(let i=0; i<160; i++) {
      const x = random()*190 + 33
      const tip = x + (random()-.45)*60
      const y = 35 + random()*160
      ctx.fillStyle = ['#748536', '#6c8824', '#bfd56c', '#316026'][i%4]
      ctx.beginPath()
      ctx.moveTo(x-4,256)
      ctx.quadraticCurveTo(x, y+10, tip, y)
      ctx.quadraticCurveTo(x+10, y+40, x+3,256)
      ctx.fill()
      if (i%9 === 0) {
        ctx.fillStyle = i%2 ? '#ff941b' : '#ffcf39'
        ctx.beginPath()
        ctx.ellipse(tip, y, 8, 10, (tip-x)/34, 0, PI*2)
        ctx.fill()
      }
    }
  })
  return [new T.PlaneGeometry(1,1), foliage(map), false]
}

// Individual leaflets run along a curved rib. The alpha test leaves gaps for sunlight.
function frond() {
  const map = paint(256, 512, ctx => {
    ctx.fillStyle = '#b4aa4d'
    ctx.beginPath()
    ctx.moveTo(122, 512)
    ctx.lineTo(128, 0)
    ctx.lineTo(134, 512)
    ctx.fill()
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 42; i++) {
        const t = i / 42
        const y = 472 - t * 450
        const x = 128 + dir * (112 + 9 * Math.sin(i * 7 + dir)) * Math.sin(PI * t ** .77) ** .53
        ctx.fillStyle = ['#99b44f','#5a8c44','#659244','#a7b84f'][i % 4]
        ctx.beginPath()
        ctx.moveTo(128, y)
        ctx.quadraticCurveTo((128 + x) / 2, y - 16, x, y - 85 * (1 - t ** 3))
        ctx.quadraticCurveTo((128 + x) / 2, y + 8, 128, y + 17)
        ctx.fill()
      }
    }
  })
  const g = new T.PlaneGeometry(1, 1, 2, 7)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + .5
    p.setXYZ(i, p.getX(i) * 1.65, 5 * t - 5.85 * t * t - Math.abs(p.getX(i)) * .84, t * (6 - t*1.45))
  }
  g.computeVertexNormals()
  return [g, foliage(map)]
}

export function props(scene, height) {
  let seed = 63
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  const batches = []
  const matte = new T.MeshLambertMaterial({flatShading: true})
  const lit = new T.MeshBasicMaterial()
  const transform = new T.Object3D()
  function batch(geometry, material = matte, cast = true) {
    const data = []
    batches.push(() => {
      const mesh = new T.InstancedMesh(geometry, material, data.length)
      data.forEach(([matrix, color], i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, color)
      })
      mesh.castShadow = cast
      mesh.receiveShadow = true
      scene.add(mesh)
    })
    return (x,y,z, w,h,d, color, yaw=0, pitch=0, roll=0) => {
      transform.position.set(x,y,z)
      transform.scale.set(w,h,d)
      transform.rotation.set(pitch, yaw, roll, 'YXZ')
      transform.updateMatrix()
      data.push([transform.matrix.clone(), new T.Color(color)])
    }
  }
  const box = batch(new T.BoxGeometry())
  const post = batch(new T.CylinderGeometry(.47,.5,1,7,1,true))
  const cone = batch(new T.CylinderGeometry(.25,.5,1,7,1,true))
  const crown = batch(new T.IcosahedronGeometry(1))
  const glow = batch(new T.BoxGeometry(), lit, false)
  const disc = batch(new T.CircleGeometry(1, 10), lit, false)
  const leaves = batch(...frond())
  const branch = batch(...bough(random))
  const poppies = batch(...meadow(random))
  const bark = paint(128,512,ctx => {
    for(let i = 0; i < 38; i++) {
      ctx.fillStyle = ['#877159','#a38b70','#ac9573','#b59877'][i%4]
      ctx.fillRect(0, i*14, 128,14)
      for(let k=0; k<10; k++) {
        ctx.fillStyle = k%2 ? '#755736' : '#93764f'
        ctx.beginPath()
        const u = (k - .5*(i%2)) * 14
        ctx.moveTo(u,i*14)
        ctx.lineTo(u+7,i*14+10+random()*3)
        ctx.lineTo(u+14,i*14)
        ctx.fill()
      }
      ctx.fillStyle = '#634e39'
      ctx.fillRect(0, i*14,128,2)
      for(let j=0; j<16; j++) ctx.fillRect(random()*128, i*14,2,random()*8)
    }
  })
  const trunk = batch(new T.CylinderGeometry(.16, .28, 1, 9, 1, true), new T.MeshLambertMaterial({map: bark}))
  function shrub(x,y,z,r,color) {
    const angle = random()*PI
    for(let i=0; i<4; i++) {
      const a = angle+i*PI/2
      branch(x+Math.sin(a)*r*.23, y, z+Math.cos(a)*r*.23,
        r, r*.86, r, color, a, .25+random()*.65, random()-.5)
    }
  }
  function tree(x,z,palm,size=1) {
    const y = height(x,z) + .1
    if(palm) {
      const h = (7.4 + random()*4.3)*size
      const lean = (random()-.5)*.15
      const tip = x-Math.sin(lean)*h
      trunk((x+tip)/2, y+h/2, z, 1,h+.2,1,0xffffff,0,0,lean)
      crown(tip,y+h-.4,z, .5,.86,.5,0x69512d)
      for(let i=0; i<21; i++) {
        const s = .72 + random()*.34
        leaves(tip, y+h, z, 1, s, s, i < 5 ? 0xffffdc : i < 14 ? 0xb9d694 : i < 18 ? 0x939f71 : 0xb98953,
          i*2.4 + h, i*.082-.87 + .15*random(), (random()-.5)*.7)
      }
    } else {
      const h = (3.6 + random()*1.5)*size
      cone(x,y+h/2,z,.4*size,h,.4*size,0x644d40)
      const color = [0x96b485,0xc5cc79,0xc5df93,0x84b6a0][Math.floor(random()*4)]
      for (let i=0; i<4; i++) {
        const a = i * 2.1 + h
        const r = (1.35+random()*.46)*size
        const dx = i===3 ? 0 : Math.sin(a)*size
        const dz = i===3 ? 0 : Math.cos(a)*size
        const top = y+h + (i===3 ? size*1.45 : random()*size*.72)
        if (i<3) {
          cone(x+dx*.54, y+h-size*.55, z+dz*.54, .19*size, 2.03*size,.19*size,0x584036,a,.64)
        }
        shrub(x+dx,top,z+dz,r,color)
      }
    }
  }

  const steel = 0x364346, trim = 0x626c69
  function lamp(x,z,side) {
    const y = height(x,z)+.12
    cone(x,y+.5,z,.35,1,.35,steel)
    post(x,y+3.15,z,.135,6.3,.135,steel)
    post(x,y+6.32,z,.25,.14,.25,trim)
    post(x-side*.48,y+6.6,z,.1,1.21,.1,steel,0,0,side*1.02)
    box(x-side*1.46,y+6.91,z,1.91,.10,.11,steel)
    box(x-side*2.25,y+6.83,z,1.05,.18,.46,trim)
    glow(x-side*2.25,y+6.73,z,.91,.07,.35,0xffefbe)
  }
  function hydrant(x,z) {
    const y = height(x,z)+.15
    post(x,y+.4,z,.33,.8,.33,0xf2efdc)
    post(x,y+.07,z,.46,.14,.46,0xc0bfb1)
    post(x,y+.77,z,.42,.10,.42,0x365d89)
    cone(x,y+.9,z,.37,.19,.37,0x376d99)
    post(x,y+.54,z,.16,.51,.16,0xfffcf0,0,0,PI/2)
    for(const s of [-1,1]) post(x+s*.24,y+.54,z,.21,.11,.21,0x345478,0,0,PI/2)
  }

  const signGeometry = new T.PlaneGeometry(2.55,.52)
  const signs = [...north,...east].map((name,i) => {
    const map = paint(512,104,ctx => {
      ctx.fillStyle = '#f7fff9'
      ctx.fillRect(0,0,512,104)
      ctx.fillStyle = '#007250'
      ctx.fillRect(5,5,502,94)
      ctx.fillStyle = '#f7fff9'
      ctx.textAlign = 'center'
      ctx.font = 'bold 72px Arial'
      ctx.fillText(name,228,78,406)
      ctx.font = 'bold 37px Arial'
      ctx.fillText(i===0 ? 'Av' : 'St',467,55)
    })
    return batch(signGeometry,new T.MeshBasicMaterial({map}),false)
  })
  function signal(x,z,ix,iz,side) {
    const y = height(x,z)+.1
    cone(x,y+.37,z,.44,.74,.44,trim)
    post(x,y+2.73,z,.18,5.46,.18,steel)
    for(const alongX of [true,false]) {
      const a = alongX ? PI/2 : 0
      const dx = alongX ? side*.43 : -side*.14
      const dz = alongX ? -side*.14 : side*.43
      box(x+dx*.5,y+3.87,z+dz*.5,.12,.15,.48,steel,a)
      box(x+dx,y+3.87,z+dz,.49,1.22,.36,0x242625,a)
      box(x+dx,y+3.87,z+dz,.53,1.26,.17,0xe8a43b,a)
      for(let i=0;i<3;i++) {
        const c = i===(alongX?0:2) ? (alongX?0xff4329:0x41ffad) : 0x171b1d
        const dy = y+4.25-i*.38
        disc(x+dx+(alongX?side*.19:0),dy,z+dz+(alongX?0:side*.19),.143,.143,1,c,a+(side<0?PI:0))
      }
      const sy = y+4.87+(alongX?.55:0)
      const sx = x+(alongX?0:side*1.2)
      const sz = z+(alongX?side*1.2:0)
      box(sx,sy,sz,2.6,.57,.09,steel,a)
      const sign = signs[alongX?ix:iz+9]
      for(const dir of [-1,1]) sign(sx+(alongX?dir*.052:0),sy,sz+(alongX?0:dir*.052),1,1,1,0xffffff,a+(dir<0?PI:0))
    }
  }
  for(let ix=0; ix<9; ix++) {
    for(let iz=0; iz<9; iz++) {
      const x = (ix-4)*60, z = (iz-4)*60
      for(const s of [-1,1]) {
        signal(x+s*9.2,z+s*9.2,ix,iz,s)
        if(iz<8) {
          lamp(x+s*8.85,z+(s===1?40:20),s)
          tree(x+s*9.65,z+30,ix%3===1)
          tree(x+s*9.65,z+(ix===4?46:(s===1?15:45)),ix===4)
          hydrant(x+s*8.75,z+(s===1?48:12))
        }
        if(ix<8) {
          tree(x+18,z+s*9.7,iz===0)
          tree(x+42,z+s*9.7,iz===0)
        }
      }
    }
  }
  // Leave the central lawns open, framing the bridge with taller trees on the outer edges.
  for (const side of [-1, 1]) {
    for (const z of [-30,-90]) {
      const x = 30*side
      for (const [dx,dz] of [[13,-12],[14,-5],[14,5],[13,12],[-14,-11],[-13,9]]) {
        const cx = x + dx*side + random()-.5, cz = z+dz
        tree(cx,cz,dx===13,dx>0?1.45:.86)
        for(let i=0; i<9; i++) {
          const sx = cx + random()*3.5-1.75, sz = cz+random()*5-2.5
          const radius = .6+random()*.8
          shrub(sx, height(sx,sz)+radius*.52, sz,radius,i%2 ? 0xa3af68 : 0x72957f)
        }
        for(let i=0; i<70; i++) {
          const a = random()*2*PI, r = 2+random()*2.4
          const fx = cx+Math.cos(a)*r*.46, fz = cz+Math.sin(a)*r
          const h = .36+random()*.55
          poppies(fx,height(fx,fz)+.1+h/2,fz,.92,h,.92,0xffffff,a,.12)
        }
      }
    }
  }
  for(const build of batches) build()
}
