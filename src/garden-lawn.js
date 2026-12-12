import * as T from 'three'
import {gardenTone} from './garden-ground.js'
import {driveHalfWidth,pathCenter,terraces,windingCenter} from './street-surface.js'

// Two small opaque meshes. The roots sit below the grass surface, with
// wider outer blades bowing away from the new growth in the centre.
function plantGeometry(flowers){
  const geometry=new T.InstancedBufferGeometry()
  const positions=[],colors=[],normals=[],indices=[]
  function vertex(x,y,z,shade){
    positions.push(x,y,z)
    normals.push(x*3,1,z*3)
    colors.push(...shade)
    return positions.length/3-1
  }
  function leaf(x,z,angle,h,spread,w,bent){
    const c=Math.cos(angle),s=Math.sin(angle)
    function point(r,y,d,t){
      return vertex(x+c*r-s*d,y,z+s*r+c*d,[t,t,.89*t])
    }
    const l=point(0,-.012,w,.22),r=point(0,-.012,-w,.22)
    const tip=point(spread,h,.005,1.66)
    if(!bent){
      indices.push(l,r,tip)
      return
    }
    const a=point(.31*spread,h*.7,w*.74,.95)
    const b=point(.31*spread,h*.7,-w*.74,.95)
    indices.push(l,r,a,a,r,b,a,b,tip)
  }
  if(flowers){
    const stem=[.074,.175,.023],gold=[1,.51,.021],cream=[.94,.91,.78]
    for(const sign of [-1,1]){
      const i=vertex(-.003,-.014,sign*.003,stem)
      vertex(.003,-.014,-sign*.003,stem)
      vertex(.019,.171,sign*.003,stem)
      vertex(.025,.171,-sign*.003,stem)
      indices.push(i,i+1,i+2,i+2,i+1,i+3)
      leaf(0,0,sign*1.4,.07,.051,.011,true)
    }
    // A cupped corolla around a raised pollen disc. Lean the head off
    // the horizontal so the petals also show in low tracking shots.
    const centre=vertex(.022,.179,0,gold)
    function petal(angle,r,lift,color){
      const x=Math.cos(angle)*r
      return vertex(.022+x,.171+lift+x*.47,Math.sin(angle)*r,color)
    }
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5
      const l=petal(a-.3142,.009,0,gold),r=petal(a+.3142,.009,0,gold)
      const h=.003+.004*Math.sin(3*a)
      const p=petal(a-.24,.03,h,cream),q=petal(a+.24,.03,h,cream)
      indices.push(centre,l,r,l,r,p,p,r,q)
    }
  }else{
    for(let i=0;i<10;i++){
      const a=i*2.4,r=.009+.006*i
      leaf(Math.cos(a)*r,Math.sin(a)*r,a+.39,.134-.006*i+.016*Math.sin(i*5),
        .025+.004*i,.009+.002*Math.cos(i),i>=7)
    }
  }
  for(const [key,values] of [['position',positions],['normal',normals],['color',colors]])
    geometry.setAttribute(key,new T.Float32BufferAttribute(values,3))
  geometry.setIndex(indices)
  return geometry
}

const stride=12
function lawnBatch(scene,flowers,clock,range){
  const geometry=plantGeometry(flowers)
  const capacity=flowers?480:6400
  geometry.instanceCount=0
  const data=new T.InstancedInterleavedBuffer(new Float32Array(capacity*stride),stride)
  data.setUsage(T.DynamicDrawUsage)
  for(const [name,offset] of [['root',0],['turnSlope',4],['tintRange',8]])
    geometry.setAttribute(name,new T.InterleavedBufferAttribute(data,4,offset))
  const material=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
  if(flowers)material.defines={DAISY:1}
  material.onBeforeCompile=shader=>{
    shader.uniforms.lawnTime=clock
    shader.uniforms.lawnRange=range
    shader.uniforms.lawnWet=scene.userData.weather?.wet??{value:0}
    shader.vertexShader=`
      uniform float lawnTime,lawnRange,lawnWet;
      attribute vec4 root,turnSlope,tintRange;
    `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      vec2 dir=turnSlope.xy;
      mat2 yaw=mat2(dir,vec2(-dir.y,dir.x));
      objectNormal.xz=yaw*objectNormal.xz-turnSlope.zw;
      #ifdef DAISY
        if(position.y<.1 && color.r>.2)vColor.rgb*=tintRange.rgb;
      #else
        vColor.rgb*=tintRange.rgb;
      #endif
      vColor.rgb*=1.-.23*lawnWet;
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float reach=tintRange.w*lawnRange;
      float scale=root.w*(1.-smoothstep(.71*reach,reach,distance(cameraPosition,root.xyz)));
      float phase=dot(root.xz,vec2(.94,.53))+lawnTime*1.86;
      float sway=.099*sin(phase)+.045*sin(phase*2.13+dir.y);
      transformed.xz=yaw*position.xz+vec2(1.,.44)*sway*max(position.y,0.);
      transformed.y+=dot(transformed.xz,turnSlope.zw);
      transformed=root.xyz+scale*transformed;
    `)
    // These are upward-facing canopy normals, shared by both sides of
    // each ribbon. Keep the sun consistent when circling a clump.
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal*=faceDirection;
    `)
  }
  const mesh=new T.Mesh(geometry,material)
  mesh.name=flowers?'Lawn daisies':'Hillside grass'
  mesh.frustumCulled=false
  mesh.receiveShadow=true
  mesh.visible=false
  scene.add(mesh)
  const previous=[]
  return function update(tiles){
    let count=0,slot=0,changed=false
    const limit=Math.round(capacity*range.value)
    for(const tile of tiles){
      const batch=flowers?tile.flowers:tile.blades
      if(!batch)continue
      const d=tile.distance/range.value
      let n=0
      while(n<batch.array.length && batch.array[n+11]>d)n+=stride
      n=Math.min(n,(limit-count)*stride)
      if(!n)continue
      if(previous[slot]!==batch || batch.length!==n || changed){
        data.array.set(batch.array.subarray(0,n),count*stride)
        previous[slot]=batch
        batch.length=n
        changed=true
      }
      slot++
      count+=n/stride
      if(count===limit)break
    }
    previous.length=slot
    geometry.instanceCount=count
    mesh.visible=count>0
    if(changed){
      data.clearUpdateRanges()
      data.addUpdateRange(0,count*stride)
      data.needsUpdate=true
    }
  }
}

