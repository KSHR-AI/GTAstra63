import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGpuProfile} from '../src/gpu-profile.js'

function setup(timers=false,prepare=()=>{}){
  const timer={TIME_ELAPSED_EXT:7,GPU_DISJOINT_EXT:8}
  const gl={
    TEXTURE0:33984,TEXTURE_2D:3553,TEXTURE_3D:32879,TEXTURE_2D_ARRAY:35866,
    TEXTURE_CUBE_MAP:34067,TEXTURE_CUBE_MAP_POSITIVE_X:34069,TEXTURE_CUBE_MAP_NEGATIVE_Z:34074,
    RGBA8:11,RGBA16F:12,DEPTH_COMPONENT24:13,R8:14,
    QUERY_RESULT_AVAILABLE:3,QUERY_RESULT:4,CURRENT_QUERY:5,queries:[],
    getExtension(name){return timers&&name==='EXT_disjoint_timer_query_webgl2'?timer:null},
    getQuery(){return this.active},
    createQuery(){const q={};this.queries.push(q);return q},
    beginQuery(type,q){assert.equal(type,timer.TIME_ELAPSED_EXT);assert.ok(!this.active);this.active=q},
    endQuery(){this.active=null},
    getParameter(type){assert.equal(type,timer.GPU_DISJOINT_EXT);return this.disjoint},
    getQueryParameter(q,type){
      if(type===this.QUERY_RESULT_AVAILABLE)return q.ready
      assert.equal(type,this.QUERY_RESULT)
      assert.ok(q.ready,'never request an unavailable result')
      return q.ns
    },
    deleteQuery(q){assert.ok(!q.deleted);q.deleted=true},
    bindBuffer(){},bufferData(){},deleteBuffer(){},bindTexture(){},activeTexture(){},
    texStorage2D(){},texStorage3D(){},texImage2D(){},generateMipmap(){},deleteTexture(){},
    bindRenderbuffer(){},renderbufferStorage(){},renderbufferStorageMultisample(){},
    framebufferTexture2D(){},deleteRenderbuffer(){}
  }
  const world={},camera={}
  const renderer={
    getContext:()=>gl,domElement:new EventTarget(),getRenderTarget(){return this.target},
    info:{autoReset:true,render:{calls:0,triangles:0,lines:0,points:0}},
    render(scene,cam){
      if(scene.nested)this.render({},cam)
      this.info.render.calls+=2
      this.info.render.triangles+=19
      this.info.render.lines++
      if(scene.fail)throw Error('Render failed')
      return cam
    }
  }
  const original=renderer.render,bindTexture=gl.bindTexture
  prepare(gl)
  const profile=createGpuProfile(renderer,world,camera)
  return {renderer,gl,world,camera,profile,original,bindTexture}
}

test('pass totals reconcile to the renderer including repeated draws and nested work',()=>{
  const {renderer,world,camera,profile,original,gl,bindTexture}=setup()
  const quad={isOrthographicCamera:true}
  world.nested=true
  const draw=profile.wrap(function(){
    renderer.target={isWebGLCubeRenderTarget:true}
    for(let i=0;i<6;i++)renderer.render({},{})
    renderer.target={}
    renderer.render(world,{})
    renderer.render(world,{name:'Water reflection'})
    renderer.render({},{name:'Wet pavement'})
    renderer.render(world,camera)
    for(let i=0;i<3;i++)renderer.render({},quad)
    renderer.target=null
    return renderer.render({},quad)
  })
  assert.equal(draw(),quad)
  const first=profile.snapshot()
  draw()
  const result=profile.finish()
  assert.equal(first.frames,1)
  assert.equal(result.cpuMs.samples,2)
  const {reflections,mirror,water,scene,glow,finish}=result.passes
  assert.deepEqual([reflections,mirror,water,scene,glow,finish].map(p=>p.renders),[12,2,2,2,6,2])
  assert.equal(result.passes.pavement.renders,2)
  assert.equal(reflections.peakCalls,12)
  assert.equal(glow.peakTriangles,57)
  assert.equal(scene.calls,8)
  assert.equal(scene.frames,2)
  assert.equal(scene.cpuMs.samples,2)
  assert.equal(scene.gpuMs,null)
  assert.equal(result.gpu.supported,false)
  for(const key of ['calls','triangles','lines','points']){
    assert.equal(Object.values(result.passes).reduce((n,p)=>n+p[key],0),renderer.info.render[key])
  }
  assert.equal(renderer.info.autoReset,true)
  assert.equal(renderer.render,original)
  assert.equal(gl.bindTexture,bindTexture)
  draw()
  assert.deepEqual(profile.finish(),result)
  assert.deepEqual(JSON.parse(JSON.stringify(result)),result)
})

test('asynchronous GPU samples exclude disjoint periods and never wait for the last frame',()=>{
  const {gl,renderer,world,camera,profile}=setup(true)
  const draw=profile.wrap(()=>renderer.render(world,camera))
  draw()
  draw()
  assert.equal(profile.snapshot().passes.scene.gpuMs,null)
  Object.assign(gl.queries[0],{ready:true,ns:3250000})
  draw()
  assert.equal(profile.snapshot().passes.scene.gpuMs.mean,3.25)
  for(let i=4;i<=18;i++)draw()
  Object.assign(gl.queries[1],{ready:true,ns:90000000})
  gl.disjoint=true
  draw()
  gl.disjoint=false
  for(let i=20;i<=35;i++)draw()
  const result=profile.finish()
  assert.equal(result.passes.scene.gpuMs.samples,1)
  assert.equal(result.gpu.pending,1)
  assert.equal(result.gpu.disjointEvents,1)
  assert.equal(result.gpu.discarded,1)
  assert.ok(gl.queries.every(q=>q.deleted))
})

