import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const reader = fileURLToPath(new URL('../scripts/scraper-repair/read_artifact.py', import.meta.url))
const python = process.platform === 'win32' ? 'python' : 'python3'

test('artifact reader extracts only named diagnostics and rejects traversal, duplicates, missing manifest, and oversized expansion', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'repair-artifact-'))
  t.after(() => fs.rm(directory, { recursive: true, force: true }))
  for (const scenario of ['valid', 'traversal', 'duplicate', 'missing', 'oversized']) {
    const archive = path.join(directory, `${scenario}.zip`)
    execFileSync(python, ['-c', `import sys,zipfile,warnings
warnings.filterwarnings('ignore')
with zipfile.ZipFile(sys.argv[1],'w',zipfile.ZIP_DEFLATED) as z:
 for name in ['run-state.json','pipeline-scraper-summary.json','repair-manifest.json']:
  if sys.argv[2]=='missing' and name=='repair-manifest.json':continue
  z.writestr(name,'{}')
 z.writestr('publishing-coverage/unrelated.json','not needed')
 if sys.argv[2]=='traversal':z.writestr('../escaped','bad')
 if sys.argv[2]=='duplicate':z.writestr('run-state.json','{}')
 if sys.argv[2]=='oversized':z.writestr('publishing-coverage/huge','x')
`, archive, scenario], { windowsHide: true })
    // A high-compression required member must be bounded before decompression.
    if (scenario === 'oversized') execFileSync(python, ['-c', `import sys,zipfile
with zipfile.ZipFile(sys.argv[1],'w',zipfile.ZIP_DEFLATED) as z:
 z.writestr('run-state.json',' '* (16*1024*1024+1))
 z.writestr('pipeline-scraper-summary.json','{}')
 z.writestr('repair-manifest.json','{}')`, archive], { windowsHide: true })
    const output = path.join(directory, scenario)
    const result = spawnSync(python, [reader, archive, output], { encoding: 'utf8', windowsHide: true })
    if (scenario === 'valid') {
      assert.equal(result.status, 0, result.stderr)
      assert.deepEqual((await fs.readdir(output)).sort(), ['pipeline-scraper-summary.json', 'repair-manifest.json', 'run-state.json'])
    } else {
      assert.notEqual(result.status, 0, scenario)
      assert.equal(await fs.access(output).then(() => true, () => false), false)
    }
  }
})
