import assert from 'node:assert/strict'
import test from 'node:test'
import {
  repairRunContext, githubRequest, shouldScheduleRepairs, prBlocksRepair, publishRepairPullRequest,
} from '../scripts/lib/scraperRepairGithub.js'

const repository = 'Example/backend'
const sourceSha = 'a'.repeat(40), treeSha = 'b'.repeat(40), blobSha = 'c'.repeat(40), newTreeSha = 'd'.repeat(40), commitSha = 'e'.repeat(40)
const groupId = '0123456789abcdef'
const now = '2026-12-21T12:00:00.000Z'
const eventFor = () => ({ repository: { full_name: repository, default_branch: 'main' }, workflow_run: {
  head_repository: { full_name: repository }, head_branch: 'main', path: '.github/workflows/scraper.yml', name: 'Jobverify Scraper Cron',
  event: 'workflow_dispatch', status: 'completed', id: 1234, run_attempt: 2, head_sha: sourceSha,
} })

test('only a completed trusted source workflow yields repair run context', () => {
  assert.deepEqual(repairRunContext(eventFor()), { repository, defaultBranch: 'main', sourceRunId: '1234', sourceRunAttempt: '2', workflowSha: sourceSha })
  for (const mutate of [
    event => { event.workflow_run.head_repository.full_name = 'attacker/backend' },
    event => { event.workflow_run.head_branch = 'candidate' },
    event => { event.workflow_run.path = '.github/workflows/other.yml' },
    event => { event.workflow_run.name = 'Other workflow' },
    event => { event.workflow_run.event = 'pull_request' },
    event => { event.workflow_run.status = 'in_progress' },
    event => { event.workflow_run.id = 0 },
    event => { event.workflow_run.run_attempt = '2' },
    event => { event.workflow_run.head_sha = 'bad' },
    event => { event.repository.full_name = '../bad' },
    event => { event.repository.default_branch = 'main..bad' },
  ]) {
    const event = eventFor(); mutate(event)
    assert.throws(() => repairRunContext(event), /trusted|workflow|repository|branch|SHA|run/i)
  }
})

test('documented workflow path ref suffix accepts only the verified default branch', () => {
  const event = eventFor()
  event.workflow_run.path = '.github/workflows/scraper.yml@main'
  assert.equal(repairRunContext(event).sourceRunId, '1234')
  for (const suffix of ['@other', '@refs/heads/main', '@main/extra', '@main@main']) {
    event.workflow_run.path = `.github/workflows/scraper.yml${suffix}`
    assert.throws(() => repairRunContext(event), /trusted|workflow/i)
  }
})

test('GitHub requests use the fixed repository API origin with redirects disabled', async () => {
  let observed
  const result = await githubRequest({ repository, token: 'test-token', route: 'actions/runs?per_page=100', fetchImpl: async (url, options) => {
    observed = { url, options }; return new Response(JSON.stringify({ total_count: 0, workflow_runs: [] }))
  } })
  assert.deepEqual(result, { total_count: 0, workflow_runs: [] })
  assert.equal(observed.url, 'https://api.github.com/repos/Example/backend/actions/runs?per_page=100')
  assert.equal(observed.options.headers.Authorization, 'Bearer test-token')
  assert.equal(observed.options.redirect, 'error')
})

test('unsafe GitHub routes are rejected before a token can be sent', async () => {
  for (const route of ['https://attacker.test', '//attacker.test', '/pulls', '../pulls', 'git/%2e%2e/refs', 'git/%252e%252e/refs', 'git\\refs', 'pulls#fragment']) {
    let called = false
    await assert.rejects(githubRequest({ repository, token: 'test-token', route, fetchImpl: async () => { called = true } }), /route/i)
    assert.equal(called, false, route)
  }
})

test('GitHub API and transport failures never echo response bodies or tokens', async () => {
  for (const fetchImpl of [
    async () => new Response('server-secret test-token', { status: 403 }),
    async () => new Response('server-secret test-token', { status: 302, headers: { location: 'https://attacker.test' } }),
    async () => { throw new Error('test-token server-secret') },
    async () => new Response('invalid-json server-secret'),
  ]) {
    await assert.rejects(githubRequest({ repository, token: 'test-token', route: 'pulls', fetchImpl }), error => {
      assert.equal(/test-token|server-secret/.test(error.message), false)
      return true
    })
  }
})

