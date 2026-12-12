import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'

const { HOST = '127.0.0.1', PORT = '4173', DIST_DIR = 'dist', PREVIOUS_DIST_DIR } = process.env
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.avif': 'image/avif', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
}

// Snapshot the small playable pack at startup. A rebuild cannot mix releases
// in a running process, and repeat downloads never block on compression.
const files = new Map()
function load(root, folder = '', previous = false) {
  for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
    const name = entry.name
    if (name.startsWith('.') || name.endsWith('.map')) continue
    const path = folder + '/' + name
    if (entry.isDirectory() && (folder || name === 'assets')) {
      load(root, path, previous)
      continue
    }
    if (!entry.isFile() || files.has(path)) continue
    if (!folder && name !== 'index.html' && name !== 'sw.js') continue
    const immutable = /-[\w-]{8}\.[^.]+$/.test(name)
    if (previous && !immutable) continue
    const type = types[extname(name).toLowerCase()] || 'application/octet-stream'
    const data = readFileSync(join(root, path))
    const variants = { identity: data }
    if (/^(text\/|application\/(json|wasm)|image\/svg)/.test(type)) {
      variants.br = brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } })
      variants.gzip = gzipSync(data)
    }
    for (const [encoding, body] of Object.entries(variants)) {
      const tag = createHash('sha256').update(body).digest('base64url')
      variants[encoding] = { body, etag: '"' + tag + '"' }
    }
    files.set(path, { type, immutable, variants })
  }
}

load(DIST_DIR)
if (!files.has('/index.html') || !files.has('/sw.js')) throw new Error('Incomplete production build. Run npm run build first.')
if (PREVIOUS_DIST_DIR) load(PREVIOUS_DIST_DIR, '', true)

function negotiate(header, variants) {
  const weights = new Map()
  for (const token of (header || '').toLowerCase().split(',')) {
    const [name, q = '1'] = token.trim().split(/\s*;\s*q\s*=\s*/)
    weights.set(name, Number(q))
  }
  let best = 0, choice
  for (const encoding of ['br', 'gzip', 'identity']) {
    if (!variants[encoding]) continue
    const weight = weights.get(encoding) ?? (encoding === 'identity' ? 0 : weights.get('*'))
    if (weight > best) { best = weight; choice = encoding }
  }
  // An unlisted identity encoding remains acceptable unless *;q=0 excludes it.
  if (!choice && !weights.has('identity') && weights.get('*') !== 0) return 'identity'
  return choice
}

const server = createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  function fail(status) {
    res.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Length': 0 })
    res.end()
  }
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.setHeader('Allow', 'GET, HEAD')
    return fail(405)
  }
  let path
  try { path = decodeURIComponent(req.url.split('?')[0]) } catch { return fail(400) }
  const file = files.get(path === '/' ? '/index.html' : path)
  if (!file) return fail(404)
  res.setHeader('Vary', 'Accept-Encoding')
  const encoding = negotiate(req.headers['accept-encoding'], file.variants)
  if (!encoding) return fail(406)
  const { body, etag } = file.variants[encoding]
  res.setHeader('Content-Type', file.type)
  res.setHeader('Cache-Control', file.immutable ? 'public, max-age=31536000, immutable' : 'no-cache')
  res.setHeader('ETag', etag)
  if (encoding !== 'identity') res.setHeader('Content-Encoding', encoding)
  const tags = req.headers['if-none-match']?.split(',').map(value => value.trim().replace(/^W\//, ''))
  if (tags?.includes('*') || tags?.includes(etag)) {
    res.writeHead(304)
    return res.end()
  }
  res.setHeader('Content-Length', body.length)
  res.end(req.method === 'HEAD' ? undefined : body)
})

server.listen(Number(PORT), HOST, () => {
  const host = HOST.includes(':') ? '[' + HOST + ']' : HOST
  console.log(`Serving ${DIST_DIR} at http://${host}:${server.address().port}/`)
})
