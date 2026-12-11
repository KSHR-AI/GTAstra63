import * as T from 'three'

// Each car uses a single opaque draw. Finish is the weight of the sky
// reflection on paint or glass. Negative weights mark lit lenses.
const finish = new T.MeshPhongMaterial({
  vertexColors: true, side: T.DoubleSide, shininess: 56, specular: 0x484848,
})
finish.onBeforeCompile = shader => {
  shader.vertexShader = 'attribute float finishWeight; varying float vFinish;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finishWeight;')
  shader.fragmentShader = 'varying float vFinish;\n' +
    shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 viewDir = normalize(vViewPosition);
      vec3 reflected = inverseTransformDirection(reflect(-viewDir, normal), viewMatrix);
      float horizon = smoothstep(0.0, 0.19, reflected.y);
      float grazing = pow(1.0 - clamp(dot(normal, viewDir), 0., 1.), 3.0);
      vec3 sky = mix(vec3(.96,.82,.69), vec3(.25,.52,.9), smoothstep(.1,.9,reflected.y));
      outgoingLight += sky * horizon * max(vFinish, 0.) * (.3 + .66 * grazing);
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
export function car(color = 0xcb3524, variant = 0) {
  const group = new T.Group()
  const paint = new T.Color(color)
  const key = variant + ':' + paint.getHexString()
  if (!models.has(key)) models.set(key, bodywork(paint, variant))
  const mesh = new T.Mesh(models.get(key), finish)
  mesh.castShadow = mesh.receiveShadow = true
  const blob = new T.Mesh(plane, shadow)
  blob.position.y = .026
  group.add(mesh, blob)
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
        face(b[2],point(a,i),point(b,i),point(b,i+1),point(a,i+1))
      }
    }
  }

  const belt = coupe ? .86 : .95
  const axle = 1.38
  box(black,0,.33,0,1.41,.32,4.13)
  box(black,0,.757,0,1.76,.055,4.26)
  // Body sections contour the four wheel arches, with a pinched nose and tail.
  for(const s of [-1,1]) {
    const cuts = [[-2.19,.26,.834,belt-.096],[-1.96,.215,.926,belt-.045]]
    for(const z of [-axle,axle]) {
      cuts.push([z-.39,.20,.935,belt])
      for(let j=0;j<=10;j++) {
        const angle=Math.PI*j/10
        cuts.push([z-.39*Math.cos(angle),.34+.39*Math.sin(angle),.935,belt])
      }
      cuts.push([z+.39,.20,.935,belt])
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
    for(const z of [-axle,axle]) {
      lathe(0,.342,z,[
        [.705*s,0],[.705*s,.31,tire],[.744*s,.342,tire],[.913*s,.342,tire],
        [.953*s,.307,tire],[.953*s,.234,tire],[.958*s,.221,chrome],[.937*s,.201,rim],[.937*s,0,black]
      ],false,20)
      for(let i=0;i<5;i++) {
        function spoke(r,offset){
          const a=i*Math.PI*.4+offset
          return [s*.96,.342+Math.sin(a)*r,z+Math.cos(a)*r]
        }
        face(chrome,spoke(.045,-.48),spoke(.224,-.05),spoke(.224,.154),spoke(.045,.48))
      }
      lathe(0,.342,z,[[.961*s,.068],[.965*s,.046,rim],[.965*s,0,chrome]],false,10)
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
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('finishWeight',new T.Float32BufferAttribute(weights,1))
  geometry.computeVertexNormals()
  return geometry
}
