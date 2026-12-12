import * as T from 'three'
import {night} from './daylight.js'
import {roomClock,roomHours} from './room-hours.js'

// The angled bay uses only the first 100px of atlas row 2. The remaining
// space holds five interiors. Keep this painter independent of the city's
// placement stream and use the same texture for street and shop windows.
export function paintRooms(ctx,rect,fade,index) {
  let state=18634+index*3199
  const rand=()=>(state=Math.imul(state,1664525)+1013904223>>>0)/4294967296
  for(let kind=0;kind<5;kind++){
    ctx.save()
    ctx.translate(106+80*kind,407)
    ctx.beginPath()
    ctx.rect(0,0,80,186)
    ctx.clip()
    fade(0,0,80,186,'#26313b','#6e6558')
    // Picture rail, framed print, skirting board and polished floor.
    rect(0,16,80,2,'#958575')
    rect(12+kind*4,48,41,57,'#241f21')
    rect(15+kind*4,51,35,51,'#ac977a')
    fade(18+kind*4,54,29,45,'#637680','#383f49')
    rect(0,158,80,3,'#997455')
    fade(0,161,80,25,'#453930','#231f21')
    if(kind===0 || kind===3){
      // Houseplant on a table, a darker silhouette against the back wall.
      rect(2,143,62,8,'#291e1c')
      rect(8,151,5,35,'#1d191b')
      rect(53,150,5,36,'#21171a')
      rect(18,125,20,18,'#714831')
      rect(16,123,24,5,'#ac6943')
      for(let j=0;j<15;j++){
        ctx.save()
        ctx.translate(29,125)
        ctx.rotate((rand()-.5)*2.77)
        rect(-1,-28,2,29,'#333727')
        rect(-4,-27-rand()*19,8,19,rand()>.5?'#294038':'#172d28')
        ctx.restore()
      }
    }
    if(kind===1 || kind===4){
      rect(7,39,60,123,'#362923')
      for(let y=66;y<163;y+=30){
        rect(7,y,60,4,'#987153')
        for(let x=10;x<63;x+=6){
          const h=12+rand()*13
          rect(x,y-h,5,h,['#8b4633','#be8a4d','#547171','#8f8170'][Math.floor(4*rand())])
          rect(x+1,y-h+4,3,1.5,'#fbda8d')
        }
      }
    }
    if(kind===2 || kind===4){
      // Pleated sheers and the bedroom lamp behind the curtains.
      rect(33,140,37,34,'#3d3026')
      rect(50,87,3,54,'#ae8350')
      fade(39,92,25,19,'#ffe09f','#eba451')
      rect(40,111,23,2,'#fff2c7')
      for(const s of [-1,1])for(let j=0;j<(kind===2?18:7);j++){
        const x=40+s*(39-2*j)
        fade(x,7,2,163,j%2?'#a19987cc':'#ada997dd',j%2?'#fff6e6bb':'#dbd6c59a')
        rect(x,169+rand()*3,2,4,'#e2d8bea3')
      }
    }
    if(kind===0 || kind===3 || kind===4){
      const stop=[43,0,0,118,71][kind]
      for(let y=0;y<stop;y+=5)fade(0,y,80,4,'#776e62','#d3c8af')
      for(const x of [9,71])rect(x,0,1,stop+18,'#e9ddc0ba')
    }
    if(kind===1 || kind===3){
      rect(40,0,1,41,'#211c1a')
      rect(32,40,17,5,'#ba7745')
      rect(29,45,23,3,'#ffce7b')
      rect(31,48,19,2,'#ffedbe')
    }
    if(kind===0){
      rect(53,108,2,35,'#534635')
      rect(48,141,12,2,'#221c1a')
      fade(45,91,18,21,'#eee0c8','#b99066')
      rect(45,111,18,2,'#ffe9c0')
    }
    fade(0,0,80,36,'#111726d8','#17182100')
    fade(0,151,80,35,'#1d1e2100','#201c21be')
    ctx.restore()
  }
}

