import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { unzipSync, zipSync } from 'three/addons/libs/fflate.module.js'
import { macCheckPage, portablePage } from './portable.mjs'
import { integrity, packVersion } from '../build/offline.js'

const offline = 'Grand-Theft-Astra-6.3.zip'
const web = 'Grand-Theft-Astra-6.3-web.zip'
const game = 'Grand Theft Astra 6.3.html'
const checker = 'Astra Performance.html'

function archive(files) {
  // ZIP timestamps use the local clock. A fixed calendar date makes rebuilds
  // comparable across time zones, including the central directory.
  const bytes = Object.fromEntries(Object.entries(files).map(([name,text]) => [name, Buffer.from(text)]))
  const zip = zipSync(bytes, { level: 9, mtime: new Date(2000, 0, 1) })
  const unpacked = unzipSync(zip)
  for (const [name,content] of Object.entries(bytes)) {
    if (!content.equals(unpacked[name])) throw Error('ZIP round trip failed for ' + name)
  }
  return Buffer.from(zip)
}

export async function releaseArtifacts(read) {
  const worker = read('sw.js')
  const line = worker.indexOf('\n')
  const {version,files} = JSON.parse(worker.slice('const pack = '.length, line))
  // Bundle only files installed by this worker. Exclude old chunks, maps,
  // benchmarks, the portable copies and any files left over in dist.
  const site = {'sw.js':worker}
  for (const name of Object.keys(files)) {
    if (name !== 'index.html' && !/^assets\/[\w-]+\.(js|css)$/.test(name)) throw Error('Unexpected file ' + name)
    site[name] = read(name)
  }
  const portable = portablePage(name => site[name])
  // Vite derived the version using the unstamped page, then updated its
  // integrity field. Reverse that one change to check the worker body too.
  const stamp = `<meta name="astra-build" content="${version}">`
  const before = {...files, 'index.html':integrity(site['index.html'].replace(stamp,''))}
  if (packVersion(worker.slice(line+1),before) !== version) throw Error('Worker build ID mismatch')
  if (portable !== read(game)) throw Error('Stale portable game')
  const check = await macCheckPage(version)
  if (check !== read(checker)) throw Error('Stale performance checker')
  const packages = {
    [offline]: archive({[game]:portable,[checker]:check}),
    [web]: archive(site)
  }
  const sums = Object.entries(packages).map(([name,data]) =>
    createHash('sha256').update(data).digest('hex')+'  '+name+'\n').join('')
  return {version, files: {...packages, SHA256SUMS:Buffer.from(sums)}}
}

export function verifyRelease(files,read) {
  for (const [name,expected] of Object.entries(files)) {
    if (!expected.equals(read(name))) throw Error('Release differs at ' + name)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = name => readFileSync('dist/' + name)
  const {version,files} = await releaseArtifacts(name => read(name).toString('utf8'))
  if (!process.argv.includes('--check')) {
    for (const [name,data] of Object.entries(files)) writeFileSync('dist/' + name,data)
  }
  verifyRelease(files,read)
  console.log('Verified game build',version)
  process.stdout.write(files.SHA256SUMS)
}
