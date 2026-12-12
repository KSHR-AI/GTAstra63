import * as T from 'three'

// The destinations, gilded fleet numbers and signwriter's scrolls share a
// single sheet. Each rectangle includes a gutter for the mipmapped edges.
export const panels={
  wharf:[0,0,1024,162],
  hill:[0,162,1024,162],
  railway:[0,324,1024,308],
  fleet:[0,632,496,392],
  notice:[496,632,528,248],
  line:[496,880,528,144]
}

function paint(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const c=canvas.getContext('2d',{willReadFrequently:true})
  c.textAlign='center'
  const cream='#ffefbd',gold='#edc36b',umber='#452019',pine='#103630'
  function shade(h,...colors) {
    const g=c.createLinearGradient(0,0,0,h)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  function board(name,colors,stroke){
    const [x,y,w,h]=panels[name]
    c.setTransform(1,0,0,1,x,y)
    c.fillStyle=shade(h,...colors)
    c.fillRect(0,0,w,h)
    c.strokeStyle=stroke
    for(const [a,line] of [[13,4],[20,1.5]]){
      c.lineWidth=line
      c.beginPath()
      c.roundRect(a,a,w-2*a,h-2*a,12)
      c.stroke()
    }
    for(const dx of [31,w-31])for(const dy of [31,h-31]){
      c.fillStyle=stroke
      c.beginPath()
      c.arc(dx,dy,3.5,0,Math.PI*2)
      c.fill()
    }
  }
  function type(name,x,y,w,height,ink,font='Georgia,serif',shadow=true) {
    c.font='bold '+height+'px '+font
    if(shadow) {
      c.fillStyle='#1b0e0cd1'
      c.fillText(name,x+3,y+4,w)
    }
    c.fillStyle=ink
    c.fillText(name,x,y,w)
  }
  function star(x,y,r){
    c.fillStyle=gold
    c.beginPath()
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,d=i%2?r*.34:r
      c.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d)
    }
    c.fill()
  }
  const oxide=['#832118','#c9381c','#a51d11','#8d2017']
  for(const [key,destination] of [['wharf','HYDE & WHARF'],['hill','RUSSIAN HILL']]) {
    board(key,['#0a201e',pine,'#152626'],gold)
    for(const x of [76,948])star(x,81,30)
    type(destination,512,119,796,110,cream,'Arial,sans-serif')
  }
  board('railway',oxide,gold)
  const foil=shade(308,'#b38239','#ffda87','#fff4bb','#dda14c','#fbeba2')
  type('S A N   F R A N C I S C O',512,87,705,60,gold)
  type('CABLE RAILWAY',512,194,861,124,foil)
  type('H Y D E    •    S T R E E T',512,260,483,48,cream)
  for(const direction of [1,-1]){
    c.save()
    c.translate(512,0)
    c.scale(direction,1)
    c.strokeStyle=gold
    c.lineWidth=3
    for(const y of [70,242]){
      const x=y===70?327:261
      c.beginPath()
      c.moveTo(x,y)
      c.bezierCurveTo(397,y,431,y-22,442,y-12)
      c.bezierCurveTo(463,y+9,405,y+15,419,y-1)
      c.stroke()
    }
    star(447,154,17)
    c.restore()
  }
  board('fleet',oxide,gold)
  type('Nº',248,114,122,83,gold)
  type('63',248,320,364,286,shade(392,gold,cream,'#d79742',cream))
  for(const x of [111,385])star(x,88,19)
  board('notice',['#e2cb97','#fff1c5','#edce8e'],umber)
  type('PLEASE HOLD ON',264,92,422,55,'#872318','Georgia,serif',false)
  type('RING BELL FOR NEXT STOP',264,146,423,35,pine,'Arial,sans-serif',false)
  type('WATCH YOUR STEP',264,200,422,43,pine,'Georgia,serif',false)
  board('line',[pine,'#19544a',pine],gold)
  type('HYDE      63',264,102,423,92,cream)
  star(323,72,18)

  // Horizontal crazing in the enamel and scattered varnish wear.
  let seed=63
  const rand=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  c.resetTransform()
  for(let i=0;i<10800;i++){
    c.fillStyle=i%2?'#220b040f':'#ffeece10'
    c.fillRect(rand()*1024,rand()*1024,rand()**3*21+1,rand()*1.7)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

export function signMaterial(){
  const map=typeof document==='undefined'?null:paint()
  const material=new T.MeshStandardMaterial({
    map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.32,
    roughness:.43,metalness:.09
  })
  material.name='Hand-lettered enamel'
  return material
}

// Keep paint, casting, upholstery, brass and woodwork in one opaque draw.
// Finish.z is glow for bulbs and jewels. Negative numbers select surface grain.
export function coachMaterial() {
  const material=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true})
  material.name='Cable car joinery and fittings'
  material.shadowSide=T.BackSide
  material.onBeforeCompile=shader=>{
    const vary='varying vec3 vStock; varying vec3 vStation;\n'
    shader.vertexShader='attribute vec3 finish; '+vary+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vStock=finish;
        vStation=position;
      `)
    shader.fragmentShader=vary+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=vStation;
      float visible=1.-smoothstep(.005,.027,length(fwidth(p)));
      float kind=vStock.z;
      vec3 s=fract(floor(p*197.)*vec3(.1031,.103,.0973));
      s+=dot(s,s.yzx+33.33);
      float fleck=fract((s.x+s.y)*s.z)-.5;
      if(kind<-.5){
        float crossGrain=kind<-1.5?p.x+p.z:p.x+p.y;
        float along=kind<-1.5?p.y:p.z;
        float rings=crossGrain*264.+sin(4.*along+crossGrain*19.)*2.+sin(along*11.);
        float fibre=sin(rings+.5*sin(rings*2.1))+sin(rings*.23);
        diffuseColor.rgb*=1.+visible*(fleck*.134+fibre*.11);
      } else if(kind>0.) {
        totalEmissiveRadiance+=diffuseColor.rgb*kind;
      } else {
        diffuseColor.rgb*=1.+visible*(fleck*.088);
      }
    `).replace('#include <roughnessmap_fragment>','float roughnessFactor=vStock.x;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=vStock.y;')
  }
  return material
}
