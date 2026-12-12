// Estate-specific parts are baked into the existing indexed body, door and
// wheel batches. All measurements are in the same frame as car-model.js.
const pi=Math.PI
const steps=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
const lerp=(a,b,t)=>a+(b-a)*t

export function wagonDetail({finish,chrome,alloy,graphite,trim,black,rubber,tire,tread,
  amber,reflector,led,lamp,radius,axle,arch}) {
  // The two veneers share a varnish shader, with a separate grain direction
  // for the upright stiles. The far model keeps their average paint colours.
  const walnut=finish(0x81482b,.37,.04,-6)
  const ash=finish(0xd2a46a,.34,.04,-6)
  const stile=finish(0xcf9f68,.34,.04,-7)
  const brass=finish(0xcd9452,.28,.62)
  const porcelain=finish(0xd9d1b5,.68)
  const weatherstrip=finish(0x272421,.77,0,-8)
  const seal=finish(0x131415,.55)
  const reflectorGlass=finish(0xe2e4db,.19,.26,.31)

  // Stamped steel wheel with a thin ivory stripe, ventilated trim ring,
  // domed centre cap and five recessed wheel nuts.
  function wheel(part,x,y,z,s,detail) {
    const spin=(profile,n)=>part.lathe(x,y,z,profile.map(([d,r,m])=>[s*d,r,m]),n)
    if(!detail) {
      spin([[-.112,0],[-.112,radius,tire],[.11,radius,tread],[.122,.20,tire],[.127,0,alloy]],12)
      return
    }
    spin([[-.113,0],[-.113,.314,rubber],[-.097,.335,tire],[-.081,radius,tread],
      [-.041,radius,tread],[-.037,.334,black],[-.031,radius,rubber],
      [.031,radius,tread],[.037,.334,black],[.041,radius,rubber],
      [.081,radius,tread],[.105,.334,tread],[.12,.31,tire],[.126,.282,tire],
      [.126,.271,rubber],[.126,.255,porcelain],[.123,.224,tire],[.119,.205,tire],
      [.127,.197,chrome],[.117,.185,alloy],[.098,.174,graphite],[.097,0,black]],36)
    spin([[.099,.157],[.114,.151,chrome],[.115,.111,alloy],[.121,.1,chrome],
      [.122,.072,alloy],[.13,.067,chrome],[.14,.036,alloy],[.142,.031,brass],[.142,0,trim]],24)
    for(let i=0;i<16;i++) {
      const angle=i*pi/8
      const point=(r,a,d)=>[d,r*Math.sin(angle+a),r*Math.cos(angle+a)]
      part.patch(alloy,[[point(.151,-.094,.112),point(.151,.094,.112)],
        [point(.182,-.072,.115),point(.182,.072,.115)]])
      part.quad(chrome,point(.155,-.094,.112),point(.181,-.072,.115),
        point(.181,-.086,.1),point(.155,-.109,.1))
    }
    for(let i=0;i<5;i++) {
      const angle=i*2*pi/5
      part.lathe(0,.084*Math.sin(angle),.084*Math.cos(angle),
        [[.122,.015],[.124,.012,black],[.131,.009,alloy],[.131,0,chrome]],6)
    }
  }

  // Run the bottom rail around each arch. Reuse the skin's exact cuts to
  // avoid bridging an opening or clipping the paint on the return.
  function siding(part,s,cuts,shape,detail) {
    const edges=cuts.filter(([z])=>Math.abs(z)<=2.061).map(([z])=>z)
    if(detail && Math.abs(edges[0])>.8) {
      const centre=Math.sign(edges[0])*axle
      for(const d of [-1,1])edges.push(centre+d*(arch+.043),centre+d*(arch+.056))
      edges.sort((a,b)=>a-b)
    }
    const rows=edges.map(z=>{
      // The guard extends radially outwards. A vertical offset alone
      // would leave slices of timber protruding at the sides of the tire.
      const dz=Math.abs(z)-axle
      const bottom=Math.max(.418,radius+Math.sqrt(Math.max(0,(arch+.055)**2-dz*dz)))
      const top=shape.shoulder(z)-.019
      const bead=Math.min(.033,(top-bottom)*.25)
      const p=(y,d)=>[s*(shape.sideX(z,y)+d),y,z]
      return {p,top,bottom,bead}
    })
    const strip=(mat,fn)=>part.patch(mat,rows.map(fn),s<0)
    if(!detail) {
      strip(walnut,({p,top,bottom})=>[p(bottom,.024),p(top,.024)])
      strip(ash,({p,top})=>[p(top-.032,.029),p(top,.029)])
      return
    }
    strip(walnut,({p,top,bottom})=>[0,.5,1].map(t=>p(lerp(bottom,top,t),.011)))
    strip(ash,({p,top,bead})=>[p(top-bead,.019),p(top-.006,.022),p(top,.014)])
    strip(ash,({p,bottom,bead})=>[p(bottom,.021),p(bottom+bead,.019)])
    strip(chrome,({p,top})=>[p(top,.014),p(top+.009,.009)])
    strip(seal,({p,bottom})=>[p(bottom-.008,.015),p(bottom,.021)])
    for(const end of [0,1]){
      const z=end?edges.at(-1):edges[0]
      const {top,bottom,bead}=end?rows.at(-1):rows[0]
      const a=z+(end?-.034:.034)
      part.patch(stile,steps(4,t=>{
        const y=lerp(bottom+bead,top-bead,t)
        return [z,a].map(v=>[s*(shape.sideX(v,y)+.018),y,v])
      }),end ? s<0 : s>0)
    }
  }

  function pull(part,s,z,detail,shape) {
    const y=z>1 ? .835 : .783
    const x=shape.sideX(z,y)
    part.box(chrome,s*(x+.041),y,z,.039,.033,.179)
    if(!detail)return
    part.box(seal,s*(x+.022),y-.009,z,.026,.064,.202,.008)
    for(const sign of [-1,1])part.box(alloy,s*(x+.041),y-.007,z+sign*.083,.043,.045,.019)
    if(z<1)part.lathe(s*(x+.023),y-.075,z+.047,[[0,.015],[s*.009,.012,chrome],[s*.01,0,black]],8)
  }

  // Polished luggage basket, teak runners on cushioned crossbars. The feet
  // bridge the curved roof, whose centre lies 1.55 m above the road.
  function rack(part,detail) {
    for(const s of [-1,1]){
      for(const z of [-.105,1.449]) {
        part.box(weatherstrip,s*.565,1.516,z,.109,detail ? .063 : .103,.18)
        if(detail)part.box(alloy,s*.565,1.542,z,.064,.057,.116,.014)
      }
      part.box(chrome,s*.565,1.571,.672,.043,.032,1.89,detail ? .011 : 0)
    }
    for(const z of [-.105,1.449])part.box(graphite,0,1.572,z,1.18,.036,.085)
    if(!detail){
      for(const s of [-1,1])part.box(alloy,s*.565,1.646,.67,.03,.028,1.844)
      return
    }
    for(const x of [-.42,-.21,0,.21,.42]) {
      part.box(ash,x,1.601,.672,.077,.022,1.82,.008)
      for(const z of [-.105,1.449])part.box(alloy,x,1.614,z,.042,.006,.049)
    }
    // Curve the horizontal rails around four radiused corners and close
    // the eyelets with vertical pillars, in one continuous tube.
    const ring=[]
    for(let i=0;i<4;i++)for(let k=0;k<=4;k++){
      const theta=(i+k/4)*pi/2
      const sx=i===0||i===3?1:-1,sz=i<2?1:-1
      ring.push(steps(8,t=>{
        const r=.084+.014*Math.cos(t*2*pi)
        return [sx*.481+r*Math.cos(theta),1.646+.014*Math.sin(t*2*pi),.672+sz*.844+r*Math.sin(theta)]
      }))
    }
    part.patch(chrome,[...ring,ring[0]])
    for(const s of [-1,1])for(const z of [-.105,.672,1.449]){
      part.box(alloy,s*.565,1.61,z,.03,.081,.044,.008)
      part.box(weatherstrip,s*.565,1.584,z,.049,.023,.066)
    }
  }

  // Roll each end of the bright bumper around the body and set its rubber
  // rubbing strip just proud of the polished centre.
  function bumper(part,dir,detail) {
    const turns=detail ? [[0,0],[.62,.005],[.814,.012],[.852,.023],[.879,.047],[.893,.091],[.895,.214]]
                       : [[0,0],[.85,.02],[.89,.17]]
    const sections=[...turns.slice(1).reverse().map(([x,b])=>[-x,b]),...turns]
    const strip=(material,profile)=>part.patch(material,sections.map(([x,b])=>
      profile.map(([y,d])=>[x,y,dir*(d-b)])),dir>0)
    strip(chrome,detail ? [[.262,2.153],[.262,2.244],[.277,2.27],[.318,2.275],
      [.405,2.275],[.426,2.265],[.443,2.233],[.443,2.133]]
      : [[.267,2.193],[.284,2.27],[.423,2.27],[.44,2.17]])
    strip(weatherstrip,detail ? [[.316,2.269],[.328,2.288],[.378,2.288],[.391,2.269]]
                              : [[.316,2.28],[.39,2.28]])
    if(!detail)return
    for(const side of [-1,1]){
      part.box(graphite,side*.474,.341,dir*2.28,.082,.206,.06,.019)
      part.box(weatherstrip,side*.474,.341,dir*2.312,.064,.173,.026,.011)
      part.box(dir>0?reflector:amber,side*.691,.349,dir*2.287,.176,.037,.014,.005)
    }
  }

  // A three-piece grille with a dark radiator recess, fine vertical pickets
  // and separate horizontal bars, flanked by pairs of rectangular sealed beams.
  function nose(part,detail) {
    part.box(chrome,0,.629,-2.185,1.674,.326,.076,detail ? .021 : 0)
    part.box(black,0,.629,-2.222,1.613,.282,.021)
    for(const s of [-1,1]) {
      if(!detail) {
        part.box(lamp,s*.607,.65,-2.247,.386,.156,.036)
        part.box(amber,s*.607,.532,-2.242,.37,.044,.03)
        continue
      }
      for(const x of [.394,.813])part.box(alloy,s*x,.626,-2.237,.023,.288,.026,.008)
      for(const x of [.506,.708]){
        part.box(chrome,s*x,.653,-2.234,.191,.164,.033,.012)
        part.box(seal,s*x,.653,-2.251,.176,.146,.015,.006)
        // Convex lens, with a flat mounting flange and fluted glass.
        part.patch(reflectorGlass,steps(5,v=>steps(6,u=>{
          const a=u*2-1,b=v*2-1
          return [s*x+.08*a,.653+.067*b,-2.259-.014*(1-a*a)*(1-b*b)]
        })),true)
      }
      part.box(alloy,s*.604,.527,-2.24,.385,.058,.026,.007)
      part.box(amber,s*.604,.527,-2.255,.364,.044,.017,.006)
      part.box(chrome,s*.592,.528,-2.263,.013,.052,.009)
    }
    if(!detail){
      for(const y of [.57,.685])part.box(alloy,0,y,-2.24,.774,.018,.013)
      return
    }
    for(let i=-12;i<=12;i++){
      const x=i*.029
      part.box(graphite,x,.629,-2.235,.013,.261,.023)
      part.quad(alloy,[x-.004,.501,-2.247],[x-.004,.757,-2.247],
        [x+.004,.757,-2.247],[x+.004,.501,-2.247])
    }
    for(let i=-2;i<=2;i++)part.box(alloy,0,.631+.047*i,-2.251,.756,.008,.012)
    part.box(chrome,0,.631,-2.255,.021,.299,.02)
    // Original sunset medallion inset into a cast brass shield.
    part.lathe(0,.631,-2.261,[[0,.065],[-.008,.058,chrome],[-.012,.047,brass],[-.012,0,black]],18,true)
    part.patch(brass,steps(12,u=>[[0,.631,-2.275],
      [.034*Math.cos(pi*u),.631+.034*Math.sin(pi*u),-2.275]]),true)
    for(let i=0;i<3;i++)part.box(brass,0,.623-i*.009,-2.275,.069-.009*i,.004,.004)
    part.box(seal,0,.301,-2.27,.459,.09,.03)
  }

  function tailgate(part,detail) {
    // The upper crown of the sheet metal extends to Z 2.197. Stop the
    // veneer just behind the registration frame and keep its face clear.
    part.box(walnut,0,.688,2.191,1.22,.425,.027)
    for(const y of [.488,.889])part.box(ash,0,y,2.204,1.243,.033,.024)
    for(const side of [-1,1]) {
      const x=side*.731
      part.box(stile,side*.602,.689,2.205,.038,.384,.019)
      part.box(chrome,x,.689,2.188,.212,.43,.062,detail ? .016 : 0)
      part.box(seal,x,.689,2.219,.192,.411,.017)
      // Upper indicator, clear reversing lamp and twin red reflectors.
      for(const [y,h,mat] of [[.836,.082,amber],[.747,.069,reflectorGlass],
        [.649,.105,led],[.544,.081,led]]) {
        part.box(mat,x,y,2.233,.166,h,.028,detail ? .009 : 0)
      }
      if(!detail)continue
      for(const y of [.494,.884])for(const s of [-1,1]){
        part.lathe(x+s*.084,y,2.224,[[0,.006],[.006,.004,alloy],[.006,0,graphite]],6,true)
      }
      part.box(black,side*.627,.696,2.21,.009,.437,.013)
      // Liftgate hinge plates, mounting bolts and two wraparound rubbers.
      part.box(graphite,side*.419,.88,2.211,.123,.054,.027,.009)
      part.box(alloy,side*.419,.88,2.228,.112,.027,.017,.008)
      for(const dx of [-.036,.036]){
        part.lathe(side*.419+dx,.879,2.236,[[0,.008],[.005,.006,chrome],[.005,0,black]],6,true)
      }
      part.box(seal,side*.208,.791,2.207,.067,.067,.022,.01)
      part.box(chrome,side*.208,.791,2.228,.048,.054,.045,.01)
    }
    part.box(chrome,0,.799,2.244,.456,.031,.032,detail ? .012 : 0)
    if(!detail)return
    part.box(black,0,.79,2.211,.368,.061,.014,.007)
    part.box(chrome,0,.913,2.196,1.276,.012,.029)
    part.box(weatherstrip,0,.457,2.204,1.66,.029,.064)
    part.lathe(-.357,.684,2.205,[[0,.03],[.009,.026,chrome],[.012,.022,brass],[.013,0,seal]],16,true)
    part.box(graphite,-.357,.683,2.22,.018,.006,.006)
    part.lathe(.689,.234,2.175,[[0,.046],[.099,.045,alloy],[.104,.04,chrome],[.096,0,black]],18,true)
    // Ridged load sill on top of the rear bumper.
    part.box(weatherstrip,0,.447,2.178,.977,.014,.116)
    for(let i=-8;i<=8;i++)part.box(graphite,i*.055,.457,2.18,.014,.009,.103)
  }

  function fascia(part,shape,detail) {
    for(const dir of [-1,1])bumper(part,dir,detail)
    nose(part,detail)
    tailgate(part,detail)
    for(const side of [-1,1]){
      pull(part,side,1.25,detail,shape)
      if(!detail)continue
      const {sideX,shoulder}=shape
      const seam=1.44
      part.patch(seal,steps(5,t=>{
        const y=lerp(.796,shoulder(seam),t)
        return [seam-.004,seam+.004].map(z=>[side*(sideX(z,y)+.024),y,z])
      }),side>0)
      // Wrap markers over the changing shoulder radius at both ends.
      for(const dir of [-1,1]){
        for(const [mat,w,h,d] of [[chrome,.054,.059,.013],[dir>0?reflector:amber,.043,.047,.019]]){
          part.patch(mat,steps(4,t=>{
            const z=dir*2.123+w*(2*t-1)
            return [.69-h,.69+h].map(y=>[side*(sideX(z,y)+d),y,z])
          }),side<0)
        }
      }
    }
  }

  function bench(part) {
    const cloth=finish(0x835235,.78),piping=finish(0xaf8058,.65)
    part.box(weatherstrip,0,.807,1.338,1.501,.099,1.25,.023)
    part.box(cloth,0,.774,1.028,1.4,.33,.192,.041)
    part.box(piping,0,.919,1.108,1.28,.009,.017)
    // Bolster the saddle-cloth headrests, with a welt following the
    // rounded corners and two exposed steel supports apiece.
    for(const x of [-.416,.416]) {
      for(const dx of [-.077,.077])part.box(alloy,x+dx,.951,1.07,.016,.077,.016)
      const rim=(r,z)=>steps(20,t=>{
        const round=v=>Math.sign(v)*Math.sqrt(Math.abs(v))
        return [x+.161*r*round(Math.cos(2*pi*t)),1.041+.081*r*round(Math.sin(2*pi*t)),z]
      })
      part.patch(cloth,[rim(0,1.002),rim(.83,1.01),rim(1,1.04),rim(1,1.087)])
      part.patch(piping,[rim(1,1.087),rim(.987,1.094)])
      part.patch(cloth,[rim(.987,1.094),rim(.87,1.118),rim(0,1.137)])
    }
  }

  return {wheel,siding,rack,pull,fascia,bench}
}
