import * as T from 'three'
import {paintMarket,glass,menu,cloth,wharfDetails} from './wharf-detail.js'
import {night} from './daylight.js'

// These low buildings have gable ends on the bay and street. The corner
// addresses also carry the shop name on the long wall facing the pier road.
const stalls = [
  ['TIDEFIN FISH CO.', 'LOCAL CATCH   •   CUT TO ORDER', '#26535b','#f1e3be','#af4434',5.22,1.92],
  ['COVE & CRATE', 'FARM PRODUCE   •   FLOWERS', '#485638','#c4cead','#d98839',5.6,2.42],
  ['GULLHOOK', 'OYSTERS   •   CRAB   •   CLAMS', '#932f29','#ead2af','#485766',5.06,2.32],
  ['FOG BELL FRUIT', 'ORCHARD FRUIT   •   FRESH PRESS', '#834637','#eac380','#344f49',5.36,1.48],
  ['KEEL & KELP', 'SMOKED FISH   •   CHOWDER', '#344559','#a0b5bc','#b85239',5.85,2.36],
  ['MARIGOLD ROW', 'VEGETABLES   •   HERBS   •   CITRUS', '#315446','#e4c6ab','#8b423f',5.18,1.82]
]

// Only the two rows of existing plots in the waterfront block are eligible.
// Return undefined for every non-wharf plot, including the open promenade.
export function wharfShop(x,z) {
  const column=Math.round((Math.abs(x)-30)/60)
  const offset=Math.abs(x)-(30+column*60)
  const inland=Math.abs(z+259.6)<.01
  if(Math.abs(z+270)>.01 && !inland) return
  if(Math.abs(Math.abs(offset)-10.4)>.01 && !(inland && Math.abs(offset)<.01)) return
  const parity=x<0?1:0
  const pair=inland?(offset<-5?2:offset<5?1:0):(offset<0?0:1)
  return (pair*2+parity+2*column+(inland && offset>=-5?1:0))%stalls.length
}

const white='#ffffff',cream='#fff2d2',iron='#3a4341',timber='#af8258',shadow='#323132'
const cladding=[6,1030,499,499],steel=[519,1030,499,499]
const plain=[48,996,928,15]
const sign=i=>[8,i*164+6,1008,152]

