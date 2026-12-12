// Installed only for an opt-in diagnostic recording. Use the same boundaries
// as renderer.render(), including any internal shadow and environment work.
function classify(scene,camera,target,world,main){
  if(camera.name==='Water reflection')return 'water'
  if(camera.name==='Wet pavement')return 'pavement'
  if(target?.isWebGLCubeRenderTarget)return 'reflections'
  if(scene===world)return camera===main?'scene':'mirror'
  if(camera.isOrthographicCamera)return target?'glow':'finish'
  return 'other'
}

function stats(){
  return {samples:0,total:0,peak:0}
}
function add(stats,ms){
  stats.samples++
  stats.total+=ms
  stats.peak=Math.max(stats.peak,ms)
}
function summary(stats){
  if(!stats.samples)return null
  return {...stats,mean:stats.total/stats.samples}
}

// An elapsed query cannot nest. Sample each kind independently so intermittent
// mirrors and cube captures can be measured even when their cadences differ.
function timer(gl){
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const pending=[]
  const report={supported:!!ext,stride:17,issued:0,skipped:0,discarded:0,disjointEvents:0}
  let enabled=!!ext
  function discard(){
    for(const {query} of pending)gl.deleteQuery(query)
    report.discarded+=pending.length
    pending.length=0
  }
  function poll(){
    if(!pending.length)return
    if(gl.getParameter(ext.GPU_DISJOINT_EXT)){
      report.disjointEvents++
      discard()
      return
    }
    while(pending.length){
      const {query,samples}=pending[0]
      if(!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))break
      const ns=gl.getQueryParameter(query,gl.QUERY_RESULT)
      if(Number.isFinite(ns)&&ns>=0)add(samples,ns/1e6)
      else report.discarded++
      gl.deleteQuery(query)
      pending.shift()
    }
  }
  function start(pass){
    if(!enabled || pass.renders%report.stride)return
    if(pending.length>=32 || gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)){
      report.skipped++
      return
    }
    const query=gl.createQuery()
    if(!query){report.skipped++;return}
    gl.beginQuery(ext.TIME_ELAPSED_EXT,query)
    report.issued++
    return query
  }
  function end(query,pass){
    if(!query)return
    gl.endQuery(ext.TIME_ELAPSED_EXT)
    pending.push({query,samples:pass.gpuMs})
  }
  return {start,end,poll,discard,
    lost(){ enabled=false;discard() },
    snapshot:()=>({...report,pending:pending.length})}
}

// Bytes per texel of sized internal formats used by the WebGL 2 renderer.
// Depth24 is three logical bytes. A driver may pad it to four or compress it.
function texelSizes(gl){
  const sizes=new Map()
  const formats={
    1:'R8 R8I R8UI R8_SNORM STENCIL_INDEX8',
    2:'RG8 RG8I RG8UI RG8_SNORM R16F R16I R16UI RGB565 RGBA4 RGB5_A1 DEPTH_COMPONENT16',
    3:'RGB8 SRGB8 RGB8I RGB8UI RGB8_SNORM DEPTH_COMPONENT24',
    4:'RGBA8 SRGB8_ALPHA8 RGBA8I RGBA8UI RGBA8_SNORM R32F R32I R32UI RG16F RG16I RG16UI RGB10_A2 RGB10_A2UI RGB9_E5 R11F_G11F_B10F DEPTH_COMPONENT32F DEPTH24_STENCIL8',
    6:'RGB16F RGB16I RGB16UI',
    8:'RGBA16F RGBA16I RGBA16UI RG32F RG32I RG32UI DEPTH32F_STENCIL8',
    12:'RGB32F RGB32I RGB32UI',
    16:'RGBA32F RGBA32I RGBA32UI'
  }
  for(const [bytes,names] of Object.entries(formats)){
    for(const name of names.split(' '))if(gl[name]!==undefined)sizes.set(gl[name],Number(bytes))
  }
  return sizes
}

