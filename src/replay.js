// Opt-in camera paths for comparing the same views across revisions.
// Timings reflect browser animation frames, not input latency or GPU timestamps.
import {frameStats} from './performance.js'

const params=new URLSearchParams(globalThis.location?.search)
const route=params.get('replay')
export const replay=['downtown','hill','waterfront'].includes(route)?route:null
export const corner=route==='corner' && !params.has('tour')
export const drive=corner || route==='drive' && !params.has('tour')
export const recording=drive || (!replay && !params.has('tour') && params.has('record'))
export const stress=(replay || recording) && params.get('stress')==='2'

// The drive operates on the same key set and interaction handler as free roam.
// Cues are zero-based at 60 Hz, including the one-tick entry and exit presses.
const cues = [
  [0, 'KeyW', 'KeyD'], [20, 'KeyW'], [29], [30, 'KeyE'], [31],
  // Back up, steer into the lane and climb to the crest.
  [162, 'KeyS'], [231, 'KeyS', 'KeyA'], [238, 'KeyS'], [254, 'KeyS', 'KeyD'],
  [261, 'KeyS'], [282, 'Space'], [342, 'KeyW'], [462, 'Space'],
  // Alternate power and coast through the cross streets, then brake at the wharf.
  ...Array.from({length: 8}, (_, i) => [[522 + 210*i, 'KeyW'], [642 + 210*i]]).flat(),
  [2202, 'KeyW'], [2322, 'Space'], [2430, 'KeyE'], [2431],
  // Head onto the pier. Look back uphill, then turn to the water.
  [2550, 'KeyW', 'ShiftLeft'], [2994, 'KeyW'], [3130],
  [3138, 'KeyX'], [3224], [3330, 'KeyZ'], [3416]
]
export function createDrive() {
  let index = 0
  return (step, keys, interact) => {
    while (index + 1 < cues.length && step >= cues[index + 1][0]) index++
    const cue = cues[index]
    keys.clear() // Also restores the correct state if the window lost focus.
    for (let i = 1; i < cue.length; i++) keys.add(cue[i])
    if (keys.has('KeyE') && step === cue[0]) interact()
  }
}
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
  window.astraReport={route,seconds,actors:stress?2:1,...stats,...frameStats(intervals)}
  console.table(window.astraReport)
 }
}
