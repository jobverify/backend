import assert from 'node:assert/strict'
import test from 'node:test'
import { run } from './script.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { withRetry, getRetryMetadata } from '../../scraper-support/utils/retry.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'

const urls = [
  'https://www.jmbaxi.com/',
  'https://www.jmbaxi.com/career/',
  'https://www.jmbaxi.com/career/job-search.html',
  'https://www.jmbaxi.com/career/job-list.html?home_action=home_search&home_department=Engineering',
  'https://www.jmbaxi.com/career/job-list.html?home_action=home_search&home_department=Engineering',
]
// Synthetic source-boundary representations; these are not current pages.
const html = [
  '<title>Home | J M Baxi</title>Welcome to J M Baxi Group. Creating Opportunities',
  '<title>Careers | J M Baxi</title>Harboring Talent, Fostering Careers. Explore, Engage, Excel. Job Search',
  '<title>Job Search | J M Baxi</title>Land your dream job<form action="job-list.html" method="post"><input name="home_action" value="home_search"><select name="home_department"></select><select name="home_location_city"></select></form>',
  '<title>Job List | J M Baxi</title>Explore your future with J M Baxi Group. Thanks for checking out our job openings. var home_department = \'engineering\'; action: \'joblist\'; https://jmbone.darwinbox.in/ms/candidate/careers/others?apply=1',
]

async function terminalCase(t, invoke) {
  const calls = [], body = 'Controlled native endpoint HTTP404; no vacancy evidence'
  let readers = 0, cancelled = 0, attempts = 0, failure
  t.mock.method(globalThis, 'fetch', async (input, init = {}) => {
    calls.push({ url: String(input), method: init.method || 'GET', redirect: init.redirect, credentials: init.credentials })
    if (calls.length > 5) throw Object.assign(Error('Controlled generic recovery acquisition was reached'), {
      code: 'SCRAPER_RUNTIME_ASSET_INVALID', failureKind: 'configuration_error', abortRetries: true,
    })
    const index = calls.length - 1
    assert.equal(String(input), urls[index])
    assert.equal(init.method, index === 4 ? 'POST' : undefined)
    assert.equal(init.redirect, undefined)
    assert.equal(init.credentials, undefined)
    assert(init.signal instanceof AbortSignal)
    if (index < 4) return Object.defineProperty(new Response(html[index], { status: 200 }), 'url', { value: urls[index] })
    assert.equal(init.body, 'action=joblist&search_by_text=&selectedDepartmentOpt%5B%5D=Engineering&page=1')
    const stream = new ReadableStream({
      start(controller) { controller.enqueue(Buffer.from(body)) },
      cancel() { cancelled++ },
    })
    const response = Object.defineProperty(new Response(stream, { status: 404, headers: {
      'content-type': 'application/json', 'content-length': String(Buffer.byteLength(body)),
    } }), 'url', { value: urls[4] })
    const getReader = response.body.getReader.bind(response.body)
    response.body.getReader = (...args) => { readers++; return getReader(...args) }
    return response
  })
  const signal = AbortSignal.timeout(10000)
  try {
    await withRetry(() => { attempts++; return invoke({ signal }) }, {
      attempts: 3, baseDelayMs: 0, signal, label: 'jm-baxi-controlled-native-post-404',
    })
  } catch (error) { failure = error }
  t.diagnostic(JSON.stringify({ calls, readers, cancelled, attempts,
    classification: failure ? classifyScraperError(failure) : null,
    code: failure?.code, httpStatus: failure?.httpStatus,
    nativeResponse: failure?.cause?.nativeResponse ?? null }))
  return { calls, readers, cancelled, attempts, failure }
}

function assertNativeTerminal(result) {
  assert.ok(result.failure, 'A native HTTP404 must remain a failure')
  assert.deepEqual(result.calls, urls.map((url, index) => ({ url, method: index === 4 ? 'POST' : 'GET',
    redirect: undefined, credentials: undefined })), 'No generic request may follow the terminal native POST')
  assert.equal(result.attempts, 1)
  assert.equal(getRetryMetadata(result.failure).attemptsUsed, 1)
  assert.equal(result.failure.code, 'JM_BAXI_HTTP_ERROR')
  assert.equal(result.failure.abortRetries, true)
  assert.equal(result.failure.httpStatus, 404)
  assert.equal(result.failure.requestedUrl, urls[4])
  assert.equal(result.failure.responseUrl, urls[4])
  assert.equal(classifyScraperError(result.failure).failureKind, 'surface_drift_or_fail_closed')
  assert.equal(result.readers, 0)
  assert.equal(result.cancelled, 1)
  const native = result.failure.cause
  assert.equal(native.nativeResponse.status, 404)
  assert.equal(native.nativeResponse.headers['content-type'], 'application/json')
  assert.equal(native.nativeResponse.bodyBytes, 0)
  assert.equal(native.nativeResponse.rawText, '')
  assert.equal(native.nativeResponse.bodyBase64, '')
  assert.equal(native.nativeResponse.bodyComplete, false)
  assert.equal(native.nativeCollectionEvidence.receipts.length, 5)
  assert.equal(native.nativeCollectionEvidence.sourceScopeComplete, false)
  assert.equal(native.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
  assert.equal(Object.hasOwn(native, 'softFailureRecruitmentRecovery'), false)
}

test('JM Baxi production default retains native POST404 and cancels its unread body', async t => {
  assertNativeTerminal(await terminalCase(t, run))
})

test('JM Baxi actual registered default stops at native POST404 through the outer retry wrapper', async t => {
  const providers = getScraperCatalog().filter(provider => provider.source === 'jmbaxiheavy')
  assert.equal(providers.length, 1)
  const provider = providers[0]
  assert.equal(provider.adapter, 'script')
  assert.match(provider.modulePath.replaceAll('\\', '/'), /\/jmbaxiheavy\/script\.js$/)
  const scraper = createCatalogScraper(provider)
  assertNativeTerminal(await terminalCase(t, options => scraper.run(options)))
})