test('GitHub responses are bounded while streaming even when length headers lie', async () => {
  let canceled = false
  const stream = new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(3 * 1024 * 1024)); controller.enqueue(new Uint8Array(2 * 1024 * 1024)) },
    cancel() { canceled = true },
  })
  await assert.rejects(githubRequest({ repository, token: 'test-token', route: 'pulls', fetchImpl: async () => new Response(stream, { headers: { 'content-length': '1' } }) }), /size|large|limit/i)
  assert.equal(canceled, true)
})

test('daily repair caps count recent prior runs and exclude the current run', () => {
  const runs = { total_count: 3, workflow_runs: [
    { id: 9, created_at: '2026-12-21T11:00:00Z' },
    { id: 8, created_at: '2026-12-21T10:00:00Z' },
    { id: 7, created_at: '2026-12-20T10:00:00Z' },
  ] }
  assert.equal(shouldScheduleRepairs({ runs, currentRunId: '9', maxDailyRuns: 2, now }), true)
  assert.equal(shouldScheduleRepairs({ runs, currentRunId: '9', maxDailyRuns: 1, now }), false)
  assert.equal(shouldScheduleRepairs({ runs, currentRunId: '9', maxDailyRuns: 0, now }), false)
  for (const malformed of [{ total_count: 101, workflow_runs: [] }, { total_count: 2, workflow_runs: [] }, [{ id: 8, created_at: 'bad' }], null]) {
    assert.equal(shouldScheduleRepairs({ runs: malformed, currentRunId: '9', maxDailyRuns: 3, now }), false)
  }
})

test('open group PRs and recently updated closed PRs enforce cooldown', () => {
  const marker = `<!-- scraper-repair:${groupId} -->`
  const options = { groupId, cooldownHours: 24, now }
  assert.equal(prBlocksRepair({ ...options, pulls: [{ state: 'open', body: marker, updated_at: '2026-01-01T00:00:00Z' }] }), true)
  assert.equal(prBlocksRepair({ ...options, pulls: [{ state: 'closed', body: marker, updated_at: '2026-12-21T10:00:00Z' }] }), true)
  assert.equal(prBlocksRepair({ ...options, pulls: [{ state: 'closed', body: marker, updated_at: '2026-12-01T10:00:00Z' }] }), false)
  assert.equal(prBlocksRepair({ ...options, pulls: [{ state: 'open', body: 'Other PR', updated_at: '2026-12-21T10:00:00Z' }] }), false)
  assert.equal(prBlocksRepair({ ...options, pulls: null }), true)
  assert.equal(prBlocksRepair({ ...options, pulls: Array.from({ length: 100 }, () => ({ state: 'closed', body: 'Unrelated', updated_at: '2026-12-01T10:00:00Z' })) }), true)
})

const publication = (extra = {}) => ({
  repository, sourceSha, defaultBranch: 'main', group: { id: groupId, sources: ['alpha'] },
  files: [{ path: 'scraper/alpha/script.js', content: 'export const result = 1\n' }],
  report: { passed: true, baseline: { jobs: 1 }, candidate: { jobs: 2 } },
  runUrl: `https://github.com/${repository}/actions/runs/1234`, publicationId: '4567-2',
  ...extra,
})

const recordingApi = (overrides = {}) => {
  const calls = []
  const request = async (route, options = {}) => {
    calls.push({ route, ...options })
    if (Object.hasOwn(overrides, route)) return overrides[route](options)
    if (route === 'git/ref/heads/main') return { object: { sha: sourceSha } }
    if (route === `git/commits/${sourceSha}`) return { tree: { sha: treeSha } }
    if (route === 'git/blobs') return { sha: blobSha }
    if (route === 'git/trees') return { sha: newTreeSha }
    if (route === 'git/commits') return { sha: commitSha }
    if (route === 'git/refs') return { ref: `refs/heads/scraper-repair/${groupId}-4567-2`, object: { sha: commitSha } }
    if (route === 'pulls') return { number: 22, html_url: `https://github.com/${repository}/pull/22` }
    throw new Error(`Unexpected route ${route}`)
  }
  return { request, calls }
}

