// Run from the repo root with node --expose-gc tools/soak.mjs [--seconds 1800] [--density 1|2].
// The player stays at the normal spawn. This measures city simulation, never display performance.
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { Scene, MeshLambertMaterial } from 'three'
import { seedDistrict } from '../src/district.js'
import { createTraffic, clearance } from '../src/traffic.js'
import { blocksTram, blocksTramCar, createCableLine, cableStops } from '../src/cable-line.js'
import { cableMarkers } from '../src/cable-stops.js'
import { car } from '../src/car.js'
import { pose } from '../src/driving.js'
import { person } from '../src/person.js'
import { snapshot, validSave } from '../src/saves.js'
import { ground, height, wall } from '../src/world.js'
import { obstaclesNear, resetObstacles } from '../src/obstacles.js'
import { props } from '../src/props.js'
import { pier } from '../src/pier.js'

const hz = 60, seed = 630, dt = 1/hz
const rounded = x => Math.round(x*1000)/1000
const locationOf = p => [rounded(p.x), rounded(p.z)]

// Run the actual seeded street and pier generators, retaining their solid footprints.
// Canvas drawing is inert. No WebGL context or browser is created.
function fixtures() {
  const gradient = {addColorStop(){}}
  const context = {
    createRadialGradient:()=>gradient, createLinearGradient:()=>gradient,
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}), putImageData(){},
    fillRect(){}, strokeRect(){}, beginPath(){}, arc(){}, ellipse(){}, moveTo(){},
    lineTo(){}, quadraticCurveTo(){}, fill(){}, stroke(){}, setTransform(){}, fillText(){}
  }
  resetObstacles()
  const previous = globalThis.document
  try {
    globalThis.document = {createElement:()=>({getContext:()=>context})}
    const scene = new Scene()
    pier(scene, new MeshLambertMaterial())
    props(scene, height)
    cableMarkers(scene)
    return obstaclesNear(0,0,500).length
  } finally {
    if (previous === undefined) delete globalThis.document
    else globalThis.document = previous
  }
}

function spawn(density) {
  const cars = [], crowd = [], tram = createCableLine()
  seedDistrict({
    stress: density === 2, trafficSeed: seed,
    addCar(x,z,a,variant,color,auto=0) {
      const obj = car(color,variant,cars.length)
      const c = {obj,p:obj.position.set(x,0,z),a,auto,variant}
      cars.push(c)
      pose(c)
    },
    pedestrian(x,z,dir,alongX=false,route=null) {
      const obj = person(crowd.length%6+1)
      crowd.push({obj,p:obj.position.set(x,0,z),dir,alongX,route,panic:0})
    }
  })
  const player = person()
  player.position.set(-1.6,ground(-1.6,74)+.02,74)
  const traffic = createTraffic({cars,crowd,tram,pose,seed})
  return {cars,crowd,tram,player,traffic}
}

// Check both ends of each capsule against the other spine. This audit is
// independent of traffic's update order and grid, including at wraparound.
const probe = {x:0,z:0}
function ends(a,b) {
  const dx = 1.25*Math.sin(a.a), dz = -1.25*Math.cos(a.a)
  probe.x = a.p.x+dx
  probe.z = a.p.z+dz
  const nose = clearance(probe,b)
  probe.x = a.p.x-dx
  probe.z = a.p.z-dz
  return Math.min(nose,clearance(probe,b))
}

