import * as THREE from 'three'

const colors = [
  ['#9ab8b0', '#faf0ce', '#335563'], ['#cf8770', '#ffedc8', '#71423f'],
  ['#e9bf78', '#fff5d6', '#576b58'], ['#95acc1', '#fff2d8', '#384965'],
  ['#c19498', '#ffe4bd', '#624352'], ['#d7d3ba', '#fff7df', '#567f7b'],
  ['#c77656', '#ffdcac', '#654438'], ['#ccc6b2', '#eee7d8', '#445765']
]
const stores = ['PACIFIC BOOKS', 'SUNSET COFFEE', 'BAY MARKET', 'LUCKY NOODLES', 'FERRY RECORDS', 'TIDE & CO.']
const awnings = ['#224a4b', '#a44231', '#286751', '#a53528', '#244265', '#313541']

// A building shares one atlas across every floor, including the angled bay panels.
function facade(index, shop, downtown, random) {
  const [wall, trim, accent] = colors[index]
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 1024
  const ctx = canvas.getContext('2d')
  function rect(x, y, w, h, c) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  function fade(x, y, w, h, top, bottom) {
    const g = ctx.createLinearGradient(0, y, 0, y + h)
    g.addColorStop(0, top)
    g.addColorStop(1, bottom)
    rect(x, y, w, h, g)
  }
  function windowPane(x, y, w, h) {
    rect(x + 2, y + 3, w, h + 4, '#17273444')
    rect(x, y, w, h, trim)
    rect(x + 3, y + 3, w - 6, h - 6, accent)
    const lit = random() < .1
    fade(x + 5, y + 5, w - 10, h - 10,
      lit ? '#7c543c' : '#203040', lit ? '#ffe0a1' : '#849faf')
    for (let i = 0; i < w - 12; i += 9) {
      rect(x + 5 + i, y + h - 5, Math.min(9, w - 10 - i), -h * (.1 + random() * .3), '#1625374d')
    }
    if (random() < .5) {
      const blind = Math.floor(random() * 15 + 4)
      rect(x + 5, y + 5, w - 10, blind, '#dbd3bd99')
      for (let i = 0; i < blind; i += 3) rect(x + 5, y + 5 + i, w - 10, 1, '#221b2438')
    }
    rect(x + 4, y + h * .38, w - 8, 2, trim)
    rect(x + w / 2 - 1, y + 4, 2, h - 8, trim)
    rect(x - 4, y - 6, w + 8, 5, trim)
    rect(x - 3, y - 1, w + 6, 2, accent)
    rect(x - 3, y + h, w + 6, 4, trim)
  }
  for (let type = 0; type < 5; type++) {
    ctx.save()
    ctx.translate(0, type * 200)
    rect(0, 0, 512, 200, wall)
    for (let y = 0; y < 200; y += 8) {
      rect(0, y, 512, 1.5, '#231c212b')
      rect(0, y + 1.5, 512, 1, '#ffffff32')
      if (downtown) for (let x = (y % 16) * 1.3; x < 512; x += 21) rect(x, y, 1, 8, '#35243140')
    }
    if (type === 0 && shop) {
      rect(0, 0, 512, 200, awnings[index])
      for (let x = 12; x < 500; x += 100) {
        fade(x, 62, 88, 118, '#182235', '#577887')
        for (let i = 0; i < 4; i++) {
          rect(x + i * 20 + 5, 141 + random() * 10, 18, 21, '#e7b37376')
        }
        rect(x, 87, 88, 4, '#22242d')
        rect(x + 43, 62, 3, 118, '#232531')
        rect(x, 64, 88, 2, '#ffe1ae')
      }
      rect(0, 5, 512, 2, '#edd59c')
      rect(0, 43, 512, 2, '#edd59c')
      ctx.font = 'bold 33px Georgia, serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#fff2cd'
      ctx.fillText(stores[index], 256, 36)
    } else if (type === 0) {
      for (const x of [42, 340, 414]) windowPane(x, 46, 56, 98)
      rect(158, 24, 126, 176, trim)
      rect(168, 32, 106, 168, accent)
      rect(175, 38, 92, 27, '#263444')
      for (const x of [178, 224]) {
        rect(x, 75, 40, 111, '#161b2344')
        rect(x + 4, 79, 32, 46, '#64818b')
        rect(x + 4, 131, 32, 48, accent)
      }
      rect(214, 129, 5, 9, '#f4c67d')
      ctx.font = 'bold 12px sans-serif'
      ctx.fillStyle = trim
      ctx.fillText(String(415 + index * 16), 289, 102)
    } else if (type === 1) {
      const n = downtown ? 5 : 4
      for (let i = 0; i < n; i++) windowPane((i + .5) * 512 / n - 32, 30, 64, 120)
    } else if (type === 2) {
      // Use the first 100 pixels for each of the three faces of a bay.
      rect(0, 0, 7, 200, trim)
      rect(93, 0, 7, 200, trim)
      windowPane(14, 26, 72, 113)
      rect(10, 154, 80, 29, trim)
      rect(13, 157, 74, 23, accent)
      rect(16, 160, 68, 17, wall)
    } else if (type === 3) {
      for (const x of [69, 184, 358]) windowPane(x, 40, 46, 86)
    } else {
      for (let y = 0; y < 200; y += 21) rect(0, y, 512, 2, '#31283036')
      fade(0, 0, 512, 200, '#28252e27', '#211c295e')
    }
    fade(0, 0, 512, 29, '#17182561', '#17182500')
    ctx.restore()
  }
  const pixels = ctx.getImageData(0, 0, 512, 1000)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const noise = (random() - .5) * 14
    for (let j = 0; j < 3; j++) pixels.data[i + j] += noise
  }
  ctx.putImageData(pixels, 0, 0)
  rect(0, 1000, 512, 24, '#fff')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