test('publication creates a draft PR through Git Data objects based on the trusted source SHA', async () => {
  const api = recordingApi()
  const result = await publishRepairPullRequest({ ...publication(), request: api.request })
  const branch = `scraper-repair/${groupId}-4567-2`
  assert.deepEqual(result, { url: `https://github.com/${repository}/pull/22`, number: 22, branch })
  assert.deepEqual(api.calls.map(call => call.route), ['git/ref/heads/main', `git/commits/${sourceSha}`, 'git/blobs', 'git/trees', 'git/commits', 'git/refs', 'pulls'])
  assert.deepEqual(api.calls[2].body, { content: 'export const result = 1\n', encoding: 'utf-8' })
  assert.deepEqual(api.calls[3].body, { base_tree: treeSha, tree: [{ path: 'scraper/alpha/script.js', mode: '100644', type: 'blob', sha: blobSha }] })
  assert.deepEqual(api.calls[4].body.parents, [sourceSha])
  assert.equal(api.calls[5].body.ref, `refs/heads/${branch}`)
  assert.equal(api.calls[6].body.draft, true)
  assert.equal(api.calls[6].body.base, 'main')
  assert.equal(api.calls[6].body.head, branch)
  assert.match(api.calls[6].body.body, /<!-- scraper-repair:0123456789abcdef -->/)
  assert.match(api.calls[6].body.body, /"passed": true/)
  assert.equal(api.calls.slice(2).every(call => call.method === 'POST'), true)
})

test('stale default branch evidence stops publication before any GitHub write', async () => {
  const api = recordingApi({ 'git/ref/heads/main': () => ({ object: { sha: 'f'.repeat(40) } }) })
  await assert.rejects(publishRepairPullRequest({ ...publication(), request: api.request }), /stale|advanced/i)
  assert.equal(api.calls.length, 1)
})

test('publication rejects cross-source, traversal and non-fixture data paths before API calls', async () => {
  for (const path of ['scraper/beta/script.js', 'scraper/alpha/../beta/script.js', '.github/workflows/scraper.yml', 'scraper/alpha/.env', 'scraper/alpha/roles.json', 'scraper/alpha/fixtures/jobs.xml', 'scraper/alpha/fixtures/../../bad.js', 'scraper\\alpha\\script.js']) {
    const api = recordingApi()
    await assert.rejects(publishRepairPullRequest({ ...publication({ files: [{ path, content: 'text' }] }), request: api.request }), /path|file/i)
    assert.equal(api.calls.length, 0, path)
  }
  for (const path of ['scraper/alpha/fixtures/jobs.json', 'scraper/alpha/test-data/page.html', 'scraper/alpha/parser.test.js']) {
    const api = recordingApi()
    await publishRepairPullRequest({ ...publication({ files: [{ path, content: 'fixture' }] }), request: api.request })
  }
})

test('publication bounds replacement bytes but permits a small change to a long existing file', async () => {
  const api = recordingApi()
  await publishRepairPullRequest({ ...publication({ files: [{ path: 'scraper/alpha/script.js', content: 'line\n'.repeat(1500) }] }), request: api.request })
  for (const files of [
    [{ path: 'scraper/alpha/script.js', content: 'x'.repeat(1024 * 1024 + 1) }],
    [{ path: 'scraper/alpha/script.js', content: 'nul\u0000byte' }],
    Array.from({ length: 9 }, (_, index) => ({ path: `scraper/alpha/file${index}.js`, content: 'text' })),
    [{ path: 'scraper/alpha/script.js', content: 'one' }, { path: 'scraper/alpha/script.js', content: 'two' }],
  ]) {
    const rejected = recordingApi()
    await assert.rejects(publishRepairPullRequest({ ...publication({ files }), request: rejected.request }), /file|byte|content|limit/i)
    assert.equal(rejected.calls.length, 0)
  }
})

test('publication rejects forged run links and unsafe identities before writes', async () => {
  for (const change of [
    { runUrl: 'https://attacker.test/actions/runs/1' },
    { runUrl: `https://github.com/${repository}/actions/runs/1?text=bad` },
    { publicationId: '1/../../main' },
    { group: { id: '../bad', sources: ['alpha'] } },
    { group: { id: groupId, sources: ['alpha', 'alpha'] } },
    { sourceSha: 'main' },
  ]) {
    const api = recordingApi()
    await assert.rejects(publishRepairPullRequest({ ...publication(change), request: api.request }))
    assert.equal(api.calls.length, 0)
  }
})

test('a PR creation failure is reported honestly and identifies the possible remaining branch', async () => {
  const api = recordingApi({ pulls: () => { throw new Error('private-secret') } })
  await assert.rejects(publishRepairPullRequest({ ...publication(), request: api.request }), error => {
    assert.match(error.message, /branch.*remain/i)
    assert.equal(error.message.includes('private-secret'), false)
    return true
  })
  assert.equal(api.calls.at(-1).route, 'pulls')
})
