import * as T from 'three'

const PI = Math.PI
const north = ['Van Ness', 'Polk', 'Larkin', 'Hyde', 'Leavenworth', 'Jones', 'Taylor', 'Mason', 'Powell']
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
        const x = 128 + dir * (70 + 38 * Math.sin(6.5 * t + dir) ** 2) * Math.sin(PI * t) ** .55
        ctx.fillStyle = ['#a3bc5a','#739c43','#89ac45','#c8c963'][i % 4]
        ctx.beginPath()
        ctx.moveTo(128, y)
        ctx.quadraticCurveTo((128 + x) / 2, y - 16, x, y - 85 * (1 - t ** 3))
        ctx.quadraticCurveTo((128 + x) / 2, y + 8, 128, y + 17)
        ctx.fill()
      }
    }
  })
  const g = new T.PlaneGeometry(1, 1, 2, 6)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + .5
    p.setXYZ(i, p.getX(i) * 1.6, 3.8 * t - 4.7 * t * t - Math.abs(p.getX(i)) * .65, t * 3.9)
  }
  g.computeVertexNormals()
  return [g, new T.MeshLambertMaterial({map, alphaTest: .39, side: T.DoubleSide})]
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
  const bark = paint(128,512,ctx => {
    for(let i = 0; i < 38; i++) {
      ctx.fillStyle = ['#877159','#a38b70','#ac9573','#b59877'][i%4]
      ctx.fillRect(0, i*14, 128,14)
      ctx.fillStyle = '#634e39'
      ctx.fillRect(0, i*14,128,2)
      for(let j=0; j<16; j++) ctx.fillRect(random()*128, i*14,2,random()*8)
    }
  })
  const trunk = batch(new T.CylinderGeometry(.16, .28, 1, 9, 1, true), new T.MeshLambertMaterial({map: bark}))
  function tree(x,z,palm) {
    const y = height(x,z) + .1
    if(palm) {
      const h = 7.6 + random()*4
      const lean = (random()-.5)*.15
      const tip = x-Math.sin(lean)*h
      trunk((x+tip)/2, y+h/2, z, 1,h+.2,1,0xffffff,0,0,lean)
      crown(tip,y+h-.4,z, .5,.86,.5,0x69512d)
      for(let i=0; i<14; i++) {
        const s = .69 + random()*.35
        leaves(tip, y+h, z, 1, s, s, i < 4 ? 0xffffdc : i < 10 ? 0xb9d694 : 0xa4ab76,
          i*2.4 + h, i*.09-.74 + .15*random(), random()-.5)
      }
    } else {
      const h = 3.4 + random()*1.7
      cone(x,y+h/2,z,.39,h,.39,0x644d40)
      const color = [0x557540,0x6a893a,0x729748,0x4e753e][Math.floor(random()*4)]
      for (let i=0; i<4; i++) {
        const a = i * 2.1
        const r = 1.4 + random()*.55
        crown(x+Math.cos(a), y+h+random()*1.6, z+Math.sin(a), r, r+.25, r, color, a, random())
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
  for(const build of batches) build()
}
