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

export function houseMaterial(styles, streetEnv, elevations = new T.Uniform(null)) {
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
  for (let i=0;i<760;i++) {
    const x=rand()*2048, y=Math.floor(rand()*20)*25
    wash(x,y,rand()*24,18+rand()*115,'#4e3a2623','#4e3a2600')
    rect(x,y+23,rand()*40,rand()*1.7,'#56484268')
    if(i%5===0) {
      for(let n=0;n<5;n++) {
        const px=x+rand()*64,py=y+rand()*4
        oval(px,py,rand()*9,rand()*2,'#73553c77')
        rect(px,py+1.7,4,.8,'#fff9d9a6')
      }
    }
  }
  wash(0,0,2048,84,'#30242a8d','#33253100')
  wash(0,463,2048,49,'#33253100','#42312a44')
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
  // Interiors only. Rails stay in front of the moving parallax layer.
  for (let i=0;i<8;i++) {
    c.save()
    c.translate(i*256,1024)
    c.beginPath()
    c.rect(0,0,256,512)
    c.clip()
    const warm = i===6 || i===7
    wash(0,0,256,512,warm?'#3a2b26':'#1b2127',warm?'#e0a466':'#43545f')
    if (i===1 || i===4) {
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
      rect(24,106,121,146,warm?'#a48154':'#516474')
      rect(27,110,115,138,warm?'#5c4236':'#2b353e')
      rect(87,392,164,117,'#221712a8')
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
    } else if (i===0 || i===3) {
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
  // The moulding tile runs along the long axis of each board. Darker edge
  // channels and a highlighted bead make the narrowest trim read from a car.
  wash(1536,1910,512,138,'#fcfaf3','#e1dcca')
  for(let i=0;i<165;i++) {
    const y=1910+rand()*136
    rect(1536+rand()*512,y,rand()*182,rand()*2,rand()<.5?'#ffffff5b':'#6345382d')
  }
  for(const y of [1921,1935,2028]) {
    wash(1536,y,512,7,'#49332984','#503d2e00')
    rect(1536,y+7,512,3,'#fffff8')
  }
  for(let i=0;i<142;i++) {
    const y=(rand()<.5?1922:2036)+rand()*6
    oval(1536+rand()*512,y,rand()*12,rand()*2,'#62483160')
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
  const material=new T.MeshLambertMaterial({map,vertexColors:true})

  if(streetEnv) material.onBeforeCompile = shader => {
    shader.uniforms.streetReflection={value:streetEnv}
    shader.uniforms.streetFaces=elevations
    shader.vertexShader='varying vec4 vHouse;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 lot = instanceMatrix[3].xyz;
        vHouse = vec4((instanceMatrix * vec4(position,1.)).xyz,
                      fract(dot(lot.xz,vec2(.1527,.3281))));
      #else
        vHouse = vec4(position,0.);
      #endif`)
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
  varying vec4 vHouse;
  vec3 streetLightInGlass(vec3 ray) {
    vec3 sky = textureLod(streetReflection,equirectUv(ray),.75).rgb;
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
    return sky;
  }
`

// Shade the lap and bevel in the lighting pass. Fade subpixel relief before it
// can shimmer, retaining the coarse painted lines from the mipmapped atlas.
const paintRelief=`
  #include <normal_fragment_maps>
  float course = (1.-vMapUv.y)*(2048./25.);
  float resolved = 1.-smoothstep(.15,.62,fwidth(course));
  if(vMapUv.y>.75) {
    float lip = 1.-smoothstep(.04,.24,fract(course));
    vec3 up = mat3(viewMatrix)*vec3(0.,1.,0.);
    normal = normalize(normal+up*(.066-.63*lip)*resolved);
    diffuseColor.rgb *= mix(vec3(.89,.90,.92),vec3(1.13,1.04,.98),vHouse.w);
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
    vec2 behind = pane - sight * (room<2. ? vec2(.22,.135) : vec2(.072,.044));
    vec2 inside = min(behind,1.-behind);
    float reveal = smoothstep(-.07,.05,min(inside.x,inside.y));
    if(room<6.) room = mod(room+floor(vHouse.w*6.),6.);
    if(vHouse.w>.54) behind.x = 1.-behind.x;
    vec2 uvRoom = (vec2(room,1.)+clamp(behind,vec2(.025),vec2(.975))) * vec2(.125,.25);
    vec3 interior = textureGrad(map,uvRoom,texelDx,texelDy).rgb;
    interior *= mix(.22,1.,reveal) * (room>5. ? .51 : .36);
    // Each half of a double-hung sash sits at a subtly different angle.
    vec3 paneNormal = normalize(worldNormal+vec3(0.,pane.y>.55 ? .006 : -.005,0.));
    vec3 reflected = streetLightInGlass(reflect(-worldEye,paneNormal));
    float fresnel = pow(1.-facing,4.);
    vec2 edge = min(pane,1.-pane);
    float contact = (.45+.55*smoothstep(.02,.14,edge.x)) *
                    (.48+.52*smoothstep(.008,.126,edge.y));
    vec3 glazing = interior*(1.-.75*fresnel)+reflected*vec3(.115,.152,.18)* (1.+3.9*fresnel);
    float rail = 1.-smoothstep(.008,.019,abs(pane.y-.55));
    outgoingLight = mix(glazing*contact,vec3(.18,.155,.119),rail);
  }
  #include <opaque_fragment>
`
