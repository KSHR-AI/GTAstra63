import * as T from 'three'
import {night} from './daylight.js'

// All six houses use one atlas. Rectangles are in canvas pixels, top left first.
// Inset each swatch a few pixels so the nearest mip levels have a gutter.
export const stone = [6, 520, 490, 490]
export const spray = i => [518 + (i%2)*256, 518 + Math.floor(i/2)*256, 244, 244]
export const shingles = [1030, 520, 500, 490]
export const scallops = [1542, 520, 500, 490]
export const carving = [1544, 1544, 496, 151]
export const panel = [1544, 1710, 496, 193]
export const boards = [1544, 1920, 496, 120]
export const room = i => [i * 256 + 6, 1030, 244, 500]
export const entry = i => [i * 256 + 6, 1542, 244, 500]

export function houseMaterial(styles, streetEnv, elevations = new T.Uniform(null)) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const c = canvas.getContext('2d',{willReadFrequently:true})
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
      wash(x,y,w,25,rand()<.08?'#ccc9c3':'#edece7','#fffefb')
      wash(x,y,w,6,'#31212599','#50403400')
      rect(x,y+22,w,3,'#fffdf8c4')
      rect(x,y,1.5,25,'#574a418c')
      for (const dx of [7,w-6]) {
        oval(x+dx,y+17,1,1,'#594e466e')
        wash(x+dx-2,y+17,4,8,'#594e4630','#594e4600')
      }
      x+=w
    }
  }
  for (let i=0;i<760;i++) {
    const x=rand()*2048, y=Math.floor(rand()*20)*25
    wash(x,y,rand()*18,18+rand()*86,'#4e3a2614','#4e3a2600')
    rect(x,y+23,rand()*40,rand()*1.7,'#56484268')
    if(i%5===0) {
      for(let n=0;n<5;n++) {
        const px=x+rand()*64,py=y+rand()*4
        oval(px,py,rand()*9,rand()*2,'#73553c77')
        rect(px,py+1.7,4,.8,'#fff9d9a6')
      }
    }
  }
  // Broader weathering remains visible across the street. Mineral runs
  // form just under a seam. Paint lifted at the lip exposes an older coat.
  for(let i=0;i<78;i++) {
    const x=rand()*2048,y=Math.floor(rand()*15)*25,w=17+rand()*71
    const stain=c.createRadialGradient(x,y,1,x,y,w)
    stain.addColorStop(0,'#85573919')
    stain.addColorStop(1,'#ab836300')
    rect(x-w,y-w*.42,2*w,w*1.4,stain)
    for(let j=0;j<16;j++) {
      const u=x+rand()*w
      wash(u,y+2,rand()*6,20+rand()*88,'#73593d1e','#73593d00')
      rect(u,y+rand()*5,2+rand()*27,.5+rand()*2,'#b29b7c75')
    }
  }
  // Sun-bleached wood grain follows individual planks. Keep most of the
  // grain close to a split edge, with darker fibres exposed in the cut.
  for(let i=0;i<320;i++) {
    const x=rand()*2048,y=22+25*Math.floor(rand()*20),w=14+rand()*99
    for(let j=0;j<7;j++) {
      const b=y-rand()**2*18
      rect(x+rand()*20,b,w*(.3+rand()),.4+rand(),j%2?'#f9efda5c':'#77523924')
    }
  }
  wash(0,0,2048,62,'#30242a96','#33253100')
  wash(0,463,2048,49,'#33253100','#42312a3a')
  // Chipped sandstone, slate courses and ornamental shingle siding.
  rect(0,512,2048,512,'#68635f')
  for (let y=512;y<1024;y+=40) {
    for (let x=-rand()*60;x<512;) {
      const w = 42+rand()*36
      const tint = 180+Math.floor(rand()*40)
      rect(x,y,w-1.7,38,`rgb(${tint},${tint-5},${tint-11})`)
      rect(x,y,w-2,2,'#fcfceb88')
      rect(x,y,2,38,'#fff6d136')
      wash(x,y+14,w-2,24,'#47392e00','#35282249')
      for (let j=0;j<8;j++) oval(x+rand()*w,y+rand()*38,rand()*8,rand()*2,'#554b3d22')
      for(let j=0;j<5;j++){
        const u=x+rand()*(w-8)
        rect(u,y,rand()*9,rand()*4,'#4f453931')
        wash(u,y+1,2+rand()*9,rand()*26,'#57483534','#50433600')
      }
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
  c.save()
  c.beginPath()
  c.rect(1536,512,512,512)
  c.clip()
  for (let y=1024;y>491;y-=26) for (let x=1536+(y%52)-36;x<2080;x+=52) {
    oval(x,y,26,26,'#847e77')
    oval(x,y-3,25,25,rand()<.5?'#e9e4df':'#f7f5f1')
  }
  c.restore()
  // Four separate cutouts fill the spare half of the stone tile. A dark,
  // self-shaded core sits behind each crown. The outermost leaves project
  // beyond the rim, so overlapping sprays can form a continuous planted box.
  for(let tile=0;tile<4;tile++) {
    c.save()
    c.translate(512+256*(tile%2),512+256*Math.floor(tile/2))
    c.clearRect(0,0,256,256)
    const trailing=tile===3
    for(let i=0;i<510;i++) {
      const angle=rand()*Math.PI*2,r=Math.sqrt(rand())
      const x=128+Math.cos(angle)*103*r
      const y=trailing ? 36+rand()*(139+42*Math.sin(x*.17)+32*Math.sin(x*.054))
                       : 137+Math.sin(angle)*93*r
      const rotation=angle+.9*(rand()-.5)
      const light=12+(1-y/256)*19+r*7+rand()*13
      const leaf='hsl('+(71+rand()*42)+' 41% '+light+'%)'
      oval(x,y+3,11,7,'#17231a')
      oval(x,y,12,6,leaf,rotation)
      oval(x,y-2,8,1.2,'#e7ec9042',rotation)
    }
    if(tile===1||tile===2) {
      for(let i=0;i<25;i++) {
        const angle=i*2.4,r=rand()**.38
        const x=128+Math.sin(angle)*93*r,y=100+Math.cos(angle)*63*r
        const size=4+rand()*5
        oval(x,y+6,size*1.8,size*1.5,'#59222b')
        const tint=tile===1?['#f39c63','#f6d4a1','#fff6dd']:['#bc194f','#eb3f69','#ff80a4']
        for(let j=0;j<6;j++) {
          const a=j*Math.PI/3
          oval(x+size*Math.cos(a),y+size*Math.sin(a),size*.89,size*.68,tint[j%3],a)
        }
        oval(x,y,3,3,'#fada7c')
      }
    }
    c.restore()
  }

  // Interiors only. Rails stay in front of the moving parallax layer.
  for (let i=0;i<8;i++) {
    c.save()
    c.translate(i*256,1024)
    c.beginPath()
    c.rect(0,0,256,512)
    c.clip()
    const warm = i===6 || i===7
    wash(0,0,256,512,warm?'#3a2b26':'#1b2127',warm?'#e0a466':'#43545f')
    if (i===1) {
      for(let y=209;y<462;y+=74) {
        rect(9,y,196,7,'#302423')
        for(let x=16;x<195;x+=12) {
          const h=29+rand()*34
          rect(x,y-h,11,h,['#465d63','#834936','#5f493d','#978166'][Math.floor(rand()*4)])
          rect(x+1,y-h+5,9,2,'#efd1a999')
        }
      }
    } else {
      rect(16,98,137,162,'#1d16194d')
      rect(24,106,121,146,warm?'#a48154':'#45505a')
      rect(27,110,115,138,warm?'#5c4236':'#2b343a')
      rect(87,392,164,117,'#221712a8')
    }
    if(i===1){
      // The shade is painted behind the sheers. Its lit footprint follows
      // this same patch as the parallax layer moves behind the meeting rail.
      rect(115,0,3,151,'#231b18')
      oval(116,152,38,14,'#91674d')
      oval(116,160,36,9,'#edce95')
      rect(81,152,70,6,'#b98860')
    }
    if(i===0 || i===3 || i===4){
      rect(181,275,4,118,'#443731')
      oval(183,390,27,4,'#251b1c')
      wash(155,271,56,51,'#998369','#644d3e')
      rect(155,320,56,3,'#c2ab82')
      for(let x=158;x<210;x+=6)rect(x,271,2,49,'#45322a46')
    }
    if (i===7) {
      const bulb=c.createRadialGradient(119,154,4,119,154,173)
      bulb.addColorStop(0,'#ffebbc')
      bulb.addColorStop(1,'#ef963500')
      rect(0,0,256,339,bulb)
      rect(117,0,4,142,'#453126')
      oval(119,154,45,18,'#d69055')
      oval(119,163,41,10,'#fff3d9')
      rect(0,410,162,92,'#412f27')
    } else if (i===6) {
      const lamp=c.createRadialGradient(172,304,20,172,304,194)
      lamp.addColorStop(0,'#ffd492dc')
      lamp.addColorStop(1,'#e9914200')
      rect(0,110,256,390,lamp)
      rect(167,311,9,82,'#423228')
      oval(172,388,32,6,'#312b28')
      wash(134,264,76,57,'#ffecd1','#ffb954')
    } else if (i===0 || i===3 || i===4) {
      // Silhouette of a potted plant.
      rect(78,444,58,57,'#322926')
      for (let j=0;j<16;j++) {
        const a=(rand()-.5)*2.7
        oval(105+Math.sin(a)*53,443-Math.cos(a)*56,7,24+rand()*41,'#172224b9',a)
      }
    }
    if ([1,2,3,6].includes(i)) {
      // A row of voile scallops with uneven hems and hand-pulled pleats.
      // Full drapes fall straight. The parted ones cinch at the tieback.
      const width=i===2?126:i===3?101:i===1?71:46
      const tie=i===3||i===6
      // Let light through between the panels. The fine woven hem finishes
      // above the sill, so the potted plants and dark room show beneath it.
      const drop=i===2?448:492
      for(const side of [1,-1]) {
        for(let j=0;j<width;j+=2) {
          const phase=j*.209+side*Math.sin(j*.068)+.51*Math.sin(j*.11)
          const v=.35+.16*Math.sin(phase)+.062*Math.sin(j*.63)
          const x=side>0?j:256-j
          const top=34+Math.sin(j*.13)*5
          const hem=drop+6*Math.sin(phase)+4*Math.cos(j*.52)
          const end=tie?x-side*j*.19:x-j*(.035+.08*side)
          const fold=tie?x-side*j*.42:x-6*side
          c.strokeStyle='rgba(248,235,216,'+v+')'
          c.lineWidth=2.8
          c.beginPath()
          c.moveTo(x,top)
          c.bezierCurveTo(x+side*3,186,fold,274,fold,333)
          c.quadraticCurveTo(fold,366,end,hem)
          c.stroke()
          for(let y=0;y<5;y++)oval(end,hem-4-y*5,1,2,'#fff6d760')
        }
        if(tie)rect(side>0?0:254-width*.6,330,width*.6,9,'#ba9966b2')
      }
      // Sheer net with a woven hem, embroidered sprigs and a scalloped
      // return. Draw into the room tile so the lace moves behind the sash.
      if(i===2){
        for(let y=48;y<drop-9;y+=5)rect(0,y,256,.73,'#fef9e627')
        for(let x=8;x<256;x+=24){
          const hem=drop-12+5*Math.sin(x*.08)
          for(let y=hem;y>65;y-=51){
            const u=x+7*Math.cos(y*.07+x*.14)
            oval(u,y+3,5,5,'#3e3a3c34')
            for(let k=0;k<5;k++){
              const a=k*Math.PI*.4
              oval(u+Math.sin(a)*5,y+Math.cos(a)*5,2.1,4.2,'#fffbed67',-a)
            }
            oval(u,y,2,2,'#fff5ecab')
          }
          oval(x,hem+9,12.3,11.6,'#ece8dabd')
          oval(x,hem+9,7,7,'#57484248')
          oval(x,hem+9,4.3,4.3,'#fffae991')
        }
        rect(0,drop-34,256,5,'#fff9e57a')
        rect(0,drop-41,256,2,'#fff9e58a')
      }
      for(let x=0;x<=256;x+=25) {
        oval(x,46,17,19,'#f4e6c87d')
        oval(x,39,17,18,'#fff7e05c')
      }
      wash(0,0,256,40,'#2f262330','#fff0d19b')
    }
    if (i===4 || i===5) {
      const stop=i===4?160:354
      for(let y=0;y<stop;y+=12) wash(0,y,256,10,'#8c8c82','#d4cdbc')
      rect(202,5,2,stop+63,'#ffeec9bb')
      for(const x of [42,201])rect(x,0,4,stop,'#e9dfc6ae')
    }
    for (const [x,w] of [[0,28],[256,-27]]) wash(x,0,w,512,'#0e111cab','#16142000',true)
    wash(0,0,256,106,'#14151ede','#13141d00')
    c.restore()
  }
  styles.forEach(({doorColor,number},i)=>{
    c.save()
    c.translate(i*256,1536)
    rect(0,0,256,512,'#302b2b')
    rect(17,9,222,75,'#141b1f')
    c.font='bold 51px Georgia, serif'
    c.textAlign='center'
    c.fillStyle='#ffda91'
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
    wash(0,0,256,190,'#0c0e1741','#1a111d00')
    wash(0,0,61,512,'#12132199','#15142800',true)
    c.restore()
  })
  rect(1536,1536,512,512,'#d5d0c7')
  frame(1546,1711,491,190,9)
  frame(1546,1544,491,151,8)
  // Quarter-round mouldings on the aprons. Use successive deep and light
  // contours so recessed plaster survives a reduction to a 30-pixel panel.
  for(const y of [1723,1868]) {
    wash(1560,y,464,22,'#3c2e21a6','#fffbed')
    rect(1560,y+23,464,3,'#49332493')
  }
  wash(1570,1747,444,119,'#918073','#f9f4e9')
  for(const side of [-1,1]) {
    const x=1792+side*187
    wash(x-11,1737,22,142,'#725e52','#fff7db',true)
    for(const y of [1765,1849]) {
      oval(x,y,10,10,'#4f403c')
      oval(x-1,y-2,7,7,'#e8d9c3')
    }
  }
  // Carved scrolls and rosettes between belt courses.
  for (let n=0;n<2;n++) {
    const y=1623-n*7
    const ink=n?'#fbf7ef':'#635848'
    for (let i=0;i<12;i++) {
      const a=i*Math.PI/6
      oval(1792+Math.cos(a)*23,y+Math.sin(a)*23,21,7,ink,a)
    }
    oval(1792,y,14,14,ink)
    for (const sign of [-1,1]) {
      c.lineWidth=10
      c.strokeStyle=ink
      c.beginPath()
      c.moveTo(1792+sign*34,y)
      c.bezierCurveTo(1792+sign*88,y-84,1792+sign*139,y+68,1792+sign*189,y+21)
      c.bezierCurveTo(1792+sign*229,y-26,1792+sign*158,y-53,1792+sign*169,y-6)
      c.stroke()
      for(let i=0;i<4;i++) {
        oval(1792+sign*(59+25*i),y+21,18,8,ink,-sign*.69)
        oval(1792+sign*(66+25*i),y-16,21,7,ink,sign*.75)
      }
      oval(1792+sign*171,y-7,10,10,ink)
    }
  }
  // The moulding tile runs along the long axis of each board. Darker edge
  // channels and a highlighted bead make the narrowest trim read from a car.
  wash(1536,1910,512,138,'#fcfaf3','#e1dcca')
  for(let i=0;i<165;i++) {
    const y=1910+rand()*136
    rect(1536+rand()*512,y,rand()*182,rand()*2,rand()<.5?'#ffffff5b':'#6345382d')
  }
  for(const y of [1921,1935,2028]) {
    wash(1536,y,512,9,'#44322da2','#503d2e00')
    rect(1536,y+9,512,5,'#fffef6')
  }
  for(let i=0;i<142;i++) {
    const y=(rand()<.5?1922:2036)+rand()*6
    oval(1536+rand()*512,y,rand()*12,rand()*2,'#62483160')
  }
  // Wick marks beneath projecting edges and flaked paint along the grain.
  // Keep the worn areas in clusters so there are also long clean stretches.
  for(const [y,h] of [[1544,151],[1710,193],[1920,120]]) {
    wash(1544,y,496,h*.31,'#49363559','#60453700')
    for(let j=0;j<24;j++) {
      const x=1561+454*(.5+.47*Math.sin(j*1.53+y))
      const length=12+h*(.28+.27*Math.cos(j*7.9))
      wash(x,y+3,5,length,'#673e254f','#52372a00')
      wash(x+6,y+3,12,length*.72,'#8052382d','#57362600')
      const lip=y+h-12+Math.sin(j*8.3)*6
      oval(x,lip,10,3,'#fffaf09a')
      oval(x,lip-2,10,2.4,'#80583d91')
      oval(x+12,lip-3,3,2,'#594633a5')
    }
  }
  const data=c.getImageData(0,0,2048,2048)
  for(let i=0;i<data.data.length;i+=4) {
    const v=(rand()-.5)*(i>=512*8192&&i<1024*8192?44:21)
    for (let k=i;k<i+3;k++) data.data[k]+=v
  }
  c.putImageData(data,0,0)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const material=new T.MeshLambertMaterial({map,vertexColors:true,alphaTest:.36})
  material.userData.nightReflection=true

  if(streetEnv) material.onBeforeCompile = shader => {
    shader.uniforms.windowNight=night
    shader.uniforms.streetReflection={value:streetEnv}
    shader.uniforms.streetFaces=elevations
    shader.vertexShader='varying vec4 vHouse;\nvarying float vExposure,vRoomKey;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
      #include <begin_vertex>
      vExposure = .42+.58*smoothstep(.6,10.,position.y);
      #ifdef USE_INSTANCING
        vec3 lot = instanceMatrix[3].xyz;
        vHouse = vec4((instanceMatrix * vec4(position,1.)).xyz,
                      fract(dot(lot.xz,vec2(.1527,.3281))));
      #else
        vHouse = vec4(position,0.);
      #endif
      // These cuts lie between the sash rows of all six elevations.
      // Matching adjacent lights in a bay share one parlour.
      float storey=min(2.,floor((position.y-1.2)/3.49));
      vRoomKey=fract(vHouse.w*4.719+storey*.381966+
                     floor(uv.x*8.)*.2173+dot(normal.xz,vec2(.367,.153)));`)
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\n'+glassHeader)
      .replace('#include <normal_fragment_maps>',paintRelief)
      .replace('#include <opaque_fragment>',windowFinish)
  }
  return material
}

// Local reflections use a ray from the actual pane into the street. Stepping
// past both street edges finds the first block in the reflected direction.
// Elsewhere use the same sky and tree panorama as the other reflective surfaces.
const glassHeader=`
  uniform sampler2D streetReflection;
  uniform sampler2D streetFaces;
  uniform float windowNight;
  varying vec4 vHouse;
  varying float vExposure,vRoomKey;
  vec3 streetLightInGlass(vec3 ray) {
    // The panorama was captured at walking height between walls 15 m
    // away. From the attic, see the sky above those same rooflines.
    vec3 horizon = ray;
    horizon.y += max(0.,vExposure-.46)*abs(ray.x);
    vec3 sky = textureLod(streetReflection,equirectUv(normalize(horizon)),.75).rgb;
    vec3 p = vHouse.xyz - vec3(0.,36.,60.);
    float blend = 1. - smoothstep(38.,58.,max(abs(p.x),abs(p.z)));
    if(blend>0.) {
      vec2 t = (vec2(15.) - p.xz*sign(ray.xz)) / max(abs(ray.xz),vec2(.001));
      float travel = max(t.x,t.y);
      vec3 hit = p + travel*ray;
      float along = t.x>t.y ? hit.z : hit.x;
      float row = t.x>t.y ? (ray.x>0. ? 0. : 1.) : (ray.z>0. ? 2. : 3.);
      if(travel>2. && abs(along)<60. && hit.y>0. && hit.y<32.) {
        vec2 at = vec2(.5+along/120.,.25*(row+hit.y/32.));
        vec4 front = textureLod(streetFaces,at,.55);
        blend *= 1.-smoothstep(49.,60.,abs(along));
        sky = sky * (1. - blend*front.a) + front.rgb*blend;
      }
    }
    // These two source panoramas retain their daylight exposure. They
    // bypass the environment intensity applied to ordinary materials.
    return sky*mix(vec3(1.),vec3(.031,.061,.109),windowNight);
  }
`

// Shade the lap and bevel in the lighting pass. Fade subpixel relief before it
// can shimmer, retaining the coarse painted lines from the mipmapped atlas.
const paintRelief=`
  #include <normal_fragment_maps>
  float course = (1.-vMapUv.y)*(2048./25.);
  float resolved = 1.-smoothstep(.15,.62,fwidth(course));
  // The deepest cuts in the frieze and stippled paint recess into the wood.
  vec2 cuts=vec2(dFdx(diffuseColor.g),dFdy(diffuseColor.g));
  if(vMapUv.y<.25 && vMapUv.x>.75) {
    normal = normalize(normal - vec3(cuts*resolved*.83,0.));
  }
  if(vMapUv.y>.75) {
    float lip = 1.-smoothstep(.03,.19,fract(course));
    vec3 up = mat3(viewMatrix)*vec3(0.,1.,0.);
    normal = normalize(normal+up*(.088-.55*lip)*resolved);
    diffuseColor.rgb *= mix(vec3(.94,.96,.99),vec3(1.13,1.065,1.),vHouse.w);
  }
`

const windowFinish=`
  vec2 texelDx = dFdx(vMapUv);
  vec2 texelDy = dFdy(vMapUv);
  if(vMapUv.y>.25 && vMapUv.y<.5) {
    vec3 eye = normalize(vViewPosition);
    vec3 worldEye = transformDirectionByInverseViewMatrix(eye,viewMatrix);
    vec3 worldNormal = transformNormalByInverseViewMatrix(normal,viewMatrix);
    float facing = saturate(dot(eye,normal));
    vec2 pane = vec2(fract(vMapUv.x*8.),vMapUv.y*4.-1.);
    float room = floor(vMapUv.x*8.);
    // Offset the room independently of the pane and its stationary rails.
    // Side walls become visible as the eye moves past a window.
    vec3 tangent = vec3(worldNormal.z,0.,-worldNormal.x);
    vec2 sight = vec2(dot(worldEye,tangent),worldEye.y)/max(.42,facing);
    // Keep windows on a parlour bay coordinated. Vary shades and shelves
    // on the unpaired return windows with the address.
    if(room==1. || room==4. || room==5.) room=mod(room+floor(vHouse.w*6.),6.);
    vec2 behind = pane - sight * ((room==0. || room==4.) ? vec2(.22,.135) : vec2(.072,.044));
    // Vary the drop and the gap between the curtains without displacing
    // their rail. Blinds in the same room share a single pull cord.
    float clarity = saturate((vColor.g-.58)*2.2);
    float lift = fract(vRoomKey*5.71);
    if(room==2. || room==3.) {
      behind.y -= (1.-behind.y)*(.14*lift-.037);
      behind.x += (behind.x-.5)*(.21*clarity-.15);
    } else if(room==4. || room==5.) {
      behind.y -= (1.-behind.y)*(.32*lift-.13);
    }
    vec2 inside = min(behind,1.-behind);
    float reveal = smoothstep(-.07,.05,min(inside.x,inside.y));
    if(vHouse.w>.54) behind.x = 1.-behind.x;
    vec2 uvRoom = (vec2(room,1.)+clamp(behind,vec2(.025),vec2(.975))) * vec2(.125,.25);
    vec3 interior = textureGrad(map,uvRoom,texelDx,texelDy).rgb;
    float transmittance = room>5. ? .32 : (room==2. || room==3. ? .46 : .205);
    // Cloth catches some daylight through the glass. Use the shadowed
    // Lambert irradiance so tree branches also shade the lace behind it.
    float sun = saturate(reflectedLight.directDiffuse.g / max(.014,diffuseColor.g));
    transmittance *= .86+.21*lift+.41*sun;
    if(windowNight>0.){
      float bias=fract(vRoomKey*7.413+vHouse.w*.634);
      float lit=room>5. ? 1. : 1.-smoothstep(.48,.57,vRoomKey);
      vec3 kelvin=mix(vec3(1.,.499,.185),vec3(.46,.748,1.),smoothstep(.71,.825,bias));
      float lamps=lit*mix(.58,1.27,fract(vRoomKey*11.7));
      bool pendant=room==1. || room==7.;
      vec2 centre=pendant?vec2(.456,.687):room==6.?vec2(.672,.423):vec2(.714,.417);
      vec2 r=(behind-centre)*vec2(3.91,7.82);
      float pool=1./(1.+dot(r,r));
      float shade=room==2. || room==5. ? .44 : 1.;
      vec3 light=kelvin*lamps*shade;
      vec3 evening=interior*vec3(.014,.025,.048);
      evening+=light*(.043+.21*pool+interior*(.69+1.54*pool));
      // Narrow opal cores remain brighter than the surrounding cloth.
      evening+=light*pool*smoothstep(.44,.87,interior.g)*1.75;
      interior=mix(interior*transmittance,evening,windowNight);
    }else interior*=transmittance;
    interior *= mix(.18,1.,reveal) * vColor.rgb;
    // Each half of a double-hung sash sits at a subtly different angle.
    // A slight bow in old float glass bends reflected cornices. Top and
    // bottom lights have independent settings in the putty.
    float tilt = (pane.y>.55 ? .012 : -.008) * (.6+.95*clarity);
    vec2 sag = (pane-.5)*vec2(.014,.018);
    sag.x += .0035*sin(pane.x*11.+pane.y*3.+vHouse.w*19.+clarity*5.);
    vec3 paneNormal = normalize(worldNormal+tangent*sag.x+vec3(0.,tilt+sag.y,0.));
    vec3 reflected = streetLightInGlass(reflect(-worldEye,paneNormal));
    float fresnel = pow(1.-facing,4.);
    vec2 edge = min(pane,1.-pane);
    float contact = (.29+.71*smoothstep(.018,.14,edge.x)) *
                    (.33+.67*smoothstep(.009,.12,edge.y));
    // Fine rain trails and a dark putty shadow break the hard glass edge.
    float trail = sin(pane.x*166.+vHouse.w*29.) * sin(pane.x*87.);
    vec3 glazing = interior*(1.-.78*fresnel)+reflected*vec3(.157,.177,.191)*
                   (1.15-.34*clarity+3.42*fresnel);
    glazing += (.004+.003*trail)*smoothstep(.61,.96,pane.y)*(1.-.75*windowNight);
    float join = 1.-smoothstep(.015,.067,abs(pane.y-.542));
    glazing *= 1.-join*.43;
    float rail = 1.-smoothstep(.008,.019,abs(pane.y-.55));
    vec3 putty=mix(vec3(.18,.155,.119),vec3(.014,.015,.019)+glazing*.041,windowNight);
    outgoingLight = mix(glazing*contact,putty,rail);
  } else if(vMapUv.y>.5 && vMapUv.y<.75 && vMapUv.x>.25 && vMapUv.x<.5) {
    // Soft transmitted daylight through leaves and flower petals.
    outgoingLight += diffuseColor.rgb * vec3(.20,.16,.17)*(1.-.95*windowNight);
  } else {
    // Street canyon bounce. Upper-storey paint has a wider view of the
    // sky. The wall across the road returns warm light to shaded fronts.
    #if NUM_DIR_LIGHTS > 0
      vec3 up = mat3(viewMatrix)*vec3(0.,1.,0.);
      float shelter = saturate(.59+.64*dot(normal,up));
      float across = max(0.,-dot(normal,directionalLights[0].direction));
      vec3 fill = vec3(.067,.078,.098)*shelter + directionalLights[0].color*(.018*across);
      outgoingLight += diffuseColor.rgb*fill*vExposure*(1.-.93*windowNight);
    #endif
    // Match the amber panels of the paired porch lanterns. A second
    // smaller light behind the fanlight picks out the street number.
    if(windowNight>0. && vMapUv.y<.25){
      if(vMapUv.x>.75){
        vec3 opal=abs(vColor.rgb-vec3(1.,.73791,.35153));
        if(max(max(opal.r,opal.g),opal.b)<.001)
          outgoingLight+=windowNight*vec3(2.7,1.29,.37);
      }else{
        vec2 entry=vec2(fract(vMapUv.x*8.),(.25-vMapUv.y)*4.);
        if(entry.y<.165)outgoingLight+=windowNight*diffuseColor.rgb*vec3(1.24,.92,.53);
        float x=abs(fract(entry.x*2.)-.5);
        if(x<.27 && entry.y>.244 && entry.y<.653)
          outgoingLight+=windowNight*vec3(.147,.066,.019)*(.33+.86*entry.y);
      }
    }
  }
  #include <opaque_fragment>
`
