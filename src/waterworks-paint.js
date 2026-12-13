import {CanvasTexture,MeshStandardMaterial,SRGBColorSpace} from 'three'
import {night} from './daylight.js'

// Repack the old 1024 x 128 nameplate allocation. The three tall cells
// hold a staff entrance leaf, folding gate leaf and pump room window.
function atlas(){
  const canvas=document.createElement('canvas')
  canvas.width=512
  canvas.height=256
  const c=canvas.getContext('2d')
  let seed=306
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  function rect(x,y,w,h,color){
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  function fade(x,y,w,h,a,b){
    const g=c.createLinearGradient(0,y,0,y+h)
    g.addColorStop(0,a)
    g.addColorStop(1,b)
    rect(x,y,w,h,g)
  }
  function label(text,x,y,font,color){
    c.fillStyle=color
    c.font=font
    c.textAlign='center'
    c.fillText(text,x,y)
  }
  rect(0,0,512,64,'#152123')
  rect(5,5,502,54,'#bc9866')
  fade(6,6,500,52,'#112827','#31534c')
  label('JUNIPER WATERWORKS',256,39,'bold 32px Georgia, serif','#0c171a')
  label('JUNIPER WATERWORKS',256,37,'bold 32px Georgia, serif','#f6e2b3')
  label('S A N   F R A N C I S C O      •      P U M P I N G   S T A T I O N     0 3',256,51,'bold 9px sans-serif','#ebc386')
  for(const x of [25,487]){
    for(let i=0;i<3;i++)rect(x-10+i*2,26+i*5,20-i*4,2,'#ebc386')
  }

  // Glazing with high sky, reflected roof line and silhouettes of risers
  // behind ribbed glass. Dark muntins also mask the light at night.
  function panes(x,y,w,h,n,m){
    rect(x-3,y-3,w+6,h+6,'#101b1b')
    fade(x,y,w,h,'#9ab6c2','#324047')
    for(let i=0;i<w;i+=15){
      const drop=h*(.39+random()*.23)
      rect(x+i,y+drop,Math.min(15,w-i),h-drop,'#15222d80')
    }
    if(h>40)for(let i=0;i<3;i++){
      const u=x+8+random()*(w-16),v=y+h*(.35+random()*.52)
      rect(u-4,v,8,y+h-v,'#071619aa')
      rect(u-4,v,2,y+h-v,'#e4bb7b66')
      rect(u-6,v-2,12,3,'#18262a')
    }
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      const u=x+w*i/n,v=y+h*j/m
      rect(u,v,w/n,h/m,random()<.32?'#17191b52':'#eadba611')
      fade(u,v,w/n,h/m,'#090f1a86','#24313600')
      rect(u,v,w/n,2,'#101a1b')
      rect(u,v,2,h/m,'#152121')
      rect(u+2,v+2,w/n-2,.8,'#bcac86aa')
    }
    fade(x,y,w,h*.16,'#090c13b3','#11172000')
  }
  for(let i=0;i<3;i++){
    c.save()
    c.translate(i*128,64)
    rect(0,0,128,192,'#101718')
    if(i===2){
      // Segmental arch, radial bars and a cast keystone.
      const arc=(r,color)=>{
        c.beginPath()
        c.arc(64,65,r,Math.PI,2*Math.PI)
        c.lineTo(64+r,183)
        c.lineTo(64-r,183)
        c.closePath()
        c.fillStyle=color
        c.fill()
      }
      arc(62,'#846450')
      arc(60,'#bcac90')
      arc(52,'#372f29')
      arc(48,'#152225')
      c.save()
      c.clip()
      panes(16,17,96,159,6,9)
      c.restore()
      for(let j=-3;j<=3;j++){
        c.save()
        c.translate(64,65)
        c.rotate(j*Math.PI/8)
        rect(-1,-61,2,8,'#61584b')
        rect(-1.5,-49,3,49,'#192327')
        c.restore()
      }
      rect(7,62,114,6,'#26302f')
      rect(11,62,106,1,'#aa9467')
      for(const x of [47,79])rect(x,65,4,113,'#182325')
      rect(57,1,14,16,'#d8c4a6')
      rect(6,181,116,6,'#ab9a83')
    }else{
      fade(4,4,120,184,'#365452','#1c3737')
      panes(10,8,110,37,4,2)
      rect(3,47,122,5,'#121b1c')
      rect(4,52,120,1,'#b09e75')
      if(!i){
        panes(13,59,102,20,4,1)
        rect(1,81,126,5,'#111c1c')
        rect(4,86,118,2,'#829183')
        panes(17,94,94,38,3,2)
      }else panes(16,60,96,44,3,2)
      const start=i?111:139
      for(const x of [15,66]){
        rect(x,start,47,177-start,'#89937e')
        rect(x,start,47,176-start,'#0d1e20')
        fade(x+4,start+3,39,170-start,'#193130','#34504d')
        if(i)for(let j=0;j<9;j++){
          rect(x+6,start+5+j*6,35,3,'#112123')
          rect(x+6,start+8+j*6,35,1,'#52645a')
        }
      }
      if(i){
        rect(111,130,12,20,'#101819')
        rect(112,131,10,18,'#948165')
        rect(113,132,8,15,'#1d2b29')
        rect(114,134,6,3,'#d0b578')
      }
      for(const y of [95,132,170]){
        rect(4,y,10,5,'#151b1e')
        rect(4,y,3,5,'#b4986e')
        rect(10,y+1,2,1,'#b4986e')
      }
      fade(6,179,116,7,'#a19173','#514c41')
      for(let j=0;j<210;j++)rect(random()*122+3,random()*130+56,1,random()*7,'#d9cc9921')
    }
    c.restore()
  }
  // Running bond repeats on both axes. The narrow dark edge under
  // each bed joint stays visible in shade.
  rect(384,64,128,128,'#aa9380')
  for(let j=0;j<16;j++)for(let i=-1;i<6;i++){
    const x=384+i*128/6+(j%2)*128/12,y=64+j*8
    const l=Math.max(384,x),r=Math.min(512,x+128/6-1)
    if(l>=r)continue
    rect(l,y,r-l,7.3,['#774636','#8e5142','#874a38','#915947','#693c33','#935544'][Math.floor(6*random())])
    rect(l,y,r-l,1,'#321e1b99')
    rect(l,y+6,r-l,1,'#ffc18c32')
  }
  rect(384,192,128,64,'#182629')
  rect(388,196,120,56,'#ebdebc')
  rect(390,198,116,19,'#942817')
  label('NOTICE',448,213,'bold 17px sans-serif','#fff5dd')
  label('AUTHORIZED',448,232,'bold 14px sans-serif','#162327')
  label('PERSONNEL ONLY',448,246,'bold 12px sans-serif','#162327')
  const data=c.getImageData(0,0,512,256)
  for(let i=0;i<data.data.length;i+=4){
    const grain=(random()-.5)*21
    for(let k=0;k<3;k++)data.data[i+k]+=grain
  }
  c.putImageData(data,0,0)
  const map=new CanvasTexture(canvas)
  map.flipY=false
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return map
}

