import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { createJmBaxiHeavyScraper, isVerifiedNoJobsResponse, HOMEPAGE_URL, CAREERS_URL,
  JOB_SEARCH_URL, JOB_LIST_URL, JOB_LIST_POST_URL } from './script.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden, isCompleteScraperAttempt } from '../../scraper-support/utils/inventoryEvidence.js'
import { inventoryCleanupOptions } from '../../scraper-support/utils/scraperOutcome.js'

// Deliberately synthetic boundary inputs, not recovered current publisher pages.
// Only the external transport is replaced; the real source and cleanup decision run.
const pages = new Map([
  [HOMEPAGE_URL, '<title>Home | J M Baxi</title>Welcome to J M Baxi Group. Creating Opportunities'],
  [CAREERS_URL, '<title>Careers | J M Baxi</title>Harboring Talent, Fostering Careers. Explore, Engage, Excel. Job Search'],
  [JOB_SEARCH_URL, '<title>Job Search | J M Baxi</title>Land your dream job<form action="job-list.html" method="post"><input name="home_action" value="home_search"><select name="home_department"></select><select name="home_location_city"></select></form>'],
  [JOB_LIST_URL, '<title>Job List | J M Baxi</title>Explore your future with J M Baxi Group. Thanks for checking out our job openings. var home_department = \'engineering\'; action: \'joblist\'; https://jmbone.darwinbox.in/ms/candidate/careers/others?apply=1'],
])
const empty = { jobshtml: '<div class="no-data-found">No data found</div>', totalPages: 0, totalRecords: null }
const postBody = 'action=joblist&search_by_text=&selectedDepartmentOpt%5B%5D=Engineering&page=1'
const run = options => createJmBaxiHeavyScraper().run(options)
const injected = (extra = {}) => ({ fetchText: async url => {
  assert.ok(pages.has(url), 'Only the four configured HTML routes are admitted')
  return pages.get(url)
}, fetchJson: async (url, request) => {
  assert.equal(url, JOB_LIST_POST_URL)
  assert.equal(request.method, 'POST')
  assert.equal(request.body, postBody)
  return empty
}, ...extra })
const response = (url, body, options = {}) => {
  const value = new Response(body, { status: 200, headers: { 'content-type': 'text/html' }, ...options })
  Object.defineProperty(value, 'url', { value: url })
  return value
}
const native = (t, override = () => null) => {
  const original = globalThis.fetch, calls = []
  globalThis.fetch = async (url, request) => {
    calls.push({ url, request })
    const replacement = override(url, request, calls.length)
    if (replacement) return replacement
    if (request.method === 'POST') {
      assert.equal(url, JOB_LIST_POST_URL)
      assert.equal(request.body, postBody)
      return response(url, JSON.stringify(empty), { headers: { 'content-type': 'application/json' } })
    }
    assert.ok(pages.has(url))
    return response(url, pages.get(url))
  }
  t.after(() => { globalThis.fetch = original })
  return calls
}

test('existing injected transports keep the exact five-request chain and POST contract', async () => {
  const calls = []
  const jobs = await run(injected({ fetchText: async url => { calls.push(['GET', url]); return pages.get(url) },
    fetchJson: async (url, request) => {
      calls.push([request.method, url])
      assert.equal(request.body, postBody)
      assert.equal(request.headers.Referer, JOB_LIST_URL)
      assert.equal(request.headers['X-Requested-With'], 'XMLHttpRequest')
      return empty
    } }))
  assert.equal(jobs.length, 0)
  assert.deepEqual(calls, [['GET', HOMEPAGE_URL], ['GET', CAREERS_URL], ['GET', JOB_SEARCH_URL], ['GET', JOB_LIST_URL], ['POST', JOB_LIST_POST_URL]])
})

test('empty pages require explicit numeric or textual zero rather than coercible missing counts', () => {
  for (const totalPages of [0, '0']) assert.equal(isVerifiedNoJobsResponse({ ...empty, totalPages }), true)
  for (const totalPages of [null, false, '', ' ', [], undefined, 1, -1]) {
    assert.equal(isVerifiedNoJobsResponse({ ...empty, totalPages }), false, `totalPages=${JSON.stringify(totalPages)}`)
  }
  for (const totalRecords of [false, '', ' ', [], 1, -1]) assert.equal(isVerifiedNoJobsResponse({ ...empty, totalRecords }), false)
})

