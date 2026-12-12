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
  // The only pre-rendered scene is a title still. It should accompany the
  // city into both packages without another URL or network requirement.
  const style=webFiles.find(name=>name.endsWith('.css'))
  const still=dist[style].match(/data:image\/webp;base64,([a-zA-Z0-9+/=]+)/)
  assert.ok(still && dist[localGame].includes(still[0]))
  const bytes=Buffer.from(still[1],'base64')
  assert.equal(bytes.toString('ascii',8,12),'WEBP')
  dist[benchmark]=await macCheckPage(version)
  dist['assets/old.js']='expired'
  const release=await releaseArtifacts(read)
  assert.equal(release.version,version)
  const offline='Grand-Theft-Astra-6.3.zip',web='Grand-Theft-Astra-6.3-web.zip'
  for(const [name,expected] of [[offline,[benchmark,localGame]],[web,webFiles]]){
    const files=unzipSync(release.files[name])
    assert.deepEqual(Object.keys(files).sort(),expected)
    for(const key of expected)assert.ok(Buffer.from(files[key]).equals(Buffer.from(read(key))),key)
  }
  const second=await releaseArtifacts(read)
  verifyRelease(release.files,key=>second.files[key])
  second.files[web][30]^=1
  assert.throws(()=>verifyRelease(release.files,key=>second.files[key]),/differs at .*web.zip/)
  for(const [key,message] of [['sw.js',/Worker build ID/],[localGame,/Stale portable/],[benchmark,/Stale performance/]]){
    await assert.rejects(releaseArtifacts(name=>name===key?read(name)+' ':read(name)),message)
  }
})