export const finish={plain:0,brick:1,stone:2,staff:3,gate:4,window:5,sign:6,notice:7,
  copper:8,lens:9,grate:10,metal:11,pier:12,apron:13,plate:14}

// Static detail shares the hall's program, including the district's sun,
// haze and headlight hooks. Local position keeps the joints continuous.
export function waterworksMaterial(){
  const material=new MeshStandardMaterial({vertexColors:true,roughness:.83})
  let map
  const paint={get value(){return map??=atlas()}}
  material.onBeforeCompile=shader=>{
    shader.uniforms.worksAtlas=paint
    shader.uniforms.worksNight=night
    shader.vertexShader='attribute vec3 finish; varying vec3 works, panel;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nworks=position; panel=finish;')
    shader.fragmentShader=`
      varying vec3 works, panel;
      uniform sampler2D worksAtlas;
      uniform float worksNight;
      float seam(float t,float width){
        float aa=fwidth(t);
        return (1.-smoothstep(width,width+aa+.001,abs(fract(t+.5)-.5)))*(1.-smoothstep(.25,.65,aa));
      }
    `+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      int kind=int(panel.z+.5);
      vec2 st=panel.xy;
      vec3 p=works;
      vec3 glow=vec3(0.);
      float u=p.x+p.z;
      float grain=fract(sin(dot(floor(vec2(u,p.y)*174.),vec2(31.17,72.43)))*43758.5);
      float drip=sin(4.6*u+.3*p.y)*sin(9.32*u)+.5*sin(18.1*u);
      float age=sin(.89*u+.6*p.y)*sin(1.4*p.y-.15*u);
      float foot=p.y+.0254*p.x-.056*p.z;
      if(kind==${finish.brick}){
        vec2 tile=vec2(u/1.56,-p.y/1.44);
        vec2 coord=(vec2(384.,64.)+128.*fract(tile))/vec2(512.,256.);
        vec2 scale=vec2(.25,.5);
        vec3 clay=textureGrad(worksAtlas,coord,dFdx(tile)*scale,dFdy(tile)*scale).rgb;
        diffuseColor.rgb*=clay*(.9+.18*age+.1*drip);
        if(p.y<8.){
          float base=.82-p.y;
          if(base>0.)diffuseColor.rgb=vec3(.235,.208,.17)*(.83+.09*drip-.33*seam(u/1.2,.01)-.22*seam(base/.44,.025));
          diffuseColor.rgb*=1.-.45*exp(-abs(base)*11.)-.5*smoothstep(6.3,7.03,p.y);
        }else{
          float band=min(abs(p.y-8.75),abs(p.y-14.15));
          if(band<.23)diffuseColor.rgb=vec3(.55,.44,.32);
          diffuseColor.rgb*=.94-.47*exp(-abs(band-.23)*8.);
        }
      }else if(kind==${finish.stone} || kind==${finish.pier}){
        diffuseColor.rgb*=.96+.12*age+.06*drip-.32*seam((p.y-.1)/.54,.015);
        if(kind==${finish.pier}){
          diffuseColor.rgb*=p.y<.66?.42:1.;
          diffuseColor.rgb*=1.-.42*exp(-24.*abs(p.y-.66))-.35*exp(-28.*abs(p.y-3.96));
          diffuseColor.rgb*=.83+.17*smoothstep(0.,.08,min(st.x,1.-st.x));
        }
      }else if(kind>=${finish.staff} && kind<=${finish.window}){
        bool windowPane=kind==${finish.window};
        vec2 uv=(vec2(float(kind-${finish.staff})*128.,64.)+vec2(2.)+st*vec2(124.,188.))/vec2(512.,256.);
        vec3 texel=texture2D(worksAtlas,uv).rgb;
        if(windowPane && length(vec2((st.x-.5)*124.,min(0.,st.y*188.-63.)))>62.)discard;
        float glass=smoothstep(.024,.115,texel.b)*smoothstep(-.022,.018,texel.b-texel.r);
        if(!windowPane){
          vec2 pixel=st*vec2(124.,188.)+2.;
          bool top=pixel.y<46.;
          bool lower=kind==${finish.staff}?pixel.y<80. || (pixel.y>94. && pixel.y<132.):pixel.y<104.;
          if(pixel.x<12. || pixel.x>116. || (!top && (pixel.y<59. || !lower)))glass=0.;
        }
        float grazing=1.-abs(dot(normalize(vViewPosition),normalize(vNormal)));
        roughnessFactor=.58-.31*glass;
        diffuseColor.rgb*=texel+vec3(.16,.23,.29)*glass*grazing*grazing;
        if(!windowPane){
          // Worn edge of the steel stile and a dark contact line under the lintel.
          float edge=abs(st.x-.951);
          diffuseColor.rgb*=.63+.37*smoothstep(0.,.13,st.y);
          diffuseColor.rgb+=vec3(.14,.11,.07)*grain*(1.-smoothstep(.001,.006,edge));
        }
        float pool=.68+.27*sin(1.3*u+.35*p.y)+.14*age;
        glow=vec3(1.,.57,.25)*glass*(windowPane?.83:.43)*pool;
      }else if(kind==${finish.sign}){
        diffuseColor.rgb*=texture2D(worksAtlas,(vec2(3.)+st*vec2(506.,58.))/vec2(512.,256.)).rgb;
        glow=diffuseColor.rgb*.88;
      }else if(kind==${finish.notice}){
        diffuseColor.rgb*=texture2D(worksAtlas,(vec2(385.,193.)+st*vec2(126.,62.))/vec2(512.,256.)).rgb;
      }else if(kind==${finish.copper}){
        float sheet=st.x*3.;
        float hoop=st.y*4.;
        diffuseColor.rgb*=.88+.12*age+.13*drip-.36*seam(sheet,.02)-.48*seam(hoop,.034)+.32*seam(hoop-.07,.023);
        roughnessFactor=.49;
      }else if(kind==${finish.lens}){
        vec2 edge=abs(st-.5);
        float rim=smoothstep(.36,.38,max(edge.x,edge.y));
        float cage=max(rim,seam(st.x*3.,.07)+seam(st.y*4.,.06));
        glow=vec3(4.,2.4,1.12)*max(.04,1.-cage);
        diffuseColor.rgb+=vec3(.77,.53,.29)*max(0.,1.-cage);
      }else if(kind==${finish.apron}){
        float slab=seam(p.x/2.05,.005);
        float wear=smoothstep(.07,.44,grain+.32*age);
        float stripe=1.-smoothstep(.03,.045,abs(p.z+2.35));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.59,.35,.08),stripe*wear);
        diffuseColor.rgb*=.91+.14*age+.035*drip-.55*slab;
      }else if(kind==${finish.grate}){
        diffuseColor.rgb*=.25+.52*seam(st.x*48.,.14)+.34*seam(st.y*3.,.09);
      }else if(kind==${finish.plate}){
        vec2 q=abs(st-.5);
        float screw=length(vec2(q.x,q.y*4.2-1.92));
        float frame=max(q.x,q.y*4.2-1.6);
        diffuseColor.rgb*=.17+.42*smoothstep(.415,.44,frame)+.61*(1.-smoothstep(.043,.07,screw));
        roughnessFactor=.41;
      }else if(kind==${finish.metal}){
        roughnessFactor=.38;
      }
      diffuseColor.rgb*=1.+.24*(grain-.5)-.48*(1.-smoothstep(-.05,.57,foot+.04*drip));
      if(p.z<.65 && abs(p.x)<8. && p.y<5.){
        vec3 d=vec3(abs(abs(p.x)-4.1)-2.05,p.y-2.63,p.z+.26);
        float spill=kind==${finish.apron}?3.8*smoothstep(-2.6,-1.4,p.z)*(1.-smoothstep(5.8,6.68,abs(p.x))):1.15;
        glow+=diffuseColor.rgb*vec3(1.,.62,.29)*spill/(.22+dot(d,d));
      }
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=glow*worksNight;
    `)
  }
  return material
}
