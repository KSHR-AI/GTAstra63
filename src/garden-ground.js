import * as T from 'three'
import {weathering} from './street-grit.js'
import {driveHalfWidth,pathCenter,terraces,windingCenter} from './street-surface.js'

function sequence(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}

// Patchy summer growth shared with the grass geometry. Sampling obliquely
// at two wavelengths keeps the field continuous across the sloping lawn.
const field=weathering(256,sequence(3951),[[32,65],[16,58],[8,45],[4,31],[2,23]])
const at=(x,z)=>field[((z&255)<<8)+(x&255)]
function growth(x,z){
  const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j
  return (at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v
}
export function gardenTone(x,z){
  return T.MathUtils.clamp(.44+.0054*growth(5.72*x+3.21*z,5.72*z-3.21*x)
    +.0019*growth(18.37*x-11.29*z,18.37*z+11.29*x),0,1)
}

// Each 36 m lawn has two metres of padding to prevent the neighbouring
// garden from bleeding across its border in the lower mip levels.
const parks=[[-30,-30],[30,-30],[150,90],[-30,-90],[30,-90],[-150,150]]
const size=256, width=3*size, metres=40, pitch=metres/size
const smoothstep=(low,high,value)=>T.MathUtils.smoothstep(value,low,high)
const index=(tile,i,j)=>4*((Math.floor(tile/3)*size+j)*width+tile%3*size+i)

function gardenAtlas(){
  const pixels=new Uint8ClampedArray(width*size*2*4)
  const random=sequence(5713)
  for(const [tile,[a,b]] of parks.entries()){
    const walls=terraces.filter(w=>Math.abs(w.front-b)<18 && Math.abs((w.left+w.right)/2-a)<18)
    const drive=a===-30
    const path=drive?windingCenter:z=>pathCenter(a,z-b)
    const border=(drive?driveHalfWidth:2)+.18
    for(let j=0;j<size;j++){
      const v=(j+.5)*pitch-metres/2,z=b+v
      const center=path(z), perpend=1/Math.hypot(1,(path(z+.1)-path(z-.1))*5)
      for(let i=0;i<size;i++){
        const u=(i+.5)*pitch-metres/2,x=a+u
        const k=index(tile,i,j)
        const dry=gardenTone(x,z)
        const fringe=growth(27.3*z+13.1*x,31.6*x-17.1*z)*.009
        const rim=18-Math.max(Math.abs(u),Math.abs(v))
        const pathEdge=(Math.abs(x-center)-border)*perpend
        const margin=Math.abs(a)===30?Math.min(pathEdge,rim):rim
        let wear=1-smoothstep(.035,.54,margin+.17*fringe)
        let shade=1-.36*(1-smoothstep(.02,.16,margin))
        if(Math.abs(a)!==30){
          // A faint foot-worn diagonal across each unfenced outer lawn.
          const track=Math.abs(u-Math.sign(a)*(.71*v+1.25*Math.sin(.37*v)))
          wear=Math.max(wear,.67*(1-smoothstep(.08,.92,track+.43*fringe)))
        }
        for(const wall of walls){
          const dx=Math.max(wall.left-x,0,x-wall.right)
          const dz=Math.max(wall.front-z,0,z-wall.back)
          if(dx>1 || dz>1)continue
          const d=Math.sqrt(dx*dx+dz*dz)
          shade*=.51+.49*smoothstep(.005,.72,d)
          wear=Math.max(wear,1-smoothstep(.03,.41,d+.17*fringe))
        }
        // Deep green, cut grass and dry straw. Subtle alternating passes
        // change the lay of the stems, especially on the broader lawns.
        const lay=Math.sin(2.82*(u+.22*v)+.42*Math.sin(.25*v))
        const light=(1+.062*lay+.19*fringe+.068*(random()-.5))*shade
        const fresh=Math.min(1,2*dry), straw=Math.max(0,2*dry-1)
        pixels[k]=(64+44*fresh+64*straw)*light
        pixels[k+1]=(90+41*fresh+20*straw)*light
        pixels[k+2]=(48+13*fresh+28*straw)*light
        pixels[k+3]=255-164*wear
      }
    }
  }
  return pixels
}

// Called during shrub and tree placement, before the atlas is uploaded.
// Overlapping planting beds merge without multiplying their darkness.
function footprint(pixels,x,z,diameter){
  const tile=parks.findIndex(([a,b])=>Math.abs(x-a)<18 && Math.abs(z-b)<18)
  if(tile<0)return
  const [a,b]=parks[tile]
  const cx=(x-a+metres/2)/pitch-.5,cy=(z-b+metres/2)/pitch-.5
  const radius=diameter*.67/pitch
  for(let j=Math.max(0,Math.ceil(cy-radius));j<=Math.min(size-1,cy+radius);j++){
    for(let i=Math.max(0,Math.ceil(cx-radius));i<=Math.min(size-1,cx+radius);i++){
      const d=((i-cx)**2+(j-cy)**2)/(radius*radius)
      if(d>1)continue
      const k=index(tile,i,j)+3
      pixels[k]=Math.min(pixels[k],18+237*smoothstep(.022,.92,d))
    }
  }
}

// The two colour channels encode leaf light and straw. Height and debris
// occupy the other two channels, keeping the close texture to one MiB.
function thatch(){
  const random=sequence(718)
  const n=512, data=new Uint8ClampedArray(n*n*4)
  const tufts=weathering(n,random,[[64,25],[16,34],[4,25]])
  for(let i=0;i<tufts.length;i++){
    const tone=tufts[i]+(random()-.5)*84
    data[i*4]=82+tone
    data[i*4+1]=95+tone*1.3
    data[i*4+2]=34+tone*.61
  }
  // Overlapping tips emerge in fans from the same root. Wrap
  // every stroke at the tile border to keep uninterrupted silhouettes.
  for(let i=0;i<6700;i++){
    const x=random()*n, z=random()*n
    const angle=random()*Math.PI*2
    for(let j=0;j<5;j++){
      const a=angle+(random()-.5)*2.2
      const c=Math.cos(a), s=Math.sin(a)
      const len=3+random()*9
      const tone=random()*95-46
      const straw=random()<.071
      for(let l=0;l<len;l++){
        const u=(x+l*c)&511,v=(z+l*s)&511
        const k=u+n*v,t=l/len
        const light=80+102*t+tone+tufts[k]
        data[4*k]=78+113*t+tone*.6
        data[4*k+1]=light
        data[4*k+2]=straw?128+106*t:19+tone*.45
      }
    }
  }
  // Specks of clover bloom and curled, fallen leaves.
  for(let i=0;i<34;i++){
    const x=random()*n,y=random()*n,a=random()*Math.PI
    const c=Math.cos(a),s=Math.sin(a),leaf=i%3===0
    for(let j=-6;j<=6;j++)for(let k=-6;k<=6;k++){
      const u=(j*c+k*s)/(leaf?5:1.65),v=(j*s-k*c)/(leaf?2.1:1.6)
      if(u*u+v*v>1)continue
      const offset=4*(((y+j)&511)*n+((x+k)&511))
      data[offset]=191-55*Math.abs(v)
      data[offset+1]=144+63*v
      data[offset+2]=leaf?244:105
      data[offset+3]=leaf?110:240
    }
  }
  return data
}

function texture(data,w,h){
  const map=new T.DataTexture(new Uint8Array(data.buffer),w,h)
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  return map
}

export function gardenGround(weather){
  const pixels=gardenAtlas()
  const map=texture(pixels,width,size*2)
  map.colorSpace=T.SRGBColorSpace
  const bumpMap=texture(thatch(),512,512)
  bumpMap.repeat.setScalar(1/3.73)
  bumpMap.wrapS=bumpMap.wrapT=T.RepeatWrapping
  const material=new T.MeshPhysicalMaterial({
    map,bumpMap,bumpScale:.49,roughness:1,specularIntensity:.11,side:T.DoubleSide
  })
  material.userData.plantFootprint=(x,z,size)=>footprint(pixels,x,z,size)
  material.onBeforeCompile=shader=>{
    shader.uniforms.lawnWet=weather?.wet??{value:0}
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vec2 park=mod(uv,60.)-30.;
      float column=abs(uv.x)>60.?2.:step(0.,uv.x);
      float row=uv.y< -60. || uv.y>120.?1.:0.;
      vMapUv=(vec2(column,row)+.5+park/${metres}.0)/vec2(3.,2.);
    `)
    shader.fragmentShader='uniform float lawnWet;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec4 blades=texture2D(bumpMap,vBumpMapUv);
      vec4 clumps=texture2D(bumpMap,mat2(.42,.24,-.24,.42)*vBumpMapUv);
      float cover=clamp(sampledDiffuseColor.a+.37*(clumps.g-.47)+.21*(blades.r-.42),0.,1.);
      float roots=1.-smoothstep(.065,.36,sampledDiffuseColor.a);
      vec3 soil=mix(vec3(.244,.131,.057),vec3(.051,.026,.012),roots);
      vec3 turf=mix(diffuseColor.rgb,vec3(.465,.321,.086),.55*blades.b*blades.b);
      turf=mix(turf,vec3(.68,.55,.24),blades.a);
      float detail=(.23+1.63*blades.g)*(.65+.78*clumps.g);
      diffuseColor.rgb=mix(soil,turf,cover)*detail*(1.-.27*lawnWet);
      diffuseColor.a=1.;
    `)
  }
  return material
}