// Emit the architecture directly into indexed geometry. A single instanced
// draw covers a whole family of houses, including trim, windows and roof.
function model(index, shop, downtown, random) {
  const [, trim, accent] = colors[index]
  const vertices = [], indices = [], uvs = [], rgb = []
  const color = new THREE.Color()
  function face(a, b, c, d, paint, tile = -1, end = 510) {
    const start = vertices.length / 3
    vertices.push(...a, ...b, ...c, ...d)
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
    color.set(paint)
    for (let i = 0; i < 4; i++) rgb.push(color.r, color.g, color.b)
    const top = tile < 0 ? 12 / 1024 : 1 - (tile * 200 + 2) / 1024
    const bottom = tile < 0 ? top : top - 196 / 1024
    uvs.push(2/512, bottom, end/512, bottom, end/512, top, 2/512, top)
  }
  function wall(x, z, x2, z2, y, h, paint, tile, end) {
    face([x,y,z],[x2,y,z2],[x2,y+h,z2],[x,y+h,z],paint,tile,end)
  }
  function box(x, y, z, w, h, d, paint, underside = true) {
    const l = x - w/2, r = x + w/2, f = z + d/2, b = z - d/2
    wall(l,f,r,f,y,h,paint)
    wall(r,f,r,b,y,h,paint)
    wall(r,b,l,b,y,h,paint)
    wall(l,b,l,f,y,h,paint)
    face([l,y+h,f],[r,y+h,f],[r,y+h,b],[l,y+h,b],paint)
    if (underside) face([l,y,b],[r,y,b],[r,y,f],[l,y,f],paint)
  }
  // Thin details only need an outward face and a shaded underside.
  function ledge(x, y, z, w, h, d, paint) {
    const l = x-w/2, r = x+w/2
    wall(l,z,r,z,y,h,paint)
    face([l,y,z-d],[r,y,z-d],[r,y,z],[l,y,z],paint)
  }
  const stories = downtown ? 5 + index % 3 * 2 + (shop ? 1 : 0) : 3 + (index % 3 === 2 ? 1 : 0)
  const rise = downtown ? 3.8 : 3.55
  const plinth = shop ? .12 : .58
  const roof = stories * rise + plinth
  const front = 4.45, back = -5.3, w = 4.91
  const white = '#ffffff'
  const iron = '#353743'
  const bays = !downtown && index !== 4
  const escape = downtown || index === 4
  for (let level = -1; level < stories; level++) {
    const y = level < 0 ? -5 : plinth + level * rise
    const h = level < 0 ? 5 + plinth : rise
    const side = level < 0 ? 4 : downtown ? 1 : 3
    const tile = level < 0 ? 4 : level === 0 ? 0 : bays ? 3 : 1
    wall(-w,front,w,front,y,h,white,tile)
    wall(w,front,w,back,y,h,white,side)
    wall(w,back,-w,back,y,h,white,side)
    wall(-w,back,-w,front,y,h,white,side)
    if (level <= 0) continue
    ledge(0, y - .14, front+.19, 9.93, .19, .22, trim)
    if (bays) {
      for (const mid of [-2.42, 2.42]) {
        wall(mid-1.88,front,mid-.88,5.29,y,rise,white,2,98)
        wall(mid-.88,5.29,mid+.88,5.29,y,rise,white,2,98)
        wall(mid+.88,5.29,mid+1.88,front,y,rise,white,2,98)
        box(mid,y-.18,4.95,3.7,.22,.99,trim)
        ledge(mid,y+.04,5.4,3.55,.09,.9,accent)
        ledge(mid,y+rise-.35,5.4,3.5,.13,.9,accent)
      }
    }
    if (escape) {
      const x = 1.6
      box(x,y-.09,4.94,3.66,.12,.95,iron)
      ledge(x,y+.93,5.44,3.64,.06,.07,iron)
      for (let i = 0; i <= 10; i++) {
        const left = x-1.8+i*.36
        wall(left,5.4,left+.045,5.4,y,.93,iron)
      }
      if (level > 1) {
        for (let i = 0; i < 12; i++) {
          ledge(x-1.56+i*.27,y-rise+(i+1)*rise/12,5.28,.3,.07,.67,iron)
        }
      }
    }
  }
  for (const x of [-4.8,4.8]) box(x,plinth,front+.08,.2,stories*rise,.21,trim)
  if (shop) {
    for (let i = 0; i < 22; i++) {
      const l = -4.8+i*9.6/22, r = l + 9.6/22
      const paint = i%2 ? '#f5dfb4' : awnings[index]
      const y = plinth + rise * .76
      face([l,y-.41,5.5],[r,y-.41,5.5],[r,y,front],[l,y,front],paint)
      wall(l,5.5,r,5.5,y-.6,.19,paint)
    }
    box(0,plinth-.18,4.83,9.75,.18,.8,'#cdc4ae')
  } else {
    for (let i=0; i<4; i++) box(-.68,plinth-1.55,4.58+i*.24,2.56,1.55-i*.14,.25,'#b6a898',false)
    for (const x of [-2.01,.65]) box(x,plinth-1.55,4.92,.15,1.99,.96,accent,false)
  }
  box(0,roof-.24,-.01,9.99,.35,10.91,trim)
  box(0,roof+.11,-.01,9.94,.14,10.87,accent)
  box(0,roof+.25,-.01,9.98,.14,10.9,trim)
  box(0,roof+.39,-.01,9.37,.035,10.3,'#655e5c',false)
  if (!downtown) {
    for (let i=0; i<15; i++) ledge(-4.67+i*.667,roof-.49,5.43,.17,.31,.38,trim)
    box(-3.87,roof+.39,-2.45,.78,1.63,.91,'#984f3f',false)
    box(-3.87,roof+2,-2.45,.96,.17,1.07,'#baa893')
  } else {
    box(-1,roof+.39,-.9,4.55,2.54,3.1,'#b2a798',false)
    box(-1,roof+2.93,-.9,4.75,.16,3.3,iron)
    box(2.63,roof+.39,1.5,1.88,1.14,2.13,'#adafa9',false)
  }
  const mesh = new THREE.BufferGeometry()
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  mesh.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  mesh.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3))
  mesh.setIndex(indices)
  mesh.computeVertexNormals()
  const map = facade(index, shop, downtown, random)
  return {mesh, material: new THREE.MeshLambertMaterial({map, vertexColors:true})}
}

export function buildings(scene, plots) {
  let state = 301
  const random = () => (state = Math.imul(1664525, state) + 1013904223 >>> 0) / 4294967296
  const sets = new Map()
  for (const plot of plots) {
    const downtown = !!plot.downtown, shop = !!plot.shop
    const index = downtown && !shop ? 6 + Math.floor(random()*2) : Math.floor(random()*6)
    const key = index + 10 * Number(shop) + 20 * Number(downtown)
    if (!sets.has(key)) sets.set(key, {index, downtown, shop, items:[]})
    sets.get(key).items.push(plot)
  }
  const matrix = new THREE.Matrix4()
  for (const {index, downtown, shop, items} of sets.values()) {
    const {mesh, material} = model(index, shop, downtown, random)
    const group = new THREE.InstancedMesh(mesh, material, items.length)
    items.forEach(({x,y,z,angle}, i) => {
      matrix.makeRotationY(angle).setPosition(x,y,z)
      group.setMatrixAt(i,matrix)
    })
    group.castShadow = true
    group.receiveShadow = true
    scene.add(group)
  }
}
