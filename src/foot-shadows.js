import * as T from 'three'

// One little patch of the actual walking surface per actor. Carry each
// surface point in both shoe frames so the heel can lift independently
// of the toe, including on a banked street. Dimensions match person.js.
function contactMaterial(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,premultipliedAlpha:true,blending:T.MultiplyBlending,
    uniforms:{bodyShade:{value:.10}},
    vertexShader:`
      attribute vec3 leftSole,rightSole,body;
      varying vec3 l,r,torso;
      void main(){
        l=leftSole;
        r=rightSole;
        torso=body;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 l,r,torso;
      uniform float bodyShade;
      float shoe(vec3 p){
        // Rounded ends, a narrow instep, and a slight upturn at the toe.
        float tip=smoothstep(.141,.209,-p.z);
        float gap=p.y+.086-.012*tip;
        float along=max(0.,abs(p.z+.054)-.079);
        float arch=1.-smoothstep(.0,.063,abs(p.z+.034));
        float width=p.x*(1.+.13*arch);
        float d2=width*width+along*along;
        float seal=1.-smoothstep(.0022,.012,d2+3.8*gap*gap);
        float soft=max(0.,1.-(d2+gap*gap*1.48)/.053);
        return .48*seal+.18*soft*soft;
      }
      void main(){
        float core=max(0.,1.-dot(torso.xy,torso.xy));
        float open=(1.-shoe(l))*(1.-shoe(r))*(1.-bodyShade*core*core);
        // Attenuate the pavement and its reflection together. Convert the
        // multiplier for Air's sRGB target, keeping Max in linear light.
        gl_FragColor=vec4(vec3(mix(1.,open,torso.z)),1.);
        #include <colorspace_fragment>
      }`
  })
}

// A square metre around a walker can cross a raised curb. Put independent
// rows just to either side of its lip and leave the intervening slit open.
// At a lowered crossing both rows simply follow the ramp.
function cuts(out,center,left,right,scale,alongZ){
  const reach=Math.max(Math.abs(left-center),Math.abs(right-center))
  const extent=Math.max(.54*scale,reach+.39*scale)
  const street=Math.round(center/60)*60
  const curb=street+(center<street?-8:8)
  const edge=alongZ&&Math.abs(center+286)<=extent ? -286 : curb
  const split=Math.abs(edge-center)<=extent
  let n=0
  for(let i=-2;i<=2;i++){
    const p=center+i*extent*.5
    if(!split||Math.abs(p-edge)>.0005)out[n++]=p
  }
  if(split){
    let j=n
    while(j&&out[j-1]>edge){
      out[j+1]=out[j-1]
      j--
    }
    out[j]=edge-.00025
    out[j+1]=edge+.00025
    n+=2
  }
  return n
}

export function footShadows(scene,player,crowd,ground){
  // Reserve room for 7 x 7 samples per patch, including both curb splits.
  // The district has only a handful of actors within range at one time.
  const limit=48
  const vertices=new T.InterleavedBuffer(new Float32Array(limit*49*12),12)
  const indices=new T.BufferAttribute(new Uint16Array(limit*36*6),1)
  vertices.setUsage(T.DynamicDrawUsage)
  indices.setUsage(T.DynamicDrawUsage)
  const geometry=new T.BufferGeometry()
  for(const [i,key] of ['position','leftSole','rightSole','body'].entries())
    geometry.setAttribute(key,new T.InterleavedBufferAttribute(vertices,3,i*3))
  geometry.setIndex(indices)
  const mesh=new T.Mesh(geometry,contactMaterial())
  mesh.name='Walking contact shadows'
  mesh.visible=mesh.frustumCulled=false
  mesh.renderOrder=-1
  scene.add(mesh)

  const rigs=new WeakMap()
  const xs=new Float64Array(7),zs=new Float64Array(7)
  const left=new T.Matrix4(),right=new T.Matrix4()
  const point=new T.Vector3(),eye=new T.Vector3()
  let vertexCount,indexCount,range,opacity
  function add(root){
    if(!root?.visible||root.parent!==scene||root.userData.rail||vertexCount+49>vertices.count)return
    const distance=root.position.distanceToSquared(eye)
    if(distance>=range*range)return
    const {x,y,z}=root.position
    const lift=y-ground(x,z)
    if(lift>.62)return
    let rig=rigs.get(root)
    if(!rig){
      rig={left:root.getObjectByName('foot-1'),right:root.getObjectByName('foot1'),
        hips:root.getObjectByName('hips')}
      rigs.set(root,rig)
    }
    if(!rig.left?.visible||!rig.right?.visible||!rig.hips?.visible)return
    // The renderer updates the full scene later. Refresh just these two
    // chains now, including the animated parents of the ankles.
    rig.left.updateWorldMatrix(true,false)
    rig.right.updateWorldMatrix(true,false)
    left.copy(rig.left.matrixWorld).invert()
    right.copy(rig.right.matrixWorld).invert()
    const hips=rig.hips.matrixWorld.elements,scale=root.scale.y
    const a=rig.left.matrixWorld.elements,b=rig.right.matrixWorld.elements
    const nx=cuts(xs,x,a[12],b[12],scale,false)
    const nz=cuts(zs,z,a[14],b[14],scale,true)
    const d=Math.sqrt(distance)
    const fog=scene.fog
    const haze=fog?.isFog?T.MathUtils.smoothstep(d,fog.near,fog.far):0
    const strength=opacity*(1-haze)*(1-T.MathUtils.smoothstep(d,.66*range,range))
      *(1-T.MathUtils.smoothstep(lift,.055,.62))
    const data=vertices.array,order=indices.array
    for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
      const u=xs[i],v=zs[j],h=ground(u,v),start=vertexCount*12
      // Evaluate contact at the true surface. Raise only the rasterized
      // footprint enough to clear the rail heads and raised road paint.
      point.set(u,h+.017,v).toArray(data,start)
      point.set(u,h,v).applyMatrix4(left).toArray(data,start+3)
      point.set(u,h,v).applyMatrix4(right).toArray(data,start+6)
      data[start+9]=(u-hips[12])/(.48*scale)
      data[start+10]=(v-hips[14])/(.5*scale)
      data[start+11]=strength
      if(i&&j&&u-xs[i-1]>.0006&&v-zs[j-1]>.0006){
        const back=vertexCount-nx
        order[indexCount++]=back-1
        order[indexCount++]=vertexCount-1
        order[indexCount++]=back
        order[indexCount++]=back
        order[indexCount++]=vertexCount-1
        order[indexCount++]=vertexCount
      }
      vertexCount++
    }
  }

  function upload(buffer,n){
    buffer.clearUpdateRanges()
    buffer.addUpdateRange(0,n)
    buffer.needsUpdate=true
  }
  return function update(camera,hidePlayer){
    const {weather,graphics}=scene.userData
    camera.getWorldPosition(eye)
    range=graphics?.name==='air'?29:37
    opacity=1-.12*(weather?.wet?.value??0)
    mesh.material.uniforms.bodyShade.value=.098+.052*(weather?.cloud?.value??0)
    vertexCount=indexCount=0
    if(!hidePlayer)add(player)
    for(const actor of crowd)if(!actor.seated&&!actor.stun)add(actor.obj)
    mesh.visible=indexCount>0
    geometry.setDrawRange(0,indexCount)
    if(indexCount){
      upload(vertices,vertexCount*12)
      upload(indices,indexCount)
    }
  }
}
