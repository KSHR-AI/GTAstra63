import * as T from 'three'

const {PI,sin,cos,SQRT1_2}=Math,mid=4.93
const gold=0xf3bf68,bronze=0xb37b42,honey=0xffda8c,amber=0xf69b42
const ebony=0x221e22,walnut=0x623728,sea=0x15545a,ink=0x102e37,lagoon=0x307779

// Each elevation has its own right-handed frame. Depth runs into the hall.
// Keep the facets split along the creases of the castings and gilded bands.
function relief(kit){
  const batches=new Map(),tint=new T.Color()
  function frame(point){
    function face(finish,color,points){
      let b=batches.get(finish)
      if(!b){
        b={xyz:[],rgb:[],index:[]}
        batches.set(finish,b)
      }
      const first=b.xyz.length/3
      tint.set(color)
      for(const [u,v,d,k=1] of points){
        b.xyz.push(...point(u,v,d))
        b.rgb.push(tint.r*k,tint.g*k,tint.b*k)
      }
      for(let i=2;i<points.length;i++)b.index.push(first,first+i-1,first+i)
    }
    function band(finish,color,a,b){
      for(let i=0;i<a.length;i++){
        const j=(i+1)%a.length
        face(finish,color,[a[i],a[j],b[j],b[i]])
      }
    }
    function panel(finish,color,x,y,w,h,d,base=0,bevel=.012){
      const front=rect(x,y,w-bevel*2,h-bevel*2,d)
      band(finish,color,rect(x,y,w,h,base),front)
      face(finish,color,front)
    }
    return {face,band,panel}
  }
  function finish(){
    for(const [kind,{xyz,rgb,index}] of batches){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
      g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
      g.setIndex(index)
      kit.add(kind,0xffffff,g)
    }
  }
  return {frame,finish}
}

function rect(x,y,w,h,d){
  w*=.5
  h*=.5
  return [[x-w,y-h,d],[x+w,y-h,d],[x+w,y+h,d],[x-w,y+h,d]]
}
function circle(x,y,r,d,n){
  return Array.from({length:n},(_,i)=>[x+r*cos(2*PI*i/n),y+r*sin(2*PI*i/n),d])
}

// Pleated enamel palmettes, each leaf folded over a gilded rib.
function fan({face},x,y,w,h,d){
  const xy=(u,v,z=0)=>[x+u*w,y+v*h,d+z]
  const base=xy(0,0)
  for(let i=-4;i<=4;i++)for(const s of [-1,1]){
    function tip(b,r,z){
      const a=i*.218+b*s
      return xy(r*sin(a),r*cos(a),z)
    }
    const crest=tip(0,1,.025),edge=tip(.109,.93,0),rib=tip(.018,.959,.018)
    const leaf=s>0?(i%2?sea:ink):(i%2?lagoon:sea)
    face('ceramic',leaf,s>0?[base,edge,rib]:[base,rib,edge])
    face('brass',bronze,s>0?[base,rib,crest]:[base,crest,rib])
    face('brass',gold,s>0?[rib,edge,crest]:[rib,crest,edge])
  }
  for(const s of [-1,1]){
    const a=xy(0,-.66),b=xy(s*.105,0),c=xy(0,.21,.008),r=xy(0,0,.038)
    face('brass',s<0?bronze:gold,s<0?[r,c,b,a]:[r,a,b,c])
  }
}

function velvet(wall,x,width,y=2.73,h=3.10){
  const {face,band}=wall
  // Cut corners align with the octagonal ceiling recess.
  function outline(t,d){
    const u=width/2-t,v=h/2-t,c=.16-.5*t
    return [[-u+c,-v],[u-c,-v],[u,-v+c],[u,v-c],[u-c,v],[-u+c,v],[-u,v-c],[-u,-v+c]]
      .map(([a,b])=>[x+a,y+b,d])
  }
  band('wood',ebony,outline(0,.001),outline(.033,.038))
  band('brass',gold,outline(.033,.038),outline(.054,.034))
  band('wood',walnut,outline(.054,.034),outline(.09,.013))
  face('leather',sea,outline(.09,.013))
  band('brass',bronze,outline(.126,.015),outline(.14,.015))
  fan(wall,x,y-.08*h,Math.min(1.04,(width-.34)*.59),h*.48,.013)
}

function dado({panel,band},a,b){
  const x=(a+b)/2,w=b-a
  panel('wood',ebony,x,.54,w,1.08,.022,0,0)
  panel('marble',ink,x,.085,w,.17,.082,.02,.009)
  panel('brass',bronze,x,.18,w,.027,.077,.021,.005)
  panel('wood',walnut,x,1.032,w,.113,.081,.02,.016)
  panel('brass',gold,x,1.037,w,.021,.087,.079,.003)
  panel('wood',walnut,x,.928,w,.058,.05,.02,.009)
  const n=Math.round(w/.78)
  for(let i=0;i<n;i++){
    const cx=a+w/n*(i+.5)
    panel('wood',walnut,cx,.54,w/n-.052,.643,.048,.022,.027)
    band('brass',bronze,rect(cx,.54,w/n-.16,.54,.05),rect(cx,.54,w/n-.179,.521,.05))
  }
}