// A central glazed door, low shelves and small objects across the four
// other displays. Luminaires and stock remain readable in the car mirrors.
export function paintDisplay(ctx,rect,fade,index,x){
  const book=index===0,records=index===4
  fade(x,62,88,118,'#18212c','#49392c')
  if(x===212){
    for(const u of [x+3,x+45]){
      rect(u,86,39,95,'#634432')
      fade(u+3,90,33,62,'#354653','#726656')
      rect(u+3,155,33,22,'#372b25')
      rect(u+5,157,29,18,'#785539')
    }
    rect(x+28,106,33,17,'#292725')
    ctx.font='bold 10px Georgia, serif'
    ctx.textAlign='center'
    ctx.fillStyle='#fbd6a0'
    ctx.fillText('OPEN',x+44,118)
    rect(x+50,127,3,21,'#d59c55')
  }else{
    for(let y=records?138:122;y<180;y+=records?29:21){
      const w=records?24:book?5:10
      let i=0
      for(let u=x+6;u<x+82-w;u+=w+1){
        const seed=(17*u+13*y+index*31)%23
        const h=records?23:(book?13:8)+seed*.26
        const cover=['#ad5435','#c78e4f','#495b54','#ae9272','#965e46','#476475'][(seed+i++)%6]
        rect(u,y-h,w,h,cover)
        if(records){
          rect(u+3,y-h+3,18,3,'#ffd595')
          rect(u+6,y-h+9,12,12,'#2e3333')
          rect(u+10,y-h+13,4,4,'#f0c473')
        }else if(book){
          rect(u+1,y-h+3,3,1.5,'#f7d794')
        }else{
          rect(u+2,y-h-3,6,3,cover)
          rect(u+1,y-h+3,8,5,'#f6d6a9')
        }
      }
      fade(x,y,88,4,'#ba8c62','#493125')
    }
    const u=x+(x<200?26:61)
    rect(u,62,1,27,'#372b22')
    rect(u-5,89,11,3,'#aa6b39')
    rect(u-8,92,17,3,'#ffdea0')
    fade(u-11,95,23,19,'#ffc76269','#fbae3900')
    rect(x,84,88,3,'#191e21')
    rect(x+43,62,3,118,'#232531')
  }
  fade(x,62,88,14,'#07101b92','#131b2500')
  rect(x,64,88,1,'#ffe1ae')
  rect(x,177,88,3,'#c3ab80')
}

const vertex=`
  #include <begin_vertex>
  vec2 address=vec2(0.);
  #ifdef USE_INSTANCING
    address=instanceMatrix[3].xz;
  #endif
  // One tint per address. A continuous elevation interpolates down the
  // wall and is quantized in the fragment shader, within each storey.
  float lot=fract(dot(address,vec2(.14381,.09767)));
  float wing=uv.y>.414 && uv.y<.609 && position.x>0. ? .237 : 0.;
  vCity=vec3(lot,position.y,dot(normal.xz,vec2(.317,-.601))+wing);
`

// Signs and the whole display share a closing time. Keep a dim pool
// on the merchandise behind the glass after the shop shuts.
const shopHours=`
  float displayPower(float lot){
    if(cycleMix<=0.)return 1.;
    float h=cityHour<12.?cityHour+24.:cityHour;
    float closeAt=19.65+4.8*lot;
    float openAt=29.25+3.1*fract(lot*3.87);
    float closed=smoothstep(closeAt,closeAt+.21,h)*(1.-smoothstep(openAt,openAt+.26,h));
    return 1.-cycleMix*closed*.74;
  }
`

