import {checkDrive,profiles} from './drive-analysis.mjs'

const $=id=>document.getElementById(id)
const box=$('reports')
const version=document.querySelector('meta[name=astra-build]').content
const format=n=>Number.isFinite(n)?n.toFixed(1):'—'
const labels={PASS:'Within targets',FAIL:'Missed targets',INCOMPLETE:'Incomplete',DIAGNOSTIC:'Diagnostic only'}

for(const [name,p] of Object.entries(profiles)){
  $(name).querySelector('span').textContent=p.width+' × '+p.height
  $(name).querySelector('p').textContent=p.fps+' callbacks/s · p95 ≤ '+p.p95ms+' ms · p99 ≤ '+p.p99ms+' ms'
}

function summarize(file,data){
  const result=checkDrive(data)
  const {callbacks:c,quality,failures,diagnostic,missing,timing}=result
  const status=quality&&result.build!==version?'DIAGNOSTIC':result.status
  const card=$('run').content.firstElementChild.cloneNode(true)
  card.dataset.status=status
  card.querySelector('b').textContent=labels[status]
  card.querySelector('h3').textContent=(quality?quality.toUpperCase()+'  /  ':'')+file.name
  const stepped=data?.accelerated===true
  const messages=[...failures,...diagnostic,...missing,...(stepped?[]:timing)]
  if(quality&&result.build!==version)messages.unshift('Report from a different game version')
  const details=card.querySelector('p')
  details.textContent=messages.length?messages.filter(m=>typeof m==='string').join(' · '):
    'Drive completed within the profile’s callback and tire contact targets.'
  if(c){
    const stats=stepped?[
      ['Simulation steps',data.steps],['Blocked moves',data.collisions?.count??'—']
    ]:[
      ['Median callbacks/s',format(c.medianFps)],['p95 (ms)',format(c.p95ms)],['p99 (ms)',format(c.p99ms)],
      ['Over 100 ms',c.stallsOver100ms]
    ]
    stats.push(['Max tire gap (mm)',format(result.maxTireGapM==null?null:result.maxTireGapM*1000)])
    for(const [label,value] of stats){
      const stat=document.createElement('div'),number=document.createElement('strong')
      number.textContent=value
      stat.append(label,number)
      card.querySelector('.stats').append(stat)
    }
  }
  const device=[data?.notes?.machine,data?.notes?.display,data?.notes?.power,data?.notes?.software]
  card.querySelector('small').textContent=device.filter(s=>typeof s==='string').join(' · ')
  return card
}

$('files').onchange=async event=>{
  const files=Array.from(event.target.files)
  if(!files.length)return
  event.target.disabled=true
  box.replaceChildren()
  for(const file of files){
    try{
      if(file.size>12*1024*1024)throw Error('Oversized file')
      box.append(summarize(file,JSON.parse(await file.text())))
    }catch{
      const message=document.createElement('p')
      message.textContent='Cannot read '+file.name+'. Select a drive JSON file under 12 MB.'
      box.append(message)
    }
  }
  event.target.value=''
  event.target.disabled=false
  box.scrollIntoView({block:'nearest'})
}