function lamp({panel,face},x){
  panel('wood',ebony,x,2.25,.46,4.49,.058,0,.02)
  panel('marble',ink,x,2.24,.38,4.45,.076,.056,.015)
  for(const s of [-1,1]){
    panel('brass',bronze,x+s*.153,2.21,.024,4.32,.087,.075,.006)
    panel('brass',gold,x+s*.094,2.60,.026,3.43,.094,.074,.01)
  }
  for(const [y,w,h,d] of [[.18,.49,.25,.107],[.34,.46,.074,.097],[1.06,.45,.081,.098],
    [4.06,.48,.066,.116],[4.16,.56,.105,.139],[4.29,.68,.135,.177]]){
    panel('wood',walnut,x,y,w,h,d,.054,.014)
    panel('brass',gold,x,y,w-.022,.023,d+.006,d-.005,.004)
  }
  // Three ribbed opal shades with their own stepped collars. Only the
  // front halves are exposed above the backing plate.
  panel('brass',bronze,x,2.56,.33,1.22,.157,.074,.039)
  panel('wood',ebony,x,2.56,.284,1.08,.164,.15,.009)
  for(let i=-1;i<=1;i++){
    const r=i?.042:.064,h=i?.321:.428,u=x+i*.11
    function arc(y,radius,k){
      return Array.from({length:9},(_,j)=>{
        const a=PI*j/8
        return [u-radius*cos(a),2.56+y,.16+radius*sin(a),k*(.57+.43*sin(a))]
      })
    }
    const levels=[[-h-.028,.7,.85],[-h,1.08,1],[-h+.03,1,.85],[-h+.047,.92,.58],
      [-h+.12,.98,1],[h-.12,.98,1],[h-.047,.92,.58],[h-.03,1,.85],[h,1.08,1],[h+.028,.7,.85]]
    let last
    for(const [j,[y,scale,k]] of levels.entries()){
      const row=arc(y,r*scale,k)
      const lit=j>=4&&j<=6
      if(last)for(let q=0;q<8;q++)face(lit?'glow':'brass',lit?(i?0xffb963:0xffd18b):honey,
        [last[q],last[q+1],row[q+1],row[q]])
      if(!j)face('brass',bronze,[...row].reverse())
      if(j===levels.length-1)face('brass',gold,row)
      last=row
    }
  }
  for(const s of [-1,1]){
    const a=[x,1.28,.098],b=[x+s*.135,1.975,.136],c=[x,2.16,.167],d=[x,1.961,.201]
    face('brass',s>0?gold:bronze,s>0?[a,b,d]:[a,d,b])
    face('brass',s>0?bronze:honey,s>0?[d,b,c]:[d,c,b])
  }
  panel('brass',gold,x,2.028,.405,.06,.206,.11,.016)
  fan({face},x,3.18,.41,.8,.096)
}

// The lens bezel shares its optical axis with the cone of projected light.
function booth(wall){
  const {panel,face,band}=wall
  panel('wood',ebony,0,3.95,1.69,.744,.065,0,.022)
  panel('brass',gold,0,3.95,1.57,.656,.083,.06,.013)
  panel('metal',ink,0,3.95,1.508,.604,.106,.082,.018)
  for(const s of [-1,1])for(let i=-2;i<=2;i++){
    panel('brass',bronze,s*.51,3.95+i*.072,.31,.027,.126,.105,.008)
  }
  let rim=circle(0,3.95,.266,.105,24)
  for(const [r,d,kind,tint] of [[.246,.152,'brass',gold],[.222,.153,'brass',bronze],
    [.192,.14,'metal',ebony],[.153,.202,'metal',ink],[.156,.222,'brass',gold],
    [.13,.241,'brass',bronze],[.102,.22,'metal',ebony],[.085,.245,'glow',0x91bcc4],
    [.055,.26,'glow',0xfff4d6]]){
    const next=circle(0,3.95,r,d,24)
    band(kind,tint,rim,next)
    rim=next
  }
  face('glow',0xfffce9,rim)
  velvet(wall,0,1.83,2.293,2.23)
}

