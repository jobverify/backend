import assert from 'node:assert/strict'
import test from 'node:test'
import { buildRepairQueue, classifyRepairResult } from '../scripts/lib/scraperRepairQueue.js'

const complete = (extra = {}) => ({
  success: true,
  completedAt: '2026-12-20T10:00:00.000Z',
  inventoryEvidence: {
    status: 'complete-inventory', firstParty: true, listingComplete: true,
    surface: 'https://jobs.example.test/careers', pagesFetched: 1,
    reportedTotal: 1, verifiedAt: '2026-12-20T10:00:00.000Z',
  },
  detailHealth: { complete: true },
  ...extra,
})

const inputFor = (results) => {
  const taskOutcomes = { succeeded: 0, skipped: 0, softFailed: 0, hardFailed: 0 }
  let partialSuccessfulTasks = 0
  for (const result of Object.values(results)) {
    if (result.skipped === true) taskOutcomes.skipped++
    else if (['coverage-gap', 'blocked-zero', 'unverified-zero'].includes(result.zeroJobEvidence)) taskOutcomes.softFailed++
    else if (result.success === true) {
      taskOutcomes.succeeded++
      if (result.partial === true || result.inventoryEvidence?.listingComplete !== true
        || result.detailHealth?.complete !== true || result.softFailure === true || result.failureKind) partialSuccessfulTasks++
    } else if (result.softFailure === true) taskOutcomes.softFailed++
    else taskOutcomes.hardFailed++
  }
  return {
    checkpoint: { completed: Object.fromEntries(Object.entries(results).map(([source, result]) => [source, { result }])) },
    summary: { taskOutcomes, partialSuccessfulTasks },
  }
}

test('transient source access and upstream failures are retried without repair groups', () => {
  const kinds = ['blocked_or_access_denied', 'network_or_timeout', 'upstream_unavailable', 'upstream_response_pending', 'public_access_denied']
  for (const failureKind of kinds) assert.equal(classifyRepairResult({ success: false, softFailure: true, failureKind }), 'retry', failureKind)
  const queue = buildRepairQueue(inputFor({ access: { success: false, softFailure: true, failureKind: 'public_access_denied' } }))
  assert.equal(queue.counts.retry, 1)
  assert.deepEqual(queue.groups, [])
  assert.equal(queue.retry[0].source, 'access')
})

test('parser failures and fail-closed surface drift are repairable even on partial successes', () => {
  for (const failureKind of ['parser_or_contract_error', 'surface_drift_or_fail_closed']) {
    assert.equal(classifyRepairResult(complete({ partial: true, failureKind })), 'repair')
  }
  const queue = buildRepairQueue(inputFor({ parser: complete({ partial: true, failureKind: 'parser_or_contract_error', error: 'Missing job cards' }) }))
  assert.equal(queue.counts.repair, 1)
  assert.equal(queue.counts.partial, 1)
  assert.deepEqual(queue.groups[0].sources, ['parser'])
})

test('unverified inventory, location and employer failures stay investigations', () => {
  for (const failureKind of ['coverage_gap', 'incomplete_location_scope', 'upstream_inventory_changed', 'employer_mismatch', 'unknown_failure']) {
    assert.equal(classifyRepairResult({ success: false, failureKind, error: 'Contract could not be verified' }), 'investigate', failureKind)
  }
  assert.equal(classifyRepairResult({ success: false, error: 'Upstream returned an unexpected document' }), 'investigate')
})

test('an actual JavaScript exception can make an otherwise unknown failure repairable', () => {
  for (const error of ['ReferenceError: rows is not defined', 'SyntaxError: Unexpected token }', 'TypeError: Cannot read properties of undefined (reading map)']) {
    assert.equal(classifyRepairResult({ success: false, error }), 'repair', error)
  }
  assert.equal(classifyRepairResult({ success: false, error: 'The page mentions TypeError documentation' }), 'investigate')
  assert.equal(classifyRepairResult({ success: false, error: new ReferenceError('rows is not defined') }), 'repair')
})

