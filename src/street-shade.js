import {DataTexture,LinearFilter} from 'three'
import {height} from './street-surface.js'

// A metre per pixel is sufficient for diffuse light. Keep the narrow contact
// shadow separate. RGB stores the fraction of sky blocked at three different
// heights above the street and A stores the local street elevation.
const side=640,half=side/2
export function streetShade(walls){
  const pixels=new Uint8Array(4*side*side)
  for(let z=-half;z<half;z++)for(let x=-half;x<half;x++){
    const i=(z+half)*side+x+half
    pixels[i*4+3]=Math.round(Math.max(0,height(x+.5,z+.5))*255/72)
  }
  const radius=20
  for(const {min,max} of walls){
    const a=Math.max(-half,Math.floor(min.x-radius)),b=Math.min(half,Math.ceil(max.x+radius))
    const c=Math.max(-half,Math.floor(min.z-radius)),d=Math.min(half,Math.ceil(max.z+radius))
    const frontage=Math.max(max.x-min.x,max.z-min.z)
    for(let z=c;z<d;z++){
      const dz=Math.max(0,z+.5-max.z,min.z-z-.5)
      for(let x=a;x<b;x++){
        const dx=Math.max(0,x+.5-max.x,min.x-x-.5)
        const r2=dx*dx+dz*dz
        if(r2>=radius*radius)continue
        const i=4*((z+half)*side+x+half)
        const top=max.y-pixels[i+3]*(72/255)
        // Approximate horizontal coverage by a finite card. Compositing
        // overlapping obstructions keeps dense alleys from going black.
        const span=.58*frontage/(frontage+1.52*Math.sqrt(r2))*(1-r2/(radius*radius))
        for(let k=0;k<3;k++){
          const h=top-(k===0?0:k===1?6:18)
          if(h<=0)break
          const coverage=span*(h*h)/(h*h+5+r2)
          pixels[i+k]+=Math.round((255-pixels[i+k])*coverage)
        }
      }
    }
  }
  const texture=new DataTexture(pixels,side,side)
  texture.name='Sky exposure at street, balcony and roof level'
  texture.magFilter=texture.minFilter=LinearFilter
  texture.needsUpdate=true
  return texture
}

export const diffuseSky=`
  #include <aomap_fragment>
  {
    vec3 upward=(vec4(nonPerturbedNormal,0.)*viewMatrix).xyz;
    vec4 streetCoverage=texture2D(skyMask,(districtPoint.xz+upward.xz*.82)/${side}.+.5);
    float above=districtPoint.y-72.*streetCoverage.w;
    float shade=mix(streetCoverage.r,streetCoverage.g,smoothstep(.0,6.,above));
    shade=mix(shade,streetCoverage.b,smoothstep(6.,18.,above))*(1.-smoothstep(18.,42.,above));
    // Sunlit plaster and timber still return warmer light onto neighbouring
    // walls. An overcast sky loses that colour and softens contrasts.
    float plaster=(1.-abs(upward.y))*(1.-afterDark)*(1.-skyCover);
    vec3 loss=mix(vec3(.67,.63,.58),vec3(.42,.51,.59),plaster);
    reflectedLight.indirectDiffuse*=1.-shade*loss;
    reflectedLight.indirectSpecular*=1.-shade*.27;
  }
`
