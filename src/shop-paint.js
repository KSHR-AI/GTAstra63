import * as T from 'three'
import {night} from './daylight.js'

// Layout in pixels. The lower half holds four recessed display interiors.
// All lettering and poster art is drawn once, including the little spine labels.
export const tiles={
  fascia:i=>[4,128*i+4,760,120],
  blade:i=>[771+85*i,3,79,378],
  poster:i=>[3+128*i,387,122,250],
  door:[259,387,250,250],
  subtitle:i=>[515,387+i*85,506,79],
  stucco:[3,643,506,250],brick:[515,643,506,250],
  marquee:[4,900,504,120],awning:[516,900,248,120],
  mosaic:[772,900,120,120],plain:[909,909,100,100],
  pane:i=>[5+512*(i%2),1029+512*Math.floor(i/2),502,502]
}

export const shops=[
  {name:'PALOMA',blade:'CINEMA',goods:'TICKETS    •    LOMBARD ST',paint:0x156467,trim:0xffdda4,accent:0xb53929},
  {name:'Rye & Laurel',blade:'BAKERY',goods:'SOURDOUGH   •   PASTRIES',paint:0x94322a,trim:0xffe7bb,accent:0xd5944f},
  {name:'Tern Books',blade:'BOOKS',goods:'BOOKS    •    MAPS    •    PRINTS',paint:0x194b44,trim:0xe7cc93,accent:0x902e26}
]
const css=n=>'#'+n.toString(16).padStart(6,'0')

