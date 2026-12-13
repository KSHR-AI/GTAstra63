import {vehicleProfiles} from './vehicle-motion.js'

export const motorworksPin=Object.freeze({name:'Lombard Motorworks',x:-30,z:41})
export const motorworksWaypoint=Object.freeze({name:motorworksPin.name,x:-30,z:57,detail:'Drive north into the striped bay'})
export const inBay=({x,z})=>Math.abs(x+30)<3.55 && z>34 && z<=46
export const lacquers=[
  ['Factory'],['Presidio pine',0x087568],['Poppy red',0xe83f24],
  ['Salt pearl',0xffefca],['Pacific blue',0x2354c5],['Orchid dusk',0x93478e]
]
export const rims=[['Factory'],['Champagne',0xffbc63],['Graphite',0x535963],['Copper',0xe27a44]]
export function handling(car){
  const profile=vehicleProfiles[car.variant]
  return ['Balanced grip','Easy cruising','Long coast','Quick steering'][car.variant]+
    ' · '+profile.accel+' m/s² pickup'
}

// These three registrations are parked at the start, outside the starting
// coupe and directory roadster. The stress district inserts 54 IDs before them.
const marked=(count,id)=>[55,72,79].includes(id-(count===139?54:0))
const index=(n,length)=>Number.isInteger(n)&&n>=0&&n<length
const exact=(row,size)=>Array.isArray(row)&&row.length===size
export function validate(data){
  if(data===null)return true
  if(!data||Object.keys(data).length!==5||data.version!==1||![85,139].includes(data.roster))return false
  const {roster,claimed,stored,finishes}=data
  if(!Array.isArray(claimed)||claimed.length>3||new Set(claimed).size!==claimed.length||
    !claimed.every(id=>index(id,roster)&&marked(roster,id)))return false
  if(stored!==null&&!index(stored,roster))return false
  return Array.isArray(finishes)&&finishes.length<=roster&&
    finishes.every(row=>exact(row,3)&&index(row[0],roster)&&index(row[1],lacquers.length)&&index(row[2],rims.length))&&
    new Set(finishes.map(row=>row[0])).size===finishes.length
}

export function motorworks({cars,city,setDamage}){
  const factory=cars.map(c=>c.color)
  const blank=()=>({version:1,roster:cars.length,claimed:[],stored:null,finishes:[]})
  let data=blank(),pending=null
  const snapshot=()=>structuredClone(data)
  const finish=id=>data.finishes.find(row=>row[0]===id)??[id,0,0]
  const stored=()=>cars[data.stored]
  function apply(id){
    const [,paint,rim]=finish(id),car=cars[id]
    car.color=lacquers[paint][1]??factory[id]
    car.obj.userData.refinish(car.color,rims[rim][1])
  }
  function restore(next){
    if(!validate(next)||next&&next.roster!==cars.length)return false
    if(next?.stored!=null){
      const car=cars[next.stored]
      if(car.auto||!inBay(car.p))return false
    }
    if(next?.finishes.some(([id])=>cars[id].auto))return false
    pending=null
    const previous=data
    data=next?structuredClone(next):blank()
    for(const id of new Set([...previous.finishes,...data.finishes].map(row=>row[0])))apply(id)
    return true
  }
  function commit(next,options){
    if(!validate(next)||!city.commit('garage',next,options))return false
    data=structuredClone(next)
    return true
  }
  const designated=car=>marked(cars.length,cars.indexOf(car))
  function available(car,recent){
    const id=cars.indexOf(car)
    return marked(cars.length,id)&&!car.auto&&!recent.includes(id)&&
      !data.claimed.includes(id)&&data.stored!==id&&!data.finishes.some(row=>row[0]===id)
  }
  // Call only after the game's normal door check has started the transfer.
  // Hold its exact identity, never infer criminal intent from an E/Y entry.
  function begin(action,kind,recent){
    if(!action||pending||!cars.includes(action.car)||action.car.auto)return false
    if(kind==='claim'&&action.enter&&available(action.car,recent)||
       kind==='store'&&!action.enter&&inBay(action.car.p)&&!stored()||
       kind==='retrieve'&&action.enter&&stored()===action.car){
      pending={action,kind}
      return true
    }
    return false
  }
  function complete(action,time){
    if(!pending||pending.action!==action)return
    const {kind}=pending
    pending=null
    const next=snapshot(),vehicleId=cars.indexOf(action.car)
    if(vehicleId<0||action.car.auto)return false
    if(kind==='claim'){
      const {x,z}=action.car.p
      next.claimed.push(vehicleId)
      return commit(next,{event:{kind:'vehicle-taken',x,z,tick:Math.round(time*60),intensity:1,vehicleId}})
    }
    next.stored=kind==='store'?vehicleId:null
    return commit(next)
  }
  function preview(car,paint,rim){
    const id=cars.indexOf(car)
    car.obj.userData.refinish(lacquers[paint][1]??factory[id],rims[rim][1])
  }
  function quote(car,paint,rim,repair){
    const [,p,r]=finish(cars.indexOf(car))
    return (paint!==p?45:0)+(rim!==r?20:0)+(repair&&car.damage?.length?25:0)
  }
  function purchase(car,paint,rim,repair){
    const id=cars.indexOf(car)
    if(id<0||car.auto||!inBay(car.p)||pending||!index(paint,lacquers.length)||!index(rim,rims.length))return false
    const cost=quote(car,paint,rim,repair)
    if(!cost||cost>city.cash)return false
    const next=snapshot()
    next.finishes=next.finishes.filter(row=>row[0]!==id)
    if(paint||rim)next.finishes.push([id,paint,rim])
    if(!commit(next,{cost,quotedCash:city.cash,repairId:repair?id:undefined}))return false
    apply(id)
    if(repair&&car.damage?.length)setDamage(car,[])
    return true
  }
  restore(city.read('garage'))
  return {snapshot,restore,stored,designated,available,begin,complete,preview,quote,purchase,
    finish:car=>finish(cars.indexOf(car)).slice(1)}
}
