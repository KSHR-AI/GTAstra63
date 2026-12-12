import * as T from 'three'

// All six houses use one atlas. Rectangles are in canvas pixels, top left first.
// Inset each swatch a few pixels so the nearest mip levels have a gutter.
export const stone = [6, 520, 1012, 490]
export const shingles = [1030, 520, 500, 490]
export const scallops = [1542, 520, 500, 490]
export const carving = [1544, 1544, 496, 151]
export const panel = [1544, 1710, 496, 193]
export const boards = [1544, 1920, 496, 120]
export const room = i => [i * 256 + 6, 1030, 244, 500]
export const entry = i => [i * 256 + 6, 1542, 244, 500]

export function houseMaterial(styles, streetEnv) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const c = canvas.getContext('2d')
  let seed = 321841
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  function rect(x,y,w,h,col) {
    c.fillStyle = col
    c.fillRect(x,y,w,h)
  }
  function wash(x,y,w,h,start,end,across = false) {
    const g = c.createLinearGradient(x,y,x+(across?w:0),y+(across?0:h))
    g.addColorStop(0,start)
    g.addColorStop(1,end)
    rect(x,y,w,h,g)
  }
  function oval(x,y,w,h,col,angle = 0) {
    c.fillStyle = col
    c.beginPath()
    c.ellipse(x,y,w,h,angle,0,Math.PI*2)
    c.fill()
  }
  function frame(x,y,w,h,d) {
    rect(x,y,w,h,'#16141c8a')
    rect(x+d,y+d,w-d,h-d,'#fff4da9c')
    rect(x+d,y+d,w-d*2,h-d*2,'#5147439b')
    wash(x+d*2,y+d*2,w-4*d,h-4*d,'#aca499','#f5eee3')
  }
  // Lap siding, just under 18 cm exposed per course. Occasional replaced
  // boards, nail heads, split edges and runoff under the joints.
  for (let y=0;y<512;y+=25) {
    for (let x=-rand()*800;x<2048;) {
      const w = 530+rand()*350
      wash(x,y,w,25,rand()<.08?'#bfb9ac':'#e1ded9','#faf9f6')
      wash(x,y,w,5,'#21162495','#50403400')
      rect(x,y+24,w,1,'white')
      rect(x,y,2,25,'#52403199')
      for (const dx of [7,w-6]) {
        oval(x+dx,y+17,1,1,'#594e466e')
        wash(x+dx-2,y+17,4,8,'#594e4630','#594e4600')
      }
      x+=w
    }
  }
  for (let i=0;i<500;i++) {
    const x=rand()*2048, y=Math.floor(rand()*20)*25
    wash(x,y,rand()*22,18+rand()*115,'#4e3a2616','#4e3a2600')
    rect(x,y+23,rand()*40,rand()*1.7,'#5648424a')
  }
  wash(0,0,2048,66,'#30242a65','#33253100')
  // Chipped sandstone, slate courses and ornamental shingle siding.
  rect(0,512,2048,512,'#68635f')
  for (let y=512;y<1024;y+=40) {
    for (let x=-rand()*120;x<1024;) {
      const w = 79+rand()*68
      const tint = 180+Math.floor(rand()*40)
      rect(x,y,w-2,38,`rgb(${tint},${tint-6},${tint-15})`)
      rect(x,y,w-2,2,'#fcfceb88')
      rect(x,y,2,38,'#fff6d136')
      wash(x,y+14,w-2,24,'#47392e00','#35282253')
      for (let j=0;j<8;j++) oval(x+rand()*w,y+rand()*38,rand()*8,rand()*2,'#554b3d22')
      x+=w
    }
  }
  wash(0,512,1024,40,'#29202e90','#30222c00')
  for (let y=512;y<1024;y+=26) {
    for (let x=1024-(y%52)*.7;x<1536;x+=48) {
      wash(x,y,46,24,rand()<.4?'#767675':'#686868','#aaa9a8')
      rect(x,y+23,46,1,'#d8d8d8')
    }
  }
  for (let y=1024;y>491;y-=26) for (let x=1536+(y%52)-36;x<2080;x+=52) {
    oval(x,y,26,26,'#847e77')
    oval(x,y-3,25,25,rand()<.5?'#e9e4df':'#f7f5f1')
  }
  // Glass is recessed behind the casing. The interior stays fixed while a
  // much fainter reflection of the street moves with the camera.
  for (let i=0;i<8;i++) {
    c.save()
    c.translate(i*256,1024)
    c.beginPath()
    c.rect(0,0,256,512)
    c.clip()
    const warm = i===6 || i===7
    wash(0,0,256,512,warm?'#3a2b26':'#1b2127',warm?'#e0a466':'#43545f')
    rect(16,98,137,162,'#1d16194d')
    rect(24,106,121,146,warm?'#a48154':'#516474')
    rect(27,110,115,138,warm?'#5c4236':'#2b353e')
    rect(87,392,164,117,'#221712a8')
    if (warm || i===1) {
      const lamp=c.createRadialGradient(172,304,20,172,304,194)
      lamp.addColorStop(0,warm?'#ffd492dc':'#fedc874a')
      lamp.addColorStop(1,'#e9914200')
      rect(0,110,256,390,lamp)
      rect(167,311,9,82,'#423228')
      oval(172,388,32,6,'#312b28')
      wash(134,264,76,57,warm?'#ffecd1':'#978572',warm?'#ffb954':'#bb9871')
    } else {
      // Silhouette of a potted plant.
      rect(78,444,58,57,'#322926')
      for (let j=0;j<16;j++) {
        const a=(rand()-.5)*2.7
        oval(105+Math.sin(a)*53,443-Math.cos(a)*56,7,24+rand()*41,'#172224b9',a)
      }
    }
    if ([1,2,3,6].includes(i)) {
      const width = i===2 ? 134 : i===3 ? 82 : 53
      for (let x=0;x<256;x+=3) {
        const edge=Math.min(x,256-x)
        if (edge>width) continue
        const v=.42+.19*Math.sin(x*.34)+.08*Math.sin(x*.55)
        rect(x,0,3,512,`rgba(232,223,205,${v})`)
        if (i===2 || i===3) for(let y=0;y<512;y+=16) rect(x,y+Math.cos(x*.23)*4,3,3,'#fff9e465')
      }
    }
    if (i===4 || i===5) {
      const stop=i===4?140:324
      for(let y=0;y<stop;y+=12) wash(0,y,256,10,'#8c8c82','#d4cdbc')
      rect(202,5,2,stop+63,'#ffeec9bb')
    }
    for (const [x,w] of [[0,28],[256,-27]]) wash(x,0,w,512,'#0e111cab','#16142000',true)
    wash(0,0,256,106,'#14151ede','#13141d00')
    // Painted meeting rails and sash shadow survive the distant LOD.
    rect(0,219,256,22,'#0c0d169e')
    rect(0,216,256,12,'#c7bdab')
    rect(0,216,256,2,'#f9f4e8')
    c.restore()
  }
  styles.forEach(({doorColor,number},i)=>{
    c.save()
    c.translate(i*256,1536)
    rect(0,0,256,512,'#302b2b')
    rect(17,9,222,75,'#141b1f')
    c.font='bold 43px Georgia, serif'
    c.textAlign='center'
    c.fillStyle='#ebc27c'
    c.fillText(number,128,63)
    for (const x of [11,130]) {
      rect(x,95,115,415,doorColor)
      frame(x+12,113,90,233,5)
      wash(x+22,124,70,212,'#141a20','#50616a')
      rect(x+30,124,3,212,'#e9e2dc63')
      frame(x+12,365,90,123,5)
      rect(x+22,375,70,103,doorColor)
      rect(x+17,370,80,113,'#160e18aa')
      rect(x+21,375,70,103,doorColor)
    }
    wash(0,0,256,190,'#0c0e1775','#1a111d00')
    wash(0,0,61,512,'#12132199','#15142800',true)
    c.restore()
  })
  rect(1536,1536,512,512,'#d5d0c7')
  frame(1546,1711,491,190,9)
  frame(1546,1544,491,151,8)
  // Cast plaster ornament between belt courses.
  for (let n=0;n<2;n++) {
    const y=1618+n*4
    const ink=n?'#fbf7ef':'#635848'
    for (let i=0;i<12;i++) {
      const a=i*Math.PI/6
      oval(1792+Math.cos(a)*23,y+Math.sin(a)*23,21,7,ink,a)
    }
    oval(1792,y,14,14,ink)
    for (const s of [-1,1]) for(let i=1;i<7;i++) {
      oval(1792+s*(54+21*i),y-9,27,9,ink,-s*.58)
      oval(1792+s*(54+21*i),y+9,27,9,ink,s*.58)
    }
  }
  for(let i=0;i<96;i++) rect(1536,1910+rand()*136,512,rand()*2,'#ffffff2f')
  const data=c.getImageData(0,0,2048,2048)
  for(let i=0;i<data.data.length;i+=4) {
    const v=(rand()-.5)*(i>=512*8192&&i<1024*8192?44:21)
    for (let k=i;k<i+3;k++) data.data[k]+=v
  }
  c.putImageData(data,0,0)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const material=new T.MeshLambertMaterial({map,vertexColors:true})
  // Atlas row 3 is reserved for glass. Keep the interior light independent
  // of cast shadows. One additional sample only for the glazed fragments.
  if(streetEnv) material.onBeforeCompile = shader => {
    shader.uniforms.streetReflection={value:streetEnv}
    shader.fragmentShader='uniform sampler2D streetReflection;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
      if(vMapUv.y > 0.25 && vMapUv.y < 0.5){
        vec3 eye = normalize(vViewPosition);
        vec3 ray = transformDirectionByInverseViewMatrix(reflect(-eye,normal),viewMatrix);
        vec3 sky = textureLod(streetReflection,equirectUv(ray),1.0).rgb;
        float fresnel = pow(1.0 - saturate(dot(eye,normal)), 4.0);
        float interior = vMapUv.x > .75 ? .86 : .41;
        outgoingLight = diffuseColor.rgb * interior + sky * (.12 + .45 * fresnel);
      }
      #include <opaque_fragment>`)
  }
  return material
}
