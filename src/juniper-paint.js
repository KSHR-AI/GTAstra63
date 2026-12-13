import {treeMask} from './juniper-trees.js'
import {DataTexture,LinearFilter,LinearMipmapLinearFilter,SRGBColorSpace} from 'three'
import {terraceUV,terraceFinish,terraceTint} from './juniper-terraces.js'
import {night} from './daylight.js'

// One local atlas for all four sides of the ridge. Each 256px cell has
// an eight-unit margin. The mesh addresses the inside of that margin.
export const tile={door:8,garage:9,display:10,brick:13,sign:14}
// The last two atlas cells each hold two wide enamel signs.
export function tileOrigin(i){
  if(i<tile.sign)return [i%4*256,Math.floor(i/4)*256]
  const n=i-tile.sign
  return [512+Math.floor(n/2)*256,768+(n%2)*128]
}

function paint(){
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=512
  const ctx=canvas.getContext('2d')
  ctx.scale(1,.5)
  let seed=891
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function rect(x,y,w,h,color){
    ctx.fillStyle=color
    ctx.fillRect(x,y,w,h)
  }
  function fade(y,h,top,bottom){
    const g=ctx.createLinearGradient(0,y,0,y+h)
    g.addColorStop(0,top)
    g.addColorStop(1,bottom)
    return g
  }
  function text(value,y,size,color){
    ctx.fillStyle=color
    ctx.textAlign='center'
    ctx.font='bold '+size+'px Georgia, serif'
    ctx.fillText(value,120,y,222)
  }
  function sash(i){
    // Deep sky above a broken line of reflected roofs. The four brighter
    // interiors use the same joinery, so lighting never changes the frame.
    rect(-8,-8,256,256,fade(0,240,'#7892a2','#23313c'))
    for(let x=-2;x<240;x+=31){
      const y=91+random()*68
      rect(x,y,32,245-y,'#1b232c88')
      rect(x+5,y-13,6,14,'#26334077')
      for(let j=0;j<3;j++)rect(x+j*10+1,y+7,6,12,'#9bbac02e')
    }
    if(i%2){
      for(const side of [-1,1])for(let j=0;j<7;j++){
        const x=side===1?234-j*8:j*8
        rect(x,0,8,240,j%2?'#d2bba49a':'#93887995')
        rect(x,0,2,240,'#3929224d')
      }
    }
    const drop=[42,22,148,75,18,55,100,30][i]
    rect(0,0,240,drop,fade(0,drop,'#655949','#c2b296'))
    for(let y=0;y<drop;y+=6)rect(0,y,240,2,'#372e275c')
    rect(0,drop,240,5,'#271d1caa')
    rect(0,0,240,55,fade(0,55,'#100f17c9','#10101500'))
    for(const y of [68,135]){
      rect(0,y-3,240,10,'#141619')
      rect(0,y-1,240,3,'#776c57')
    }
    for(const x of [57,178])rect(x,0,5,69,'#302e2b')
    rect(0,0,240,6,'#262429')
    rect(0,235,240,5,'#968772')
  }
  function door(){
    rect(-8,-8,256,256,'#1f1c1a')
    for(const x of [7,125]){
      rect(x,6,108,232,'#70412c')
      for(let j=0;j<60;j++)rect(x+random()*105,5,1,230,'#30130923')
      rect(x+12,14,84,125,'#c1854c')
      rect(x+15,16,78,121,fade(14,121,'#1a242c','#57707a'))
      for(let i=1;i<4;i++)rect(x+14,15+i*30,81,3,'#4f3321')
      rect(x+51,15,5,122,'#412418')
      for(const y of [149,191]){
        rect(x+12,y,82,36,'#b58252')
        rect(x+12,y,82,33,'#341e18')
        rect(x+17,y+4,72,24,'#643723')
      }
      const latch=x===7?99:4
      rect(x+latch,113,7,39,'#351b0e')
      rect(x+latch,112,5,32,'#efb75e')
    }
  }
  function garage(){
    rect(-8,-8,256,256,'#4c4840')
    for(let i=0;i<5;i++)for(let j=0;j<4;j++){
      const x=60*j,y=i*48
      rect(x,y,59,46,'#c7b99d')
      rect(x+4,y+5,51,37,'#e4dabe')
      rect(x+4,y+4,51,35,'#655945')
      rect(x+7,y+9,45,29,i?'#ad9c84':'#28333a')
      if(!i)rect(x+28,y+8,3,32,'#ccc4ae')
    }
  }
  function oval(x,y,w,h,color,angle=0){
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.ellipse(x,y,w,h,angle,0,Math.PI*2)
    ctx.fill()
  }
  function display(variant){
    rect(-8,-8,256,256,fade(0,240,'#16171b','#644632'))
    rect(0,40,240,111,fade(40,111,'#151218','#45362b'))
    // Pendant pools behind the display glazing.
    for(const x of variant===1?[120]:[50,190]){
      const y=58+variant*6
      const glow=ctx.createRadialGradient(x,y,2,x,y,66)
      glow.addColorStop(0,'#ffca68c9')
      glow.addColorStop(1,'#e0863f00')
      rect(x-66,y-30,132,100,glow)
      rect(x-1,0,2,y,'#141215')
      oval(x,y,17,11,'#44372c')
      oval(x,y+5,16,6,'#ffe9bc')
    }
    if(variant===1){
      rect(56,92,128,79,'#af8351')
      rect(59,95,122,73,'#1e2824')
      text('DAILY',126,26,'#ffe8aa')
      for(const y of [138,148])rect(79,y,82,2,'#caaa84')
    }
    for(let i=0;i<3;i++){
      if(variant===1&&i<2)continue
      const y=128+i*48
      for(let x=6;x<231;x+=19){
        const h=9+random()*23
        const color=['#b78052','#753b35','#cfb78e','#4c6457'][Math.floor(random()*4)]
        if(variant===0){
          rect(x,y-h,15,h,fade(y-h,h,color,'#452f20'))
          rect(x+1,y-h+3,12,3,'#dfcca9')
          rect(x+2,y-7,10,2,'#f2d290')
        }else{
          oval(x,y-9,9,h*.42,fade(y-20,22,color,'#4d2b13'),-.5)
          oval(x-2,y-13,2,5,'#eac182',-.6)
        }
      }
      rect(0,y,240,14,fade(y,14,'#a07146','#211919'))
      rect(0,y+1,240,1,'#ddb784')
    }
    rect(0,0,240,35,fade(0,35,'#19232b','#526774'))
    for(let i=0;i<6;i++)rect(i*40,0,4,35,'#211d1e')
    rect(0,35,240,7,'#141d1f')
    for(const x of [19,143,211])rect(x,0,19,240,'#b1d9e317')
    for(const x of [39,197])rect(x,0,5,240,'#241b17')
  }
  const signs=[
    ['JUNIPER','BAKERY','#153f3b'],['SADDLE','GROCERY','#69372d'],
    ['HILLTOP','PANTRY','#213141'],['CYPRESS','PROVISIONS','#403329']
  ]
  for(let i=0;i<tile.sign+signs.length;i++){
    ctx.save()
    const [u,v]=tileOrigin(i)
    ctx.translate(u+8,v+8)
    ctx.beginPath()
    ctx.rect(-8,-8,256,i<tile.sign?256:128)
    ctx.clip()
    if(i<8)sash(i)
    else if(i===tile.door)door()
    else if(i===tile.garage)garage()
    else if(i<tile.brick)display(i-tile.display)
    else if(i===tile.brick){
      rect(-8,-8,256,256,'#aca49c')
      for(let y=-10;y<250;y+=6)for(let x=(y+10)%12?-8:-16;x<248;x+=16){
        const c=188+Math.floor(random()*67)
        rect(x,y,15,5,'rgb('+c+','+c+','+c+')')
        rect(x,y,15,1,'#2415044a')
      }
    }else{
      const [name,trade,base]=signs[i-tile.sign]
      rect(-8,-8,256,256,base)
      for(const y of [4,104])rect(0,y,240,3,'#cba86d')
      ctx.scale(1,3)
      text(name+'   /   '+trade,26,24,'#ffdfa1')
    }
    ctx.restore()
  }
  // Reuse the scratch canvas and the unused alpha channel for tree detail.
  const pixels=ctx.getImageData(0,0,1024,512).data,mask=treeMask(ctx)
  for(let i=0;i<pixels.length;i+=4)pixels[i+3]=mask[i]
  const map=new DataTexture(new Uint8Array(pixels.buffer),1024,512)
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=map.needsUpdate=true
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return map
}

