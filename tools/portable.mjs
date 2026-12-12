import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// Only accept the complete single-chunk build. If art moves to external assets,
// fail packaging until those files have an offline representation as well.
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
  const page = portablePage(name => readFileSync('dist/' + name, 'utf8'))
  const target = 'dist/Grand Theft Astra 6.3.html'
  writeFileSync(target, page)
  console.log(target, Buffer.byteLength(page), 'bytes')
}
