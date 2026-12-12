// Opt-in camera paths for comparing the same views across revisions.
// Timings reflect browser animation frames, not input latency or GPU timestamps.
const params=new URLSearchParams(location.search)
const route=params.get('replay')
export const replay=['downtown','hill','waterfront'].includes(route)?route:null
export const stress=replay && params.get('stress')==='2'
const intervals=[]
let start,previous
export function replayView(now,camera,ground,stats){
 if(!replay)return
 const seconds=params.has('smoke')?8:180
 if(start===undefined)start=now
 const elapsed=(now-start)/1000
 const t=Math.min(1,elapsed/seconds)
 const wave=Math.sin(2*Math.PI*t)
 if(replay==='downtown'){
  const x=110.5,z=215-410*t
  camera.position.set(x,ground(x,z)+1.7,z)
  camera.lookAt(x+wave*4,ground(x,z-10)+1.65,z-10)
 }else if(replay==='hill'){
  const z=80-360*t
  camera.position.set(2,ground(2,z)+3,z)
  camera.lookAt(2,ground(2,z-16)+1.35,z-16)
 }else{
  const angle=(t-.5)*Math.PI
  camera.position.set(0,1.89,-358)
  camera.lookAt(Math.sin(angle)*20,4,-358-Math.cos(angle)*20)
 }
 if(previous!==undefined)intervals.push(now-previous)
 previous=now
 if(!window.astraReport && t===1){
  intervals.sort((a,b)=>a-b)
  const percentile=q=>intervals[Math.ceil(q*intervals.length)-1]
  window.astraReport={route,seconds,actors:stress?2:1,...stats,frames:intervals.length,
   medianFps:1000/percentile(.5),p95ms:percentile(.95),p99ms:percentile(.99),worstMs:intervals.at(-1)}
  console.table(window.astraReport)
 }
}
