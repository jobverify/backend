import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { createKodNestScraper, createLegacyKodNestScraper, run } from './script.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-employer-route-20261129.json.gz', import.meta.url))))
const HOME = 'https://www.kodnest.com/', FINAL = 'https://kodnest.com/', CAREER = 'https://kodnest.com/career'
const MAIN = 'https://kodnest.com/assets/index-D3jg0jiE.js'
const packet = url => fixture.packets.find(item => item.url === url)
const body = url => Buffer.from(packet(url).bodyBase64, 'base64').toString('utf8')
const sha = value => createHash('sha256').update(value).digest('hex')
const failure = async pending => { try { await pending } catch (error) { return error } assert.fail('Expected the employer surface to remain unavailable') }
const unavailable = error => {
  assert.equal(error.code, 'KODNEST_EMPLOYER_CAREERS_UNAVAILABLE')
  assert.equal(error.failureKind, 'inventory_unavailable')
  assert.equal(error.sourceScopeComplete, false)
  assert.equal(error.lifecycleCleanupAllowed, false)
  return error.nativeCollectionEvidence
}
const readers = (changes = {}) => {
  const calls = []
  return {
    calls,
    fetchPage: async (url, options) => {
      calls.push(url)
      options?.signal?.throwIfAborted()
      assert.ok(url === HOME || url === CAREER, 'No alternate employer or student route')
      const value = { status: 200, url: url === HOME ? FINAL : CAREER, html: body(url === HOME ? FINAL : CAREER) }
      return changes.page ? changes.page(value, url) : value
    },
    fetchText: async (url, options) => {
      calls.push(url)
      options?.signal?.throwIfAborted()
      assert.equal(url, MAIN, 'The module comes from the effective homepage origin')
      return changes.text ? changes.text(body(MAIN), url) : body(MAIN)
    },
    fetchJson: async () => assert.fail('A retired employer route never authorizes a listing API'),
  }
}
const withFetch = async (fetchImpl, action) => {
  const previous = globalThis.fetch
  globalThis.fetch = fetchImpl
  try { return await action() } finally { globalThis.fetch = previous }
}
const response = (url, html, overrides = {}) => ({
  status: 200, ok: true, url, headers: new Headers({ 'content-type': url === MAIN ? 'application/javascript' : 'text/html' }),
  text: async () => html, body: { cancel: async () => {} }, ...overrides,
})

test('complete genuine originals bind the reviewed bootstrap and whole retired-route programme', () => {
  assert.equal(fixture.synthetic, false)
  assert.equal(fixture.publisherJavaScriptExecuted, false)
  assert.equal(fixture.packets.length, 4)
  assert.deepEqual(fixture.packets.map(item => item.status), [200, 301, 200, 200])
  assert.equal(fixture.packets.reduce((sum, item) => sum + item.bodyBytes, 0), 818400)
  for (const item of fixture.packets) {
    const original = Buffer.from(item.bodyBase64, 'base64')
    assert.equal(sha(original), item.bodySHA256)
    assert.equal(original.length, item.bodyBytes)
    assert.equal(item.bodyOriginalRetained, true)
    if (!item.headerOriginalRetained) assert.ok(item.headerRetentionLimitation && item.originalHeaderSHA256 && item.storedHeaderSHA256)
  }
  assert.equal(sha(body(MAIN)), '701457ec642ca1083266dad075e8d75daba9033599c846544b9bfa55e8e73ba9')
  const model = fixture.completeReviewedRetiredRouteModel
  assert.equal(model.retiredEmployerRoot, '/career')
  assert.equal(model.retiredEmployerDetailPrefix, '/career/')
  assert.equal(model.studentJobsSubstitutionAllowed, false)
  assert.ok(model.selected.find(item => item.label === 'dj').source.includes('Legacy page archived'))
  assert.ok(model.selected.some(item => item.source.includes('replace:!0') && item.source.includes('pj(')))
})

