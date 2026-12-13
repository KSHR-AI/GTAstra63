import {parkedZ,strolls} from './traffic.js'
import {ridgeWalkers} from './south-ridge.js'

const colors=[0xf2aa24,0x356893,0xe9e9dd,0x8d3038,0x294642,0x19202e]

// Curbs along Hyde, the two cross streets, and the adjoining blocks.
// Coordinates leave space at the ends of each row for a car to pull out.
const west=-Math.PI/2
const parking=[
  [6.59,31.3,0,1,0x9f4938],
  [-6.58,-27.6,Math.PI,0,0xd5ad58],
  [-6.57,-34.85,Math.PI,1,0x294957],
  [6.58,-84.1,0,2,0xb6c5ae],
  [-6.55,-92.7,Math.PI,1,0x783e42],
  [6.58,-207.1,0,0,0x227074],
  [6.53,-214.2,0,1,0xe2d4bd],
  [6.59,-266.7,0,2,0x8f4830],

  [23.5,-246.6,west,1,0x345573],
  [31.3,-246.6,west,2,0xdbbe8e],
  [39.2,-246.6,west,0,0x92433b],
  [23.8,53.43,west,0,0xe4cc95],
  [31.3,53.46,west,1,0x24605b],

  [-66.5,-85.4,Math.PI,2,0x825044],
  [-66.58,-95.5,Math.PI,0,0x8aa9ba],
  [113.46,86.4,Math.PI,1,0x343942],
  [113.41,94.1,Math.PI,0,0x9e3229],
  [126.55,83.2,0,2,0xced8d7],

  // The roadster on Hyde keeps a lane clear past the starting coupe.
  [6.55,84,0,3,0x119896],

  // Taylor Street, starting with the downhill roadster by the gate.
  [126.55,39.5,0,3,0xb3d6cf],
  [113.44,32.5,Math.PI,1,0x304765],
  [113.44,-28.4,Math.PI,2,0x803337],
  [126.56,-36,0,0,0xda9c37]
]

// Keep IDs stable for saved vehicles and deterministic replay comparisons.
export function seedDistrict({stress=false,touring=false,addCar,pedestrian,trafficSeed=630,south=false}){
  addCar(1.1,71.7,0,0,0xf0a222)
  for(let lane=0;lane<(stress?2:1);lane++)for(let i=0;i<9;i++){
   const x=i*60-240, offset=lane*38
   for(const s of [-1,1]){
   addCar(x+s*6.6,parkedZ((i*73+240+offset)%480-210+s*5),s>0?0:Math.PI,i%2,colors[(i+2)%6])
   // The original 83/137-car district keeps its original starts. The
   // expanded 85/139-car layout moves IDs 2 and 8 downhill on Hyde.
   // Loading either edition restores saved positions over these defaults.
   if(south && !lane && s===-1 && i<2)addCar(3.4,90+i*11,0,i,colors[i],6+i)
   else addCar(x===0&&s===-1 ? 56.6 : x+s*3.4,(i*127+325+offset+s*84)%520-260,s>0?0:Math.PI,i%3,colors[i%6],6+i%4)
   addCar((i*151+275+offset+s*94)%500-250,x+s*3.2,s*Math.PI/2,(i+1)%3,colors[(i+1)%6],7+i%3)
   for(let j=0;j<4;j++) pedestrian(x+s*10.7,j*125-160+offset+i*9,s)
   }
  }
  // Append new spots after the original district so old saves keep their car IDs.
  addCar(-6.56,45,Math.PI,2,0x5b6674)
  addCar(-6.57,37,Math.PI,1,0xc5c1b3)
  addCar(6.55,23,0,0,0x304858)
  addCar(6.59,-30,0,1,0x681a26)
  // The Wharf estate remains ID 59 (113 with double traffic).
  addCar(-6.6,-279,Math.PI,2,0x245552)
  for(const spot of parking)addCar(...spot)
  pedestrian(-13.8,49.2,1,true)
  pedestrian(17.6,49.7,-1,true)
  pedestrian(23.5,48.9,-1,true)
  pedestrian(10.9,35,1)
  pedestrian(-11,28,-1)
  pedestrian(-11,44,1)
  if(!touring)for(const {x,z,dir,alongX,route} of strolls(trafficSeed))pedestrian(x,z,dir,alongX,route)
  if(south){
    addCar(6.6,335,Math.PI,3,0xa45536)
    addCar(-56.6,445,0,1,0x42676e,7,true)
    ridgeWalkers(pedestrian,trafficSeed)
  }
}
