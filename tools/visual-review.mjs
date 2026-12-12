import {randomInt,randomUUID} from 'node:crypto'
import {copyFileSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'

const views=['curb','driver','hill','pier']
const modes=['air','max']

// The two documents are standalone. Only the organizer gets the mapping
// between opaque shot IDs and graphics presets.
export function study(input,output,build){
  if(!/^[a-f0-9]{16}$/.test(build))throw Error('Expected the 16-character game build ID')
  const pairs=views.flatMap(view=>modes.map(mode=>({view,mode})))
  const size=file=>{
    const png=readFileSync(file)
    if(png.length<33||png.toString('hex',0,8)!=='89504e470d0a1a0a'||png.toString('ascii',12,16)!=='IHDR')
      throw Error('Expected PNG capture at '+file)
    return png.readUInt32BE(16)+' × '+png.readUInt32BE(20)
  }
  const captures=new Map()
  const files=[]
  const shots=[]
  const key={}
  const optional=(paths,name)=>{
    const count=paths.filter(existsSync).length
    if(count && count!==paths.length)throw Error('Provide a complete set of '+name)
    return count>0
  }
  const clips=optional(pairs.map(({view,mode})=>join(input,mode,view+'.mp4')),'motion clips')
  const references=optional(views.map(view=>join(input,'reference',view+'.png')),'reference images')
  for(const {view,mode} of pairs){
    const source=join(input,mode,view)
    const dimensions=size(source+'.png')
    if(captures.has(view)&&dimensions!==captures.get(view))throw Error('Mismatched dimensions for '+view)
    captures.set(view,dimensions)
    const id=randomUUID()
    key[id]={view,mode}
    shots.push({view,id,dimensions})
    files.push([source+'.png',id+'.png'])
    if(clips)files.push([source+'.mp4',id+'.mp4'])
  }
  if(references)for(const view of views)files.push([join(input,'reference',view+'.png'),view+'.png'])
  // Even the order of the filenames in the document should not identify a preset.
  for(let i=shots.length-1;i>0;i--){
    const j=randomInt(i+1)
    const temp=shots[i]
    shots[i]=shots[j]
    shots[j]=temp
  }
  const fields=['Materials','Lighting','Scale']
  if(clips)fields.push('Motion')
  const session={id:randomUUID(),fields,clips,references}
  const page=readFileSync(new URL('./visual-review.html',import.meta.url),'utf8')
  const markup=config=>page.replace('/* STUDY */',()=>JSON.stringify({...session,...config}))
  mkdirSync(output)
  const share=join(output,'Review')
  mkdirSync(share)
  for(const [src,dest] of files.sort((a,b)=>a[1].localeCompare(b[1])))copyFileSync(src,join(share,dest))
  writeFileSync(join(share,'Start.html'),markup({shots}))
  const organizer={...session,build,key,views,modes}
  writeFileSync(join(output,'Results.html'),markup({build,key,views,modes})
    .replace('/* SCORE */',()=>score.toString()))
  return organizer
}

// This function is also embedded in the organizer's offline page.
export function score(study,ballots){
  const people=new Set()
  const shots=Object.keys(study.key)
  for(const card of ballots){
    if(card?.study!==study.id)throw Error('A scorecard belongs to another study.')
    if(!/^[A-Z0-9-]{2,16}$/.test(card.reviewer)||typeof card.reviewer!=='string')throw Error('Invalid reviewer code.')
    if(people.has(card.reviewer))throw Error('Duplicate reviewer code. Include only one file per person.')
    people.add(card.reviewer)
    if(!card.ratings||Object.keys(card.ratings).length!==shots.length)throw Error('Incomplete scorecard.')
    for(const id of shots){
      const values=card.ratings[id]
      if(!Array.isArray(values)||values.length!==study.fields.length||
         !study.fields.every((_,i)=>Number.isInteger(values[i])&&values[i]>=1&&values[i]<=5))
        throw Error('Incomplete or invalid ratings.')
    }
  }
  if(!people.size)throw Error('Select at least one scorecard.')
  const median=list=>{
    list.sort((a,b)=>a-b)
    return (list[Math.floor(list.length/2)]+list[Math.floor((list.length-1)/2)])/2
  }
  const rows=study.modes.flatMap(mode=>[...study.views,'Overall'].map(view=>{
    const ids=shots.filter(id=>study.key[id].mode===mode&&(view==='Overall'||study.key[id].view===view))
    const values=study.fields.map((_,i)=>median(ballots.map(b=>median(ids.map(id=>b.ratings[id][i])))))
    return {mode,view,values}
  }))
  return {reviewers:people.size,rows}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [input,output,build]=process.argv.slice(2)
  if(!build)throw Error('Usage: node tools/visual-review.mjs captures new-folder build-id')
  const {id}=study(input,output,build)
  console.log('Study '+id+' created. Share only the Review folder. Keep Results.html with the organizer.')
}
