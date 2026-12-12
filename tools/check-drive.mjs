import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { checkDrive } from './drive-analysis.mjs'
export { checkDrive }

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const paths = process.argv.slice(2)
  if (!paths.length) {
    console.error('Usage: node tools/check-drive.mjs report.json [report.json ...]')
    process.exitCode = 2
  }
  for (const file of paths) {
    let result
    try { result = checkDrive(JSON.parse(readFileSync(file, 'utf8'))) }
    catch (error) { result = { status: 'INCOMPLETE', error: error.message } }
    console.log(JSON.stringify({ file, ...result }))
    const code = result.status === 'PASS' ? 0 : result.status === 'FAIL' ? 1 : 2
    process.exitCode = Math.max(process.exitCode ?? 0, code)
  }
}
