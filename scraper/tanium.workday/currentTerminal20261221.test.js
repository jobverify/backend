import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { run, CAREERS_URL } from './script.js'
import { discoverTaniumFeeds } from './currentNative20261118.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { withRetry, getRetryMetadata } from '../../scraper-support/utils/retry.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'

// All HTML/Flight records here are synthetic boundary controls. They are not
// captured vacancies and do not replace either missing historical fixture.
const sha = value => createHash('sha256').update(value).digest('hex')
const page = script => '<html><head><title>Tanium careers</title></head><body>' + script + '</body></html>'
const row = (overrides = {}) => ({ id: 123, title: 'Controlled engineer', location: 'Controlled location',
  absoluteUrl: 'https://job-boards.greenhouse.io/tanium/jobs/123', ...overrides })
const flight = rows => `self.__next_f.push([1,${JSON.stringify('a:' + JSON.stringify(['CareersJobBoardView', { jobs: rows }]) + '\n')}]);`
const payload = rows => page('<script>' + flight(rows) + '</script>')
const rejected = promise => promise.then(() => assert.fail('Expected rejection'), error => error)
const response = (body, status = 200) => Object.defineProperty(new Response(body, {
  status, headers: { 'content-type': 'text/html; charset=utf-8' },
}), 'url', { value: CAREERS_URL })
const catalogRun = options => {
  const providers = getScraperCatalog().filter(provider => provider.source === 'tanium')
  assert.equal(providers.length, 1)
  assert.equal(providers[0].companyCareerPage, CAREERS_URL)
  assert.match(providers[0].modulePath.replaceAll('\\', '/'), /\/tanium\.workday\/script\.js$/)
  return createCatalogScraper(providers[0]).run(options)
}

for (const [label, invoke] of [['source default', run], ['registered default', catalogRun]]) {
  for (const [name, body, reason] of [
    ['missing active declaration', page('<p>No native records</p>'), 'Tanium active Flight job records unavailable'],
    ['wrong native account', payload([row({ absoluteUrl: 'https://job-boards.greenhouse.io/other/jobs/123' })]),
      'Tanium current Flight job account or identity changed'],
    ['conflicting duplicate identity', payload([row(), row({ title: 'Conflicting role' })]),
      'Tanium current Flight role identity conflict'],
  ]) test(`Tanium ${label} stops repeated acquisition for ${name}`, async t => {
    const calls = []
    t.mock.method(globalThis, 'fetch', async (url, init) => {
      calls.push(String(url))
      assert.equal(String(url), CAREERS_URL)
      assert.equal(init.method, 'GET')
      assert.equal(init.credentials, 'omit')
      assert(init.signal instanceof AbortSignal)
      return response(body)
    })
    const failure = await rejected(withRetry(() => invoke({ sourceTimeoutMs: 1000 }), {
      attempts: 4, baseDelayMs: 0, label: 'tanium-controlled-contract',
    }))
    t.diagnostic(JSON.stringify({ calls, attemptsUsed: getRetryMetadata(failure).attemptsUsed, message: failure.message }))
    assert.equal(calls.length, 1, 'A deterministic declaration failure must not reacquire the publisher')
    assert.equal(getRetryMetadata(failure).attemptsUsed, 1)
    assert.equal(failure.abortRetries, true)
    assert.equal(classifyScraperError(failure).failureKind, 'parser_or_contract_error')
    assert.equal(failure.sourceScopeComplete, false)
    assert.equal(failure.lifecycleCleanupAllowed, false)
    assert.equal(failure.cause.message, reason)
    const evidence = failure.cause.nativeCollectionEvidence
    assert.equal(evidence.source, 'tanium')
    assert.equal(evidence.sourceScopeComplete, false)
    assert.equal(evidence.lifecycleCleanupAllowed, false)
    assert.deepEqual(evidence.nativeBoards, [])
    assert.equal(evidence.receipts.length, 1)
    assert.equal(evidence.receipts[0].requestedURL, CAREERS_URL)
    assert.equal(evidence.receipts[0].status, 200)
    assert.equal(evidence.receipts[0].bodySHA256, sha(body))
  })
}

for (const [label, script] of [
  ['data script', '<script type="application/json">' + flight([row()]) + '</script>'],
  ['HTML comment', '<!-- <script>' + flight([row()]) + '</script> -->'],
  ['template', '<template><script>' + flight([row()]) + '</script></template>'],
  ['unreachable statement', '<script>if (false) {' + flight([row()]) + '}</script>'],
]) test(`Tanium ${label} still cannot declare feed authority`, () => {
  assert.throws(() => discoverTaniumFeeds({ html: page(script) }), /Tanium active Flight job records unavailable/)
})

test('Tanium unchanged active Flight record binding remains exact', () => {
  const rows = [row(), row({ id: 124, absoluteUrl: 'https://job-boards.greenhouse.io/tanium/jobs/124' })]
  const [feed] = discoverTaniumFeeds({ html: payload(rows) })
  assert.equal(feed.token, 'tanium')
  assert.equal(feed.inventoryURL, 'https://boards-api.greenhouse.io/v1/boards/tanium/jobs?content=true')
  assert.deepEqual(feed.binding.currentPublisherRecords, rows)
  assert.deepEqual(feed.binding.matchedLinks, rows.map(value => value.absoluteUrl))
})

for (const [label, reason] of [['opaque frozen reason', Object.freeze({ owner: 'tanium' })], ['null reason', null]]) {
  test('Tanium preserves caller cancellation with ' + label, async t => {
    const controller = new AbortController()
    let calls = 0
    t.mock.method(globalThis, 'fetch', async () => {
      calls++
      controller.abort(reason)
      throw new DOMException('Controlled transport envelope', 'AbortError')
    })
    const failure = await rejected(withRetry(() => run({ signal: controller.signal }), {
      signal: controller.signal, attempts: 4, baseDelayMs: 0, label: 'tanium-controlled-caller',
    }))
    assert.equal(failure, reason)
    assert.equal(calls, 1)
    if (reason) assert.deepEqual(Reflect.ownKeys(reason), ['owner'])
  })
}

for (const [status, expectedCalls] of [[403, 1], [503, 2]]) test(`Tanium HTTP${status} keeps its existing transport classification`, async t => {
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => { calls++; return response('Controlled HTTP body', status) })
  const failure = await rejected(withRetry(() => run({ sourceTimeoutMs: 1000 }), {
    attempts: 2, baseDelayMs: 0, label: 'tanium-controlled-http-' + status,
  }))
  assert.equal(calls, expectedCalls)
  assert.equal(getRetryMetadata(failure).attemptsUsed, expectedCalls)
  assert.notEqual(failure.failureKind, 'parser_or_contract_error')
  assert.equal(failure.cause.nativeCollectionEvidence.receipts[0].status, status)
})
