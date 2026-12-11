import * as T from 'three'

// A single sea surface with crosswind ripples and broken reflections of the span.
function ocean() {
  const material = new T.ShaderMaterial({
    fog: true,
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), clock: { value: 0 } },
    vertexShader: `
      varying vec3 world;
      #include <fog_pars_vertex>
      void main() {
        world = (modelMatrix * vec4(position,1.)).xyz;
        vec4 mvPosition = viewMatrix * vec4(world,1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 world;
      uniform float clock;
      #include <fog_pars_fragment>
      void main() {
        vec3 ray = normalize(world - cameraPosition);
        vec2 p = world.xz;
        float swell = sin(dot(p,vec2(.26,.53))+clock*.62);
        float crest = sin(1.7*p.y + .38*p.x - clock + swell*2.);
        float chop = sin(.76*p.x - 3.6*p.y + clock*1.83 + crest*1.4);
        float ripple = .51*crest + .36*chop + .13*swell;
        float sky = pow(1. - clamp(-ray.y,0.,1.), 5.);
        vec3 color = mix(vec3(.022,.22,.275), vec3(.39,.65,.77), sky*.86 + ripple*.15);
        float t = (-450. - world.z) / min(-.01,ray.z);
        vec2 uv = vec2(world.x,-1.) + vec2(ray.x,-ray.y)*t + ripple*vec2(12.,24.);
        if(t>0. && ray.z<0. && abs(uv.x)<620.) {
          float tower = (1.-smoothstep(9.,22.,abs(abs(uv.x)-160.))) * (1.-smoothstep(145.,185.,uv.y));
          float road = 1.-smoothstep(6.,14.,abs(uv.y-40.));
          color = mix(color,vec3(.27,.11,.095),max(tower,road)*.49);
        }
        float gleam = smoothstep(.76,.96,ripple) * (1.-smoothstep(.06,.63,abs(ray.x+.44)));
        color += vec3(1.,.85,.57) * gleam + vec3(.28)*smoothstep(.78,.99,ripple);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  })
  const water = new T.Mesh(new T.PlaneGeometry(3600,3600),material)
  water.position.y = -1
  water.rotation.x = -Math.PI / 2
  water.onBeforeRender = () => { material.uniforms.clock.value = performance.now() / 1000 }
  return water
}

export function bay(scene) {
  scene.add(ocean())
  let seed = 7881
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const boxes = [], up = new T.Vector3(0,1,0)
  function box(x,y,z,w,h,d,color,rotation = new T.Quaternion()) {
    boxes.push([new T.Matrix4().compose(new T.Vector3(x,y,z),rotation,new T.Vector3(w,h,d)),color])
  }
  function bar(a,b,width,color) {
    const v = new T.Vector3(...b).sub(new T.Vector3(...a))
    const center = new T.Vector3(...a).addScaledVector(v,.5)
    box(...center,width,v.length(),width,color,new T.Quaternion().setFromUnitVectors(up,v.normalize()))
  }

  // International orange towers, recessed ribs, stepped crossbeams and roadway lattice.
  const red = 0xe94721, light = 0xff6733, dark = 0x982811
  box(0,44,-450,1280,2,25,0x535358)
  box(0,37,-450,1280,1,26,dark)
  for (const s of [-1,1]) {
    const x = s * 160
    box(x,1,-450,35,11,57,0xaaa08c)
    box(x,7,-450,25,3,52,0xd2c4aa)
    for (const [y,w,h] of [[18,15,6],[40,12,7],[72,11,5],[102,10,5],[132,9,5],[159,8,5]]) {
      box(x,y,-450,w,h,35,red)
      for(const dy of [-1,1]) box(x,y+dy*h*.5,-450,w+.5,.9,36,dy===1?light:dark)
    }
    for(const side of [-1,1]) {
      for(let i=0;i<5;i++) {
        const y=7+i*33, w=13-i*1.3, z=-450+side*(19-i*.82)
        box(x,y+16.5,z,w,33,w,red)
        for (const f of [-1,1]) {
          for(const offset of [-.36,0,.36]) {
            box(x+offset*w,y+16.5,z+f*w/2,1.25,33,1.1,light)
            box(x+f*w/2,y+16.5,z+offset*w,1.1,33,1.25,red)
          }
        }
        box(x,y+32,z,w+1,2,w+1,dark)
      }
      box(x,173,-450+side*15.7,7,3,7,red)
      box(x,176,-450+side*15.7,1.8,3,1.8,0xffd38c)
    }
    for(let i=1;i<=5;i++) {
      box(s*(220+i*60),18,-450,7,40,19,red)
    }
    const z = -450 + s*13
    box(0,44,z,1280,3,1.2,red)
    for(let i=-640;i<640;i+=8) {
      bar([i,i%16===0?37:44,z],[i+8,i%16===0?44:37,z],.83,red)
      const cable = a => Math.abs(a)<=160 ? 56+112*(a/160)**2 :
        48+120*Math.max(0,(370-Math.abs(a))/210)**2
      if(i>=-368 && i<368) {
        bar([i,cable(i),z],[i+8,cable(i+8),z],2.05,red)
        box(i,(44+cable(i))/2,z,.66,cable(i)-44,.66,red)
      }
      if(i%32===0) {
        box(i,49,z,.62,10,.62,dark)
        box(i,54,z-s*1.55,.7,.7,3.6,light)
      }
    }
  }

  // Layered headlands with rounded ridges and exposed stone at the tideline.
  const vertices=[], colors=[]
  function triangle(a,b,c,color) {
    vertices.push(...a,...b,...c)
    const rgb = new T.Color(color).toArray()
    colors.push(...rgb,...rgb,...rgb)
  }
  function hill(x,z,rx,rz,height) {
    let last
    const n=48
    for(let i=0;i<=12;i++) {
      const r=i/12, ring=[]
      for(let j=0;j<n;j++) {
        const a=j*2*Math.PI/n
        const y=height*(1-r**1.55)*(1+r*(.19*Math.cos(a*4)+.12*Math.sin(a*9)+random()*.09))-4
        ring.push([x+rx*r*Math.cos(a),y,z+rz*r*Math.sin(a)])
      }
      if(last) for(let j=0;j<n;j++) {
        const k=(j+1)%n
        const color=i>=11?0x947e62:height>160?0x485f59:0x7b834c
        triangle(last[j],last[k],ring[j],color)
        triangle(last[k],ring[k],ring[j],color)
      }
      last=ring
    }
  }
  hill(-510,-770,680,310,127)
  hill(240,-890,570,240,102)
  hill(-627,-460,317,198,141)
  hill(645,-485,294,154,108)
  hill(-770,112,300,476,181)
  hill(20,820,900,370,184)
  hill(574,502,315,230,111)

  // Downtown peninsula. Stagger parapets and façades to break up the horizon.
  box(595,0,0,490,5,650,0xb6a992)
  for(let i=0;i<8;i++) for(let j=-6;j<=6;j++) {
    if(i===1 && j===-3 || i===2 && j===2) continue
    const x=378+i*51, z=j*50, h=18+random()*(i===0?42:135), w=22+random()*18
    const stone=[0xb5b1a9,0x8c9a9e,0xd9cbbc,0x84939e,0xafb9bc][Math.floor(random()*5)]
    box(x,h/2,z,w,h,33,stone)
    box(x,h+2,z,w*.59,4,22,stone)
    if(random()<.4) box(x,h+6,z,.7,12,.7,0x6d7075)
    for(let y=6;y<h-2;y+=4.5) box(x,y,z,w+.45,2.5,33.45,0x516374)
    for(let offset=-14;offset<=14;offset+=7) box(x-w/2,h/2,z+offset,.9,h,1,stone)
  }
  const concrete=0xe4dac7
  for(let i=0;i<52;i++) {
    const w=47-i*.88
    box(429,3+i*4,-150,w,4,w,concrete)
    if(i<41) box(429,3+i*4,-150,w+.4,1.5,w+.4,0x6a7377)
  }
  for(const side of [-1,1]) box(429,117,-150+side*14,8,59,8,concrete)
  box(429,213,-150,1,12,1,concrete)
  // Rounded glass tower
  const tower = new T.Mesh(new T.CylinderGeometry(15,24,219,24), new T.MeshStandardMaterial({color:0x7999ac}))
  tower.position.set(480,110,100)
  scene.add(tower)
  const crown = new T.Mesh(new T.CylinderGeometry(13,15,16,24),new T.MeshStandardMaterial({color:0xb1c6ce}))
  crown.position.set(480,227,100)
  scene.add(crown)

  for(let i=0;i<23;i++) {
    const x=random()*850-425,z=i<15?-320-random()*115:330+random()*80
    if(Math.abs(x-160)<26 || Math.abs(x+160)<26) continue
    const h=8+random()*15
    box(x,-.5,z,h*.65,1.6,h*.19,0xece9dc)
    box(x,h*.5,z,.24,h,.24,0x5a5150)
    triangle([x-.6,h,z],[x-h*.34,1,z],[x-.6,1,z],0xfffcea)
    triangle([x+.6,h*.78,z],[x+h*.2,1,z],[x+.6,1,z],i%4?0xfffcea:red)
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  scene.add(new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})))
  const structures = new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),boxes.length)
  boxes.forEach(([matrix,color],index)=>{
    structures.setMatrixAt(index,matrix)
    structures.setColorAt(index,new T.Color(color))
  })
  scene.add(structures)
}