function contacts(actors, tram, player, report, issue) {
  // The city fits within +/- 32 cells. Visit each pair exactly once.
  const heads = new Int16Array(64*64), next = new Int16Array(actors.length)
  const closest = report.clearanceM = {}
  function check(kind, gap, a, b, tick) {
    if (!closest[kind] || gap < closest[kind].gap) {
      closest[kind] = { gap, tick, pair:[a.id,b.id], at:locationOf(a.actor.p) }
    }
    if (gap < -1e-6) issue(kind + ' overlap',tick,a,b)
  }
  return tick => {
    heads.fill(-1)
    if (blocksTram(tram, player.position)) issue('tram touches player',tick)
    for (let i=0; i<actors.length; i++) {
      const a = actors[i], c = a.actor, p = c.p
      if (a.walker ? blocksTram(tram,p) : blocksTramCar(tram,p,c.a)) issue('tram overlap',tick,a)
      if ((!a.parked || tick===0) && wall(p.x,p.z,a.walker ? .36 : 2.2,c.a)) issue('static obstruction',tick,a)
      if (Math.abs(p.x-player.position.x)<3 && Math.abs(p.z-player.position.z)<3) {
        const distance = a.walker ? Math.hypot(p.x-player.position.x,p.z-player.position.z) : clearance(player.position,c)
        if (distance < (a.walker ? Math.sqrt(.65) : 1.28)) issue('player overlap',tick,a)
      }
      const cell = 2080 + Math.floor(p.x/16) + 64*Math.floor(p.z/16)
      for (let row=cell-64; row<=cell+64; row+=64) {
        for (let k=row-1; k<=row+1; k++) {
          for (let j=heads[k]; j>=0; j=next[j]) {
            const b = actors[j], other = b.actor
            const dx = p.x-other.p.x, dz = p.z-other.p.z
            if (Math.abs(dx)>12 || Math.abs(dz)>12) continue
            // Cars precede walkers in actors. Gaps are metres beyond the
            // in-game collision envelope, not centre-to-centre distances.
            if (b.walker) check('walkers', Math.hypot(dx,dz)-Math.sqrt(.48),a,b,tick)
            else if (a.walker) check('walkerCar',clearance(p,other)-1.32,a,b,tick)
            else {
              const kind = a.parked && b.parked ? 'bothParked' : a.parked || b.parked ? 'movingParked' : 'movingCars'
              check(kind,Math.min(ends(c,other),ends(other,c))-1.96,a,b,tick)
            }
          }
        }
      }
      next[i] = heads[cell]
      heads[cell] = i
    }
  }
}

function track(actor, index, walker=false) {
  const {x,z} = actor.p
  return {actor,walker,parked:!walker&&!actor.auto,id:(walker?'walker':'car')+index,
    x,z,lastX:x,lastZ:z,since:0,longest:0,metres:0}
}

