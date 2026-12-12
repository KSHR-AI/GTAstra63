import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {study,score} from '../tools/visual-review.mjs'

function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'astra-visual-'))
  t.after(()=>rmSync(dir,{force:true,recursive:true}))
  const still=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
  for(const mode of ['air','max']){
    mkdirSync(join(dir,mode))
    for(const view of ['curb','driver','hill','pier'])writeFileSync(join(dir,mode,view+'.png'),still)
  }
  return {dir,still,generate:()=>study(dir,join(dir,'out'),'ab653a48546762de')}
}

test('the shareable review omits build, mapping and source names',t=>{
  const {generate,dir}=fixture(t)
  const s=generate()
  assert.equal(Object.keys(s.key).length,8)
  const path=join(dir,'out','Review')
  const html=readFileSync(join(path,'Start.html'),'utf8')
  const organizer=readFileSync(join(dir,'out','Results.html'),'utf8')
  assert.ok(!html.includes(s.build)&&!html.includes('"mode":'))
  assert.ok(organizer.includes(s.build)&&organizer.includes('function score('))
  assert.deepEqual(s.fields,['Materials','Lighting','Scale'])
  assert.deepEqual(readdirSync(path).sort(),['Start.html',...Object.keys(s.key).map(id=>id+'.png')].sort())
})

test('mismatched pairs or partial motion and reference sets cannot launch',t=>{
  const {dir,generate,still}=fixture(t)
  writeFileSync(join(dir,'air','pier.mp4'),'')
  assert.throws(generate,/motion clips/)
  rmSync(join(dir,'air','pier.mp4'))
  mkdirSync(join(dir,'reference'))
  writeFileSync(join(dir,'reference','driver.png'),still)
  assert.throws(generate,/reference images/)
  rmSync(join(dir,'reference'),{recursive:true})
  still.writeUInt32BE(200,16)
  writeFileSync(join(dir,'max','pier.png'),still)
  assert.throws(generate,/dimensions/)
})

test('independent per-preset medians reject mixed, missing and duplicate ballots',t=>{
  const s=fixture(t).generate()
  const ballots=[1,2,3,5,5].map((n,i)=>({
    study:s.id,reviewer:'R'+i,
    ratings:Object.fromEntries(Object.entries(s.key).map(([id,{view,mode}])=>
      [id,[mode==='max'?n:2,view==='hill'?2:5,4]]))
  }))
  const result=score(s,ballots)
  assert.equal(result.reviewers,5)
  const at=(mode,view)=>result.rows.find(row=>row.mode===mode&&row.view===view).values
  assert.deepEqual(at('max','Overall'),[3,5,4])
  assert.deepEqual(at('air','hill'),[2,2,4])
  assert.throws(()=>score(s,[...ballots,ballots[2]]),/Duplicate/)
  assert.throws(()=>score(s,[{...ballots[0],study:'other'}]),/another study/)
  assert.throws(()=>score(s,[{...ballots[0],ratings:{}}]),/Incomplete/)
  Object.values(ballots[0].ratings)[0][2]=6
  assert.throws(()=>score(s,ballots),/invalid ratings/)
})
