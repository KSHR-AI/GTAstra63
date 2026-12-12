// Local +X faces out. Both axles share this mesh and the suspension turns
// the left instances through half a turn before rolling them.
export function roadsterWheel(kit,part,x,y,z,s) {
  const {finish,chrome,graphite,trim,black,rubber,tire,tread,radius}=kit
  const bronze=finish(0xc29d76,.27,.74)
  const steel=finish(0x999998,.41,.56)
  const spin=(profile,n)=>part.lathe(x,y,z,profile.map(([d,r,m])=>[s*d,r,m]),n)
  const point=(r,a,d)=>[x+s*d,y+r*Math.sin(a),z+r*Math.cos(a)]

  // Twin grooves, rounded shoulders and a turned lip. Keep metal inside
  // the wheel shader's .228 m boundary for the sidewall moulding.
  spin([
    [-.122,0],[-.122,.307,rubber],[-.112,.33,tire],[-.091,radius,tread],
    [-.048,radius,tread],[-.041,.334,black],[-.034,radius,rubber],
    [.034,radius,tread],[.041,.334,black],[.048,radius,rubber],
    [.092,radius,tread],[.114,.33,tread],[.126,.301,tire],[.122,.232,tire],
    [.127,.227,rubber],[.131,.219,chrome],[.117,.21,bronze],
    [.056,.204,graphite],[.052,0,black]
  ],32)

  // Slotted disc recessed behind the spoke webs.
  spin([[.054,.189],[.066,.184,graphite],[.066,.102,steel],[.073,0,trim]],22)
  for(let i=0;i<15;i++) {
    const a=i*2*Math.PI/15
    part.quad(trim,point(.126,a,.0665),point(.126,a+.04,.0665),
      point(.177,a+.195,.0665),point(.177,a+.165,.0665))
  }

  // Each pair shares a spine to the fork. The crest of each branch
  // bows forward before sweeping back into the barrel.
  for(let i=0;i<5;i++) for(const side of [-1,1]) {
    const angle=i*2*Math.PI/5
    const branch=(r,sweep,inner,ridge,outer,d)=>{
      const p=(offset,depth)=>point(r,angle+sweep+side*offset,depth)
      return [p(inner,.094),p(inner,d-.004),p(ridge,d),p(outer,d-.007),p(outer,.094)]
    }
    const rows=[
      branch(.056,0,0,.108,.406,.103),
      branch(.111,.034,0,.059,.216,.12),
      branch(.162,.12,.094,.139,.253,.134),
      branch(.217,.254,.196,.228,.324,.122)
    ]
    for(const [j,mat] of [graphite,chrome,bronze,graphite].entries()) {
      const strip=j===0?rows.slice(1):rows
      part.patch(mat,strip.map(row=>[row[j],row[j+1]]),side*s<0)
    }
    part.patch(graphite,rows.map(row=>[row[4],row[0]]),side*s<0)
  }

  // Raised hexagonal centre lock in a recessed graphite seat.
  spin([[.072,.071],[.1,.062,graphite],[.108,.04,bronze],[.108,0,trim]],20)
  spin([[.107,.035],[.12,.035,graphite],[.124,.031,chrome],
    [.124,.019,bronze],[.12,0,black]],6)
}
