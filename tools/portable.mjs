import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export function readPackAsset(name){
  return readFileSync('dist/'+name,name.endsWith('.mp3')?null:'utf8')
}

// Every file in the worker manifest must have a verified offline representation.
export function portablePage(read) {
  const header = read('sw.js').split('\n', 1)[0]
  const { version, files } = JSON.parse(header.slice('const pack = '.length))
  const unused = new Set(Object.keys(files))
  function take(name) {
    if (!unused.delete(name)) throw Error('Unexpected asset ' + name)
    const data = read(name)
    const hash = 'sha256-' + createHash('sha256').update(data).digest('base64')
    if (files[name] !== hash) throw Error('Inconsistent build at ' + name)
    return data
  }
  let page = take('index.html')
  if (!page.includes(`name="astra-build" content="${version}"`)) throw Error('Build ID mismatch')
  page = page.replace(/(<audio\b[^>]*\bsrc=")\.\/(assets\/[\w-]+\.mp3)"/g, (_, prefix, name) =>
    prefix + 'data:audio/mpeg;base64,' + Buffer.from(take(name)).toString('base64') + '"')
  page = page.replace(/<script type="module" crossorigin src="\.\/([^"]+)"><\/script>/, (_, name) => {
    const js = take(name)
    if (/<\/script/i.test(js)) throw Error('Cannot inline script')
    return '<script type="module">' + js + '\n</script>'
  }).replace(/<link rel="stylesheet" crossorigin href="\.\/([^"]+)">/, (_, name) => {
    const css = take(name)
    if (/<\/style/i.test(css)) throw Error('Cannot inline stylesheet')
    return '<style>' + css + '</style>'
  })
  if (unused.size) throw Error('Unpacked assets: ' + [...unused].join(', '))
  if (!page.includes('<script type="module">') || !page.includes('<style>')) throw Error('Missing game bundle')
  return page.replace('<head>', `<head><meta name="astra-portable" content="1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'">`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const page = portablePage(readPackAsset)
  const target = 'dist/Grand Theft Astra 6.3.html'
  // Validate both artifacts before replacing either file in the release folder.
  const version = page.match(/name="astra-build" content="([a-f0-9]{16})"/)[1]
  const check = await macCheckPage(version)
  writeFileSync(target, page)
  console.log(target, Buffer.byteLength(page), 'bytes')
  writeFileSync('dist/Astra Performance.html',check)
  console.log('dist/Astra Performance.html',Buffer.byteLength(check),'bytes')
}

// Keep benchmark tooling outside the game. The checker and CLI share the
// same route and timing validation and both work without a network connection.
export async function macCheckPage(version) {
  if (typeof version !== 'string' || !/^[0-9a-f]{16}$/.test(version)) throw Error('Missing release ID')
  const {build} = await import('vite')
  const bundles = await build({
    configFile:false, logLevel:'error', publicDir:false,
    build:{write:false,lib:{name:'AstraPerformance',entry:'tools/mac-check.mjs',formats:['iife']}}
  })
  const output=[bundles].flat().flatMap(bundle=>bundle.output)
  const script=output[0]?.code
  if(output.length!==1 || !script || /<\/script/i.test(script))throw Error('Invalid offline checker')
  return readFileSync('tools/mac-check.html','utf8').replaceAll('__BUILD__',version)
    .replace('__SCRIPT__',()=>script)
}