function ceiling({face,band}){
  const c=4.84
  face('wall',ink,[[-c+2.5,-c,0],[c,-c,0],[c,c,0],[-c,c,0],[-c,-c+2.5,0]])
  // A single mitred plaster cove continues across the bevel over the door.
  const cornice=(w,d)=>{
    // Tighter mitres behind the proscenium clear the swags and light towers.
    const inset=(2-Math.SQRT2)*(w-c),k=2.5+inset,m=.6+inset
    return [[-w+k,-w],[w-m,-w],[w,-w+m],[w,w-m],[w-m,w],[-w+k,w],[-w,w-k],[-w,-w+k]]
      .map(([x,y])=>[x,y,d])
  }
  let edge=cornice(c,.86)
  for(const i of [1,3,5]){
    const [x,y,d]=edge[i]
    face('wall',sea,[edge[i], [Math.sign(x)*c,Math.sign(y)*c,d], edge[i+1]])
  }
  for(const [w,d,kind,tint] of [[4.76,.79,'wall',lagoon],[4.67,.77,'brass',gold],
    [4.67,.68,'wood',walnut],[4.57,.65,'brass',bronze],[4.57,.61,'glow',amber],
    [4.43,.45,'wall',0xb78556],[4.22,.36,'wall',sea],[4.18,.35,'brass',gold],
    [4.18,.26,'wood',ebony],[4.08,.24,'glow',0xb96732],[3.95,.09,'wall',sea],
    [3.89,.075,'brass',bronze],[3.85,0,'wood',ebony]]){
    const next=cornice(w,d)
    band(kind,tint,edge,next)
    edge=next
  }
  // The underside of each tier catches a line of light under the return.
  const ring=(r,d)=>circle(0,0,r,d,48)
  edge=ring(3.74,0)
  for(const [r,d,kind,tint] of [[3.68,.12,'wall',sea],[3.6,.15,'brass',gold],
    [3.49,.15,'wood',walnut],[3.44,.115,'brass',bronze],[2.96,.115,'wall',ink],
    [2.88,.18,'brass',gold],[2.86,.26,'wood',ebony],[2.78,.29,'brass',bronze],
    [2.72,.36,'glow',amber],[2.64,.39,'brass',gold],[2.54,.39,'wood',walnut],
    [2.52,.34,'brass',bronze],[1.54,.34,'wall',sea],[1.46,.4,'brass',gold],
    [1.42,.48,'wood',ebony],[1.31,.48,'brass',bronze],[1.21,.56,'glow',0xffb158],
    [1.16,.59,'brass',gold],[1.04,.54,'wood',ebony],[.42,.54,'ceramic',ink],
    [.35,.62,'brass',gold],[.3,.68,'glow',0xffc570],[.18,.72,'glow',0xffd99b],
    [.13,.74,'brass',gold]]){
    const next=ring(r,d)
    band(kind,tint,edge,next)
    edge=next
  }
  face('brass',bronze,edge)
  // Alternating points on the compass rose and folded sunray frieze.
  for(const [n,r1,r2,d] of [[48,3,3.4,.118],[32,1.55,2.48,.344],[16,.37,1.05,.544]]){
    for(let i=0;i<n;i++){
      const p=(theta,r,h=0)=>{
        const a=(i+theta)*2*PI/n
        return [r*cos(a),r*sin(a),d+h]
      }
      const point=p(0,i%2?r1+.65*(r2-r1):r2)
      const base=p(0,r1),ridge=p(0,r1+.28*(r2-r1),.06)
      for(const s of [-1,1]){
        const side=p(s*.44,r1+.22*(r2-r1))
        face('brass',s>0?gold:bronze,s>0?[ridge,point,side]:[ridge,side,point])
        face('ceramic',s>0?lagoon:sea,s>0?[base,ridge,side]:[base,side,ridge])
      }
    }
  }
}

function crown({panel},a,b){
  const w=b-a,x=(a+b)*.5
  panel('wood',walnut,x,4.475,w,.25,.068,0,.021)
  panel('brass',gold,x,4.40,w,.032,.089,.067,.004)
  panel('brass',bronze,x,4.486,w,.022,.079,.067,.005)
}

export function palomaHall(kit){
  const {frame,finish}=relief(kit)
  const near=frame((x,y,d)=>[mid+x,y,.09+d])
  const far=frame((x,y,d)=>[mid-x,y,9.77-d])
  const rear=frame((x,y,d)=>[.09+d,y,mid-x])
  const screen=frame((x,y,d)=>[9.77-d,y,mid+x])
  const entry=frame((x,y,d)=>[1.34+(x+d)*SQRT1_2,y,1.34+(d-x)*SQRT1_2])
  for(const [wall,a,b] of [[near,-3.02,4.84],[far,-4.84,4.84],[rear,-4.84,3.02],
    [screen,-4.84,4.84]]){
    wall.face('wall',ink,rect((a+b)/2,2.7,b-a,5.4,0))
    crown(wall,a,b)
    if(wall!==screen)dado(wall,wall===near?-2.52:a,wall===rear?2.52:b)
  }
  entry.face('wall',ink,rect(0,4.25,2.5*Math.SQRT2,2.3,0))
  crown(entry,-1.77,1.77)
  fan(entry,0,3.665,1.25,.61,.006)
  for(const wall of [near,far]){
    for(const x of [-2.23,0,2.23])lamp(wall,x)
    for(const x of [-1.115,1.115])velvet(wall,x,1.64)
  }
  velvet(far,3.51,1.88)
  velvet(rear,1.65,1.25)
  velvet(rear,-1.94,1.83)
  velvet(rear,-3.82,1.76)
  booth(rear)
  ceiling(frame((x,z,d)=>[mid+x,5.4-d,mid+z]))
  finish()
}
