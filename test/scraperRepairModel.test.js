import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { main } from '../scripts/scraperRepair.js'
import { createIsolatedRepairDiff } from '../scripts/lib/scraperRepairExport.js'

const source = 'example'
const file = `scraper/${source}/script.js`
const group = { id: '0123456789abcdef', sources: [source] }
const model = 'qwen2.5-coder:7b-instruct-q4_K_M'
const original = 'export const title = row => row.label\n'
const fixed = 'export const title = row => row.name ?? row.label\n'
const regression = `import assert from 'node:assert/strict'
import test from 'node:test'
import { title } from './script.js'
test('reads the current name field', () => assert.equal(title({ name: 'Engineer' }), 'Engineer'))
`
const proposal = {
  edits: [{ file, before: 'row.label', after: 'row.name ?? row.label' }],
  test: regression,
}

async function fixture(t, result, reason = 'stop') {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'scraper-repair-model-')))
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  const candidate = path.join(root, 'candidate')
  const baseline = path.join(root, 'baseline')
  const plan = path.join(root, 'plan')
  const evidence = path.join(root, 'evidence')
  const output = path.join(root, 'output')
  await fs.mkdir(path.dirname(path.join(candidate, file)), { recursive: true })
  await fs.mkdir(path.join(evidence, source), { recursive: true })
  await fs.mkdir(plan)
  await fs.writeFile(path.join(candidate, file), original)
  await fs.cp(candidate, baseline, { recursive: true })
  const git = (...args) => execFileSync('git', ['-C', candidate, '-c', 'core.hooksPath=/dev/null', ...args], {
    encoding: 'utf8', windowsHide: true,
  }).trim()
  git('init', '-q')
  git('add', '--', file)
  git('-c', 'user.name=Repair Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgSign=false', 'commit', '-qm', 'Fixture')
  const sourceSha = git('rev-parse', 'HEAD')
  const runPlan = { version: 1, sourceSha, groups: [group] }
  await fs.writeFile(path.join(plan, 'plan.json'), JSON.stringify(runPlan))
  await fs.writeFile(path.join(evidence, 'task.json'), JSON.stringify({
    version: 1, plan: runPlan, group, baselines: [{ source, result: { success: false, failureKind: 'parser_or_contract_error' } }],
  }))
  await fs.writeFile(path.join(evidence, source, 'http.json'), JSON.stringify([{
    request: { method: 'GET', url: 'https://example.com/jobs' },
    response: { status: 200, bodyBase64: Buffer.from('{"name":"Engineer"}').toString('base64') },
  }]))

  for (const [key, value] of Object.entries({ REPAIR_MODEL: model, GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: '' })) {
    const previous = process.env[key]
    t.after(() => {
      if (previous === undefined) delete process.env[key]
      else process.env[key] = previous
    })
    process.env[key] = value
  }
  const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'http://127.0.0.1:11434/api/generate')
    assert.equal(init.redirect, 'error')
    const request = JSON.parse(init.body)
    const prompt = JSON.parse(request.prompt)
    assert.equal(request.model, model)
    assert.equal(request.stream, false)
    assert.deepEqual(prompt.editableFiles, { [file]: original })
    assert.equal(prompt.responses[0].bodyExcerpt, '{"name":"Engineer"}')
    return Response.json({ done: true, done_reason: reason, response: JSON.stringify(result) })
  })

  await main(['generate', '--plan', plan, '--group', group.id, '--repo', candidate, '--evidence', evidence])
  assert.equal(fetch.mock.callCount(), 1)
  return { baselineRoot: baseline, candidateRoot: candidate, output: await fs.readFile(output, 'utf8'), git }
}

test('local model edits can be exported by the existing patch policy', async t => {
  const { baselineRoot, candidateRoot, output } = await fixture(t, proposal)
  assert.equal(output, 'has_patch=true\n')
  assert.equal(await fs.readFile(path.join(candidateRoot, file), 'utf8'), fixed)
  const diff = await createIsolatedRepairDiff({ baselineRoot, candidateRoot, sources: [source] })
  assert.match(diff, /\+export const title = row => row\.name \?\? row\.label/)
  assert.match(diff, /\+test\('reads the current name field'/)
})

test('an abstention leaves the candidate clean', async t => {
  const { output, git } = await fixture(t, { edits: [], test: '' })
  assert.equal(output, 'has_patch=false\n')
  assert.equal(git('status', '--porcelain'), '')
})

test('a model edit outside the supplied source files leaves the candidate clean', async t => {
  const { output, git } = await fixture(t, { ...proposal, edits: [...proposal.edits,
    { file: 'scraper/other/script.js', before: 'old', after: 'new' }] })
  assert.equal(output, 'has_patch=false\n')
  assert.equal(git('status', '--porcelain'), '')
})

test('a truncated model response leaves the candidate clean', async t => {
  const { output, git } = await fixture(t, proposal, 'length')
  assert.equal(output, 'has_patch=false\n')
  assert.equal(git('status', '--porcelain'), '')
})