// Signboards, weatherboarding, standing seam steel, shop interior and
// awning cloth share one atlas. No image downloads or per-stall materials.
export function wharfMaterial() {
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=2048
  const c=canvas.getContext('2d',{willReadFrequently:true})
  let seed=420
  const rand=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  function fill(x,y,w,h,col) {
    c.fillStyle=col
    c.fillRect(x,y,w,h)
  }
  function line(x1,y1,x2,y2,col,width) {
    c.strokeStyle=col
    c.lineWidth=width
    c.beginPath()
    c.moveTo(x1,y1)
    c.lineTo(x2,y2)
    c.stroke()
  }
  function ellipse(x,y,w,h,col,angle=0) {
    c.fillStyle=col
    c.beginPath()
    c.ellipse(x,y,w,h,angle,0,Math.PI*2)
    c.fill()
  }
  function wash(x,y,w,h,a,b) {
    const g=c.createLinearGradient(0,y,0,y+h)
    g.addColorStop(0,a)
    g.addColorStop(1,b)
    fill(x,y,w,h,g)
  }
  fill(0,0,1024,2048,'#c4b9a9')
  stalls.forEach(([name,description,paint],i)=>{
    const top=i*164
    c.save()
    c.translate(0,top)
    fill(0,0,1024,164,paint)
    c.strokeStyle='#f5d290'
    c.lineWidth=3
    c.strokeRect(20,16,984,133)
    c.textAlign='center'
    c.font='bold 82px Georgia, serif'
    c.fillStyle='#231e2099'
    c.fillText(name,515,99,742)
    c.fillStyle=cream
    c.fillText(name,512,96,742)
    c.font='bold 28px sans-serif'
    c.fillStyle='#f7d186'
    c.fillText(description,512,132)
    for(const x of [87,937]) {
      if(i%2===0) {
        ellipse(x+5,82,33,14,cream)
        for(let k=-16;k<=16;k++)line(x-36,82+k,x-19,82,cream,2)
        ellipse(x+23,79,3,3,paint)
      } else {
        ellipse(x,91,23,25,cream)
        ellipse(x+10,61,14,6,cream,-.54)
      }
    }
    for(let y=0;y<164;y+=33) {
      fill(0,y,1024,1.7,'#100f136b')
      fill(0,y+2,1024,1,'#fffbca55')
      for(const x of [31,992]) ellipse(x,y+14,2,2,shadow)
      for(let k=0;k<137;k++) {
        fill(rand()*1024,y+rand()*32,rand()*88,rand()*1.7,rand()<.5?'#37201a33':'#ffffe227')
      }
    }
    for(let k=0;k<120;k++) {
      const x=rand()*1024,y=rand()*164
      fill(x,y,rand()*8,rand()*3,'#b499798a')
      wash(x,y,rand()*3,rand()*16,'#3416104c','#34161000')
    }
    c.restore()
  })
  for(let x=0;x<512;x+=17) {
    fill(x,1024,17,512,rand()<.52?'#ebebe5':'#d9d4c8')
    fill(x,1024,1.8,512,'#46342c')
    fill(x+2,1024,1.3,512,'#fefff1')
    for(let j=0;j<40;j++) fill(x+rand()*16,1024+rand()*512,rand()*2,rand()*127,'#60514822')
    for(const y of [1044,1200,1378,1508]) ellipse(x+8,y,1.4,1.6,'#473c33ab')
  }
  wash(0,1024,512,83,'#20191b9b','#37262700')
  wash(0,1364,512,172,'#60473400','#322414aa')
  for(let x=512;x<1024;x+=25) {
    fill(x,1024,25,512,'#dfded6')
    fill(x,1024,2,512,'#747470')
    fill(x+2,1024,3,512,'#fffdf5')
    if(rand()<.57) wash(x+3,1024,rand()*12,rand()*265,'#9d4d30bb','#a4573000')
    wash(x+5,1380,rand()*20,151,'#7c2d1500','#91381d52')
  }
  // A single tiny neutral patch for edges and hardware.
  fill(0,984,1024,40,'#ffffff')
  // Layered salt deposits and timber splits. Keep the baked runoff near
  // the bottom of each board and the exposed nails under the roof line.
  for(let j=0;j<360;j++){
    const x=17*Math.floor(rand()*29)+rand()*9,y=1029+rand()*492
    fill(x,y,rand()*6,rand()*42,'#59422a26')
    fill(x+3,y,rand()*2,rand()*53,'#fff8d441')
  }
  for(let x=7;x<512;x+=17){
    wash(x,1044,2+rand()*4,rand()*103,'#793a1e7a','#85402200')
    wash(x-5,1350+rand()*74,11,136,'#efd79000','#e9dfb878')
    ellipse(x,1043,1.7,1.5,'#523628')
  }
  for(let x=512;x<1024;x+=25){
    for(const y of [1042,1286,1509]){
      ellipse(x+6,y+1,1.8,1.7,'#77412c')
      wash(x+4,y+2,3,rand()*33,'#95381079','#92330f00')
    }
  }
  paintMarket({c,rand,fill,line,ellipse,wash})
  const pixels=c.getImageData(0,0,1024,2048)
  for(let k=0;k<pixels.data.length;k+=4) {
    const n=(rand()-.5)*25
    for(let j=k;j<k+3;j++) pixels.data[j]+=n
  }
  c.putImageData(pixels,0,0)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const material=new T.MeshLambertMaterial({map,vertexColors:true})
  // The market is open even in the shade. Windows use the existing Three
  // lighting environment, with one radiance lookup only on the glass.
  material.onBeforeCompile=shader=>{
    const stall='varying vec4 marketPoint;\n'
    if(shader.vertexShader){
      shader.uniforms.wharfNight=night
      shader.vertexShader=stall+'uniform float wharfNight;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float service=1.;
        #ifdef USE_INSTANCING
          service=.68+.32*fract(dot(instanceMatrix[3].xz,vec2(.153,.379)));
        #endif
        marketPoint=vec4(position,service*wharfNight);
      `)
    }
    shader.fragmentShader=stall+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 stall=marketPoint.xyz;
      float evening=marketPoint.w;
      // Warm shafts from the three pendants carry across the worktop,
      // preserves and stacked crates. The edge of the canopy cuts them off.
      vec3 pendant=stall-vec3(clamp(floor(stall.x/2.643+.5),-1.,1.)*2.643,2.69,4.094);
      float diffusePool=1.68/(.94+dot(pendant,pendant));
      diffusePool*=1.-smoothstep(-.17,.49,pendant.y);
      float returnLight=smoothstep(4.3,4.78,abs(stall.x))*(1.-smoothstep(2.83,3.44,stall.y));
      vec3 warmth=vec3(1.,.535,.207);
      if(vMapUv.y>.087 && vMapUv.y<.25){
        vec3 eye=normalize(vViewPosition);
        float grazing=pow4(1.-saturate(dot(eye,normal)));
        outgoingLight=mix(outgoingLight,diffuseColor.rgb,.57)*(1.-.71*grazing);
        float high=smoothstep(.74,2.83,stall.y);
        vec3 interior=mix(vec3(1.24,.77,.46),vec3(2.67,1.45,.58),high);
        if(vMapUv.x<.336)interior*=vec3(.79,.94,1.43);
        outgoingLight+=evening*(diffuseColor.rgb*interior+vec3(.034,.011,.002))*(1.-.68*grazing);
        #ifdef USE_ENVMAP
          outgoingLight+=getIBLRadiance(eye,normal,.15)*(.23+1.27*grazing);
        #endif
      }else if(vMapUv.y>.503 && vMapUv.y<.518 && vMapUv.x<.033){
        outgoingLight+=diffuseColor.rgb*(1.56+evening*warmth*4.);
      }else if(vMapUv.y>.519 || (vMapUv.y<.087 && vMapUv.x>.51 && vMapUv.x<.81)){
        // The fascia sits above the awning in a separate trough of light.
        float sweep=abs(fract(vMapUv.x*3.)-.5);
        float pool=1.-smoothstep(.08,.58,sweep);
        outgoingLight+=evening*diffuseColor.rgb*vec3(1.,.72,.41)*(.58+.67*pool);
      }else{
        outgoingLight+=evening*warmth*diffuseColor.rgb*(diffusePool+.18*returnLight);
      }
      #include <opaque_fragment>`)
  }
  return material
}

