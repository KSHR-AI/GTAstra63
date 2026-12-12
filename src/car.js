import * as T from 'three'

// One body draw and one instanced wheel draw. Finish is the weight of the sky
// reflection on paint or glass. Negative weights mark lit lenses.
const finish = new T.MeshPhongMaterial({
  vertexColors: true, side: T.DoubleSide, shininess: 56, specular: 0x484848,
})
finish.onBeforeCompile = shader => {
  const varying = 'varying float vFinish; varying vec3 vSurface; varying vec2 vOrigin;\n'
  shader.vertexShader = 'attribute float finishWeight; ' + varying +
    shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vFinish = finishWeight;
      vOrigin = modelMatrix[3].xz;
      vSurface = mat3(modelMatrix) * ((position - vec3(0.,.57,0.)) * vec3(1.,1.,.31));
    `)
  shader.fragmentShader = varying + shader.fragmentShader.replace('#include <opaque_fragment>', `
      // Approximate the crown of the sheet metal and curved windshield.
      // Reflect an analytic skyline so traffic needs no extra render passes.
      if (vFinish > .0) {
        vec3 viewDir = normalize(vViewPosition);
        vec3 n = transformDirectionByInverseViewMatrix(normal, viewMatrix);
        vec3 incident = transformDirectionByInverseViewMatrix(-viewDir, viewMatrix);
        vec3 p = vSurface;
        float curve = vFinish > 1. ? .23 : .078;
        vec3 bent = normalize(n + curve * p);
        vec3 r = reflect(incident, bent);
        float fresnel = pow(1. - clamp(dot(bent,-incident),0.,1.), 4.);
        vec3 sky = mix(vec3(1.,.84,.69),vec3(.075,.36,.73),pow(clamp(r.y*1.8,0.,1.),.63));
        vec2 projected = r.xz + .2*sin(.13*vOrigin);
        float azimuth = atan(projected.y,projected.x)*4.13803;
        float tile = floor(azimuth);
        float level = .1 + .32 * fract(sin(tile*82.45)*2983.);
        float feather = min(.08,.012+length(vViewPosition)*.0008);
        float wall = smoothstep(-feather,feather,r.y)*(1.-smoothstep(level-feather,level+feather,r.y));
        vec3 horizon = mix(vec3(.066,.062,.065),sky,smoothstep(-.11,.015,r.y));
        float glint = pow(max(dot(r,normalize(vec3(-.65,.48,-.65))),0.),196.);
        vec3 city = mix(horizon,vec3(.06,.087,.135),wall) + vec3(2.,1.68,1.25)*glint;
        float coat = min(.88, vFinish * (.31 + .58 * fresnel));
        outgoingLight = mix(outgoingLight, city, coat);
      }
      outgoingLight += diffuseColor.rgb * max(-vFinish, 0.);
      #include <opaque_fragment>
    `)
}

const plane = new T.PlaneGeometry(2.85, 5.65).rotateX(-Math.PI / 2)
const shadow = new T.ShaderMaterial({
  transparent: true, depthWrite: false,
  vertexShader: `varying vec2 offset;
    void main(){
      offset = position.xz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: `varying vec2 offset;
    void main(){
      float d = length(max(abs(offset) - vec2(.62,2.),0.));
      gl_FragColor = vec4(.015, .013, .023, .61 * (1. - smoothstep(.07,.8,d)));
    }`,
})

const models = new Map()
const radius = .342, track = .829, axle = 1.38
const pose = new T.Object3D()
let wheel