test('Engineering-only empty observation cannot become a company zero or authorize cleanup', async () => {
  const jobs = await run(injected()), evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'discovery-only')
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.deepEqual(inventoryCleanupOptions({ inventoryEvidence: evidence, detailHealth: { complete: true }, jobs: 0 }), { replaceExisting: false })
  assert.equal(isCompleteScraperAttempt({ success: true, inventoryEvidence: evidence }), false)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete, false)
  assert.deepEqual(jobs.nativeCollectionEvidence.response, empty)
})

test('all four existing page identity gates still stop before the next request', async () => {
  for (const [index, target] of [...pages.keys()].entries()) {
    let calls = 0
    await assert.rejects(run(injected({ fetchText: async url => { calls++; return url === target ? '<title>Unrelated publisher</title>' : pages.get(url) },
      fetchJson: async () => assert.fail('No POST after failed HTML authority') })), /known public surface/)
    assert.equal(calls, index + 1)
  }
})

test('published roles and positive counts cannot be converted to empty success', async () => {
  await assert.rejects(run(injected({ fetchJson: async () => ({ ...empty, jobshtml: '<div>Engineer vacancy</div>', totalPages: 1, totalRecords: 1 }) })), /public job postings/)
})

test('already-aborted caller causes no request and keeps the exact frozen reason', async () => {
  const controller = new AbortController(), reason = Object.freeze(new Error('caller stopped'))
  controller.abort(reason)
  let calls = 0
  await assert.rejects(run(injected({ signal: controller.signal, fetchText: async url => { calls++; return pages.get(url) } })), error => error === reason)
  assert.equal(calls, 0)
})

test('caller abort interrupts an uncooperative injected read and prevents continuation', async () => {
  const controller = new AbortController(), reason = new Error('caller cancelled'), before = Object.getOwnPropertyDescriptors(reason)
  let calls = 0
  const operation = run(injected({ signal: controller.signal, fetchText: async url => { calls++; await delay(60); return pages.get(url) } }))
  const timer = setTimeout(() => controller.abort(reason), 5)
  try { await assert.rejects(operation, error => error === reason) } finally { clearTimeout(timer) }
  assert.deepEqual(Object.getOwnPropertyDescriptors(reason), before)
  await delay(65)
  assert.equal(calls, 1)
})

test('actual native fetch receives caller cancellation and stops its pending body', async t => {
  const controller = new AbortController(), reason = new Error('native caller cancelled'), before = Object.getOwnPropertyDescriptors(reason)
  let cancelled = 0, nativeSignal
  const calls = native(t, (url, request, index) => {
    if (index !== 1) return null
    nativeSignal = request.signal
    return response(url, new ReadableStream({ start(stream) { stream.enqueue(Buffer.from(pages.get(url))); },
      cancel() { cancelled++; return new Promise(() => {}) } }))
  })
  const operation = run({ signal: controller.signal, requestTimeoutMs: 100 })
  const timer = setTimeout(() => controller.abort(reason), 5)
  try {
    // The timeout fallback makes the RED finite even though the old reader ignores abort.
    const result = await Promise.race([operation.then(() => null, error => error), delay(180).then(() => 'reader did not settle')])
    assert.equal(result, reason)
    assert.equal(nativeSignal.aborted, true)
    assert.deepEqual(Object.getOwnPropertyDescriptors(reason), before)
    assert.equal(cancelled, 1)
    assert.equal(calls.length, 1)
  } finally { clearTimeout(timer) }
})

test('request deadline bounds an injected read that ignores its signal', async () => {
  let calls = 0
  await assert.rejects(run(injected({ requestTimeoutMs: 10, fetchText: async url => { calls++; await delay(50); return pages.get(url) } })), error => error.code === 'JM_BAXI_REQUEST_TIMEOUT' && error.abortRetries === true)
  await delay(55)
  assert.equal(calls, 1)
})

