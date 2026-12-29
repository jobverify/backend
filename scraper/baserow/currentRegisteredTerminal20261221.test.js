import assert from 'node:assert/strict'
import test from 'node:test'
import { run } from './script.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { withRetry, getRetryMetadata } from '../../scraper-support/utils/retry.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'

const ENTRY = 'https://baserow.io/jobs'

async function terminalCase(t, invoke, status) {
  const body = `Controlled Baserow HTTP ${status} body; no vacancy evidence`
  const calls = []
  let cancelled = 0, readers = 0, attempts = 0, failure
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    calls.push({ url: String(input), method: init.method, redirect: init.redirect, credentials: init.credentials })
    if (calls.length > 1) throw Object.assign(new Error('Controlled generic recovery acquisition was reached'), {
      code: 'SCRAPER_RUNTIME_ASSET_INVALID', failureKind: 'configuration_error', abortRetries: true,
    })
    assert.equal(String(input), ENTRY)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'error')
    assert.equal(init.credentials, 'omit')
    const stream = new ReadableStream({
      start(controller) { controller.enqueue(Buffer.from(body)) },
      cancel() { cancelled++ },
    })
    const response = new Response(stream, { status, headers: {
      'content-type': 'text/html; charset=utf-8', 'content-length': String(Buffer.byteLength(body)), location: '/jobs/',
    } })
    Object.defineProperty(response, 'url', { value: ENTRY })
    const getReader = response.body.getReader.bind(response.body)
    response.body.getReader = (...args) => { readers++; return getReader(...args) }
    return response
  })
  const signal = AbortSignal.timeout(10000)
  try {
    await withRetry(() => { attempts++; return invoke({ signal }) }, {
      attempts: 3, baseDelayMs: 0, signal, label: 'baserow-controlled-native-' + status,
    })
  } catch (error) { failure = error }
  t.diagnostic(JSON.stringify({ calls, cancelled, readers, attempts }))
  return { calls, cancelled, readers, attempts, failure }
}

function assertNativeTerminal(result, status) {
  const { failure } = result
  assert.ok(failure, 'A terminal HTTP response must remain a failure')
  assert.deepEqual(result.calls, [{ url: ENTRY, method: 'GET', redirect: 'error', credentials: 'omit' }],
    'No generic acquisition or redirect follow is allowed after the native terminal response')
  assert.equal(result.attempts, 1)
  assert.equal(getRetryMetadata(failure).attemptsUsed, 1)
  assert.equal(failure.abortRetries, true)
  assert.equal(failure.status, status)
  assert.equal(failure.httpStatus, status)
  assert.equal(failure.requestedUrl, ENTRY)
  assert.equal(failure.responseUrl, ENTRY)
  assert.equal(classifyScraperError(failure).failureKind, 'surface_drift_or_fail_closed')
  // The production reader cancels a non-200 body without parsing it. This
  // registration correction must preserve that behavior and the HTTP status.
  assert.equal(result.cancelled, 1)
  assert.equal(result.readers, 0)
  assert.equal(Object.hasOwn(failure.cause, 'softFailureRecruitmentRecovery'), false)
}

// HTTP404 is directly observable through production redirect:error. HTTP301
// additionally covers the diagnostic's explicit manual-redirect instrumentation;
// normal fetch with redirect:error would reject before exposing that response.
for (const status of [301, 404]) {
  test(`Baserow production default retains controlled HTTP${status} and cancels the body`, async t => {
    assertNativeTerminal(await terminalCase(t, run, status), status)
  })

  test(`Baserow actual registered default stops at native HTTP${status}`, async t => {
    const providers = getScraperCatalog().filter(row => row.source === 'baserow')
    assert.equal(providers.length, 1)
    const provider = providers[0]
    assert.equal(provider.adapter, 'script')
    assert.equal(provider.companyCareerPage, ENTRY)
    assert.match(provider.modulePath.replaceAll('\\', '/'), /\/baserow\/script\.js$/)
    const scraper = createCatalogScraper(provider)
    assertNativeTerminal(await terminalCase(t, options => scraper.run(options), status), status)
    assert.equal(provider.authoritativeCurrentPublication, true)
  })
}