function batch() {
  const positions=[],colors=[],uv=[],indices=[],color=new T.Color()
  function face(a,b,c,d,paint,rect=plain,shade=1) {
    const start=positions.length/3
    positions.push(...a,...b,...c)
    if(d) positions.push(...d)
    color.set(paint)
    for(let i=0;i<(d?4:3);i++){
      const ao=Array.isArray(shade)?shade[i]:shade
      colors.push(color.r*ao,color.g*ao,color.b*ao)
    }
    const [x,y,w,h]=rect,l=x/1024,r=(x+w)/1024,t=1-y/2048,bot=1-(y+h)/2048
    uv.push(l,bot,r,bot,d?r:(r+l)/2,t)
    indices.push(start,start+1,start+2)
    if(d) {
      uv.push(l,t)
      indices.push(start,start+2,start+3)
    }
  }
  function panel(l,b,r,t,z,paint,tile,shade) {
    face([l,b,z],[r,b,z],[r,t,z],[l,t,z],paint,tile,shade)
  }
  function side(x,z,Z,b,t,paint,tile,shade) {
    face([x,b,z],[x,b,Z],[x,t,Z],[x,t,z],paint,tile,shade)
  }
  function box(x,y,z,w,h,d,paint,tile) {
    const l=x-w/2,r=x+w/2,f=z+d/2,b=z-d/2,t=y+h
    panel(l,y,r,t,f,paint,tile)
    panel(r,y,l,t,b,paint,tile)
    side(l,b,f,y,t,paint,tile,.82)
    side(r,f,b,y,t,paint,tile,.82)
    face([l,t,f],[r,t,f],[r,t,b],[l,t,b],paint)
    face([l,y,b],[r,y,b],[r,y,f],[l,y,f],paint,plain,.54)
  }
  function finish() {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(indices)
    g.computeVertexNormals()
    return g
  }
  return {face,panel,side,box,finish}
}

