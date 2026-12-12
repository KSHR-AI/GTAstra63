import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'vite'
import { unzipSync } from 'three/addons/libs/fflate.module.js'
import config from '../vite.config.js'
import { macCheckPage, portablePage } from '../tools/portable.mjs'
import { releaseArtifacts, verifyRelease } from '../tools/release.mjs'

test('archives round trip the same web and local game and exclude files outside the release',async()=>{
  const { output } = await build({ ...config, configFile:false, logLevel:'silent',
    build:{ ...config.build, write:false } })
  const dist = Object.fromEntries(output.map(f=>[f.fileName,f.code??f.source]))
  const webFiles=Object.keys(dist).sort()
  const read=name=>dist[name]
  const version=dist['index.html'].match(/name="astra-build" content="([a-f0-9]{16})"/)[1]
  const localGame='Grand Theft Astra 6.3.html', benchmark='Astra Performance.html'
  dist[localGame]=portablePage(read)
  dist[benchmark]=await macCheckPage(version)
  dist['assets/old.js']='expired'
  const release=await releaseArtifacts(read)
  assert.equal(release.version,version)
  const offline='Grand-Theft-Astra-6.3.zip',web='Grand-Theft-Astra-6.3-web.zip'
  for(const [name,expected] of [[offline,[benchmark,localGame]],[web,webFiles]]){
    const files=unzipSync(release.files[name])
    assert.deepEqual(Object.keys(files).sort(),expected)
    for(const key of expected)assert.equal(Buffer.from(files[key]).toString(),read(key))
  }
  const second=await releaseArtifacts(read)
  verifyRelease(release.files,key=>second.files[key])
  second.files[web][30]^=1
  assert.throws(()=>verifyRelease(release.files,key=>second.files[key]),/differs at .*web.zip/)
  for(const [key,message] of [['sw.js',/Worker build ID/],[localGame,/Stale portable/],[benchmark,/Stale performance/]]){
    await assert.rejects(releaseArtifacts(name=>read(name)+(name===key?' ':'')),message)
  }
})