test('the current exact client yields a complete unqualified retirement audit and no jobs request', async () => {
  const control = readers()
  const audit = unavailable(await failure(run(control)))
  assert.deepEqual(control.calls, [HOME, MAIN, CAREER])
  assert.equal(audit.source, 'kodnest')
  assert.equal(audit.employerCareersRoute, CAREER)
  assert.equal(audit.employerCareersRouteRetired, true)
  assert.equal(audit.companyGlobalTotal, null)
  assert.equal(audit.companyIndiaTotal, null)
  assert.equal(audit.observedVacancyCount, null)
  assert.equal(audit.companyScopeComplete, false)
  assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.equal(audit.verifiedEmpty, false)
  assert.equal(audit.studentJobBoardSubstituted, false)
  assert.equal(audit.publisherJavaScriptExecuted, false)
  assert.equal(audit.nativeEntryModels.homepage.originalHTML, body(FINAL))
  assert.equal(audit.nativeEntryModels.careers.originalHTML, body(CAREER))
  assert.equal(audit.nativeProgramme.originalSource, body(MAIN))
  assert.equal(audit.nativeEntryModels.homepage.model.tag, 'root')
  assert.equal(audit.nativeEntryModels.careers.model.tag, 'root')
  assert.equal(audit.retainedResponses.find(item => item.url === MAIN).status, null)
  assert.deepEqual(audit.reviewedRouteModel.completeSourceOwners.map(item => [item.start, item.end, sha(item.source)]),
    fixture.completeReviewedRetiredRouteModel.selected.map(item => [item.start, item.end, sha(item.source)]))
})

test('the explicit legacy factory retains known status and effective URLs for the historical native graph', async () => {
  const calls = []
  const error = await withFetch(async (url, options) => {
    calls.push(url)
    assert.equal(options.method, 'GET')
    assert.ok(options.signal)
    return response(url === HOME ? FINAL : url, body(url === HOME ? FINAL : url))
  }, () => failure(createLegacyKodNestScraper().run()))
  const audit = unavailable(error)
  assert.deepEqual(calls, [HOME, MAIN, CAREER])
  assert.equal(audit.metadataFreeControl, false)
  assert.ok(audit.retainedResponses.every(item => item.status === 200))
})

test('a changed whole programme is held before the career route or any API', async () => {
  const control = readers({ text: value => value + '\n/* changed */' })
  const error = await failure(run(control))
  assert.equal(error.code, 'KODNEST_CURRENT_EMPLOYER_CONTRACT')
  assert.match(error.message, /whole programme/)
  assert.deepEqual(control.calls, [HOME, MAIN])
})

test('an injected native asset status remains terminal before final URL or programme validation', async () => {
  const control = readers({ text: () => ({ status: 403, url: 'https://foreign.example/denied', text: 'denied' }) })
  const error = await failure(run(control))
  assert.equal(error.status, 403)
  assert.equal(error.failureKind, 'public_access_denied')
  assert.equal(error.abortRetries, true)
  assert.deepEqual(control.calls, [HOME, MAIN])
})

test('a foreign effective homepage URL cannot authorize the reviewed module', async () => {
  const control = readers({ page: (value, url) => url === HOME ? { ...value, url: 'https://foreign.example/' } : value })
  const error = await failure(run(control))
  assert.match(error.message, /final URL/)
  assert.deepEqual(control.calls, [HOME])
})

test('current publisher identity is active and exact', async () => {
  const control = readers({ page: value => ({ ...value, html: value.html.replace('"EducationalOrganization"', '"Corporation"') }) })
  const error = await failure(run(control))
  assert.match(error.message, /organization identity/)
  assert.deepEqual(control.calls, [HOME])
})

test('two active reviewed bootstraps cannot establish a unique current binding', async () => {
  const original = body(FINAL)
  const script = [...original.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].find(item => sha(item[1]) === '9b8e62edc42c5b628b7cd37f913b335ee574dbd7ff15d4f0a0828dc3d7cdc0af')[0]
  const control = readers({ page: value => ({ ...value, html: value.html.replace('</body>', script + '</body>') }) })
  const error = await failure(run(control))
  assert.match(error.message, /one active reviewed bootstrap/)
  assert.deepEqual(control.calls, [HOME])
})

test('an inert bootstrap cannot authorize any native asset read', async () => {
  const control = readers({ page: value => ({ ...value, html: '<template>' + value.html + '</template>' }) })
  const error = await failure(run(control))
  assert.notEqual(error.code, 'KODNEST_EMPLOYER_CAREERS_UNAVAILABLE')
  assert.deepEqual(control.calls, [HOME])
})

test('a different current career final URL does not become a retired employer contract', async () => {
  const control = readers({ page: (value, url) => url === CAREER ? { ...value, url: FINAL } : value })
  const error = await failure(run(control))
  assert.match(error.message, /final URL/)
  assert.deepEqual(control.calls, [HOME, MAIN, CAREER])
})