test('context loss and rendering exceptions leave the renderer usable',()=>{
  const {gl,renderer,world,camera,profile}=setup(true)
  const draw=profile.wrap(()=>renderer.render(world,camera))
  world.fail=true
  assert.throws(draw,/Render failed/)
  assert.equal(gl.active,null)
  assert.equal(renderer.info.autoReset,true)
  renderer.domElement.dispatchEvent(new Event('webglcontextlost'))
  world.fail=false
  draw()
  const report=profile.finish()
  assert.ok(report.contextLost)
  assert.equal(report.gpu.pending,0)
  assert.equal(report.passes.scene.gpuMs,null)
})

test('storage estimates replace buffers, deduplicate attachments and track the simultaneous peak',()=>{
  const {gl,profile}=setup()
  const b={},t={},r={}
  gl.bindBuffer(1,b)
  gl.bufferData(1,new Float32Array(9),0)
  gl.bufferData(1,new Float32Array(20),0,2,8)
  gl.bindTexture(gl.TEXTURE_2D,t)
  gl.texStorage2D(gl.TEXTURE_2D,3,gl.RGBA16F,5,3)
  gl.generateMipmap(gl.TEXTURE_2D)
  const texture=(5*3+2+1)*8
  assert.equal(profile.snapshot().memory.current.textureBytes,texture)
  for(let i=0;i<2;i++)gl.framebufferTexture2D(0,i,gl.TEXTURE_2D,t,0)
  gl.bindRenderbuffer(1,r)
  gl.renderbufferStorageMultisample(1,2,gl.DEPTH_COMPONENT24,5,3)
  gl.deleteBuffer(b)
  gl.renderbufferStorage(1,gl.RGBA8,3,3)
  gl.deleteTexture(t)
  const {current,peak}=profile.finish().memory
  assert.deepEqual(peak,{bufferBytes:32,textureBytes:0,targetTextureBytes:texture,
    renderbufferBytes:90,totalBytes:32+texture+90})
  assert.equal(current.totalBytes,36)
})

test('cube faces and mip dimensions account for array layers and shrinking 3D depth',()=>{
  const {gl,profile}=setup()
  const cube={},array={},volume={}
  gl.bindTexture(gl.TEXTURE_CUBE_MAP,cube)
  for(let i=0;i<6;i++){
    gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X+i,0,gl.RGBA8,4,4,0,0,0,null)
  }
  gl.activeTexture(gl.TEXTURE0+1)
  gl.bindTexture(gl.TEXTURE_2D_ARRAY,array)
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY,3,gl.R8,4,4,4)
  gl.bindTexture(gl.TEXTURE_3D,volume)
  gl.texStorage3D(gl.TEXTURE_3D,3,gl.R8,4,4,4)
  gl.activeTexture(gl.TEXTURE0)
  for(let i=0;i<3;i++)gl.generateMipmap(gl.TEXTURE_CUBE_MAP)
  gl.framebufferTexture2D(0,1,gl.TEXTURE_CUBE_MAP_POSITIVE_X,cube,0)
  gl.bindTexture(gl.TEXTURE_2D,{})
  gl.texStorage2D(gl.TEXTURE_2D,1,999,16,16)
  const {current,unknownAllocations}=profile.finish().memory
  assert.equal(current.targetTextureBytes,6*4*(16+4+1))
  assert.equal(current.textureBytes,4*(16+4+1)+64+8+1)
  assert.equal(unknownAllocations,1)
})

test('timer backlog is bounded and a pre-existing timer is left alone',()=>{
  const {profile,renderer,camera,world,gl}=setup(true)
  const draw=profile.wrap(()=>renderer.render(world,camera))
  const external={}
  gl.active=external
  draw()
  assert.equal(gl.active,external)
  gl.active=null
  for(let i=0;i<1100;i++)draw()
  const {gpu,passes}=profile.finish()
  assert.equal(gpu.issued,32)
  assert.equal(gpu.pending,32)
  assert.ok(gpu.skipped>0)
  assert.equal(passes.scene.renders,1101)
  assert.equal(passes.scene.gpuMs,null)
  assert.ok(gl.queries.every(q=>q.deleted))
})

test('restricted hooks and implicit multisampling remain visible as limitations',()=>{
  const ms={
    framebufferTexture2DMultisampleEXT(){},
    renderbufferStorageMultisampleEXT(){}
  }
  const {profile,gl}=setup(false,context=>{
    context.getExtension=name=>name==='WEBGL_multisampled_render_to_texture'?ms:null
    Object.defineProperty(context,'bindBuffer',{writable:false})
  })
  gl.bindBuffer(1,{})
  gl.bufferData(1,80,0)
  const texture={}
  gl.bindTexture(gl.TEXTURE_2D,texture)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,{width:4,height:2})
  ms.framebufferTexture2DMultisampleEXT(0,1,gl.TEXTURE_2D,texture,0,4)
  gl.bindRenderbuffer(1,{})
  ms.renderbufferStorageMultisampleEXT(1,4,gl.DEPTH_COMPONENT24,4,2)
  const {memory}=profile.finish()
  assert.deepEqual(memory.blockedHooks,['bindBuffer'])
  assert.equal(memory.unknownAllocations,1)
  assert.equal(memory.implicitMultisampling,true)
  assert.equal(memory.current.targetTextureBytes,32)
  assert.equal(memory.current.renderbufferBytes,96)
})
