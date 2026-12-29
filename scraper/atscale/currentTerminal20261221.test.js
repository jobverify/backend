import test from 'node:test'
import assert from 'node:assert/strict'
import { run, CAREERS_URL } from './script.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { withRetry, getRetryMetadata } from '../../scraper-support/utils/retry.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'

// Controlled negative responses only. These are not captured employer pages
// and cannot establish any vacancy, country, complete inventory or recovery.
const incompleteDocument = '<!doctype html><html><head><title>Controlled negative boundary</title></head><body>No declared recruitment board.</body></html>'
const response = (body, status = 200) => {
  const value = new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'content-length': String(Buffer.byteLength(body)) } })
  Object.defineProperty(value, 'url', { value: CAREERS_URL })
  return value
}
const failure = async operation => {
  try { await operation() } catch (error) { return error }
  assert.fail('The controlled incomplete boundary must reject')
}
const actualDefault = async (t, fetchResponse, { catalog = false, options = {} } = {}) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url: String(url), method: init.method, redirect: init.redirect, credentials: init.credentials })
    assert.equal(String(url), CAREERS_URL, 'No downstream or fallback route is authorized by these negative controls')
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    return fetchResponse(url, init)
  })
  let invoke = () => run(options)
  if (catalog) {
    const provider = getScraperCatalog().find(row => row.source === 'atscale')
    assert.ok(provider)
    assert.match(provider.modulePath.replaceAll('\\', '/'), /\/atscale\/script\.js$/)
    const scraper = createCatalogScraper(provider)
    invoke = () => scraper.run(options)
  }
  let attempts = 0
  const error = await failure(() => withRetry(() => { attempts++; return invoke() }, {
    attempts: 3, baseDelayMs: 0, label: 'atscale-current-terminal', signal: options.signal,
  }))
  return { error, attempts, calls }
}
const assertOneAttempt = ({ error, attempts, calls }) => {
  assert.equal(attempts, 1, 'The actual source terminal boundary must not reacquire the chain')
  assert.equal(calls.length, 1)
  assert.equal(error.abortRetries, true)
  assert.equal(error.lifecycleCleanupAllowed, false)
  assert.equal(error.sourceScopeComplete, false)
  assert.equal(getRetryMetadata(error).attemptsUsed, 1)
}

test('AtScale actual default retains incomplete native evidence and stops the real outer retry loop', async t => {
  const outcome = await actualDefault(t, () => response(incompleteDocument))
  assertOneAttempt(outcome)
  assert.equal(classifyScraperError(outcome.error).failureKind, 'parser_or_contract_error')
  const evidence = outcome.error.cause.nativeEvidence
  assert.ok(evidence)
  assert.equal(evidence.failures[0].stage, 'native-handoff')
  assert.match(evidence.failures[0].message, /official global board delegation changed/)
  assert.equal(evidence.retainedResponses.length, 1)
  assert.equal(Buffer.from(evidence.retainedResponses[0].rawBodyBase64, 'base64').toString(), incompleteDocument)
  assert.deepEqual(evidence.jobs, [])
  assert.equal(evidence.sourceScopeComplete, false)
  assert.equal(evidence.cleanupAllowed, false)
  assert.equal(evidence.verifiedZeroInventory, false)
  assert.equal(evidence.rawJobs, null)
})

test('AtScale actual registered default keeps the same terminal native boundary', async t => {
  const outcome = await actualDefault(t, () => response(incompleteDocument), { catalog: true })
  assertOneAttempt(outcome)
  assert.equal(classifyScraperError(outcome.error).failureKind, 'parser_or_contract_error')
  assert.equal(outcome.error.cause.nativeEvidence.verifiedZeroInventory, false)
})

for (const [status, kind] of [[429, 'blocked_or_access_denied'], [503, 'network_or_timeout']]) {
  test(`AtScale actual default preserves HTTP ${status} evidence without a parser classification or another attempt`, async t => {
    const body = `Controlled HTTP ${status} failure boundary`
    const outcome = await actualDefault(t, () => response(body, status))
    assertOneAttempt(outcome)
    assert.equal(outcome.error.status, status)
    assert.equal(outcome.error.httpStatus, status)
    assert.equal(outcome.error.requestedUrl, CAREERS_URL)
    assert.equal(outcome.error.responseUrl, CAREERS_URL)
    assert.equal(classifyScraperError(outcome.error).failureKind, kind)
    assert.notEqual(outcome.error.failureKind, 'parser_or_contract_error')
    const evidence = outcome.error.cause.nativeEvidence
    assert.equal(evidence.retainedResponses[0].status, status)
    assert.equal(Buffer.from(evidence.retainedResponses[0].rawBodyBase64, 'base64').toString(), body)
    assert.equal(evidence.verifiedZeroInventory, false)
  })
}

test('AtScale actual default preserves a transport cause and stops retrying an unavailable inventory', async t => {
  const cause = Object.freeze(Object.assign(new Error('lookup failed'), { code: 'EAI_AGAIN' }))
  const transportError = Object.freeze(new TypeError('fetch failed', { cause }))
  const before = Object.getOwnPropertyDescriptors(transportError)
  const outcome = await actualDefault(t, () => { throw transportError })
  assertOneAttempt(outcome)
  assert.equal(classifyScraperError(outcome.error).failureKind, 'network_or_timeout')
  assert.equal(outcome.error.cause.nativeEvidence.failures[0].cause.code, 'EAI_AGAIN')
  assert.deepEqual(Object.getOwnPropertyDescriptors(transportError), before)
})

test('AtScale source budget remains terminal when the default fetch ignores cancellation', async t => {
  const outcome = await actualDefault(t, () => new Promise(() => {}), { options: { sourceBudgetMs: 25 } })
  assertOneAttempt(outcome)
  assert.equal(classifyScraperError(outcome.error).failureKind, 'network_or_timeout')
})

test('AtScale preserves a caller reason and its own descriptors before dispatch', async t => {
  const controller = new AbortController(), reason = Object.freeze({ caller: 'before dispatch' })
  const before = Object.getOwnPropertyDescriptors(reason)
  controller.abort(reason)
  t.mock.method(globalThis, 'fetch', async () => { assert.fail('Pre-aborted caller must not dispatch') })
  assert.equal(await failure(() => run({ signal: controller.signal })), reason)
  assert.deepEqual(Object.getOwnPropertyDescriptors(reason), before)
})

test('AtScale preserves caller cancellation through the actual default and real retry wrapper', async t => {
  const controller = new AbortController(), reason = Object.freeze(new Error('caller stop'))
  const before = Object.getOwnPropertyDescriptors(reason)
  let started
  const ready = new Promise(resolve => { started = resolve })
  const pending = actualDefault(t, () => { started(); return new Promise(() => {}) }, { options: { signal: controller.signal } })
  await ready
  controller.abort(reason)
  const outcome = await pending
  assert.equal(outcome.error, reason)
  assert.equal(outcome.attempts, 1)
  assert.equal(outcome.calls.length, 1)
  assert.deepEqual(Object.getOwnPropertyDescriptors(reason), before)
})