test('successful counters and partial:false do not prove complete extraction', () => {
  assert.equal(classifyRepairResult({ success: true, partial: false }), 'investigate')
  assert.equal(classifyRepairResult(complete({ inventoryEvidence: { status: 'discovery-only', listingComplete: false } })), 'investigate')
  assert.equal(classifyRepairResult(complete({ detailHealth: { complete: false, incompleteJobs: 1 } })), 'investigate')
  assert.equal(classifyRepairResult(complete({ partial: true })), 'investigate')
  assert.equal(classifyRepairResult(complete()), 'healthy')
  const queue = buildRepairQueue(inputFor({ unknown: { success: true, partial: false }, measured: complete() }))
  assert.deepEqual(queue.counts, { repair: 0, retry: 0, investigate: 1, healthy: 1, partial: 1 })
})

test('explicit extraction holds override complete-looking inventory and detail evidence', () => {
  for (const flags of [{ staleCheckSkipped: true }, { skipped: true }, { upstreamOutage: true }, { filteredEmptyDescription: 1 }, { zeroJobEvidence: 'unverified-zero' }]) {
    assert.equal(classifyRepairResult(complete(flags)), 'investigate', JSON.stringify(flags))
  }
  assert.equal(classifyRepairResult(complete({ staleCheckSkipped: true, staleCheckReasonCode: 'no-eligible-jobs', eligibleJobs: 0 })), 'healthy')
  const held = complete()
  held.inventoryEvidence.lifecycleCleanupAllowed = false
  assert.equal(classifyRepairResult(held), 'investigate')
})

test('verified empty inventory needs source evidence rather than a zero counter', () => {
  const empty = complete({ jobs: 0, zeroJobEvidence: 'verified-empty' })
  empty.inventoryEvidence = { ...empty.inventoryEvidence, status: 'verified-empty', reportedTotal: 0, indiaFacetCount: 0 }
  assert.equal(classifyRepairResult(empty), 'healthy')
  for (const change of [{ firstParty: false }, { pagesFetched: 0 }, { reportedTotal: 4 }, { surface: 'javascript:alert(1)' }, { verifiedAt: 'bad' }]) {
    assert.equal(classifyRepairResult({ ...empty, inventoryEvidence: { ...empty.inventoryEvidence, ...change } }), 'investigate', JSON.stringify(change))
  }
})

test('aggregate partial successes cannot silently disappear behind healthy source flags', () => {
  const input = inputFor({ alpha: complete(), beta: complete() })
  input.summary.partialSuccessfulTasks = 1
  const queue = buildRepairQueue(input)
  assert.equal(queue.counts.healthy, 0)
  assert.equal(queue.counts.investigate, 2)
  assert.equal(queue.counts.partial, 2)
})

test('family grouping ignores URLs, source IDs, counters and control characters', () => {
  const queue = buildRepairQueue({
    ...inputFor({
      alpha: { success: false, failureKind: 'parser_or_contract_error', error: 'alpha\u0000 missing field 123 at https://one.test/jobs/12' },
      beta: { success: false, failureKind: 'parser_or_contract_error', error: 'beta missing field 999 at https://two.test/jobs/94' },
      gamma: { success: false, failureKind: 'parser_or_contract_error', error: 'gamma missing field 777 at https://three.test/jobs/45' },
    }),
    sourceCatalog: { alpha: { family: 'workday' }, beta: { family: 'workday' }, gamma: { family: 'other' } },
  })
  assert.equal(queue.groups.length, 2)
  const shared = queue.groups.find(group => group.family === 'workday')
  assert.deepEqual(shared.sources, ['alpha', 'beta'])
  assert.match(shared.id, /^[a-f0-9]{16}$/)
  assert.equal(shared.fingerprint.includes('https:'), false)
  assert.equal(/alpha|beta|\d/.test(shared.fingerprint), false)
  assert.equal(shared.failures[0].error.includes('\u0000'), false)
})

