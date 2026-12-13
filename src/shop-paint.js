import * as T from 'three'
import {night} from './daylight.js'

// Layout in pixels. The lower half holds four recessed display interiors.
// All lettering and poster art is drawn once, including the little spine labels.
export const tiles={
  fascia:i=>[4,128*i+4,760,120],
  blade:i=>[771+85*i,3,79,378],
  poster:i=>[3+128*i,387,122,250],
  leaf:i=>[260+84*i,388,80,186],
  plate:i=>[258+128*(i-1),580,124,58],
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
  // Three door leaves and a pair of small transom plates. Reeded glass
  // on the inactive leaf, a different sign and seal for each business.
  rect(256,384,256,256,'#282625')
  for(let i=0;i<3;i++){
    const x=258+84*i
    panel(x+2,388,80,145,copper,'#26363d',2)
    fade(x+4,390,76,141,'#506067','#141f26')
    for(let k=0;k<13;k++)rect(x+5+k*6,391,2,139,'#dbeaf328')
    for(let k=0;k<8;k++)rect(x+5,398+k*17,74,2,'#eace9818')
    panel(x+2,536,80,38,copper,dark,2)
    if(!i)continue
    oval(x+42,436,28,27,copper)
    oval(x+42,436,26,25,dark)
    if(i===1){
      for(const side of [-1,1])for(let j=-2;j<3;j++)
        oval(x+42+side*7,434+5*j,3,6,cream,.75*side)
      rect(x+41,422,2,31,cream)
    }else{
      for(const side of [-1,1]){
        oval(x+42+side*9,433,13,4,cream,-side*.5)
        oval(x+42+side*10,437,13,5,dark,-side*.4)
      }
      for(let j=-1;j<=1;j++)rect(x+28,449+j*3,28,1,copper)
    }
    panel(x+9,477,66,25,cream,css(shops[i].paint),1)
    label(i===1?'Closed':'CLOSED',x+42,495,58,i===1?'italic 17px serif':'bold 13px serif',cream)
    const u=256+128*(i-1)
    panel(u+2,580,124,58,copper,css(shops[i].paint),2)
    label(i===1?'BEACH':'BAY',u+64,611,104,'bold 25px serif',cream)
    label('S T R E E T',u+64,627,100,'12px serif',cream)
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
  for(let j=0;j<16;j++)for(let i=0;i<16;i++){
    const x=768+i*8,y=896+j*8
    rect(x,y,7.5,7.5,(i+j)%2?'#eae2cf':'#c0b49d')
    rect(x,y,7,1,'#fffdf088')
    if(j%4===1 && i%4===1)oval(x+4,y+4,2,2,'#97735e')
  }
  rect(896,896,128,128,'#faf8f2')
  for(let j=0;j<90;j++)rect(898+rnd()*113,896+rnd()*124,rnd()*12,1,'#99744823')

  // The box office and apartments retain their parallax cards. The
  // bakery and bookshop use their cells as separate interior surfaces.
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
      // Two separate shop interiors in each former display cell. The
      // lower strip supplies artwork for the physical foreground shelves.
      const bakery=i===1
      for(let j=0;j<2;j++){
        const left=j*252+3
        fade(left,0,250,296,'#17191c',bakery?'#795139':'#553f37')
        if(bakery){
          // Glazed tile around the brick oven and flour shelves.
          for(let row=0;row<11;row++)for(let col=0;col<9;col++){
            const px=left+30*col-(row%2)*15
            const u=Math.max(left,px),width=Math.min(left+250,px+30)-u
            if(width>2)fade(u,5+14*row,width-1,13,'#a18e71','#756852')
          }
          if(!j){
            panel(left+15,33,220,174,'#49271f','#ab6540',8)
            for(let y=41;y<199;y+=11)for(let x=left+23;x<left+227;x+=34)
              rect(x,y,33,10,['#8c4a32','#6f3329','#995437'][Math.floor(rnd()*3)])
            oval(left+125,143,76,56,'#ca8e54')
            oval(left+125,144,68,49,'#231b1b')
            rect(left+57,142,136,55,'#231b1b')
            for(let k=0;k<11;k++)oval(left+65+k*12,188,9,11+7*rnd(),'#482219')
            fade(left+57,160,136,38,'#5e2211','#ffa12d')
            for(let k=0;k<18;k++)oval(left+65+k*7,192,5,3+8*rnd(),'#ffcc62',.2)
            for(let k=0;k<10;k++)rect(left+58+k*14,164,3,34,'#34161a')
            rect(left+12,198,226,7,'#c59c6f')
          }else{
            for(let row=0;row<2;row++){
              const y=100+62*row
              for(let col=0;col<7;col++){
                const u=left+16+col*31,h=26+rnd()*23
                if((col+row)%4===2)continue
                rect(u-1,y-h,25,h,'#392320')
                fade(u,y-h,22,h,'#c59f68','#896143')
                rect(u+2,y-h,3,h,'#fff4c250')
                rect(u-1,y-h,24,4,row?'#784337':'#8d3527')
                panel(u+3,y-h*.71,16,h*.45,'#642e23','#e6ca98',2)
                for(let r=0;r<2;r++)rect(u+6,y-h*.57+3*r,10,1,'#4f3928')
              }
              fade(left+7,y,236,10,'#d39857','#4d261d')
              fade(left+7,y+10,236,25,'#261b1988','#391b1500')
            }
          }
          for(let k=0;k<7;k++){
            const u=left+22+k*34,v=234-7*rnd()
            if(j && k<4){
              fade(u-15,211,29,37,'#ae835d','#714329')
              rect(u-14,217,27,5,'#e9c68d')
              oval(u,230,8,8,'#702823')
            }else{
              oval(u,v,17,12,'#9c511c')
              oval(u,v-3,16,9,'#d78a3b')
              for(const a of [-1,0,1])oval(u+a*8,v-4,2,5,'#f8ce8f',.45)
            }
          }
          fade(left,241,250,55,'#c6874f','#321f1d')
          rect(left,241,250,3,'#e6bf85')
          for(let u=left+6;u<left+243;u+=50)panel(u,251,43,42,'#351d18','#6f3e27',3)
        }else{
          for(let y=56;y<294;y+=47){
            fade(left,y-46,250,45,'#100f14','#442721')
            for(let u=left+6;u<left+237;){
              const w=4+Math.floor(rnd()*10),h=24+Math.floor(rnd()*19)
              rect(u,y-h,w,h,['#b95840','#436b68','#657e93','#b6793e','#653833','#dcc8a5'][Math.floor(rnd()*6)])
              rect(u+1,y-h,1,h,'#ffffff50')
              for(const t of [3,6,h-4])rect(u+1,y-h+t,w-2,1,'#ffdc969e')
              u+=w+1
            }
            fade(left,y,250,6,'#bd7645','#4d2719')
          }
          rect(left,0,6,296,'#34201a')
          rect(left+244,0,6,296,'#34201a')
        }
        const light=c.createRadialGradient(left+125,139,3,left+125,139,156)
        light.addColorStop(0,bakery?'#f8ab4736':'#ffb76445')
        light.addColorStop(1,'#090d17b0')
        rect(left,0,250,296,light)
        fade(left,0,250,66,'#090a12a6','#16131800')
      }
      for(let j=0;j<4;j++){
        const x=2+j*(bakery?126:127)
        if(bakery){
          panel(x,300,124,108,'#c8914f','#20332d',3)
          label(['SUNDAY','DAILY','HOUSE','PASTRY'][j],x+62,323,90,'bold 14px serif',cream)
          rect(x+16,330,92,1,cream)
          for(let row=0;row<3;row++){
            const line=['Brioche   6','Honey rye   8','Fougasse   5','Baguette   4','Country   9','Sesame   7','Olive   8','Walnut   7','Seeded   6','Lemon tart   6','Palmier   3','Almond   5']
            label(line[j*3+row],x+62,352+row*20,98,'italic 17px serif','#f6ebca')
          }
          fade(x,409,124,61,'#d49049','#6e2812')
          for(let n=0;n<90;n++)oval(x+3+rnd()*117,414+rnd()*49,1+rnd(),1,rnd()<.5?'#56231555':'#ffefbd77')
          // Score the upright baguettes across the crust. The shorter
          // loaves use deeper cuts along the curved crown.
          if(j===3){
            for(let k=0;k<5;k++)oval(x+63,417+k*8,28,1.7,'#f5c886',-.09)
          }else for(let k=0;k<3;k++){
            const u=x+27+k*33,v=432+k*3
            oval(u,v,7,18,'#8b411b',.62)
            oval(u-1,v-2,4,15,'#e5b275',.62)
            oval(u-4,v-3,2,11,'#ffdeb0',.62)
          }
        }else{
          // Four local prints double as jackets on the small easels.
          const ink=['#1e3841','#602823','#163a43','#2d2a39'][j]
          const sky=['#dc7744','#95bfbc','#edb350','#626c98'][j]
          panel(x,299,125,208,cream,sky,8)
          oval(x+34+15*j,383,23,23,'#fff2c6')
          for(let k=0;k<108;k++){
            const h=17+10*Math.sin((k+14*j)/17)+.17*k
            rect(x+8+k,461-h,1.1,h,ink)
          }
          if(j%2){
            for(let k=0;k<11;k++)rect(x+9+k*9,384+39*rnd(),8,67,ink)
            for(let k=0;k<31;k++)rect(x+11+rnd()*90,423+rnd()*25,2,3,'#e5be74')
          }else{
            for(const u of [32,86]){
              rect(x+u,380,6,77,ink)
              for(let k=-23;k<24;k++)rect(x+u+k+3,380+Math.abs(k)*.94,1.5,3,ink)
            }
            rect(x+8,406,108,5,ink)
          }
          rect(x+8,452,109,47,ink)
          label(['TIDES','HEIGHTS','SPAN','NIGHT'][j],x+62,341,99,'bold 26px serif',ink)
          label(['THE BAY','CITY WALKS','CROSSINGS','TROLLEY'][j],x+62,479,93,'bold 14px sans-serif',cream)
        }
      }
      if(bakery){
        rect(0,470,512,42,'#673313')
        for(let j=0;j<6;j++)for(let k=0;k<26;k++)
          fade(k*19+(j%2)*9,471+j*6,18,5,'#dda558','#904622')
      }
      continue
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
    // A single opaque draw handles the whole vitrine. Store the pane
    // orientation separately so the reflection stays continuous across
    // the contents, including at oblique angles and in vehicle probes.
    const vary='varying vec4 vShopPane; varying vec3 vShopLamp;\n'
    shader.vertexShader='attribute vec4 shopGlass;\n'+vary+(shader.vertexShader??T.ShaderLib.lambert.vertexShader).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vShopPane=vec4(0.);
      vShopLamp=shopGlass.xyz/32.;
      if(shopGlass.w>.5){
        vec3 axis=mod(shopGlass.w,2.)>.5 ? vec3(0.,0.,1.) : vec3(1.,0.,0.);
        float depth=4.88-dot(position,axis);
        #ifdef USE_INSTANCING
          axis=mat3(instanceMatrix)*axis;
        #endif
        vShopPane=vec4(normalMatrix*axis,(1.+depth)*(shopGlass.w>2.5?-1.:1.));
      }`)
    shader.fragmentShader=vary+shader.fragmentShader
      .replace('#include <common>','#include <common>\nuniform sampler2D shopStreet;\nuniform float windowNight;')
      .replace('#include <opaque_fragment>',`
        vec2 dx=dFdx(vMapUv),dy=dFdy(vMapUv);
        if(abs(vShopPane.w)>.5){
          vec3 eye=normalize(vViewPosition),pane=normalize(vShopPane.xyz);
          vec3 ray=transformDirectionByInverseViewMatrix(reflect(-eye,pane),viewMatrix);
          vec3 street=textureLod(shopStreet,equirectUv(ray),.83).rgb;
          float facing=saturate(dot(eye,pane));
          float fresnel=pow(1.-facing,4.);
          float recess=abs(vShopPane.w)-1.;
          float exposure=mix(1.,.48,smoothstep(.24,1.15,recess));
          float distance2=dot(vShopLamp,vShopLamp);
          float pool=1./(1.+2.9*distance2);
          vec3 amber=vec3(1.,.585,.253);
          vec3 light=mix(vec3(.49,.45,.42),vec3(1.06,.71,.48),windowNight);
          light+=amber*pool*mix(1.4,4.7,windowNight);
          vec3 stock=diffuseColor.rgb*light*exposure+.31*outgoingLight;
          stock+=amber*(.064+.216*windowNight)*pool;
          if(vShopPane.w<0.)stock=vec3(2.5,1.55,.62)*(1.+1.8*windowNight);
          street*=mix(vec3(.102,.126,.156),vec3(.006,.012,.024),windowNight);
          outgoingLight=stock*(1.-.84*fresnel)+street*(1.+4.*fresnel);
        }else if(vMapUv.y<.5) {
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
            // The box office has ceiling lamps at either end.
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
            // Framed one-sheets and brass seals.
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