function suspension(shell, wheels) {
  let rotation = 0, steering = 0, pitch = 0, roll = 0
  let pitchRate = 0, rollRate = 0
  const limit = T.MathUtils.clamp
  function update(dt, speed, steer, acceleration) {
    rotation = (rotation - dt*speed/radius) % (2*Math.PI)
    const lock = limit(steer,-1,1)*.5 / (1 + Math.abs(speed)*.06)
    steering = T.MathUtils.damp(steering,lock,14,dt)

    // Damped body springs. Short substeps keep the suspension stable at low FPS.
    const fore = limit(acceleration*.00155,-.021,.019)
    const lateral = limit(Math.tan(steering)*speed*speed*.0013,-.028,.028)
    for (let t=dt; t>0; t-=.016) {
      const h = Math.min(t,.016)
      pitchRate += ((fore-pitch)*218-pitchRate*19)*h
      rollRate += ((lateral-roll)*175-rollRate*16)*h
      pitch += pitchRate*h
      roll += rollRate*h
    }
    shell.rotation.set(pitch,0,roll)
    shell.position.set(.42*Math.sin(roll),0,-.42*Math.sin(pitch))

    // Inside front wheel turns more tightly. Flip the left wheels to put
    // their polished faces outwards and compensate for the reversed axle.
    for (let i=0; i<4; i++) {
      const side = i%2 ? 1 : -1
      const front = i<2
      const turn = front ? Math.atan2(Math.sin(steering),Math.cos(steering)-side*.30*Math.sin(steering)) : 0
      pose.position.set(side*track, radius, front ? -axle : axle)
      pose.rotation.set(side*rotation, (side<0 ? Math.PI : 0) - turn, 0, 'YXZ')
      pose.updateMatrix()
      wheels.setMatrixAt(i,pose.matrix)
    }
    wheels.instanceMatrix.needsUpdate = true
  }
  update(0,0,0,0)
  return (dt, speed=0, steer=0, acceleration=0) => {
    if (speed || steer || acceleration || Math.abs(steering)+Math.abs(pitch)+Math.abs(roll)+Math.abs(pitchRate)+Math.abs(rollRate)>.0001) {
      update(dt,speed,steer,acceleration)
    }
  }
}
export function car(color = 0xcb3524, variant = 0) {
  const group = new T.Group()
  const paint = new T.Color(color)
  const key = variant + ':' + paint.getHexString()
  if (!models.has(key)) models.set(key, bodywork(paint, variant))
  const mesh = new T.Mesh(models.get(key), finish)
  mesh.castShadow = mesh.receiveShadow = true
  const blob = new T.Mesh(plane, shadow)
  blob.position.y = .026
  const wheels = new T.InstancedMesh(wheel, finish, 4)
  wheels.castShadow = wheels.receiveShadow = true
  wheels.instanceMatrix.setUsage(T.DynamicDrawUsage)
  group.userData.drive = suspension(mesh,wheels)
  group.add(mesh, blob, wheels)
  return group
}