// The shared mesh still uses its original material and a single draw.
// UV (0,0) is reserved for untextured scenery.
export function frontagePaint(material){
  const original=material.onBeforeCompile
  // Generate only when WebGL first binds the sampler. Shadow passes and
  // material inspection do not need a canvas or a separate atlas.
  let atlas
  const sampler={get value(){return atlas??=paint()}}
  material.onBeforeCompile=(shader,renderer)=>{
    original.call(material,shader,renderer)
    shader.uniforms.juniperAtlas=sampler
    shader.uniforms.juniperNight=night
    shader.vertexShader='varying vec3 frontage;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 cell=floor(uv*4.);
      frontage=vec3(uv,uv.x>0.?cell.x+4.*cell.y:-1.);
      // In the uint16 gutter, even rows encode tree masks and odd rows
      // encode terrace bays. Decode before interpolation across each face.
      if(uv.x>0. && uv.x<1./128.){
        vec2 code=round(uv*65535.);
        if(mod(code.x,2.)==0.)frontage=vec3(uv.y,uv.x*128.,-34.);
        else frontage=${terraceUV};
      }
    `)
    shader.fragmentShader=`
      varying vec3 frontage;
      uniform sampler2D juniperAtlas;
      uniform float juniperNight;
    `+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float cellId=frontage.z;
      vec3 occupant=vec3(0.);
      // Terraces occupy -2 through -33, including the utility lights.
      bool isTree=cellId< -33.5;
      if(isTree){
        float value=texture2D(juniperAtlas,frontage.xy).a;
        if(frontage.x<.75){
          // Suppress bleed from the bark tile in distant mip levels.
          float edge=abs(fract(frontage.x/.375)-.5);
          if(value<.15+.36*smoothstep(.41,.48,edge))discard;
          diffuseColor.rgb=vColor.rgb*(.135+value*value*2.2);
          diffuseColor.rb*=vec2(.72+.55*value,1.32-.55*value);
          roughnessFactor=.69;
        }else diffuseColor.rgb=vColor.rgb*value*1.92;
      }else{
        ${terraceFinish}
      }
      if(cellId>=0.){
        vec3 finish=texture2D(juniperAtlas,frontage.xy).rgb;
        if(abs(cellId-${tile.brick}.)<.5)diffuseColor.rgb*=finish;
        else{
          bool room=cellId<7.5,shop=cellId>9.5&&cellId<12.5;
          bool glass=room||shop;
          float edge=1.-abs(dot(normalize(vViewPosition),normalize(vNormal)));
          diffuseColor.rgb=finish;
          if(glass){
            roughnessFactor=.29;
            diffuseColor.rgb+=vec3(.11,.15,.2)*edge*edge*(1.-juniperNight);
          }
          if((room&&cellId>3.5)||shop){
            float value=dot(finish,vec3(.35,.5,.15));
            occupant=vec3(1.,.55,.24)*smoothstep(.015,.28,value)*(shop?.56:1.03);
          }else if(cellId>13.5)occupant=finish*.53;
        }
      }
    `).replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        if(isTree && frontage.x<.75){
          float back=saturate(.1-dot(geometryNormal,directLight.direction));
          float forward=saturate(dot(-geometryViewDir,directLight.direction));
          vec3 transmission=diffuseColor.ggb*vec3(.78,.97,.66);
          reflectedLight.directDiffuse+=directLight.color*RECIPROCAL_PI*transmission*(.12+back*(.36+.68*forward));
          reflectedLight.indirectDiffuse+=transmission*.068;
        }
      #endif
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=occupant*juniperNight;
    `).replace('#include <dithering_fragment>',`
      ${terraceTint}
      #include <dithering_fragment>
    `)
  }
}
