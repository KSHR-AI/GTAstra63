import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { get } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'

const script = fileURLToPath(new URL('../tools/serve.mjs', import.meta.url))
const code = 'console.log("Astra")\n'.repeat(500)

async function start(t, rollback = false) {
  const cwd = await mkdtemp(join(tmpdir(), 'astra-serve-'))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  for (const [folder, version] of [['dist', '12345678'], ['prior', '87654321']]) {
    const dir = join(cwd, folder)
    await mkdir(join(dir, 'assets'), { recursive: true })
    await writeFile(join(dir, 'index.html'), 'Game ' + version)
    await writeFile(join(dir, 'sw.js'), 'Worker ' + version)
    await writeFile(join(dir, 'assets', 'game-' + version + '.js'), code)
    await writeFile(join(dir, 'assets', 'app.css'), 'Styles ' + version)
  }
  await writeFile(join(cwd, 'prior/assets/old.css'), 'old')
  await symlink(join(cwd, 'prior/index.html'), join(cwd, 'dist/assets/link.html'))
  const child = spawn(process.execPath, [script], {
    cwd, env: { HOST: '127.0.0.1', PORT: '0', PREVIOUS_DIST_DIR: rollback ? 'dist' : 'prior',
      ...(rollback && { DIST_DIR: 'prior' }) },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const closed = once(child, 'close')
  t.after(async () => { child.kill(); await closed })
  const [line] = await Promise.race([once(child.stdout, 'data'), closed])
  const port = Number(String(line).match(/127\.0\.0\.1:(\d+)\//)[1])
  return (path, headers = {}, method = 'GET') => new Promise((resolve, reject) => {
    get({ hostname: '127.0.0.1', port, path, headers, method }, res => {
      const chunks = []
      res.on('data', chunk => chunks.push(chunk))
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }))
      res.on('error', reject)
    }).on('error', reject)
  })
}

test('production server negotiates compressed bytes, HEAD and variant-specific validators', async t => {
  const request = await start(t)
  const path = '/assets/game-12345678.js'
  const accept = { 'Accept-Encoding': 'gzip, br' }
  const response = await request(path, accept)
  assert.equal(response.status, 200)
  assert.match(response.headers['content-type'], /javascript/)
  assert.match(response.headers['cache-control'], /immutable/)
  assert.equal(response.headers.vary, 'Accept-Encoding')
  assert.equal(response.headers['content-encoding'], 'br')
  assert.equal(brotliDecompressSync(response.body).toString(), code)
  assert.ok(response.body.length < code.length)
  const head = await request(path, accept, 'HEAD')
  assert.equal(head.status, 200)
  assert.equal(head.body.length, 0)
  assert.equal(Number(head.headers['content-length']), response.body.length)
  assert.equal(head.headers.etag, response.headers.etag)
  const conditional = { 'If-None-Match': 'W/' + head.headers.etag }
  assert.equal((await request(path, { ...accept, ...conditional })).status, 304)
  const gzip = await request(path, { ...conditional, 'Accept-Encoding': 'br;q=0, gzip' })
  assert.equal(gzip.status, 200)
  assert.equal(gunzipSync(gzip.body).toString(), code)
  assert.equal((await request(path, { 'Accept-Encoding': '*;q=0' })).status, 406)
})

test('directory serves current game and prior hashes only, with no fallback for missing assets', async t => {
  const request = await start(t)
  const page = await request('/?quality=air')
  assert.equal(page.body.toString(), 'Game 12345678')
  assert.match(page.headers['content-type'], /html/)
  assert.equal(page.headers['cache-control'], 'no-cache')
  assert.equal((await request('/sw.js')).headers['cache-control'], 'no-cache')
  assert.match((await request('/assets/app.css')).headers['content-type'], /css/)
  assert.equal((await request('/assets/game-87654321.js')).body.toString(), code)
  for (const path of ['/assets/old.css', '/assets/missing.js', '/assets/link.html', '/%2e%2e/prior/index.html']) {
    const failure = await request(path)
    assert.equal(failure.status, 404)
    assert.equal(failure.headers['cache-control'], 'no-store')
  }
  assert.equal((await request('/%ff')).status, 400)
  assert.equal((await request('/', {}, 'POST')).status, 405)
})

test('rollback switches page and worker together while keeping both releases’ assets', async t => {
  const request = await start(t, true)
  assert.equal((await request('/index.html')).body.toString(), 'Game 87654321')
  assert.equal((await request('/sw.js')).body.toString(), 'Worker 87654321')
  assert.equal((await request('/assets/game-12345678.js')).body.toString(), code)
  assert.equal((await request('/assets/game-87654321.js')).body.toString(), code)
})