test('different repair symptoms in one family remain separate work groups', () => {
  const queue = buildRepairQueue({
    ...inputFor({ alpha: { success: false, failureKind: 'parser_or_contract_error', error: 'Missing cards' }, beta: { success: false, failureKind: 'parser_or_contract_error', error: 'Invalid JSON response' } }),
    sourceCatalog: { alpha: { family: 'same' }, beta: { family: 'same' } },
  })
  assert.equal(queue.groups.length, 2)
  assert.notEqual(queue.groups[0].id, queue.groups[1].id)
})

test('source module names normalize without rewriting replacement markers', () => {
  const queue = buildRepairQueue({
    ...inputFor({
      alpha: { success: false, failureKind: 'parser_or_contract_error', error: 'TypeError: alpha.js:123 missing cards' },
      beta: { success: false, failureKind: 'parser_or_contract_error', error: 'TypeError: beta.js:456 missing cards' },
      source: { success: false, failureKind: 'parser_or_contract_error', error: 'TypeError: source.js:789 missing cards' },
    }),
    sourceCatalog: { alpha: { family: 'same' }, beta: { family: 'same' }, source: { family: 'same' } },
  })
  assert.equal(queue.groups.length, 1)
  assert.deepEqual(queue.groups[0].sources, ['alpha', 'beta', 'source'])
})

test('bounded batches defer every excess source without duplicating group IDs', () => {
  const results = Object.fromEntries(['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta'].map(source => [source, {
    success: false, failureKind: 'parser_or_contract_error', error: 'Missing cards',
  }]))
  const sourceCatalog = Object.fromEntries(Object.keys(results).map(source => [source, { family: 'same' }]))
  const input = { ...inputFor(results), sourceCatalog, maxGroups: 2, maxSourcesPerGroup: 2 }
  const queue = buildRepairQueue(input)
  assert.equal(queue.counts.repair, 7)
  assert.equal(queue.groups.length, 2)
  assert.equal(queue.deferredGroups, 2)
  assert.equal(queue.deferred.length, 2)
  assert.equal(new Set(queue.groups.map(group => group.id)).size, 2)
  assert.deepEqual(queue.groups.flatMap(group => group.sources), ['alpha', 'beta', 'delta', 'epsilon'])
  assert.deepEqual(queue.deferred.flatMap(group => group.sources), ['eta', 'gamma', 'zeta'])
  assert.equal(new Set([...queue.groups, ...queue.deferred].flatMap(group => group.sources)).size, 7)
  assert.equal(new Set([...queue.groups, ...queue.deferred].map(group => group.id)).size, 4)
  const expanded = buildRepairQueue({ ...input, maxGroups: 999, maxSourcesPerGroup: 999 })
  assert.deepEqual(expanded.groups.map(group => group.sources.length), [5, 2])
  assert.equal(buildRepairQueue({ ...input, maxGroups: -5 }).groups.length, 0)
  assert.equal(buildRepairQueue({ ...input, maxGroups: 0 }).deferredGroups, 4)
  assert.equal(buildRepairQueue({ ...input, maxGroups: 999, maxSourcesPerGroup: -10 }).groups.length, 5)
})

test('source enumeration order does not change queue content or mutate inputs', () => {
  const results = { beta: { success: false, softFailure: true, failureKind: 'network_or_timeout' }, alpha: { success: false, error: 'SyntaxError: Unexpected token' }, gamma: complete() }
  const input = { ...inputFor(results), now: '2026-12-21T01:00:00Z' }
  const snapshot = structuredClone(input)
  const reversed = { ...input, checkpoint: { completed: Object.fromEntries(Object.entries(input.checkpoint.completed).reverse()) } }
  assert.deepEqual(buildRepairQueue(input), buildRepairQueue(reversed))
  assert.deepEqual(input, snapshot)
  assert.equal(buildRepairQueue(input).generatedAt, '2026-12-21T01:00:00.000Z')
  assert.equal(buildRepairQueue(inputFor({})).generatedAt, null)
})