const green=new T.Color(0x405a30),summer=new T.Color(0x6c833d),dry=new T.Color(0xac9759)
const tint=new T.Color()

// Each three-metre square has a stable seed. Populate it only on approach.
// Store longest-lived tufts first so distant tiles use a short prefix.
function sow(tile,height){
  const {x,z,a,b}=tile
  let seed=tile.seed
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const walls=terraces.filter(w=>w.left<x+3.2 && w.right>x-.2 && w.front<z+3.2 && w.back>z-.2)
  function plant(out,u,v,size,reach,radius){
    const path=a<0?windingCenter(v):pathCenter(a,v-b)
    const span=(a<0?driveHalfWidth:2)+.18
    if(Math.abs(u-path)<span+radius*(a<0?2:3.1))return
    if(Math.max(Math.abs(u-a),Math.abs(v-b))+radius>=18)return
    if(walls.some(w=>u>w.left-radius && u<w.right+radius && v>w.front-radius && v<w.back+radius))return
    const angle=random()*Math.PI*2
    const tone=gardenTone(u,v)
    tint.copy(summer).lerp(tone<.5?green:dry,Math.abs(2*tone-1)).multiplyScalar(.78+random()*.58)
    const y=height(u,v)
    out.push(u,y+.16,v,size,Math.cos(angle),Math.sin(angle),
      (height(u+.2,v)-y)*5,(height(u,v+.2)-y)*5,tint.r,tint.g,tint.b,reach)
  }
  const blades=[]
  const sx=random(),sz=random()
  // A jittered low-discrepancy sequence covers the whole tile even when
  // only the first few tufts are visible. Vary the cut in broad patches.
  for(let i=0;i<180;i++){
    const u=x+3*((sx+i*.75487767+random()*.09)%1)
    const v=z+3*((sz+i*.56984029+random()*.09)%1)
    const size=.76+random()*.41+.18*Math.sin(u*1.8+Math.sin(v*3.2))
    const reach=4+24/(1+.104*i)
    plant(blades,u,v,size,reach,.15*size)
  }
  tile.blades={array:new Float32Array(blades)}
  if(random()<.44){
    const flowers=[]
    const cx=x+.72+random()*1.56,cz=z+.72+random()*1.56
    for(let i=0;i<12;i++){
      const r=.05+random()**1.5*.63,angle=random()*Math.PI*2
      plant(flowers,cx+Math.cos(angle)*r,cz+Math.sin(angle)*r,.63+random()*.61,28-i*.77,.11)
    }
    tile.flowers={array:new Float32Array(flowers)}
  }
}

export function gardenLawn(scene,height){
  const clock={value:0},range={value:1}
  const grass=lawnBatch(scene,false,clock,range)
  const daisies=lawnBatch(scene,true,clock,range)
  const tiles=[],visible=[],view=new T.Frustum(),matrix=new T.Matrix4()
  for(const a of [-30,30])for(const b of [-30,-90]){
    for(let x=a-18;x<a+18;x+=3)for(let z=b-18;z<b+18;z+=3){
      const y=height(x+1.5,z+1.5)+.16
      const box=new T.Box3(new T.Vector3(x-.25,y-.8,z-.25),new T.Vector3(x+3.25,y+1,z+3.25))
      tiles.push({x,z,a,b,box,seed:Math.imul(tiles.length+1,2654435761)})
    }
  }
  return function update(camera,time=0){
    clock.value=time
    range.value=scene.userData.graphics?.name==='air' ? .67 : 1
    camera.updateMatrixWorld()
    view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    visible.length=0
    for(const tile of tiles){
      tile.distance=tile.box.distanceToPoint(camera.position)
      if(tile.distance>=28*range.value || !view.intersectsBox(tile.box))continue
      if(!tile.blades)sow(tile,height)
      visible.push(tile)
    }
    visible.sort((a,b)=>a.distance-b.distance)
    grass(visible)
    daisies(visible)
  }
}
