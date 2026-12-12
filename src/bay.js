import * as T from 'three'

// The open channel lies just west of the street's sightline. Project the
// reflected span in the same coordinate frame as the steelwork.
const bridgeCenter = new T.Vector3(-203,0,-671)
const bridgeScale = new T.Vector3(.68,.53,.61)

// Periodic heightfield slopes, sampled at different headings for crossing wave trains.
function windRipples() {
  const n = 128
  const data = new Uint8Array(n*n*4)
  for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
    const a = x*Math.PI*2/n, b = y*Math.PI*2/n
    let dx=0, dy=0
    for (let i=1; i<=24; i++) {
      const k=i*7%19-9, l=i*13%23-11
      const wave = Math.cos(a*k + b*l + Math.sin(i*27)*6) / Math.hypot(k,l)
      dx += k*wave
      dy += l*wave
    }
    const pack = v => Math.round(T.MathUtils.clamp(128+19*v,0,255))
    data.set([pack(dx),pack(dy),0,255],4*(x+y*n))
  }
  const map = new T.DataTexture(data,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

// The moorings stay fixed as the hulls roll. Bake their waterline occlusion
// once into two narrow strips, one for each side of the peninsula.
function mooringShade(boats) {
  const w = 1024, h = 512, pixels = new Uint8Array(w*h)
  for (const {x,z,size,heading} of boats) {
    const u = w*(.5+x/640), v = h*(.5+(z-Math.sign(z)*300)/720)
    const cs = Math.cos(heading)/size, sn = Math.sin(heading)/size
    for(let j=-20;j<=20;j++) for(let i=-20;i<=20;i++){
      const a = Math.floor(u+i), b = Math.floor(v+j)
      if(a<0 || b<0 || a>=w || b>=h) continue
      const dx = (a+.5-u)*640/w, dz = (b+.5-v)*720/h
      const along = (dx*cs-dz*sn)/7.4, across = (dx*sn+dz*cs)/3.1
      const t = 1-T.MathUtils.smoothstep(along*along+across*across,.12,1.4)
      pixels[a+b*w] = Math.max(pixels[a+b*w],Math.round(255*t))
    }
  }
  const map = new T.DataTexture(pixels,w,h,T.RedFormat)
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

function ocean(scene, boats) {
  const material = new T.ShaderMaterial({
    uniforms: {
      clock: scene.userData.skyClock ?? {value:0}, waves: {value:windRipples()},
      moorings: {value:mooringShade(boats)},
      sun: {value:scene.userData.sunDirection ?? new T.Vector3(0,1,0)},
      bridgeCenter: {value:bridgeCenter},
      bridgeScale: {value:bridgeScale},
      day: {value:scene.userData.noon?1:0}
    },
    vertexShader: `
      varying vec3 world;
      void main() {
        world = (modelMatrix * vec4(position,1.)).xyz;
        vec4 mvPosition = viewMatrix * vec4(world,1.);
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: `
      varying vec3 world;
      uniform float clock,day;
      uniform vec3 sun,bridgeCenter,bridgeScale;
      uniform sampler2D waves,moorings;
      vec2 slopes(vec2 p) { return texture2D(waves,p).rg - .502; }
      void main() {
        vec3 ray = normalize(world - cameraPosition);
        vec2 p = world.xz;
        vec2 swell = slopes(p*.013 + vec2(.012,.007)*clock);
        vec2 ripple = slopes(p*.049 - vec2(.02,.031)*clock + .08*swell);
        vec2 chop = slopes(p.yx*.14 + vec2(.01,-.067)*clock + .05*ripple);
        vec2 tilt = swell*.21 + ripple*.26 + chop*.17;
        vec3 n = normalize(vec3(tilt.x,1.,tilt.y));
        vec3 r = reflect(ray,n);
        float sky = pow(1. - clamp(-dot(ray,n),0.,1.), 5.);
        float towardSun = max(dot(sun,r),0.);
        vec3 blue = mix(vec3(.006,.055,.084),vec3(.023,.166,.217),.5+swell.y);
        vec3 haze = mix(vec3(.063,.174,.362),vec3(.32,.423,.55),exp(-3.*max(r.y,0.)));
        vec3 warmth = mix(vec3(1.,.7,.4),vec3(1.,.93,.81),day);
        haze += .21*warmth*pow(towardSun,10.);
        vec3 color = mix(blue,haze,.046+.91*sky);

        // Intersect a rippled reflection ray with a silhouette of the span.
        float t = (bridgeCenter.z - world.z) / min(-.01,r.z);
        vec2 uv = (world.xy-bridgeCenter.xy+r.xy*t)/bridgeScale.xy;
        if(t>0. && r.z<0. && abs(uv.x)<640. && uv.y>0.) {
          float tower = (1.-smoothstep(7.,15.,abs(abs(uv.x)-160.))) * (1.-smoothstep(155.,180.,uv.y));
          float road = 1.-smoothstep(4.,8.,abs(uv.y-40.));
          float x = abs(uv.x);
          float sag = x<160. ? 56.+112.*pow(x/160.,2.) : 48.+120.*pow(max(0.,(370.-x)/210.),2.);
          float cable = (1.-smoothstep(1.,3.,abs(uv.y-sag)))*step(x,370.);
          color = mix(color,vec3(.163,.057,.041),max(max(tower,road),cable)*(.11+.7*sky));
        }
        // Fine crests flash as they pass through the broad sun path, even
        // beyond the range at which individual short waves can be resolved.
        vec2 facets = texture2D(waves,p*vec2(.062,.017)+clock*vec2(.011,.027)+swell*.21,-1.).rg-.502;
        float glint = smoothstep(.26,.43,abs(facets.x+.43*facets.y+.28*ripple.y));
        float path = pow(max(dot(normalize(sun.xz), normalize(ray.xz)),0.),8.);
        float radiance = pow(towardSun,96.)*.29 + 7.*pow(towardSun,1500.);
        color += warmth*(radiance + glint*glint*(.18+1.3*path*(1.-day)));
        color += vec3(.39,.48,.49)*smoothstep(.4,.58,ripple.y+.32*chop.x);

        // Tide wash along the seawall and beneath the boardwalk.
        float shore = max(abs(p.x),abs(p.y))-300.;
        float pier = max(abs(p.x)-8.,abs(p.y+335.)-35.);
        float edge = min(shore,pier) + ripple.y*.7 + .35*sin(clock+p.x*.36);
        color *= mix(.46,1.,smoothstep(-.5,3.,edge));
        color += vec3(.55,.74,.75)*(1.-smoothstep(.05,1.4,abs(edge)))*smoothstep(-.28,.2,chop.y);
        vec2 mooring = vec2(p.x,p.y-sign(p.y)*300.);
        float hull = texture2D(moorings,.5+(mooring+ripple*1.4)/vec2(640.,720.)).r;
        color *= 1.-.74*hull;
        // A low horizontal sightline passes through less mist over the water
        // than the stock scene fog assumes. Preserve the channel's blue.
        float veil = smoothstep(80.,1390.,length(world-cameraPosition));
        color = mix(color,mix(vec3(.68,.71,.764),vec3(.56,.69,.80),day),veil);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const water = new T.Mesh(new T.PlaneGeometry(3600,3600),material)
  water.position.y = -1
  water.rotation.x = -Math.PI / 2
  water.renderOrder = 1
  return water
}

// Thin moving banks roll through the bridge deck and dissolve below the
// headlands. World coordinates keep the wisps anchored during camera pans.
function marineHaze(scene, options) {
  const material = new T.MeshLambertMaterial(options)
  const {cloudField, skyClock, noon} = scene.userData
  if (!cloudField) return material
  material.fog = false
  material.onBeforeCompile = shader => {
    shader.uniforms.marineField = {value:cloudField}
    shader.uniforms.marineTime = skyClock
    shader.uniforms.marineNoon = {value:noon?1:0}
    shader.fragmentShader = `
      uniform sampler2D marineField;
      uniform float marineTime, marineNoon;
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 coast = cameraPosition - vViewPosition * mat3(viewMatrix);
      float rangeToCoast = length(vViewPosition);
      vec2 marineUV = vec2(coast.x+.43*coast.z+marineTime*1.25, coast.y*4.)*.0013;
      float density = texture2D(marineField,marineUV).r;
      float streak = texture2D(marineField,marineUV*2.9+vec2(0.,.16)).r;
      float altitude = coast.y+40.*(.5-density)+12.*(.5-streak);
      float plume = 1.-smoothstep(12.,62.,altitude);
      float bank = plume * smoothstep(.28,.73,density+.29*(streak-.5));
      float air = 1.-exp(-max(0.,rangeToCoast-70.)*mix(.00095,.0007,marineNoon));
      vec3 scatter = mix(vec3(.48,.55,.665),vec3(.39,.54,.69),marineNoon);
      outgoingLight = mix(outgoingLight, scatter, air);
      float groundFog = (.15*plume+.61*bank)*smoothstep(145.,690.,rangeToCoast);
      outgoingLight = mix(outgoingLight, vec3(.767,.766,.79),groundFog*mix(1.,.55,marineNoon));
      #include <opaque_fragment>
    `)
  }
  return material
}

export function bay(scene) {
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
  const red = 0xd72b12, light = 0xfc481e, dark = 0x870f07
  box(0,44,0,1280,2,25,0x535358)
  box(0,37,0,1280,1,26,dark)
  for (const s of [-1,1]) {
    const x = s * 160
    box(x,1,0,35,11,57,0xaaa08c)
    box(x,7,0,25,3,52,0xd2c4aa)
    for (const [y,w,h] of [[18,15,6],[40,12,7],[72,11,5],[102,10,5],[132,9,5],[159,8,5]]) {
      box(x,y,0,w,h,35,red)
      for(const dy of [-1,1]) box(x,y+dy*h*.5,0,w+.5,.9,36,dy===1?light:dark)
    }
    for(const side of [-1,1]) {
      for(let i=0;i<5;i++) {
        const y=7+i*33, w=13-i*1.3, z=side*(19-i*.82)
        box(x,y+16.5,z,w,33,w,red)
        for (const f of [-1,1]) {
          for(const offset of [-.36,0,.36]) {
            box(x+offset*w,y+16.5,z+f*w/2,1.25,33,1.1,light)
            box(x+f*w/2,y+16.5,z+offset*w,1.1,33,1.25,red)
          }
        }
        box(x,y+32,z,w+1,2,w+1,dark)
      }
      box(x,173,side*15.7,7,3,7,red)
      box(x,176,side*15.7,1.8,3,1.8,0xffd38c)
    }
    for(let i=1;i<=5;i++) {
      box(s*(220+i*60),18,0,7,40,19,red)
    }
    const z = s*13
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

  const bridgeParts = boxes.length

  // Layered headlands with rounded ridges and exposed stone at the tideline.
  const vertices=[], colors=[]
  function triangle(a,b,c,color) {
    vertices.push(...a,...b,...c)
    const rgb = new T.Color(color).toArray()
    colors.push(...rgb,...rgb,...rgb)
  }
  function hill(x,z,rx,rz,height) {
    let last
    const n=72
    for(let i=0;i<=12;i++) {
      const r=i/12, ring=[]
      for(let j=0;j<n;j++) {
        const a=j*2*Math.PI/n
        const ridge = .17*Math.cos(a*4+r) + .14*Math.sin(a*9) + .072*Math.cos(a*19-r)
        const east=x+rx*r*Math.cos(a), north=z+rz*r*Math.sin(a)
        const folds=.073*Math.sin(.03*east+.012*north)+.062*Math.sin(.065*east-.035*north)
          +.028*Math.sin(.143*east+.084*north)
        const y=height*(1-r**1.55)*(1+folds+r*(ridge+random()*.08))-4
        ring.push([east,y,north])
      }
      if(last) for(let j=0;j<n;j++) {
        const k=(j+1)%n
        const brush = Math.sin(j*.9+i*.3) + Math.cos(j*.3-i*.09) + random()*.31
        const color=i>=11 ? (brush>.45 ? 0x967654 : 0x665846)
          : height>160 ? 0x485f59 : brush>.7 ? 0x928b5b : brush<-.5 ? 0x41563f : 0x64704c
        if(i<11 && brush<-.48 && random()>.3) {
          for(let count=0;count<5;count++) {
            const t=random(), [x,y,z]=ring[j].map((c,d)=>c*t+(1-t)*ring[k][d])
            const h=2+random()*5, w=h*.43
            const tip=[x,y+h,z]
            triangle([x-w,y-3,z],[x+w,y-3,z],tip,0x243b2c)
            triangle([x,y-3,z-w],[x,y-3,z+w],tip,0x3f4a28)
          }
        }
        triangle(last[j],last[k],ring[j],color)
        triangle(last[k],ring[k],ring[j],color)
      }
      last=ring
    }
  }
  hill(-502,-956,620,220,94)
  hill(183,-985,560,230,91)
  hill(-645,-615,241,195,115)
  hill(645,-485,294,154,108)
  hill(-770,112,300,476,181)
  hill(20,820,900,370,184)
  hill(574,502,315,230,111)
  // Keep the original waterfront seed independent of the eastern anchorage.
  const districtSeed=seed
  hill(195,-720,230,158,54)
  seed=districtSeed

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

  const boats = sailboats(scene,random)
  scene.add(ocean(scene,boats))
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  scene.add(new T.Mesh(geo,marineHaze(scene,{vertexColors:true,side:T.DoubleSide})))
  function batch(parts,material) {
    const structures = new T.InstancedMesh(new T.BoxGeometry(),material,parts.length)
    parts.forEach(([matrix,color],index)=>{
      structures.setMatrixAt(index,matrix)
      structures.setColorAt(index,new T.Color(color))
    })
    scene.add(structures)
    return structures
  }
  const bridge = batch(boxes.slice(0,bridgeParts),marineHaze(scene))
  bridge.name = 'Suspension bridge'
  bridge.position.copy(bridgeCenter)
  bridge.scale.copy(bridgeScale)
  batch(boxes.slice(bridgeParts),new T.MeshLambertMaterial())
}

// One shared sloop model. Each mooring has its own heave, pitch and roll.
function sailboats(scene,random) {
  const vertices=[], colors=[]
  const ivory=0xfff5dc, shade=0xe5ded1, red=0xd63713, navy=0x14384c, wood=0x935936
  function face(a,b,c,color) {
    vertices.push(...a,...b,...c)
    const rgb=new T.Color(color).toArray()
    colors.push(...rgb,...rgb,...rgb)
  }
  function panel(a,b,c,d,color) {
    face(a,b,c,color)
    face(c,d,a,color)
  }
  function block(x,y,z,w,h,d,color) {
    const l=x-w/2, r=x+w/2, f=z-d/2, b=z+d/2
    panel([l,y,f],[r,y,f],[r,y,b],[l,y,b],color)
    for(const k of [f,b]) panel([l,y-h,k],[r,y-h,k],[r,y,k],[l,y,k],color)
    for(const k of [l,r]) panel([k,y-h,f],[k,y-h,b],[k,y,b],[k,y,f],color)
  }
  const sections=[[-6,1.18],[-3,1.74],[0,1.9],[3,1.46],[5,.75],[6.65,0]]
  for(let i=1;i<sections.length;i++) {
    const [a,w]=sections[i-1], [b,v]=sections[i]
    panel([a,1,-w],[a,1,w],[b,1,v],[b,1,-v],wood)
    for(const s of [-1,1]) {
      const side=(low,high,factor,color)=>panel(
        [a,low,w*s*factor],[a,high,w*s],[b,high,v*s],[b,low,v*s*factor],color)
      side(-.9,.52,.67,ivory)
      side(.52,.81,1,navy)
      side(.81,1,1,ivory)
    }
  }
  panel([-6,1,-1.18],[-6,1,1.18],[-6,-.9,.8],[-6,-.9,-.8],ivory)
  block(-.5,1.65,0,5,.65,2.35,ivory)
  block(-.5,1.58,0,4.9,.37,2.38,navy)
  block(-.5,1.77,0,5.25,.13,2.5,ivory)
  block(.8,17,0,.16,16,.16,0x585557)
  block(-2,2.2,0,5.7,.16,.16,navy)
  face([.8,17,0],[.8,16.32,0],[-1.3,16.55,0],red)
  // Curved panels catch the low sunlight. A single livery stripe wraps each sail.
  for(const s of [-1,1]) {
    const point=(u,v)=>[
      .8+s*(.13+u*(1-v)*5.45),
      (s>0?1.2:2.2)+v*(s>0?12.9:13.8),
      (1-v)*Math.sin(u*Math.PI)*1.05
    ]
    for(let i=0;i<8;i++) for(let j=0;j<12;j++) {
      const a=i/8,b=(i+1)/8,c=j/12,d=(j+1)/12
      panel(point(a,c),point(b,c),point(b,d),point(a,d),j===8?red:j===7?navy:i===7?shade:ivory)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  const moorings=[[-27,-352],[46,-332],[-81,-385],[110,-391],[21,-410]]
  for(let i=0;i<32;i++) {
    const x=random()*610-305, z=i<21?-320-random()*110:330+random()*76
    if(Math.abs(x)<35 || (z<0 && Math.abs(Math.abs(x)-160)<32)) continue
    if(moorings.every(([a,b])=>Math.hypot(a-x,b-z)>34)) moorings.push([x,z])
  }
  // Smaller sails beyond the end of the wharf break up the channel's open water.
  moorings.push([-52,-517,.61],[-22,-574,.67],[-36,-485,.56],[36,-524,.55],[82,-481,.71])
  const fabric=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  fabric.onBeforeCompile = shader => {
    // Thin ivory sailcloth transmits sunlight on its shaded side.
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 throughCloth = vec3(.89,.81,.70)*smoothstep(.69,.88,diffuseColor.g);
      outgoingLight = max(outgoingLight,throughCloth*diffuseColor.rgb);
      #include <opaque_fragment>
    `)
  }
  const fleet=new T.InstancedMesh(geometry,fabric,moorings.length)
  fleet.name = 'Bay sailboats'
  const boat = new T.Object3D()
  const boats=moorings.map(([x,z,size])=>({x,z,size:size??.65+random()*.65,heading:random()*2-1,phase:random()*6.28}))
  function bob(time) {
    boats.forEach(({x,z,size,heading,phase},i)=>{
      const swell=time*1.36+phase
      boat.position.set(x,-1+Math.sin(swell)*.17,z)
      boat.rotation.set(.065*Math.sin(swell),heading+.1*Math.sin(time*.26+phase),.033*Math.cos(swell),'YXZ')
      boat.scale.setScalar(size)
      boat.updateMatrix()
      fleet.setMatrixAt(i,boat.matrix)
    })
    fleet.instanceMatrix.needsUpdate=true
  }
  bob(0)
  fleet.onBeforeRender=()=>bob(scene.userData.skyClock?.value ?? scene.userData.seconds ?? performance.now()/1000)
  scene.add(fleet)
  return boats
}
