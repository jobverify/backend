import test from 'node:test'
import assert from 'node:assert/strict'
import { createRepairManifest, verifyRepairManifest, evaluateRepair, boundedRepairConfig, sameRepairJobs, assertRecordedJobEvidence } from '../scripts/lib/scraperRepairEvidence.js'

const sha = 'a'.repeat(40)
const files = { 'run-state.json': Buffer.from('{"version":1}'), 'pipeline-scraper-summary.json': Buffer.from('{}') }
const identity = { repository: 'example/backend', runId: '123', runAttempt: '2', sourceSha: sha, workflowSha: sha }

test('manifest binds both artifacts to the actual checked out revision and run attempt', () => {
  const manifest = createRepairManifest({ ...identity, files })
  assert.equal(verifyRepairManifest({ manifest, ...identity, files }), sha)
  for (const changed of [{ runAttempt: '1' }, { runId: '456' }, { repository: 'other/backend' }, { sourceSha: 'b'.repeat(40) }]) {
    assert.throws(() => verifyRepairManifest({ manifest, ...identity, ...changed, files }), /identity|revision/)
  }
  assert.throws(() => verifyRepairManifest({ manifest, ...identity, files: { ...files, 'run-state.json': Buffer.from('changed') } }), /digest/)
})

test('missing diagnostics, malformed identity and extra manifest paths fail closed', () => {
  assert.throws(() => createRepairManifest({ ...identity, files: {} }), /diagnostic/)
  assert.throws(() => createRepairManifest({ ...identity, sourceSha: 'main', files }), /revision/)
  const manifest = createRepairManifest({ ...identity, files })
  manifest.files['../.env'] = manifest.files['run-state.json']
  assert.throws(() => verifyRepairManifest({ manifest, ...identity, files }), /files/)
})

const job = { source: 'demo', jobId: 'one', title: 'Engineer', company: 'Example', country: 'India', location: 'India', applyUrl: 'https://example.com/jobs/one', jobDescription: 'Build and maintain production services with JavaScript and careful testing.' }
const baseline = { success: false, failureKind: 'parser_or_contract_error', inventoryEvidence: { listingComplete: false }, detailHealth: { complete: false } }
const candidate = { success: true, partial: true, inventoryEvidence: { firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false }, detailHealth: { complete: true } }

test('a parser fix can retain jobs while explicitly preserving incomplete coverage', () => {
  const result = evaluateRepair({ source: 'demo', baseline, candidate, baselineJobs: [], candidateJobs: [job] })
  assert.equal(result.status, 'improved-partial')
  assert.equal(result.coverageComplete, false)
  assert.equal(result.afterJobs, 1)
})

test('empty success, unchanged defect and lost known jobs cannot pass', () => {
  assert.throws(() => evaluateRepair({ source: 'demo', baseline, candidate, candidateJobs: [] }), /empty/)
  assert.throws(() => evaluateRepair({ source: 'demo', baseline, candidate: baseline, candidateJobs: [job] }), /defect/)
  assert.throws(() => evaluateRepair({ source: 'demo', baseline, candidate, baselineJobs: [job], candidateJobs: [{ ...job, jobId: 'other', applyUrl: 'https://example.com/jobs/other' }] }), /known job/)
})

test('required fields, duplicate identities and coverage regression reject the patch', () => {
  for (const changed of [{ title: '' }, { country: 'Unknown' }, { jobDescription: '' }, { sourceDescription: '' }, { sourceDescription: null }, { sourceDescription: '<!-- hidden -->' }, { source: 'other' }, { applyUrl: 'javascript:alert(1)' }]) {
    assert.throws(() => evaluateRepair({ source: 'demo', baseline, candidate, candidateJobs: [{ ...job, ...changed }] }), /job/)
  }
  assert.throws(() => evaluateRepair({ source: 'demo', baseline, candidate, candidateJobs: [job, job] }), /duplicate/)
  assert.throws(() => evaluateRepair({ source: 'demo', baseline: { ...baseline, inventoryEvidence: { listingComplete: true } }, candidate, candidateJobs: [job] }), /coverage/)
  assert.throws(() => evaluateRepair({ source: 'demo', baseline, candidate: { ...candidate, inventoryEvidence: { listingComplete: false, lifecycleCleanupAllowed: true } }, candidateJobs: [job] }), /cleanup/)
})

test('resource and daily budget configuration stays within hard implementation ceilings', () => {
  assert.deepEqual(boundedRepairConfig({}), { maxGroups: 2, maxSourcesPerGroup: 2, maxDailyRuns: 2, cooldownHours: 72 })
  assert.throws(() => boundedRepairConfig({ maxDailyRuns: '0' }), /maxDailyRuns/)
  assert.throws(() => boundedRepairConfig({ maxGroups: '1000' }), /maxGroups/)
  assert.throws(() => boundedRepairConfig({ maxGroups: '2; touch pwned' }), /maxGroups/)
})

test('unverified inventory flags and contradictory zero inventory cannot claim a complete repair', () => {
  const incomplete = { ...candidate, partial: false, inventoryEvidence: { firstParty: true, listingComplete: true, status: 'complete-inventory', lifecycleCleanupAllowed: false } }
  assert.equal(evaluateRepair({ source: 'demo', baseline, candidate: incomplete, candidateJobs: [job] }).coverageComplete, false)
  assert.throws(() => evaluateRepair({ source: 'demo', baseline, candidate: { ...candidate, inventoryEvidence: { ...candidate.inventoryEvidence, status: 'verified-empty' } }, candidateJobs: [job] }), /contradict/)
  for (const flags of [{ skipped: true }, { upstreamOutage: true }, { processingComplete: false }, { failureKind: 'network_or_timeout' }]) {
    assert.throws(() => evaluateRepair({ source: 'demo', baseline, candidate: { ...candidate, ...flags }, candidateJobs: [job] }), /defect/)
  }
})

test('offline comparison ignores observation clocks while preserving employer fields and scope', () => {
  const first = { ...job, postedAtProvenance: 'observation', scrapedAt: '2026-12-20T10:00:00Z', postedAt: '2026-12-20T10:00:00Z' }
  const later = { ...first, scrapedAt: '2026-12-20T11:00:00Z', postedAt: '2026-12-20T11:00:00Z' }
  assert.equal(sameRepairJobs([first], [later]), true)
  assert.equal(sameRepairJobs([first], [{ ...later, location: 'Unknown' }]), false)
  assert.equal(sameRepairJobs([{ ...first, postingDate: '2026-12-18' }], [{ ...later, postingDate: '2026-12-19' }]), false)
  assert.throws(() => evaluateRepair({ source: 'demo', baseline, candidate, baselineJobs: [first], candidateJobs: [{ ...later, company: 'Another employer' }] }), /known job/)
})

test('plausible returned job fields must be supported by immutable HTTP material', () => {
  const packets = [{ request: { url: 'https://example.com/jobs' }, response: { bodyBase64: Buffer.from(JSON.stringify({ title: job.title, description: job.jobDescription, apply: job.applyUrl })).toString('base64') } }]
  assert.doesNotThrow(() => assertRecordedJobEvidence([job], packets))
  for (const changed of [{ title: 'Invented executive role' }, { applyUrl: 'https://example.com/unseen-job' }, { jobDescription: 'Invented qualifications requiring submarine navigation and underwater basketweaving expertise.' }]) {
    assert.throws(() => assertRecordedJobEvidence([{ ...job, ...changed }], packets), /unsupported/)
  }
  assert.throws(() => assertRecordedJobEvidence([job], []), /Missing/)
})
