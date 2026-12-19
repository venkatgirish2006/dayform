// Hash the entire production shell. An incomplete update never replaces a working cache.
import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const files = (await readdir('dist', { recursive: true, withFileTypes: true }))
  .filter(f => f.isFile() && f.name !== 'sw.js')
  .map(f => join(f.parentPath, f.name).replaceAll('\\', '/').slice(5))
  .sort()
const worker = await readFile('scripts/worker.js', 'utf8')
const hash = createHash('sha256').update(worker)
for (const file of files) hash.update(file).update(await readFile(join('dist', file)))
const release = hash.digest('hex').slice(0, 20)
await writeFile(
  'dist/sw.js',
  worker.replace('__VERSION__', release).replace('/*__FILES__*/', JSON.stringify(files)),
)