function shopMap(){
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=2048
  const c=canvas.getContext('2d',{willReadFrequently:true})
  let seed=894
  const rnd=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296
  function rect(x,y,w,h,ink){c.fillStyle=ink;c.fillRect(x,y,w,h)}
  function fade(x,y,w,h,top,base){
    const gradient=c.createLinearGradient(0,y,0,y+h)
    gradient.addColorStop(0,top)
    gradient.addColorStop(1,base)
    rect(x,y,w,h,gradient)
  }
  function label(text,x,y,w,font,ink){
    c.textAlign='center'
    c.font=font
    c.fillStyle=ink
    c.fillText(text,x,y,w)
  }
  function oval(x,y,w,h,ink,angle=0){
    c.fillStyle=ink
    c.beginPath()
    c.ellipse(x,y,w,h,angle,0,Math.PI*2)
    c.fill()
  }
  function panel(x,y,w,h,edge,fill,border){
    rect(x,y,w,h,edge)
    rect(x+border,y+border,w-border*2,h-border*2,fill)
  }
  const cream='#ffe5ad',dark='#152026',copper='#c27f4b'
  rect(0,0,1024,2048,cream)
  shops.forEach(({name,blade,goods,paint,trim,accent},i)=>{
    const fill=css(paint),gold=css(trim),red=css(accent)
    const y=i*128
    rect(0,y,768,128,fill)
    panel(9,y+9,750,110,gold,fill,2)
    for(const side of [-1,1]){
      for(let j=-1;j<=1;j++)rect(384+side*257,y+60+j*11,side*(85-Math.abs(j)*21),5,gold)
      oval(384+side*236,y+64,7,7,gold)
    }
    const font=['bold 89px sans-serif','italic bold 94px Georgia,serif','bold 92px Georgia,serif'][i]
    label(name,386,y+98,427,font,dark)
    label(name,383,y+94,427,font,gold)
    const x=768+i*85
    rect(x,0,85,384,red)
    panel(x+7,9,71,366,gold,i?fill:'#982719',3)
    for(let j=0;j<blade.length;j++){
      const cy=30+(j+.5)*324/blade.length
      label(blade[j],x+43,cy+19,51,'bold 54px sans-serif',gold)
    }
    const top=384+85*i
    rect(512,top,512,85,fill)
    label(goods,768,top+55,473,'bold 38px serif',gold)
    fade(0,y,768,43,'#0d171b80','#101a2500')
    for(let j=0;j<1800;j++)rect(rnd()*768,y+rnd()*127,1+rnd()*4,1,rnd()>.5?'#f5d8a033':'#341d1950')
  })

  // Two original one-sheets framed on the theatre's side walls.
  for(let i=0;i<2;i++){
    const x=i*128
    const sky=i?'#85a6a7':'#ce5738',horizon=i?'#172936':'#243e42'
    panel(x,384,128,256,cream,sky,9)
    oval(x+64,480,40,40,i?'#ecad59':cream)
    for(let j=0;j<16;j++){
      const y=520-rnd()*40
      rect(x+9+j*7,y,7,629-y,horizon)
      for(let k=1;k<4;k++)rect(x+10+j*7,y+7*k,2,3,copper)
    }
    for(let j=0;j<10;j++)rect(x+18+40*rnd(),548+j*3,18+40*rnd(),1,sky)
    label(i?'BLUE':'LAST',x+64,426,92,'bold 36px serif',dark)
    label(i?'MERIDIAN':'FERRY',x+64,604,92,'bold 30px serif',cream)
    label('A  P A L O M A  F I L M',x+64,620,92,'bold 8px serif',cream)
  }
  rect(256,384,256,256,'#262e2d')
  for(const x of [264,388]){
    panel(x,391,116,187,copper,'#26363d',4)
    fade(x+4,395,108,178,'#506067','#141f26')
    for(let k=0;k<8;k++)rect(x+7,411+k*17,102,3,'#eace9818')
    panel(x+8,462,100,47,cream,'#442a22',2)
    label(x===264?'OPEN':'PUSH',x+57,495,79,'bold 27px serif',cream)
    panel(x,583,116,49,copper,dark,3)
  }
  rect(0,640,512,256,'#efe5cc')
  rect(512,640,512,256,'#c0a78d')
  for(let j=0;j<16;j++)for(let i=-1;i<8;i++){
    const x=Math.max(512,512+64*i+j%2*32),y=640+j*16
    const w=i===-1?j%2*32:64
    if(w===0)continue
    rect(x,y,w,15,'#794236')
    rect(x,y+2,w-1,13,['#ae6251','#a1563d','#ab614a','#924e3e','#bd7355'][Math.floor(rnd()*5)])
    rect(x,y+3,w-2,1,'#ffcf895c')
  }
  for(let k=0;k<3400;k++)rect(rnd()*1024,640+rnd()*233,rnd()*4,rnd()*23,'#2819040a')
  fade(0,640,1024,42,'#15172273','#15172200')
  rect(0,896,512,128,'#fff0d0')
  for(let i=0;i<9;i++)rect(0,896+i*16,512,1,'#7056414f')
  label('LAST FERRY   •   6:30',256,951,473,'bold 52px sans-serif',dark)
  label('BLUE MERIDIAN   9:00',256,1003,472,'bold 49px sans-serif','#962e25')
  rect(512,896,256,128,'#fff6dd')
  for(let x=512;x<768;x+=32){
    rect(x,896,18,128,'#ae4330')
    rect(x+20,896,2,128,'#ae4330')
  }
  fade(512,896,256,128,'#27182191','#fff5d91f')
  rect(768,896,128,128,'#756955')
  for(let j=0;j<8;j++)for(let i=0;i<8;i++){
    const x=768+i*16,y=896+j*16
    rect(x,y,15,15,(i+j)%2?'#f7eddf':'#cec9b6')
    rect(x,y,15,2,'#fffdf088')
  }
  rect(896,896,128,128,'#faf8f2')
  for(let j=0;j<90;j++)rect(898+rnd()*113,896+rnd()*124,rnd()*12,1,'#99744823')

  // Paint each room in local coordinates. Shelves and lamps sit behind
  // moving glass reflections while the outside trim stays fixed.
  for(let i=0;i<4;i++){
    const x=i%2*512,y=1024+Math.floor(i/2)*512
    c.setTransform(1,0,0,1,x,y)
    fade(0,0,512,512,'#13191b','#725042')
    if(i===0){
      for(const u of [0,380])for(let k=0;k<13;k++)fade(u,23+k*35,132,19,'#ae4632','#50171d')
      panel(127,120,258,290,copper,'#241f21',8)
      label('BOX OFFICE',256,194,234,'bold 42px serif',cream)
      for(let j=0;j<4;j++)label(['MATINEE    $6','ADULT  $10','STUDENT   $8','BALCONY  $12'][j],256,246+j*39,210,'bold 23px serif',cream)
      rect(0,437,512,75,'#57221d')
      rect(0,434,512,8,copper)
    }else if(i===1 || i===2){
      for(let j=0;j<4;j++){
        const shelf=191+j*101
        fade(0,shelf-96,512,94,'#261d1a','#73412d')
        if(i===2){
          for(let k=0;k<512;){
            const h=44+rnd()*48,w=7+rnd()*19
            rect(k,shelf-h,w,h,['#95352c','#446959','#798690','#cda34d','#4d3134','#e7bd90'][Math.floor(6*rnd())])
            rect(k+1,shelf-h,2,h,'#ffffff4a')
            for(let a=0;a<4;a++)rect(k+2,shelf-h+5+a*4,w-4,1,cream)
            rect(k+2,shelf-11,w-4,2,cream)
            k+=w+2
          }
        }else{
          for(let k=0;k<6;k++){
            if(rnd()<.17)continue
            const u=43+k*85+rnd()*9,v=shelf-21-rnd()*8
            if(j===1 || (j===3 && k>1)){
              for(let a=-1;a<=1;a++){
                const q=u+a*24
                oval(q,v-13,12,39,'#aa5927',.25)
                oval(q,v-15,9,35,'#d6914a',.25)
                for(let n=-1;n<=1;n++)oval(q+4*n,v-18-16*n,6,2,cream,.72)
              }
            }else{
              const w=29+12*rnd()
              oval(u,v,w,25,'#9f4413')
              oval(u,v-6,w-4,19,j===0?'#b4682b':'#d88632')
              for(let a=-1;a<=1;a++)oval(u+14*a,v-13,2,9,'#e9b97c',.51)
            }
          }
        }
        fade(0,shelf,512,11,'#dd9c54','#3b221c')
        for(const u of [36,214,345])rect(u,shelf,35,12,cream)
      }
    }else{
      for(let u=0;u<512;u+=23)fade(u,0,18,512,'#57463e','#352a26')
      for(let j=0;j<9;j++){
        rect(0,18+j*18,512,16,'#b3a589')
        rect(0,18+j*18,512,2,cream)
      }
      for(const u of [0,406])for(let k=0;k<5;k++){
        rect(u+k*21,0,20,512,'#918171')
        rect(u+k*21,0,10,512,'#bfaf95')
      }
    }
    for(const u of i===3?[287]:[84,428]){
      const v=i===3?310:96,w=i===3?84:38
      const glow=c.createRadialGradient(u,v,0,u,v,w*2.7)
      glow.addColorStop(0,'#f9b156ad')
      glow.addColorStop(1,'#f9b15600')
      rect(Math.max(0,u-3*w),0,Math.min(512-u+3*w,6*w),512,glow)
      rect(u-2,0,4,v,dark)
      oval(u,v,w,w*.34,'#cf8040')
      oval(u,v+7,w*.95,w*.27,'#fff9cf')
    }
    fade(0,0,512,35,'#151619bc','#15161900')
    fade(0,454,512,58,'#15161900','#151619bd')
  }
  c.setTransform(1,0,0,1,0,0)
  const pixels=c.getImageData(0,0,1024,2048)
  for(let k=0;k<pixels.data.length;k+=4){
    const n=(rnd()-.5)*23
    for(let j=k;j<k+3;j++)pixels.data[j]+=n
  }
  c.putImageData(pixels,0,0)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

export function shopMaterial(environment){
  const matte=new T.MeshLambertMaterial({map:shopMap(),vertexColors:true})
  matte.userData.nightReflection=true
  if(!environment)return matte
  matte.onBeforeCompile=shader=>{
    shader.uniforms.shopStreet={value:environment}
    shader.uniforms.windowNight=night
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nuniform sampler2D shopStreet;\nuniform float windowNight;')
      .replace('#include <opaque_fragment>',`
        vec2 dx=dFdx(vMapUv),dy=dFdy(vMapUv);
        if(vMapUv.y<.5) {
          vec3 eye=normalize(vViewPosition);
          vec3 n=transformNormalByInverseViewMatrix(normal,viewMatrix);
          vec3 gaze=transformDirectionByInverseViewMatrix(-eye,viewMatrix);
          float facing=saturate(dot(eye,normal));
          vec2 cell=vMapUv*vec2(2.,4.);
          vec2 pane=fract(cell);
          vec2 offset=vec2(dot(gaze,vec3(n.z,0.,-n.x)),gaze.y)*.134/max(.4,facing);
          vec2 behind=pane+offset;
          vec2 edge=min(behind,1.-behind);
          vec2 room=(floor(cell)+clamp(behind,.017,.983))*vec2(.5,.25);
          vec3 stock=textureGrad(map,room,dx,dy).rgb;
          vec3 display=stock*vColor.rgb;
          vec3 street=textureLod(shopStreet,equirectUv(reflect(gaze,n)),1.).rgb;
          float fresnel=pow(1.-facing,4.);
          float reveal=smoothstep(-.09,.015,min(edge.x,edge.y));
          display*=mix(.13,.72,reveal);
          if(windowNight>0.){
            bool upstairs=cell.x>1. && cell.y<1.;
            // The three shop windows share ceiling lamps at either end.
            // The more domestic room above has a single shaded pendant.
            vec2 source=upstairs ? vec2(.56,.38):vec2(behind.x<.5?.165:.836,.8);
            vec2 delta=(behind-source)*(upstairs?4.37:7.1);
            float glow=1./(1.+dot(delta,delta));
            float lit=upstairs?smoothstep(.04,.44,vColor.r):1.;
            vec3 lamp=upstairs?vec3(1.,.543,.267):vec3(1.,.731,.456);
            vec3 evening=stock*(.019+lit*lamp*(.97+1.2*glow));
            evening+=lit*lamp*(.045+glow*(.186+smoothstep(.42,.811,stock.g)*2.43));
            display=mix(display,evening*mix(.13,1.,reveal),windowNight);
            street*=mix(vec3(1.),vec3(.029,.063,.127),windowNight);
          }
          outgoingLight=display*(1.-.83*fresnel)+street*(.126+.52*fresnel);
        }else if(windowNight>0.){
          vec2 px=vec2(vMapUv.x,1.-vMapUv.y)*vec2(1024.,2048.);
          vec3 paint=diffuseColor.rgb;
          if(px.y<384. || (px.y<640. && px.x>512.)){
            bool blade=px.x>768. && px.y<384.;
            float shop=px.y>=384.?floor((px.y-384.)/85.):
                       blade?floor((px.x-768.)/85.):floor(px.y/128.);
            vec3 neon=shop<.5?(blade?vec3(1.,.085,.028):vec3(.056,.843,.987)):
                      shop<1.5?vec3(1.,.237,.048):vec3(.086,.81,.523);
            // A broad halo under an incandescent stroke. Read the soft
            // halo from the existing mip chain to keep the neon legible
            // at a distance without blurring the letters themselves.
            float halo=textureLod(map,vMapUv,3.65).g;
            float letters=smoothstep(.16,.585,paint.g);
            vec3 tube=mix(neon,vec3(1.,.817,.491),blade?.61:.8);
            outgoingLight+=windowNight*(paint*.57+neon*halo*.88+tube*letters*(blade?2.49:1.71));
          }else if(px.y<640.){
            // Framed one-sheets and small OPEN / PUSH plaques.
            float strength=px.x<256.?.97:.47+.68*smoothstep(.16,.58,paint.g);
            outgoingLight+=windowNight*paint*vec3(1.,.879,.686)*strength;
          }else if(px.y>896. && px.x<512.){
            float vignette=smoothstep(.0,.13,min(fract(px.y/128.),1.-fract(px.y/128.)));
            outgoingLight+=windowNight*paint*vec3(1.49,1.217,.863)*(.68+.32*vignette);
          }else if(px.y>896. && px.x>896. && vColor.r>1.6){
            // Individual incandescent bulbs along the Paloma marquee.
            outgoingLight+=windowNight*vec3(4.65,2.72,.82);
          }else if(px.y>896. && px.x<768.){
            outgoingLight+=windowNight*paint*vec3(.216,.122,.054);
          }
        }
        #include <opaque_fragment>`)
  }
  return matte
}