// Count actual storage requests by GL handle. A shared Three.js geometry,
// sampler or depth attachment may occur in several scenes and passes.
function storage(gl,hook){
  const sizes=texelSizes(gl)
  const empty=()=>({bufferBytes:0,textureBytes:0,targetTextureBytes:0,renderbufferBytes:0,totalBytes:0})
  let live=empty(),peak=empty(),allocations=new WeakMap()
  let unknownAllocations=0,implicitMultisampling=false
  const buffers=new Map(),textures=new Map()
  let unit=gl.TEXTURE0,renderbuffer
  function account(item,key,bytes){
    if(!Number.isFinite(bytes)||bytes<0){unknownAllocations++;return}
    if(item.key)live[item.key]-=item.bytes
    live.totalBytes+=bytes-(item.bytes||0)
    live[key]+=bytes
    item.key=key
    item.bytes=bytes
    if(live.totalBytes>=peak.totalBytes)peak={...live}
  }
  function allocate(handle,key,bytes){
    if(!handle){unknownAllocations++;return}
    const item=allocations.get(handle)??{}
    allocations.set(handle,item)
    account(item,key,bytes)
  }
  function release(handle){
    const item=allocations.get(handle)
    if(item?.key)account(item,item.key,0)
    allocations.delete(handle)
  }
  function observe(name,track,object=gl){
    hook(object,name,original=>function(){
      const result=original.apply(this,arguments)
      track.apply(null,arguments)
      return result
    })
  }
  for(const kind of ['Buffer','Texture','Renderbuffer'])observe('delete'+kind,release)
  // Three binds each attribute or index immediately before bufferData.
  observe('bindBuffer',(target,b)=>buffers.set(target,b))
  observe('bufferData',(target,source,usage,offset=0,length=0)=>{
    const stride=source?.BYTES_PER_ELEMENT??1
    const bytes=typeof source==='number'?source:
      length?length*stride:source?.byteLength-offset*stride
    allocate(buffers.get(target),'bufferBytes',bytes)
  })
  observe('bindRenderbuffer',(target,b)=>{renderbuffer=b})
  const samples=(target,n,format,w,h)=>
    allocate(renderbuffer,'renderbufferBytes',sizes.get(format)*w*h*Math.max(1,n))
  observe('renderbufferStorage',(target,format,w,h)=>samples(target,1,format,w,h))
  observe('renderbufferStorageMultisample',samples)

  const cube=gl.TEXTURE_CUBE_MAP
  const face=t=>t>=gl.TEXTURE_CUBE_MAP_POSITIVE_X&&t<=gl.TEXTURE_CUBE_MAP_NEGATIVE_Z
  const binding=t=>unit*65536+(face(t)?cube:t)
  observe('activeTexture',value=>{unit=value})
  observe('bindTexture',(target,t)=>textures.set(binding(target),t))
  function attachment(handle){
    const item=allocations.get(handle)
    if(item?.key==='textureBytes')account(item,'targetTextureBytes',item.bytes)
  }
  observe('framebufferTexture2D',(target,slot,t,handle)=>attachment(handle))
  observe('framebufferTextureLayer',(target,slot,handle)=>attachment(handle))
  const ms=gl.getExtension('WEBGL_multisampled_render_to_texture')
  if(ms){
    observe('renderbufferStorageMultisampleEXT',samples,ms)
    observe('framebufferTexture2DMultisampleEXT',(target,slot,t,handle)=>{
      implicitMultisampling=true
      attachment(handle)
    },ms)
  }
  function bytesAt(level,base){
    const {w,h,d,volume,bytes}=base
    return Math.max(1,w>>level)*Math.max(1,h>>level)*(volume?Math.max(1,d>>level):d)*bytes
  }
  function image(target,level,format,w,h,d=1,levels=0){
    const handle=textures.get(binding(target)),bytes=sizes.get(format)
    if(!handle||!bytes||!Number.isFinite(w*h*d)){unknownAllocations++;return}
    const item=allocations.get(handle)??{}
    allocations.set(handle,item)
    const base={w,h,d,volume:target===gl.TEXTURE_3D,bytes}
    if(levels){
      let total=0
      for(let i=0;i<levels;i++)total+=bytesAt(i,base)
      account(item,item.key??'textureBytes',total*(target===cube?6:1))
      return
    }
    // Mutable render targets define cube faces and levels separately.
    item.images??=new Map()
    if(!level)item.base=base
    const key=target*256+level
    const before=item.images.get(key)??0,after=bytesAt(0,base)
    item.images.set(key,after)
    account(item,item.key??'textureBytes',(item.bytes??0)+after-before)
  }
  observe('texStorage2D',(t,n,f,w,h)=>image(t,0,f,w,h,1,n))
  observe('texStorage3D',(t,n,f,w,h,d)=>image(t,0,f,w,h,d,n))
  observe('texImage3D',(t,l,f,w,h,d)=>image(t,l,f,w,h,d))
  observe('texImage2D',function(t,l,f,w,h,source){
    if(arguments.length===6){
      w=source?.videoWidth||source?.naturalWidth||source?.width
      h=source?.videoHeight||source?.naturalHeight||source?.height
    }
    image(t,l,f,w,h)
  })
  observe('generateMipmap',t=>{
    const item=allocations.get(textures.get(binding(t)))
    if(!item?.base)return // Immutable textures already reserved the full chain.
    const {w,h,d,volume}=item.base
    const last=Math.floor(Math.log2(Math.max(w,h,volume?d:1)))
    let total=0
    for(let level=0;level<=last;level++){
      const size=bytesAt(level,item.base)
      for(let j=0;j<(t===cube?6:1);j++){
        const target=t===cube?gl.TEXTURE_CUBE_MAP_POSITIVE_X+j:t
        item.images.set(target*256+level,size)
        total+=size
      }
    }
    account(item,item.key,total)
  })
  for(const name of ['compressedTexImage2D','compressedTexImage3D','copyTexImage2D']){
    observe(name,()=>{unknownAllocations++})
  }
  return {
    lost(){
      live=empty()
      allocations=new WeakMap()
      textures.clear()
      buffers.clear()
      renderbuffer=null
      unit=gl.TEXTURE0
    },
    snapshot:()=>({estimate:'Observed WebGL storage requests only',current:{...live},peak:{...peak},
      unknownAllocations,implicitMultisampling,
      excludes:['Default framebuffer','Pre-profile and unknown allocations','Driver overhead, padding and compression','Implicit multisample storage']})
  }
}

