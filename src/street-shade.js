import {DataTexture,LinearFilter,LinearMipmapNearestFilter} from 'three'
import {width as side,depth,offset as half} from './light-grid.js'
import {height} from './street-surface.js'
import {bakeReturn,wallReturn} from './street-bounce.js'
import {solarBlocks} from './solar-blocks.js'

// A metre per pixel is sufficient for diffuse light. Keep the narrow contact
// shadow separate. RGB stores the fraction of sky blocked at three different
// heights above the street and A stores the local street elevation.
export function streetShade(walls,atlas){
  const rows=atlas ? depth+depth/4 : depth
  const pixels=new Uint8Array(4*side*rows)
  for(let z=-half;z<depth-half;z++)for(let x=-half;x<half;x++){
    const i=(z+half)*side+x+half
    pixels[i*4+3]=Math.round(Math.max(0,height(x+.5,z+.5))*255/72)
  }
  const radius=20
  for(const {min,max} of walls){
    const a=Math.max(-half,Math.floor(min.x-radius)),b=Math.min(half,Math.ceil(max.x+radius))
    const c=Math.max(-half,Math.floor(min.z-radius)),d=Math.min(depth-half,Math.ceil(max.z+radius))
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
  if(atlas)bakeReturn(pixels,walls,atlas)
  const texture=new DataTexture(pixels,side,rows)
  texture.name='Sky exposure and reflected street light'
  texture.magFilter=texture.minFilter=LinearFilter
  if(atlas){
    // Explicit LODs share one sampler. The original panels remain at
    // level zero, with no generated mipmaps or cross-level filtering.
    const mask=texture.image
    texture.mipmaps=[mask,solarBlocks(walls,mask),wallReturn(walls,mask)]
    texture.minFilter=LinearMipmapNearestFilter
  }
  texture.needsUpdate=true
  return texture
}

export const diffuseSky=`
  #include <aomap_fragment>
  {
    vec3 upward=(vec4(nonPerturbedNormal,0.)*viewMatrix).xyz;
    vec2 location=lightGridUV(districtPoint.xz+upward.xz*.82);
    vec4 streetCoverage=textureLod(skyMask,clamp(location,.001,.999)*vec2(1.,.8),0.);
    float above=districtPoint.y-72.*streetCoverage.w;
    float shade=mix(streetCoverage.r,streetCoverage.g,smoothstep(.0,6.,above));
    shade=mix(shade,streetCoverage.b,smoothstep(6.,18.,above))*(1.-smoothstep(18.,42.,above));
    vec3 loss=vec3(.67,.63,.58);
    reflectedLight.indirectDiffuse*=1.-shade*loss;
    reflectedLight.indirectSpecular*=1.-shade*.27;
    #if NUM_DIR_LIGHTS > 0
      // During a preset change blend its two panels. Once the clock is
      // running the moving light uses a single directional lookup instead.
      float strength=(1.-afterDark)*(1.-skyCover)*(1.-smoothstep(12.,23.,above));
      strength*=1.-smoothstep(.945,1.,2.*max(abs(location.x-.5),abs(location.y-.5)));
      if(strength>.001){
        float wall=0.,pavement=0.;
        if(districtCycle<1.){
          vec2 panel=clamp(location,.0032,.9968)*vec2(.25,.2)+vec2(0.,.8);
          vec4 incoming=vec4(0.);
          for(int b=0;b<2;b++){
            float gain=b==0?1.-presetHorizon:presetHorizon;
            if(gain>0.){
              vec4 low=textureLod(skyMask,panel,0.);
              if(above>1.15){
                vec4 high=textureLod(skyMask,panel+vec2(.25,0.),0.);
                low=mix(low,high,smoothstep(1.15,9.,above));
              }
              incoming+=gain*low;
            }
            panel.x+=.5;
          }
          vec2 toward=(incoming.gb*255.-128.)/127.;
          wall=max(0.,.4*incoming.r+.65*dot(toward,upward.xz));
          pavement=incoming.a;
        }
        if(districtCycle>0.){
          vec4 faces=textureLod(skyMask,location*vec2(1.,.8),2.);
          vec2 eastSouth=max(lightBearing.xz,vec2(0.));
          vec2 westNorth=max(-lightBearing.xz,vec2(0.));
          vec2 fromWestNorth=faces.rg*eastSouth,fromEastSouth=faces.ba*westNorth;
          // Opposing walls screen the lower floors when the sun is low.
          float blocked=dot(faces.rg,westNorth)+dot(faces.ba,eastSouth);
          float exposed=1.-smoothstep(.025,.55,blocked);
          float flux=dot(fromWestNorth+fromEastSouth,vec2(.4))+.52*dot(fromEastSouth-fromWestNorth,upward.xz);
          wall=mix(wall,max(0.,flux)*(.4+.6*exposed),districtCycle);
          pavement=mix(pavement,lightBearing.y*exposed,districtCycle);
        }
        float paving=pavement*(.5-.5*upward.y)*(1.-smoothstep(1.,10.,above));
        vec3 light=vec3(.589,.515,.446)*wall+vec3(.171,.162,.154)*paving;
        reflectedLight.indirectDiffuse+=strength*diffuseColor.rgb*light*
          directionalLights[0].color*RECIPROCAL_PI;
      }
    #endif
  }
`