export function soak({seconds=1800,density=1}={}) {
  if (!Number.isInteger(seconds) || !Number.isSafeInteger(seconds*hz) || seconds<=0 || ![1,2].includes(density)) {
    throw Error('Expected positive whole seconds and density 1 or 2')
  }
  const report = {scenario:'stationary player at Russian Hill, no rendering',seconds,density,hz,seed,ticks:seconds*hz,fixtures:fixtures()}
  const {cars,crowd,tram,player,traffic} = spawn(density)
  const actors = [...cars.map((c,i)=>track(c,i)),...crowd.map((n,i)=>track(n,i,true))]
  const parked = actors.filter(a=>a.parked)
  const mobile = actors.filter(a=>!a.parked)
  const cable = {...track(tram,0),id:'tram'}
  mobile.push(cable)
  report.counts = {cars:cars.length, parked:parked.length, walkers:crowd.length}
  const issues = report.issues = {}
  function issue(kind,tick,a,b) {
    issues[kind] ??= { firstTick:tick, actor:a?.id, other:b?.id, at:locationOf(a?.actor.p ?? tram.p), samples:0 }
    issues[kind].samples++
  }
  const audit = contacts(actors,tram,player,report,issue)
  const arrivals = report.arrivals = Object.fromEntries(cableStops.map(stop=>[stop.name,0]))
  let expectedStop = tram.next
  let stopped = false, crossings = 0, wraps = 0, time = 0
  const junctions = new Set(), memory = report.memory = []
  const update = {p:player.position,dt,time}
  function checkpoint(tick) {
    if (actors.length !== cars.length+crowd.length ||
        actors.some((a,i)=>a.actor !== (a.walker ? crowd[i-cars.length] : cars[i]))) issue('actor list changed',tick)
    const state = snapshot({cars,player,time,tram,ride:null,yaw:0,pitch:.155})
    if (!validSave(state,cars.length)) issue('invalid save',tick)
    let nodes = 0
    for (const a of actors) a.actor.obj.traverse(()=>nodes++)
    if (memory.length && nodes!==memory[0].nodes) issue('scene node count changed',tick)
    globalThis.gc?.()
    const {heapUsed,arrayBuffers} = process.memoryUsage()
    memory.push({second:tick/hz,nodes,heapMiB:rounded(heapUsed/1048576),buffersMiB:rounded(arrayBuffers/1048576)})
  }

  if (cars.length!==29+54*density || crowd.length!==26+72*density || parked.length!==29+18*density) {
    issue('unexpected district population',0)
  }
  checkpoint(0)
  audit(0)
  for (let tick=1; tick<=report.ticks; tick++) {
    time += dt
    update.time = time
    traffic.update(update)
    for (const a of parked) {
      if (a.actor.p.x !== a.x || a.actor.p.z !== a.z) issue('parked car moved',tick,a)
    }
    for (const a of mobile) {
      const {x,y,z} = a.actor.p
      if (!Number.isFinite(x+y+z) || Math.abs(x)>300 || z < -370 || z>300) throw Error(a.id+' left city at tick '+tick)
      let dx = x-a.lastX, dz = z-a.lastZ
      const driving = !a.walker && a!==cable
      if (driving && (Math.abs(dx)>500 || Math.abs(dz)>500)) {
        wraps++
        dx -= Math.round(dx/570)*570
        dz -= Math.round(dz/570)*570
      } else if (driving) {
        const ix = Math.round(x/60), iz = Math.round(z/60)
        if (Math.abs(x-ix*60)<8 && Math.abs(z-iz*60)<8 &&
            ((a.lastX<ix*60)!==(x<ix*60) || (a.lastZ<iz*60)!==(z<iz*60))) {
          crossings++
          junctions.add(ix+32*iz)
        }
      }
      const distance = Math.sqrt(dx*dx+dz*dz)
      a.metres += distance
      if (distance > (driving ? 10 : 5)*dt+.0001) issue('position jump',tick,a)
      if ((x-a.x)**2+(z-a.z)**2 > .25) {
        a.since = tick
        a.x = x
        a.z = z
      }
      const idle = tick-a.since
      if (idle>a.longest) { a.longest=idle; a.end=tick }
      if (idle===50*hz) issue('under 0.5 m progress in 50 s',tick,a)
      a.lastX = x
      a.lastZ = z
    }
    if (tram.stopped && !stopped) {
      const index = cableStops.findIndex(s=>s.name===tram.current)
      if (index<0 || Math.abs(cableStops[index].z-tram.p.z)>.01 || tram.velocity!==0) issue('invalid tram stop',tick)
      else {
        arrivals[tram.current]++
        if (tram.current!==expectedStop || tram.next!==cableStops[index+tram.direction]?.name) {
          issue('tram skipped a stop',tick)
        }
        expectedStop = tram.next
      }
    }
    stopped = tram.stopped
    audit(tick)
    if (tick===hz*60 || tick%(hz*300)===0 || tick===report.ticks) checkpoint(tick)
  }
  if (seconds>=600 && Object.values(arrivals).includes(0)) issue('unserved tram stop',report.ticks)
  if (seconds>=600 && junctions.size<81) issue('unvisited junction',report.ticks)
  report.traffic = {crossings,junctions:junctions.size,wraps,tramMetres:rounded(cable.metres),
    stationCalls:Object.values(arrivals).reduce((sum,n)=>sum+n,0)}
  const waits = report.longestWaits = {}
  for (const a of mobile.sort((a,b)=>b.longest-a.longest)) {
    const kind = a===cable ? 'tram' : a.walker ? 'walker' : 'car'
    waits[kind] ??= {actor:a.id,seconds:rounded(a.longest/hz),endTick:a.end,metres:rounded(a.metres)}
  }
  for (const closest of Object.values(report.clearanceM)) closest.gap=Number(closest.gap.toFixed(7))
  report.forcedGc = !!globalThis.gc
  if (seconds>300 && report.forcedGc) {
    const warm = memory.find(m=>m.second===300)
    report.changeSinceMinute5 = {
      heapMiB:rounded(memory.at(-1).heapMiB-warm.heapMiB),
      buffersMiB:rounded(memory.at(-1).buffersMiB-warm.buffersMiB)
    }
  }
  report.ok = !Object.keys(issues).length
  return report
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const {values} = parseArgs({options:{seconds:{type:'string',default:'1800'},density:{type:'string'}}})
  for (const density of values.density===undefined?[1,2]:[Number(values.density)]) {
    const result = soak({density,seconds:Number(values.seconds)})
    console.log(JSON.stringify(result))
    if (!result.ok) process.exitCode=1
  }
}