test('a changed inline binding never follows a guessed module or the student jobs route', async () => {
  const control = readers({ page: value => ({ ...value, html: value.html.replace('/assets/index-D3jg0jiE.js', 'https://foreign.example/client.js') }) })
  const error = await failure(run(control))
  assert.notEqual(error.code, 'KODNEST_EMPLOYER_CAREERS_UNAVAILABLE')
  assert.deepEqual(control.calls, [HOME])
})

test('an already aborted caller performs no reads', async () => {
  const control = readers(), controller = new AbortController(), reason = Error('already canceled')
  controller.abort(reason)
  assert.equal(await failure(run({ ...control, signal: controller.signal })), reason)
  assert.deepEqual(control.calls, [])
})

test('caller cancellation takes priority over a rejecting page reader', async () => {
  const controller = new AbortController(), reason = Error('caller canceled')
  const error = await failure(run({ signal: controller.signal, fetchPage: async () => { controller.abort(reason); throw Error('reader failed') } }))
  assert.equal(error, reason)
})

test('an aborting observation clock cannot call an audit observer', async () => {
  const controller = new AbortController(), reason = Error('clock canceled'), control = readers()
  let observations = 0
  const error = await failure(createKodNestScraper({ now: () => { controller.abort(reason); return '2026-11-29T00:00:00.000Z' } }).run({ ...control, signal: controller.signal, onNativeAudit: () => { observations++ } }))
  assert.equal(error, reason)
  assert.equal(observations, 0)
})

test('the optional observer receives a full isolated audit before the unavailable result', async () => {
  const control = readers()
  let observations = 0
  const error = await failure(run({ ...control, onNativeAudit: audit => { observations++; assert.equal(audit.nativeProgramme.originalSource, body(MAIN)); audit.companyGlobalTotal = 0; audit.nativeEntryModels.homepage.model.tag = 'changed' } }))
  const audit = unavailable(error)
  assert.equal(observations, 1)
  assert.equal(audit.companyGlobalTotal, null)
  assert.equal(audit.nativeEntryModels.homepage.model.tag, 'root')
})

test('caller cancellation takes priority over an audit callback rejection', async () => {
  const controller = new AbortController(), reason = Error('observer canceled'), control = readers()
  const error = await failure(run({ ...control, signal: controller.signal, onNativeAudit: async () => { controller.abort(reason); throw Error('observer failed') } }))
  assert.equal(error, reason)
})

test('a noncanceling observer failure retains its identity', async () => {
  const reason = Error('observer failure'), control = readers()
  assert.equal(await failure(run({ ...control, onNativeAudit: () => { throw reason } })), reason)
})

for (const mode of ['resolve', 'reject', 'hang']) test('default terminal HTTP status owns unread body cleanup: ' + mode, async () => {
  let reads = 0, canceled = 0, fetched = 0
  const started = performance.now()
  const error = await withFetch(async () => {
    fetched++
    return response('https://foreign.example/denied', '', {
      status: 403, ok: false, text: async () => { reads++; throw Error('body must stay unread') },
      body: { cancel: () => { canceled++; if (mode === 'reject') return Promise.reject(Error('cancel failed')); if (mode === 'hang') return new Promise(() => {}); return Promise.resolve() } },
    })
  }, () => failure(run()))
  assert.equal(error.status, 403)
  assert.equal(error.failureKind, 'public_access_denied')
  assert.equal(error.abortRetries, true)
  assert.equal(canceled, 1)
  assert.equal(reads, 0)
  assert.equal(fetched, 1)
  assert.ok(performance.now() - started < 2500)
})

test('a response arriving after cancellation is disposed once without advancing the graph', { timeout: 1500 }, async () => {
  const controller = new AbortController(), reason = Error('waiting canceled')
  let canceled = 0, fetched = 0, release
  const pending = withFetch(() => { fetched++; return new Promise(resolve => { release = resolve }) }, () => failure(run({ signal: controller.signal })))
  while (!release) await new Promise(resolve => setImmediate(resolve))
  controller.abort(reason)
  assert.equal(await pending, reason)
  release(response(FINAL, body(FINAL), { body: { cancel: async () => { canceled++ } } }))
  await new Promise(resolve => setTimeout(resolve, 30))
  assert.equal(canceled, 1)
  assert.equal(fetched, 1)
})