const fragment=`
  // The frame is part of the wall map. Only the clear opening moves.
  // Infer the aperture from the existing five rows of the 512x1024 map.
  vec2 pixel=vec2(vMapUv.x,1.-vMapUv.y)*vec2(512.,1024.);
  float tile=floor(pixel.y/200.);
  pixel.y-=tile*200.;
  vec4 aperture=vec4(0.,0.,1.,1.);
  bool storefront=tile==0. && cityShop;
  if(tile==1.){
    float stepX=512./cityCount;
    aperture=vec4((floor(pixel.x/stepX)+.5)*stepX-27.,35.,54.,110.);
  }else if(tile==2.){
    aperture=vec4(19.,31.,62.,103.);
  }else if(tile==3.){
    aperture=vec4((pixel.x<150.?69.:pixel.x<310.?184.:358.)+5.,45.,36.,76.);
  }else if(storefront){
    aperture=vec4(floor(pixel.x/100.)*100.+12.,62.,88.,115.);
  }else if(tile==0.){
    aperture=vec4((pixel.x<200.?42.:pixel.x<410.?340.:414.)+5.,51.,46.,88.);
  }
  vec2 pane=(pixel-aperture.xy)/aperture.zw;
  vec2 margin=min(pane,1.-pane);
  vec2 dx=dFdx(pane),dy=dFdy(pane);
  float wear=max(cityWet,cityRain);
  float grey=max(cityCloud,max(cityMist,cityRain));
  if(min(margin.x,margin.y)>0. && tile<4.){
    vec3 eye=normalize(vViewPosition);
    float facing=saturate(dot(normal,eye));
    float glaze=pow4(1.-facing);
    vec3 glass=vec3(.06,.09,.13);
    #ifdef USE_ENVMAP
      glass=getIBLRadiance(eye,normal,.116+.081*wear);
    #endif
    float level=floor((vCity.y-cityBase)/cityRise);
    float key=fract(vCity.x+level*.4142+vCity.z+aperture.x*.0169);
    float lamp=fract(17.41*key+vCity.x*.297);
    // Wet streets and low cloud bring out warm interiors gradually,
    // with the same occupied rooms at every camera angle and frame.
    float occupied=1.-smoothstep(.052+.213*grey,.142+.213*grey,lamp);
    float shade=.55+.45*smoothstep(.006,.097,min(margin.x,margin.y));
    vec2 footprint=abs(dx)+abs(dy);
    float aa=clamp(max(footprint.x,footprint.y)*.5,.003,.05);
    vec3 room;
    if(storefront){
      room=mix(outgoingLight,diffuseColor.rgb,.48+.24*grey);
      room*=vec3(1.08,1.,.93);
      if(windowNight>0.){
        vec2 pool=(pane-vec2(pixel.x<200.?.293:.697,.284))*vec2(2.75,3.5);
        float lampCone=pixel.x>211. && pixel.x<301. ? .28 : 1./(1.+dot(pool,pool));
        vec3 stock=diffuseColor.rgb*vec3(1.32,1.01,.69)*(.54+1.17*lampCone);
        stock+=vec3(1.,.51,.198)*lampCone*(.078+smoothstep(.42,.72,diffuseColor.g)*1.82);
        room=mix(room,stock*displayPower(vCity.x),windowNight);
      }
    }else{
      vec3 n=transformNormalByInverseViewMatrix(normal,viewMatrix);
      vec3 dir=transformDirectionByInverseViewMatrix(eye,viewMatrix);
      vec2 offset=vec2(dot(dir,vec3(n.z,0.,-n.x)),dir.y)/max(.42,facing);
      vec2 behind=pane+offset*vec2(-.122,.074);
      if(key>.59)behind.x=1.-behind.x;
      vec2 edge=min(behind,1.-behind);
      vec2 extent=vec2(70./512.,-174./1024.);
      vec2 origin=vec2((111.+80.*floor(key*5.))/512.,1.-413./1024.);
      vec2 sampleAt=origin+clamp(behind,.01,.99)*extent;
      vec3 decor=textureGrad(map,sampleAt,dx*extent,dy*extent).rgb;
      room=decor*mix(vec3(.29,.315,.34),vec3(1.37,.835,.421),occupied);
      room+=occupied*vec3(.077,.036,.012);
      if(windowNight>0.){
        // Office rows share a ceiling finish. Within the row, occupied
        // suites keep separate lights, falloff and lowered blinds.
        float suite=fract(level*.381966+vCity.x*5.137+vCity.z);
        float tint=fract(7.831*key+.3531);
        float power=.68+.66*fract(23.73*key);
        vec3 unlit=decor*vec3(.013,.028,.057);
        vec3 lit;
        if(tile==1. && cityCount>4.5){
          float on=1.-smoothstep(.28+.41*suite,.38+.41*suite,lamp);
          on=roomPower(on,key,suite,true);
          vec3 fluorescent=mix(vec3(1.,.64,.335),vec3(.51,.791,1.),smoothstep(.33,.53,suite+.23*tint));
          float ceiling=1.-smoothstep(.255,.306,behind.y);
          float strip=abs(behind.y-.159-(behind.x-.5)*offset.y*.055);
          float fixture=1.-smoothstep(.024-aa,.024+aa,strip);
          fixture*=smoothstep(.089,.15,min(behind.x,1.-behind.x));
          float divider=step(.72,tint)*smoothstep(.25,.39,behind.y);
          float blind=1.-smoothstep(.012,.06,behind.y-.45*step(.87,tint));
          float slats=.48+.12*cos(behind.y*109.)*(1.-smoothstep(.007,.038,aa));
          float wall=mix(.117,.27,ceiling)+fixture*1.73;
          wall=mix(wall,slats,blind);
          lit=fluorescent*on*power*(wall+.482*decor)*(1.-.69*divider);
        }else{
          float on=1.-smoothstep(.413,.513,lamp);
          on=roomPower(on,key,vCity.x,false);
          vec3 bulb=mix(vec3(1.,.527,.224),vec3(.481,.734,1.),smoothstep(.716,.827,tint));
          float kind=floor(key*5.);
          vec2 source=(kind==1. || kind==3.)?vec2(.501,.227):vec2(.678,.544);
          vec2 d=(behind-source)*vec2(4.,6.);
          float falloff=1./(1.+dot(d,d));
          lit=bulb*power*on*(.035+.18*falloff+decor*(.85+1.78*falloff));
          lit+=bulb*power*on*falloff*smoothstep(.44,.836,decor.g)*1.88;
        }
        room=mix(room,unlit+lit,windowNight);
      }
      room*=mix(.24,1.,smoothstep(-.08,.034,min(edge.x,edge.y)));
    }
    vec3 tint=mix(vec3(.89,.99,1.09),vec3(.69,.86,1.),grey);
    // The IBL path already applies the animated environment intensity.
    // Give its residual reflection a cooler hue than the room behind it.
    tint*=mix(vec3(1.),vec3(.48,.74,1.),windowNight);
    vec3 windowColor=room*(1.-.72*glaze)+glass*tint*(.245+.96*glaze+.116*wear);
    if(!storefront){
      float bar=min(abs(pane.x-.5),abs(pane.y-.38)*1.58);
      float frame=1.-smoothstep(.017-aa,.017+aa,bar);
      vec3 sash=mix(vec3(.217,.201,.165),vec3(.013,.016,.021)+room*.041,windowNight);
      windowColor=mix(windowColor,sash,frame);
    }
    outgoingLight=windowColor*shade;
  }else{
    // Restrained variations in masonry, whitewash and street damp.
    vec3 wash=mix(vec3(.79,.878,.961),vec3(1.102,.987,.856),vCity.x);
    outgoingLight*=wash*(1.-.126*wear*(1.-smoothstep(.35,5.,vCity.y)));
    if(windowNight>0.){
      if(storefront && pixel.y<48.){
        float letters=smoothstep(.21,.675,diffuseColor.g);
        outgoingLight+=windowNight*displayPower(vCity.x)*(diffuseColor.rgb*.354+vec3(1.17,.781,.351)*letters);
      }else if(tile>4. && vCity.y<cityBase+3.31){
        if(cityShop){
          float spill=smoothstep(.15,1.67,vCity.y-cityBase);
          outgoingLight+=windowNight*displayPower(vCity.x)*diffuseColor.rgb*vec3(.19,.104,.052)*spill;
        }else{
          vec3 opal=abs(vColor.rgb-vec3(1.,.65837,.32778));
          if(max(max(opal.r,opal.g),opal.b)<.001)
            outgoingLight+=windowNight*vec3(2.32,1.18,.381);
        }
      }
    }
  }
  #include <opaque_fragment>
`

export function cityMaterial(map,shop,downtown,base,rise,weather={}){
  const material=new T.MeshLambertMaterial({map,vertexColors:true})
  material.userData.nightReflection=true
  material.onBeforeCompile=shader=>{
    const zero=new T.Uniform(0)
    Object.assign(shader.uniforms,{
      windowNight:night,...roomClock,
      cityShop:new T.Uniform(shop),cityCount:new T.Uniform(downtown?5:4),
      cityBase:new T.Uniform(base),cityRise:new T.Uniform(rise),
      cityRain:weather.rain??zero,cityWet:weather.wet??zero,
      cityMist:weather.mist??zero,cityCloud:weather.cloud??zero
    })
    shader.vertexShader='varying vec3 vCity;\n'+shader.vertexShader.replace('#include <begin_vertex>',vertex)
    shader.fragmentShader=`
      varying vec3 vCity;
      uniform float windowNight;
      uniform bool cityShop;
      uniform float cityCount,cityBase,cityRise,cityRain,cityWet,cityMist,cityCloud;
      ${roomHours}
      ${shopHours}
    `+shader.fragmentShader.replace('#include <opaque_fragment>',fragment)
  }
  return material
}