test('untrusted diagnostic strings and catalog family are bounded', () => {
  const queue = buildRepairQueue({ ...inputFor({ alpha: { success: false, failureKind: 'parser_or_contract_error', error: 'x'.repeat(100_000) } }), sourceCatalog: { alpha: { family: 'f'.repeat(10_000) } } })
  const group = queue.groups[0]
  assert.ok(group.family.length <= 2000)
  assert.ok(group.fingerprint.length <= 2000)
  assert.ok(group.failures[0].error.length <= 2000)
})

test('unsafe source IDs fail closed before they can become command or file arguments', () => {
  for (const source of ['../outside', 'a..b', '-flag', 'UpperCase', 'source;echo', 'a/b', 'a\\b', 'a b', 'a'.repeat(129)]) {
    const input = inputFor({ [source]: { success: false, error: 'SyntaxError: invalid' } })
    assert.throws(() => buildRepairQueue(input), /source/i, source)
  }
  assert.equal(buildRepairQueue(inputFor({ 'safe.source_1-2': { success: false, error: 'SyntaxError: invalid' } })).counts.repair, 1)
})

test('invalid or contradictory checkpoint and summary data cannot produce a healthy queue', () => {
  for (const input of [
    undefined,
    { checkpoint: null, summary: {} },
    { checkpoint: { completed: [] }, summary: {} },
    { checkpoint: { completed: {} }, summary: {} },
    { ...inputFor({ alpha: complete() }), summary: { taskOutcomes: { succeeded: 1, skipped: 0, softFailed: 0, hardFailed: 0 }, partialSuccessfulTasks: -1 } },
    { ...inputFor({ alpha: complete() }), summary: { taskOutcomes: { succeeded: 0, skipped: 0, softFailed: 0, hardFailed: 0 }, partialSuccessfulTasks: 0 } },
    { ...inputFor({ alpha: complete() }), checkpoint: { completed: { alpha: {} } } },
    { ...inputFor({ alpha: complete() }), checkpoint: { completed: { alpha: { result: [] } } } },
    { ...inputFor({ alpha: complete() }), summary: { taskOutcomes: { succeeded: 0, skipped: 0, softFailed: 1, hardFailed: 0 }, partialSuccessfulTasks: 0 } },
    { ...inputFor({ alpha: complete() }), now: 'not-a-clock' },
  ]) assert.throws(() => buildRepairQueue(input), TypeError)
  assert.equal(classifyRepairResult(null), 'investigate')
  assert.equal(classifyRepairResult({}), 'investigate')
  assert.equal(buildRepairQueue(inputFor({})).counts.healthy, 0)
})

test('unfinished run scope cannot make a complete-looking subset eligible for repair automation', () => {
  const base = inputFor({ alpha: complete() })
  for (const flags of [
    { status: 'running' }, { status: 'interrupted' }, { remainingCount: 1 },
    { inProgress: { beta: { startedAt: '2026-12-20T10:00:00Z' } } },
    { catalogSources: ['alpha', 'beta'] }, { catalogSources: ['beta'] },
    { catalogSources: ['alpha', 'alpha'] }, { totalSources: 2 }, { completedCount: 0 },
  ]) assert.throws(() => buildRepairQueue({ ...base, checkpoint: { ...base.checkpoint, ...flags } }), TypeError, JSON.stringify(flags))
  for (const flags of [{ interrupted: true }, { pendingEstimate: 1 }, { persistencePending: 1 }, { persistencePending: true }]) {
    assert.throws(() => buildRepairQueue({ ...base, summary: { ...base.summary, ...flags } }), TypeError, JSON.stringify(flags))
  }
  const completed = buildRepairQueue({ ...base, checkpoint: { ...base.checkpoint, status: 'complete', remainingCount: 0, totalSources: 1, completedCount: 1, catalogSources: ['alpha'], inProgress: {} },
    summary: { ...base.summary, interrupted: false, pendingEstimate: 0, persistencePending: false } })
  assert.equal(completed.counts.healthy, 1)
})