test('stalled native body terminates with its retained prefix and does not await disposal', async t => {
  let cancelled = 0
  const calls = native(t, (url, request, index) => index === 1 ? response(url, new ReadableStream({
    start(stream) { stream.enqueue(Buffer.from('partial native body')); },
    cancel() { cancelled++; return new Promise(() => {}) },
  })) : null)
  const result = await Promise.race([run({ requestTimeoutMs: 10 }).then(() => null, error => error), delay(180).then(() => 'reader did not settle')])
  assert.equal(result.code, 'JM_BAXI_REQUEST_TIMEOUT')
  assert.equal(result.nativeResponse.bodyComplete, false)
  assert.equal(result.nativeResponse.rawText, 'partial native body')
  assert.equal(cancelled, 1)
  assert.equal(calls.length, 1)
})

test('late fetch response is disposed after request deadline without starting another request', async t => {
  let cancelled = 0
  const calls = native(t, async (url, request, index) => {
    if (index !== 1) return response(url, pages.get(url))
    await delay(45)
    return response(url, new ReadableStream({ pull(stream) { stream.enqueue(Buffer.from(pages.get(url))); stream.close() },
      cancel() { cancelled++; return new Promise(() => {}) } }, { highWaterMark: 0 }))
  })
  await assert.rejects(run({ requestTimeoutMs: 10 }), error => error.code === 'JM_BAXI_REQUEST_TIMEOUT')
  await delay(55)
  assert.equal(cancelled, 1)
  assert.equal(calls.length, 1)
})

test('native body cap retains only the bounded prefix and stops the chain', async t => {
  const calls = native(t, (url, request, index) => index === 1 ? response(url, pages.get(url) + ' '.repeat(1024)) : null)
  await assert.rejects(run({ maxBodyBytes: 256 }), error => {
    assert.equal(error.code, 'JM_BAXI_BODY_LIMIT')
    assert.equal(error.nativeResponse.bodyBytes, 256)
    assert.equal(Buffer.from(error.nativeResponse.bodyBase64, 'base64').length, 256)
    assert.equal(error.nativeResponse.bodyComplete, false)
    return true
  })
  assert.equal(calls.length, 1)
})

test('aggregate native byte cap stops across otherwise small complete pages', async t => {
  const calls = native(t)
  await assert.rejects(run({ maxTotalBytes: 200 }), error => error.code === 'JM_BAXI_BODY_LIMIT')
  assert.ok(calls.length < 5)
})

test('empty and truncated native JSON retain exact bounded bytes and response context', async t => {
  let suppliedBody = ''
  const calls = native(t, (url, request) => request.method === 'POST' ? response(url, suppliedBody, { headers: { 'content-type': 'application/json' } }) : null)
  for (const body of ['', '{"jobshtml":']) {
    suppliedBody = body
    const before = calls.length
    await assert.rejects(run(), error => {
      assert.equal(error.code, 'JM_BAXI_INVALID_JSON')
      assert.equal(error.abortRetries, true)
      assert.equal(error.cause.name, 'SyntaxError')
      assert.equal(error.nativeResponse.requestedUrl, JOB_LIST_POST_URL)
      assert.equal(error.nativeResponse.responseUrl, JOB_LIST_POST_URL)
      assert.equal(error.nativeResponse.status, 200)
      assert.equal(error.nativeResponse.headers['content-type'], 'application/json')
      assert.equal(error.nativeResponse.bodyComplete, true)
      assert.equal(error.nativeResponse.rawText, body)
      assert.equal(Buffer.from(error.nativeResponse.bodyBase64, 'base64').toString(), body)
      return true
    })
    assert.equal(calls.length - before, 5)
  }
})

test('native JSON HTTP denial stops without consuming its body or retrying', async t => {
  let pulled = 0, cancelled = 0
  const calls = native(t, (url, request) => request.method === 'POST' ? response(url, new ReadableStream({
    pull(stream) { pulled++; stream.enqueue(Buffer.from('denied')); stream.close() }, cancel() { cancelled++ },
  }, { highWaterMark: 0 }), { status: 403, headers: { 'content-type': 'application/json' } }) : null)
  await assert.rejects(run(), error => error.httpStatus === 403 && error.abortRetries === true)
  assert.equal(pulled, 0)
  assert.equal(cancelled, 1)
  assert.equal(calls.length, 5)
})
