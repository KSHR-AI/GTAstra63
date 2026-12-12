import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const sha256 = data => createHash('sha256').update(data)
export const integrity = data => 'sha256-' + sha256(data).digest('base64')
export const packVersion = (worker, assets) => sha256(worker + JSON.stringify(assets)).digest('hex').slice(0, 16)

// Run after Vite emits the HTML and resolves all chunk references, including import().
export function offlineBuild() {
  return {
    name: 'astra-offline',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml(html) {
      // Keep the dependency notice in both distributions after JS minification.
      const notice = readFileSync(new URL('../LICENSE', import.meta.resolve('three')), 'utf8')
      return html.replace('</head>', () => '<!--\n' + notice + '-->\n</head>')
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const worker = readFileSync(new URL('./offline-worker.js', import.meta.url), 'utf8')
        const files = {}
        for (const path of Object.keys(bundle).sort()) {
          if (path.endsWith('.map')) continue
          const file = bundle[path]
          files[path] = integrity(file.type === 'chunk' ? file.code : file.source)
        }

        // Stamp the page after hashing the bundle to avoid a circular dependency.
        const version = packVersion(worker, files)
        const page = bundle['index.html']
        page.source = page.source.replace('</head>', `<meta name="astra-build" content="${version}"></head>`)
        files['index.html'] = integrity(page.source)
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: `const pack = ${JSON.stringify({ version, files })}\n${worker}`,
        })
      },
    },
  }
}
