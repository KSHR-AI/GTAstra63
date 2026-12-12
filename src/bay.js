import * as T from 'three'
import { waterLevel } from './water-reflection.js'
import { harbor } from './harbor.js'
import { headlands } from './headlands.js'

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

function ocean(scene, waves) {
  const material = new T.ShaderMaterial({
    uniforms: {
      clock: scene.userData.skyClock ?? {value:0}, waves: {value:waves},
      clouds: {value:scene.userData.cloudField ?? waves},
      sun: {value:scene.userData.sunDirection ?? new T.Vector3(0,1,0)},
      waterProjection: {value:new T.Matrix4()}, waterImage: {value:null},
      waterReflection: scene.userData.waterReflection??={value:0},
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
      uniform float clock,day,waterReflection;
      uniform mat4 waterProjection;
      uniform sampler2D waterImage;
      uniform vec3 sun,bridgeCenter,bridgeScale;
      uniform sampler2D waves,clouds;
      // Grazing rays cover many metres of water along their length. Bound
      // the filter footprint so small ripples survive across their width.
      vec2 slopes(vec2 p,float lod) { return textureLod(waves,p,lod).rg - .502; }
      void main() {
        float distanceToEye=length(world-cameraPosition);
        vec3 ray = (world-cameraPosition)/distanceToEye;
        vec2 p = world.xz;
        float lod=log2(max(.1,distanceToEye*.026));
        vec2 swell = slopes(p*.013 + vec2(.012,.007)*clock,lod-2.1);
        vec2 ripple = slopes(p*.049 - vec2(.02,.031)*clock + .08*swell,lod-.35);
        vec2 chop = slopes(p.yx*.14 + vec2(.01,-.067)*clock + .05*ripple,lod+1.);
        vec2 tilt = swell*.16 + ripple*.21 + chop*.16;
        if(distanceToEye<40.) {
          vec2 fine = slopes(p*.78+vec2(.099,.111)*clock+.15*chop,lod+3.2);
          tilt += .086*fine*(1.-smoothstep(12.,40.,distanceToEye));
        }
        vec3 n = normalize(vec3(tilt.x,1.,tilt.y));
        vec3 r = reflect(ray,n);
        float sky = pow(1. - clamp(-dot(ray,n),0.,1.), 4.);
        float towardSun = max(dot(sun,r),0.);
        vec3 blue = mix(vec3(.006,.045,.067),vec3(.018,.137,.167),.5+swell.y);
        // A low ridge breaks up the surface reflection below the cloud layer.
        vec2 cloudUv=r.xz/(abs(r.y)+.12)*vec2(.28,.18)+vec2(.5+clock*.00072,.34);
        float veilCloud=smoothstep(.49,.73,textureLod(clouds,cloudUv,2.6).r);
        float horizon=.072+.039*sin(13.*r.x+4.*r.z)+.021*sin(25.*r.x-19.*r.z);
        float aboveHills=smoothstep(horizon-.025,horizon+.09,r.y);
        vec3 skyLight=mix(vec3(.036,.145,.337),vec3(.42,.53,.68),exp(-3.*max(r.y,0.)));
        skyLight=mix(skyLight,vec3(.74,.74,.73),veilCloud*.5);
        vec3 haze=mix(vec3(.075,.118,.152),skyLight,aboveHills);
        vec3 warmth = mix(vec3(1.,.7,.4),vec3(1.,.93,.81),day);
        haze += .24*warmth*pow(towardSun,10.)*aboveHills;
        vec3 color = mix(blue,haze,.046+.91*sky);

        // Shoreline reflections share the geometric camera with the actual
        // hulls. The projection remains valid on frames between captures.
        float strength=0.;
        if(waterReflection>0.) {
          vec4 clip=waterProjection*vec4(world,1.);
          vec2 right=normalize(vec2(waterProjection[0][0],waterProjection[2][0]));
          vec2 plane=vec2(dot(right,tilt),dot(vec2(right.y,-right.x),tilt));
          vec2 lookup=.5+.5*clip.xy/max(clip.w,.01);
          lookup+=vec2(.123,.31)*plane*mix(.33,1.,smoothstep(1.,28.,distanceToEye));
          vec2 margin=min(lookup,1.-lookup);
          strength=waterReflection*smoothstep(0.,.052,min(margin.x,margin.y))*step(.01,clip.w);
          vec4 image=texture2D(waterImage,lookup);
          // Uncovered pixels have zero alpha. Let the analytic sky and
          // high-frequency glints survive in the gaps between masts.
          vec3 reflected=image.rgb*vec3(.80,.893,.945)+vec3(.008,.017,.024);
          color=mix(color,reflected,image.a*strength*mix(.29,.94,sqrt(sky)));
        }
        // Intersect a rippled reflection ray with a silhouette of the span.
        float t = (bridgeCenter.z - world.z) / min(-.01,r.z);
        vec2 uv = (world.xy-bridgeCenter.xy+r.xy*t)/bridgeScale.xy;
        if(t>0. && r.z<0. && abs(uv.x)<640. && uv.y>0.) {
          float tower = (1.-smoothstep(7.,15.,abs(abs(uv.x)-160.))) * (1.-smoothstep(155.,180.,uv.y));
          float road = 1.-smoothstep(4.,8.,abs(uv.y-40.));
          float x = abs(uv.x);
          float sag = x<160. ? 56.+112.*pow(x/160.,2.) : 48.+120.*pow(max(0.,(370.-x)/210.),2.);
          float cable = (1.-smoothstep(1.,3.,abs(uv.y-sag)))*step(x,370.);
          color = mix(color,vec3(.163,.057,.041),max(max(tower,road),cable)*(.11+.7*sky)*(1.-strength));
        }
        // Fine crests flash as they pass through the broad sun path, even
        // beyond the range at which individual short waves can be resolved.
        vec2 facets = texture2D(waves,p*vec2(.062,.017)+clock*vec2(.011,.027)+swell*.21,-1.).rg-.502;
        float glint = smoothstep(.26,.43,abs(facets.x+.43*facets.y+.28*ripple.y));
        float path = pow(max(dot(normalize(sun.xz), normalize(ray.xz)),0.),8.);
        float radiance = pow(towardSun,130.)*.22 + 5.*pow(towardSun,1350.);
        color += warmth*(radiance + glint*glint*(.08+1.12*path*(1.-day)));
        color += vec3(.39,.48,.49)*smoothstep(.4,.58,ripple.y+.32*chop.x);

        // Tide wash along the seawall and beneath the boardwalk.
        float shore = max(abs(p.x),abs(p.y))-300.;
        float pier = max(abs(p.x)-8.,abs(p.y+335.)-35.);
        float edge = min(shore,pier) + ripple.y*.7 + .35*sin(clock+p.x*.36);
        color *= mix(.46,1.,smoothstep(-.5,3.,edge));
        color += vec3(.55,.74,.75)*(1.-smoothstep(.05,1.4,abs(edge)))*smoothstep(-.28,.2,chop.y);
        // A low horizontal sightline passes through less mist over the water
        // than the stock scene fog assumes. Preserve the channel's blue.
        float veil = smoothstep(145.,1520.,distanceToEye);
        color = mix(color,mix(vec3(.51,.61,.73),vec3(.56,.69,.80),day),veil);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const water = new T.Mesh(new T.PlaneGeometry(3600,3600),material)
  water.name = 'Bay water'
  water.position.y = waterLevel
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
  if (options?.vertexColors) material.defines = {HEADLANDS:1}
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
      #ifdef HEADLANDS
        // Fine world-space bands reveal bedrock at the tide line and groves
        // of dark chaparral on the upper slopes, without a second texture.
        vec2 slope=coast.xz+coast.y*vec2(.31,.83);
        float brush=texture2D(marineField,slope*.0051).r;
        float grain=texture2D(marineField,slope*.029).r;
        float scrub=smoothstep(.36,.68,brush+.59*(grain-.5));
        outgoingLight*=mix(vec3(.52,.65,.54),vec3(1.32,1.26,1.12),scrub);
        outgoingLight*=.55+.94*grain;
        outgoingLight+=vec3(.032,.049,.011)*smoothstep(.34,.75,grain);
        float tideline=1.-smoothstep(1.,7.,coast.y+14.*(brush-.5));
        outgoingLight=mix(outgoingLight,vec3(.155,.135,.119)*(.14+1.5*grain),tideline);
      #endif
      // Stretch the bank along the strait. The layer breaks up at the waterline,
      // leaving the bridge piers and inshore channel visible below the mist.
      vec2 marineUV = vec2(coast.x+.43*coast.z+marineTime*1.25, coast.y*7.)*.00089;
      float density = texture2D(marineField,marineUV).r;
      float streak = texture2D(marineField,marineUV*2.9+vec2(0.,.16)).r;
      float altitude = coast.y+31.*(.5-density)+8.*(.5-streak);
      float plume = (1.-smoothstep(23.,57.,altitude))*smoothstep(-5.,21.,altitude);
      float bank = plume * smoothstep(.29,.67,density+.33*(streak-.5));
      float air = 1.-exp(-max(0.,rangeToCoast-70.)*mix(.00082,.0007,marineNoon));
      #ifdef HEADLANDS
        air*=mix(.74,1.,smoothstep(440.,900.,rangeToCoast));
      #endif
      vec3 scatter = mix(vec3(.39,.50,.64),vec3(.39,.54,.69),marineNoon);
      outgoingLight = mix(outgoingLight, scatter, air);
      float groundFog = (.09*plume+.56*bank)*smoothstep(200.,690.,rangeToCoast);
      #ifdef HEADLANDS
        groundFog*=mix(.35,1.,smoothstep(425.,830.,rangeToCoast));
      #endif
      outgoingLight = mix(outgoingLight, vec3(.767,.766,.79),groundFog*mix(1.,.55,marineNoon));
      #include <opaque_fragment>
    `)
  }
  return material
}

export function bay(scene) {
  let seed = 870534708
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

  const waves=windRipples()
  harbor(scene,random,waves)
  scene.add(ocean(scene,waves))
  const land = new T.Mesh(headlands(box),marineHaze(scene,{vertexColors:true,side:T.DoubleSide}))
  land.name='Bay headlands'
  scene.add(land)
  // Projecting waterfront sheds step down from the office blocks to the
  // tide. Both exposed faces have a battered timber sea wall at their foot.
  box(550,.3,-326,456,5,65,0x4e4b42)
  box(550,3,-325,456,1,65,0xbaa78e)
  box(342,.1,-4,39,5,647,0x5a5046)
  box(342,2.8,-4,39,1.2,647,0xb9ae96)
  for(let i=0;i<27;i++){
    const west=i<15
    const x=west?341:364+(i-15)*36, z=west?-308+i*42:-337
    const w=west?20:28, d=west?31:21, h=7+random()*7
    const paint=[0xab6242,0xe2cfb2,0x829797,0xb1ada0][i%4]
    box(x,3+h/2,z,w,h,d,paint)
    box(x,3+h,z,w+1.2,.7,d+1.2,0x44494a)
    box(x,4+h,z,w*.74,1.8,d*.78,0x666763)
    if(i%3===0)box(x,6+h,z,2.6,5,2.6,0x804836)
    for(const k of [-1,0,1]){
      box(x-w/2,2+h,z+k*7,.34,1.9,4.8,0x293543)
      box(x+k*6,2+h,z-d/2,4.5,1.9,.34,0x293543)
    }
  }
  for(let x=324;x<778;x+=6)box(x,1,-359,1.5,6,1.4,0x35291e)
  for(let z=-355;z<319;z+=6)box(322,1,z,1.4,6,1.5,0x35291e)
  for(const x of [338,417,512,553]){
    box(x,2.1,-369,16,1.5,26,0x5e5447)
    for(let j=0;j<4;j++)for(const side of [-1,1])
      box(x+7*side,.1,-361-6*j,1.5,5.3,1.5,0x292825)
  }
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
  const coast=boxes.slice(bridgeParts)
  const waterfront=batch(coast,new T.MeshLambertMaterial())
  waterfront.name='Bayside buildings'
  // Roof edges, chimney pots and sashes are subpixel in the water.
  waterfront.userData.baySilhouette=coast.filter(([m])=>m.elements[5]>=4&&m.elements[0]>=3)
}