export function createGpuProfile(renderer,world,main){
  const gl=renderer.getContext()
  const restore=[],blockedHooks=[]
  function hook(object,key,wrap){
    const original=object[key]
    if(typeof original!=='function')return
    const replacement=wrap(original)
    const own=Object.getOwnPropertyDescriptor(object,key)
    try {
      object[key]=replacement
      if(object[key]!==replacement){blockedHooks.push(key);return}
    } catch {
      blockedHooks.push(key)
      return
    }
    restore.push(()=>{
      if(object[key]!==replacement)return
      if(own)Object.defineProperty(object,key,own)
      else delete object[key]
    })
  }
  const memory=storage(gl,hook),gpu=timer(gl)
  const passes=new Map(),cpu=stats()
  let frames=0,drawing=false,inside=false,contextLost=false,final
  function lost(){
    contextLost=true
    gpu.lost()
    memory.lost()
  }
  renderer.domElement.addEventListener('webglcontextlost',lost)

  hook(renderer,'render',render=>function(scene,camera){
    // Internal renderer.render calls (e.g. PMREM) belong to the outer pass.
    if(!drawing||inside)return render.apply(this,arguments)
    const name=classify(scene,camera,this.getRenderTarget(),world,main)
    if(!passes.has(name))passes.set(name,{
      frames:0,renders:0,calls:0,triangles:0,lines:0,points:0,
      peakCalls:0,peakTriangles:0,cpuMs:stats(),gpuMs:stats()
    })
    const pass=passes.get(name)
    if(pass.lastFrame!==frames){
      pass.lastFrame=frames
      pass.frames++
      pass.frameCalls=pass.frameTriangles=0
    }
    const counters=this.info.render
    const {calls,triangles,lines,points}=counters
    const query=gpu.start(pass)
    const start=performance.now()
    inside=true
    try {
      return render.apply(this,arguments)
    } finally {
      const elapsed=performance.now()-start
      inside=false
      gpu.end(query,pass)
      add(pass.cpuMs,elapsed)
      pass.renders++
      pass.calls+=counters.calls-calls
      pass.triangles+=counters.triangles-triangles
      pass.lines+=(counters.lines??0)-(lines??0)
      pass.points+=(counters.points??0)-(points??0)
      pass.frameCalls+=counters.calls-calls
      pass.frameTriangles+=counters.triangles-triangles
      pass.peakCalls=Math.max(pass.peakCalls,pass.frameCalls)
      pass.peakTriangles=Math.max(pass.peakTriangles,pass.frameTriangles)
    }
  })
  function wrap(draw){
    return function(){
      if(final||drawing)return draw.apply(this,arguments)
      gpu.poll()
      const reset=renderer.info.autoReset
      renderer.info.autoReset=false
      drawing=true
      frames++
      const start=performance.now()
      try {
        return draw.apply(this,arguments)
      } finally {
        add(cpu,performance.now()-start)
        drawing=false
        renderer.info.autoReset=reset
      }
    }
  }
  function snapshot(){
    if(final)return final
    const result={}
    for(const [name,pass] of passes){
      const {lastFrame,frameCalls,frameTriangles,cpuMs,gpuMs,...counts}=pass
      result[name]={...counts,cpuMs:summary(cpuMs),gpuMs:summary(gpuMs)}
    }
    return {frames,contextLost,cpuMs:summary(cpu),passes:result,gpu:gpu.snapshot(),
      memory:{...memory.snapshot(),blockedHooks:[...blockedHooks]}}
  }
  function finish(){
    if(final)return final
    gpu.poll()
    final=snapshot()
    // Pending samples remain identified in the report, never block for them.
    gpu.discard()
    renderer.domElement.removeEventListener('webglcontextlost',lost)
    for(const undo of restore)undo()
    restore.length=0
    return final
  }
  return {wrap,snapshot,finish}
}