// Both levels fit inside one 10.4 metre lot. Merchandise, hardware and
// roof ribs use the existing camera detail pass and Max-only trim shadows.
export function marketShed(index,material) {
  const [, ,paint,siding,roof,eave,pitch]=stalls[index]
  const fish=index%2===0, ridge=eave+pitch,metal=index===0 || index===4
  const bulk=batch(),fine=batch()
  const w=4.69,f=3.15,b=-4.74
  bulk.panel(-w,-1,w,eave,f,siding,cladding,[.6,.6,.94,.94])
  bulk.panel(w,-1,-w,eave,b,siding,cladding)
  bulk.box(0,-.93,(f+b)/2,2*w+.09,1.28,f-b+.08,iron)
  bulk.face([-w,eave,f],[w,eave,f],[0,ridge,f],null,siding,cladding)
  bulk.face([w,eave,b],[-w,eave,b],[0,ridge,b],null,siding,cladding)

  for(const s of [-1,1]) {
    const positive=s>0
    const from=positive?f:b,to=positive?b:f
    bulk.side(s*w,from,to,-1,eave,siding,cladding,[.66,.66,.89,.89])
    // Upper painted board and glazed shop windows, repeated
    // on both returns. Signage reads left to right even on the opposite wall.
    bulk.box(s*4.748,3.489,-.795,.144,1.305,7.645,timber)
    bulk.side(s*4.841,from-s*.19,to+s*.19,3.57,4.77,white,sign(index),[1,1,.8,.8])
    for(const z of [-3.31,-.82,1.67]) {
      bulk.side(s*4.719,z+s*1.065,z-s*1.065,.812,3.09,paint)
      // Centre the full display on one bay. Crop to the shelving behind
      // the service hatch so two identical chalkboards never appear together.
      const display=z< -2 ? glass(2) : z>0 ? (fish?[148,1544,173,210]:[386,1575,229,237]) : glass(fish?0:1)
      bulk.side(s*4.74,z+s*.949,z-s*.949,.941,2.951,white,display,[.66,.66,.93,.93])
      fine.box(s*4.79,.81,z,.189,.128,2.268,cream)
      fine.box(s*4.79,2.955,z,.196,.127,2.268,cream)
      fine.box(s*4.783,.93,z,.135,2.04,.063,paint)
      fine.box(s*4.791,2.389,z,.112,.068,2.051,paint)
      // Short sloping side awnings, deep enough to edge the glass in
      // shadow while the lip and fascia stay under the eaves.
      const l=z+s*1.142,r=z-s*1.142,edge=s*5.155
      const a=[edge,3.119,l],k=[edge,3.119,r],c=[s*4.72,3.391,r],d=[s*4.72,3.391,l]
      bulk.face(a,k,c,d,metal?roof:paint,cloth)
      bulk.face(d,c,k,a,iron,cloth,.54)
      bulk.side(edge,l,r,2.99,3.119,metal?paint:roof,cloth)
      fine.box(edge,2.98,z,.056,.038,2.299,cream)
    }
    for(const z of [b+.09,f-.09,-2.059,.425]) {
      bulk.box(s*4.732,.315,z,.136,eave-.308,.165,paint)
    }
    for(const y of [3.45,4.77]) fine.box(s*4.826,y,-.795,.203,.118,7.811,timber)
    // The texture's U coordinate runs across the metal ribs. Wind each
    // slope from eaves to ridge, with the downturned fascia under it.
    const edge=s*5.052,low=eave-.123
    const leftZ=positive?3.638:-5.041,rightZ=positive?-5.041:3.638
    bulk.face([edge,low,leftZ],[edge,low,rightZ],[0,ridge,rightZ],[0,ridge,leftZ],roof,steel)
    bulk.face([edge,low-.097,leftZ],[0,ridge-.097,leftZ],[0,ridge-.097,rightZ],[edge,low-.097,rightZ],iron,plain,.5)
    bulk.box(edge,low-.17,-.7,.104,.188,8.686,paint)
    const rake=(z,sign)=>{
      const near=sign*s>0?0:edge,far=near===0?edge:0
      const y=near===0?ridge:low,Y=far===0?ridge:low
      bulk.face([near,y-.225,z],[far,Y-.225,z],[far,Y,z],[near,y,z],cream)
    }
    rake(3.642,1)
    rake(-5.045,-1)
    // Alternating raised seams catch the grazing sun on the roof.
    for(let k=1;k<14;k++) {
      const z=3.64-.625*k
      fine.face([edge,low+.02,z+s*.03],[edge,low+.02,z-s*.03],
        [0,ridge+.02,z-s*.03],[0,ridge+.02,z+s*.03],roof,plain,1.21)
    }
  }
  bulk.box(0,ridge-.02,-.708,.219,.123,8.748,iron)
  // Galvanised roof monitor and ventilator caps break up the silhouette.
  const monitor=index%3===0?3.17:1.23
  bulk.box(0,ridge-.47,-1.48,1.664,1.071,monitor,iron)
  bulk.box(0,ridge+.58,-1.48,1.921,.133,monitor+.32,roof)
  for(let k=0;k<4;k++) {
    fine.box(0,ridge+.03+k*.127,-1.48,1.736,.044,monitor+.097,siding)
  }
  // Small gable window with dark slatted louvers.
  const vent=eave+pitch*.355
  if(index!==1) {
    bulk.panel(-.777,vent-.343,.777,vent+.326,f+.032,paint)
    for(let i=-2;i<=2;i++) fine.box(0,vent+i*.116,3.234,1.42,.052,.14,cream)
  }
  bulk.box(0,eave-.13,3.274,9.426,.159,.482,paint)
  bulk.panel(3.958,3.355,-3.958,4.667,b-.018,white,sign(index))
  for(const x of [-3.34,0,3.34]) {
    bulk.panel(x+1.273,.4,x-1.273,3.03,b-.02,iron)
    bulk.panel(x+1.174,.492,x-1.174,2.942,b-.047,white,glass(x===0?2:fish?0:1))
    fine.box(x,.459,b-.106,.106,2.518,.13,paint)
    fine.box(x,2.29,b-.09,2.416,.103,.143,paint)
  }

  // Two serving windows, paired doors and the painted timber signboard.
  bulk.box(0,3.552,3.251,9.047,1.338,.263,timber)
  bulk.panel(-4.428,3.617,4.428,4.829,3.393,white,sign(index))
  for(const y of [3.521,4.868]) fine.box(0,y,3.331,9.193,.093,.27,paint)
  for(const x of [-4.369,-1.219,1.219,4.369]) {
    bulk.box(x,.11,3.277,.179,3.43,.366,paint)
    fine.box(x,.18,3.356,.327,.495,.371,iron)
    fine.box(x,3.211,3.365,.344,.255,.443,cream)
  }
  bulk.box(0,-.51,3.478,2.328,.673,.781,'#958b7c')
  bulk.panel(-1.104,.162,1.104,3.267,3.18,paint)
  for(const s of [-1,1]) {
    const l=s*2.789-1.489,r=l+2.978
    bulk.panel(l,.739,r,3.171,3.183,white,glass(s<0?2:fish?0:1),[.83,.83,.65,.65])
    bulk.box(s*2.789,.763,3.523,2.954,.155,.782,timber)
    fine.box(s*2.789,2.557,3.289,2.961,.084,.194,paint)
    fine.box(s*2.789,.925,3.227,.064,2.27,.137,paint)
    const mid=s*.514
    bulk.panel(mid-.394,.941,mid+.394,2.658,3.211,white,[s<0?688:855,1541,159,323])
    fine.box(mid,.325,3.227,.814,.486,.065,siding)
    fine.box(mid,2.696,3.254,.945,.066,.072,cream)
    fine.box(s*.136,1.043,3.309,.047,.363,.126,'#d1a269')
    if(s<0) {
      bulk.box(s*3.59,1.537,3.333,.873,.863,.112,timber)
      bulk.panel(-4.015,1.557,-3.165,2.386,3.4,white,menu(fish))
      fine.box(s*3.59,2.426,3.316,.036,.316,.044,iron)
    }
    for(const x of [l+.136,r-.136]) fine.box(x,.187,3.718,.097,.611,.19,iron)
  }

  // A striped canvas shade follows a curved roller. Its reverse surface
  // remains visible from the pedestrian's eye height at the counter.
  if(!metal)for(let i=0;i<18;i++) {
    const l=-4.635+.515*i,r=l+.515
    const tint=i%2===0?cream:roof
    const edge=[[3.247,3.505],[4.693,2.986],[4.864,2.872],[4.937,2.704],[4.94,2.513]]
    for(let k=1;k<edge.length;k++) {
      const [z,y]=edge[k-1],[Z,Y]=edge[k]
      bulk.face([l,Y,Z],[r,Y,Z],[r,y,z],[l,y,z],tint,cloth)
      bulk.face([r,Y,Z],[l,Y,Z],[l,y,z],[r,y,z],tint,cloth,.68)
    }
    fine.face([l+.257,2.416,4.94],[r,2.513,4.94],[l,2.513,4.94],null,tint)
  }
  fine.box(0,2.627,4.859,9.382,.11,.118,iron)
  for(const x of [-4.511,-1.177,1.177,4.511]) {
    fine.box(x,2.611,4.082,.059,.083,1.591,iron)
    fine.box(x,2.693,3.472,.087,.684,.074,iron)
  }
  // Stacked, slatted crates. The upper tray holds ice and silver fish or
  // heaps of citrus, apples and pears beneath the awning.
  for(const s of [-1,1]) {
    const mid=s*2.766
    bulk.box(mid,-.422,4.282,2.47,1.348,1.094,'#926b49')
    for(let n=0;n<9;n++) fine.box(mid,-.049+n*.112,4.862,2.471,.086,.078,timber)
    for(let i=-1;i<=1;i++) {
      const cx=mid+i*.798
      fine.box(cx,.815,4.307,.783,.224,1.188,timber)
      fine.box(cx,1.017,4.309,.71,.067,1.071,fish?'#c1d5d4':'#4f643e')
      fine.box(cx,.896,4.932,.36,.116,.029,cream)
      for(const side of [-1,1]) fine.box(cx+side*.366,-.199,4.923,.053,1.232,.051,'#7d5236')
      if(fish) {
        for(let k=0;k<4;k++) {
          const z=3.992+k*.222
          fine.face([cx-.212,1.1,z],[cx+.017,1.15,z+.103],[cx+.318,1.112,z],[cx+.032,1.162,z-.098],'#b3c6c8')
          fine.face([cx-.212,1.1,z],[cx-.321,1.159,z-.084],[cx-.321,1.177,z+.084],null,'#6d8287')
          fine.face([cx-.211,1.092,z],[cx+.017,1.073,z+.103],[cx+.318,1.098,z],[cx+.017,1.15,z+.103],'#799ba4')
        }
      } else {
        const tint=['#d74e32','#f2a328','#91aa43'][i+1]
        for(let k=0;k<12;k++) {
          const x=cx+(k%3-1)*.213+.021*Math.cos(k*5+i),z=4.312+(Math.floor(k/3)-1.5)*.23
          const y=1.158+.042*Math.sin(k*17+i),top=[x,y+.095,z],foot=[x,1.062,z]
          const rim=[[x-.096,y,z],[x,y,z+.102],[x+.096,y,z],[x,y,z-.102]]
          for(let n=0;n<4;n++) fine.face(rim[n],rim[(n+1)%4],top,null,tint)
          for(let n=0;n<2;n++)fine.face(rim[n+1],rim[n],foot,null,tint,plain,[.89,.83,.33])
          if((k+i)%3===0)fine.face(top,[x+.105,y+.113,z+.034],[x+.086,y+.164,z-.025],null,'#5c7132')
        }
      }
    }
  }
  wharfDetails(index,bulk,fine,{paint,siding,roof,eave,ridge,fish,metal})
  return {mesh:bulk.finish(),detail:fine.finish(),material}
}
