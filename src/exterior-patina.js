import * as T from 'three'
import {weathering} from './street-grit.js'

// One linear texture for all the buildings and street fittings. Rings and stone
// veins follow the same periodic field as the roughness of the varnish.
const textures=new WeakMap()
export function exteriorPatina(scene){
  if(textures.has(scene))return textures.get(scene)
  const size=256,data=new Uint8ClampedArray(size*size*4)
  let seed=8517
  const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  const field=weathering(size,random,[[64,43],[16,22],[4,11],[2,4]])
  for(let i=0;i<field.length;i++){
    const x=i%size,y=i>>8,n=field[i],dust=random()-.5
    const ring=y*Math.PI/8+Math.sin(x*Math.PI/64)*.78+n*.053
    const vein=Math.sin((3*x-y)*Math.PI/128+.063*n)
    data[i*4]=128+n+dust*141
    data[i*4+1]=128+.87*n+25*Math.sin(ring)+21*Math.sin(3*ring)+dust*39
    data[i*4+2]=167+.68*n-105*Math.exp(-10*Math.abs(vein))+dust*14
    data[i*4+3]=128+n
  }
  // Cross sections of beads and narrow tails in the rain. Wrap each
  // footprint across the texture border before mip filtering.
  for(let i=0;i<480;i++){
    const x=random()*size,y=random()*size,w=.65+random()**2*1.85,h=1.4+random()**5*22
    for(let j=-3;j<=h;j++)for(let k=-3;k<=3;k++){
      const u=(Math.floor(x)+k-x)/w,v=(Math.floor(y)+j-y)/(j>0?h:w)
      const inside=1-u*u-v*v
      if(inside<=0)continue
      const offset=((Math.floor(y)+j)&255)*size+((Math.floor(x)+k)&255)
      data[offset*4+3]+=220*u*inside
    }
  }
  const map=new T.DataTexture(new Uint8Array(data.buffer),size,size)
  map.name='Limewash, grain, veins and rain'
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  textures.set(scene,map)
  return map
}