function bodywork(paint, variant) {
  const positions = [], colors = [], weights = []
  const coupe = variant === 0, taxi = variant === 2
  const enamel = [paint, .41], chrome = [0xabb5ba, .87], rim = [0x6e797f, .47]
  const glass = [0x10202f, 1.05], black = [0x12141b, 0], tire = [0x23252c, 0]
  const red = [0xe40714, -.9], amber = [0xff9305, -.68], lamp = [0xfff4d0, -1.4]
  const white = [0xfaf3da, 0], blue = [0x112545, 0]
  const rgb = new T.Color()
  function face(mat, a,b,c,d) {
    rgb.set(mat[0])
    positions.push(...a,...b,...c)
    if (d) positions.push(...a,...c,...d)
    for(let i=0; i<(d?6:3); i++) {
      colors.push(rgb.r,rgb.g,rgb.b)
      weights.push(mat[1])
    }
  }
  function box(mat,x,y,z,w,h,l) {
    const left=x-w/2, right=x+w/2, bottom=y-h/2, top=y+h/2, front=z-l/2, back=z+l/2
    const a=[left,bottom,front], b=[right,bottom,front], c=[right,top,front], d=[left,top,front]
    const e=[left,bottom,back], f=[right,bottom,back], g=[right,top,back], h1=[left,top,back]
    face(mat,a,b,c,d)
    face(mat,e,f,g,h1)
    face(mat,a,b,f,e)
    face(mat,c,d,h1,g)
    face(mat,a,e,h1,d)
    face(mat,b,f,g,c)
  }
  // Revolve a radial cross-section around the axle (or the exhaust axis).
  function lathe(x,y,z,profile,alongZ=false,n=16) {
    for(let i=0; i<n; i++) {
      function point([depth,radius],j) {
        const a = j * Math.PI*2/n
        const u = radius*Math.cos(a), v = radius*Math.sin(a)
        return alongZ ? [x+u,y+v,z+depth] : [x+depth,y+v,z+u]
      }
      for(let k=1; k<profile.length;k++) {
        const a=profile[k-1], b=profile[k]
        if(!a[1]) face(b[2],point(a,i),point(b,i),point(b,i+1))
        else if(!b[1]) face(b[2],point(a,i),point(b,i),point(a,i+1))
        else face(b[2],point(a,i),point(b,i),point(b,i+1),point(a,i+1))
      }
    }
  }

  const belt = coupe ? .86 : .95
  box(black,0,.33,0,1.41,.32,4.13)
  box(black,0,.731,0,1.67,.055,4.05)
  // Body sections contour the four wheel arches, with a pinched nose and tail.
  for(const s of [-1,1]) {
    const cuts = [[-2.19,.26,.834,belt-.096],[-1.96,.215,.926,belt-.045]]
    for(const z of [-axle,axle]) {
      cuts.push([z-.405,.20,.935,belt])
      for(let j=0;j<=10;j++) {
        const angle=Math.PI*j/10
        cuts.push([z-.405*Math.cos(angle),.34+.405*Math.sin(angle),.935,belt])
      }
      cuts.push([z+.405,.20,.935,belt])
    }
    cuts.push([1.98,.238,.925,belt+.018],[2.18,.28,.865,belt+.016])
    let last
    for(const [z,base,width,h] of cuts) {
      const x=s*width
      const section = [[s*.69,base,z],[x*.98,base,z],[x,h-.095,z],[x*.945,h-.018,z],[x*.84,h,z],[0,h+.016,z]]
      if(last) for(let k=1;k<section.length;k++) face(k===1?black:enamel,last[k-1],section[k-1],section[k],last[k])
      last=section
    }
    box(black,s*.924,.212,0,.052,.078,1.98)
    box(chrome,s*.95,.255,0,.008,.018,1.97)
    box(amber,s*.94,.59,-1.84,.012,.057,.12)
    box(red,s*.94,.59,1.84,.012,.055,.12)
    // Recessed door shut lines, cill vents, and hood creases.
    for(const z of (coupe ? [-.79,.756] : [-.933,.191,.912])) {
      face(black,[s*.924,.251,z],[s*.924,.251,z+.008],[s*.938,belt-.094,z+.008],[s*.938,belt-.094,z])
      face(black,[s*.938,belt-.094,z],[s*.938,belt-.094,z+.008],[s*.878,belt-.013,z+.008],[s*.878,belt-.013,z])
    }
    if (coupe) {
      for(let i=0;i<3;i++) {
        const z=-.946+i*.041
        face(black,[s*.938,.704,z],[s*.938,.704,z+.022],[s*.938,.531,z+.069],[s*.938,.531,z+.054])
      }
      for (const dir of [-1,1]) {
        const x=s*.42
        face(enamel,[x,.916,-1.02],[x,.897,-1.72],[x+dir*.114,.868,-1.735],[x+dir*.124,.871,-1.02])
      }
      box(black,s*.42,.891,-1.018,.20,.042,.01)
    }
  }

  // Glazing, A/B/C pillars and crowned roof.
  const roof = coupe ? 1.316 : 1.475
  const front = coupe ? -.85 : -1.13, rear = coupe ? 1.54 : 1.58
  const start=front+.618, end=rear-(coupe?.903:.595)
  const low=belt+.012, high=roof-.064
  for(const s of [-1,1]) {
    function side(f,t=0) {
      return [s*(.794-.145*t),low+(high-low)*t,front+(rear-front)*f+t*((start-front)+(end-start-rear+front)*f)]
    }
    function strip(m,u,v) {
      face(m,side(u),side(v),side(v,1),side(u,1))
    }
    const pillar=coupe?.64:.485
    strip(enamel,0,.046)
    strip(glass,.046,pillar)
    strip(black,pillar,pillar+.046)
    strip(glass,pillar+.046,coupe?.819:.915)
    strip(enamel,coupe?.819:.915,1)
    box(chrome,.796*s,low,(front+rear)/2,.029,.032,rear-front)
    box(chrome,.65*s,high,(start+end)/2,.024,.022,end-start)
    box(black,s*.875,belt+.10,front+.32,.21,.038,.055)
    box(enamel,s*.988,belt+.137,front+.32,.166,.104,.17)
    box(rim,s*.988,belt+.137,front+.408,.146,.082,.008)
    for(const z of (coupe?[.556]:[.047,.918])) {
      box(black,s*.938,belt-.134,z,.017,.045,.176)
      box(chrome,s*.949,belt-.118,z,.024,.028,.172)
    }
    face(enamel,[s*.65,high,start],[s*.65,high,end],[s*.56,roof,end],[s*.56,roof,start])
    for(const [z0,z1] of [[front,start],[rear,end]]) {
      face(glass, [0,low,z0],[s*.795,low,z0],[s*.65,high,z1],[0,high,z1])
      face(enamel,[0,high,z1],[s*.65,high,z1],[s*.56,roof,z1],[0,roof,z1])
    }
  }
  box(black,0,low+.008,front,1.55,.022,.044)
  box(chrome,0,low+.006,rear,1.56,.024,.025)
  for(let j=1;j<=7;j++) {
    const t=j*.1
    const z=rear+(end-rear)*t
    box([0x394348,.47],0,low+(high-low)*t+.002,z,1.57-.29*t,.003,.005)
  }
  box(enamel,0,roof-.022,(start+end)/2,1.12,.044,end-start)
  if(taxi) {
    box(black,0,roof+.02,.08,.69,.04,.25)
    box(lamp,0,roof+.113,.08,.64,.16,.22)
    for(const s of [-1,1]) for(let i=0;i<16;i++) {
      box(black,s*.937,.58+(i%2)*.106,(i-7.5)*.106,.012,.106,.106)
    }
  }

  // Recessed grille, front valance, running lights.
  box(enamel,0,.506,-2.168,1.67,belt-.358,.047)
  box(black,0,.542,-2.194,1.647,.245,.025)
  box(chrome,0,.403,-2.203,1.79,.07,.091)
  box(black,0,.31,-2.192,1.678,.092,.063)
  for(let i=0;i<5;i++) box(rim,0,.461+i*.043,-2.212,.772,.012,.016)
  for(const s of [-1,1]) {
    if(coupe){
      for(const x of [.506,.709]) lathe(s*x,.548,-2.21,[[0,.099],[-.016,.087,chrome],[-.026,.072,rim],[-.027,0,lamp]],true,12)
    } else box(lamp,.606*s,.547,-2.21,.389,.165,.026)
    box(amber,s*.73,.318,-2.228,.167,.053,.023)
  }

  // Tail panel, lens stack, lip spoiler and twin chrome tips.
  box(enamel,0,.564,2.15,1.739,belt-.261,.069)
  box(black,0,.612,2.185,1.705,.252,.041)
  box(coupe?chrome:black,0,.424,2.2,1.798,.074,.10)
  box(black,0,.333,2.174,1.65,.109,.102)
  if(coupe) {
    box(enamel,0,.907,2.118,1.729,.071,.151)
    box(black,0,.946,2.13,1.739,.019,.153)
  }
  for(const s of [-1,1]) {
    for(let i=0;i<3;i++){
      const x=s*(.361+i*.175)
      box([0x840017,0],x,.61,2.211,.161,.193,.019)
      box(red,x,.638,2.222,.144,.082,.013)
      box(i===0?white:i===2?amber:red,x,.558,2.222,.144,.047,.013)
    }
    lathe(s*.67,.292,2.19,[[0,.071],[.058,.071,rim],[.058,.053,chrome],[.054,0,black]],true,12)
  }
  // Split-wing deck badge.
  for(const side of [-1,1]){
    face(chrome,[0,.773,2.188],[side*.144,.831,2.188],[side*.037,.815,2.188],[0,.791,2.188])
  }
  box(chrome,0,.613,2.213,.479,.239,.02)
  box(white,0,.613,2.225,.446,.211,.012)
  box(red,0,.688,2.234,.203,.015,.006)
  // Tiny screen-independent 3x5 registration lettering, BAY 63.
  const glyphs=[['110','101','110','101','110'],['010','101','111','101','101'],['101','101','010','010','010'],['111','100','111','101','111'],['111','001','111','001','111']]
  glyphs.forEach((glyph,i)=>glyph.forEach((row,j)=>[...row].forEach((bit,k)=>{
    if(bit==='1'){
      const x=(i*4+k-9)*.019,y=.646-j*.024
      face(blue,[x,y,2.236],[x+.019,y,2.236],[x+.019,y+.024,2.236],[x,y+.024,2.236])
    }
  })))
  const shell = build()
  if(!wheel) {
    positions.length = colors.length = weights.length = 0
    lathe(0,0,0,[
      [-.122,0],[-.122,.31,tire],[-.101,radius,tire],[-.047,radius,tire],
      [-.034,.335,black],[-.027,radius,tire],[.041,radius,tire],[.05,.335,black],
      [.063,radius,tire],[.091,radius,tire],[.122,.315,tire],[.125,.273,tire],
      [.125,.262,black],[.125,.234,tire],[.13,.224,chrome],[.111,.21,rim],
      [.084,.21,black],[.084,0,black]
    ],false,20)
    lathe(0,0,0,[[.085,.177],[.086,.164,rim],[.086,.082,[0x484c56,.15]],[.087,0,black]],false,20)
    for(let i=0;i<5;i++) {
      const a=i*Math.PI*.4
      function spoke(r,offset,depth=.131) {
        return [depth,Math.sin(a+offset)*r,Math.cos(a+offset)*r]
      }
      for(const d of [-1,1]) {
        face(chrome,spoke(.045,d*.38,.116),spoke(.216,d*.233),spoke(.216,d*.145),spoke(.045,d*.04,.116))
        face(rim,spoke(.045,d*.38,.116),spoke(.216,d*.233),spoke(.208,d*.233,.098),spoke(.045,d*.38,.098))
      }
      lathe(0,.046*Math.sin(a),.046*Math.cos(a),[[.117,.009],[.125,.007,rim],[.126,0,black]],false,5)
    }
    lathe(0,0,0,[[.114,.068],[.117,.031,chrome],[.124,.024,black],[.125,0,chrome]],false,12)
    wheel=build()
  }
  return shell

  function build(){
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geometry.setAttribute('finishWeight',new T.Float32BufferAttribute(weights,1))
    geometry.computeVertexNormals()
    return geometry
  }
}
