import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { withRetry, getRetryMetadata } from '../../scraper-support/utils/retry.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'

const ENTRY = 'https://baserow.io/jobs'
const RENDERER = 'https://baserow.io/_nuxt/BcAoa5gf.js'
const DETAIL = 'https://baserow.io/jobs/product-specialist-baserow'
const fixture = JSON.parse(gunzipSync(await readFile(new URL('./fixtures/current-renderer-prefix-20261221.json.gz', import.meta.url))))
const expectedPackets = [
  [ENTRY, 78435, 'ec851b5135a3d9b59b485def47ad54e3f15fccc8e8282df19ac0a884ccc478b5'],
  [RENDERER, 2694, '11669c1ea726c087a4391e7a343f9006a13aed0ea8f6cb396019f634a941c04c'],
]
assert.equal(fixture.packets.length, 2)
for (const [index, [url, bytes, sha256]] of expectedPackets.entries()) {
  const packet = fixture.packets[index]
  assert.equal(packet.url, url)
  assert.equal(packet.status, 200)
  assert.equal(packet.bodyComplete, true)
  assert.equal(Buffer.byteLength(packet.body), bytes)
  assert.equal(createHash('sha256').update(packet.body).digest('hex'), sha256)
}

function registeredDefault() {
  const providers = getScraperCatalog().filter(row => row.source === 'baserow')
  assert.equal(providers.length, 1)
  const provider = providers[0]
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyCareerPage, ENTRY)
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.match(provider.modulePath.replaceAll('\\', '/'), /\/baserow\/script\.js$/)
  return options => createCatalogScraper(provider).run(options)
}

async function prefixCase(t, invoke, alteredRenderer = false) {
  const calls = []
  let attempts = 0, detailCancelled = 0, detailReaders = 0, failure
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = String(input)
    calls.push({ url, method: init.method, redirect: init.redirect, credentials: init.credentials })
    const expected = [ENTRY, RENDERER, DETAIL][calls.length - 1]
    if (url !== expected || (alteredRenderer && calls.length > 2)) {
      throw Object.assign(new Error('Controlled undeclared acquisition was reached'), {
        code: 'SCRAPER_RUNTIME_ASSET_INVALID', failureKind: 'configuration_error', abortRetries: true,
      })
    }
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'error')
    assert.equal(init.credentials, 'omit')
    assert.ok(init.signal instanceof AbortSignal)
    if (calls.length <= 2) {
      const packet = fixture.packets[calls.length - 1]
      const body = packet.body + (alteredRenderer && url === RENDERER ? '\n' : '')
      const response = new Response(body, { status: 200, headers: { 'content-type': packet.contentType } })
      Object.defineProperty(response, 'url', { value: url })
      return response
    }
    // This terminal detail is a controlled response, not captured vacancy data.
    const stream = new ReadableStream({
      start(controller) { controller.enqueue(Buffer.from('Controlled terminal HTTP 403; no detail evidence')) },
      cancel() { detailCancelled++ },
    })
    const response = new Response(stream, { status: 403, headers: { 'content-type': 'text/html; charset=utf-8' } })
    Object.defineProperty(response, 'url', { value: DETAIL })
    const getReader = response.body.getReader.bind(response.body)
    response.body.getReader = (...args) => { detailReaders++; return getReader(...args) }
    return response
  })
  const signal = AbortSignal.timeout(10000)
  try {
    await withRetry(() => { attempts++; return invoke({ signal }) }, {
      attempts: 3, baseDelayMs: 0, signal, label: 'baserow-current-renderer-prefix',
    })
  } catch (error) { failure = error }
  t.diagnostic(JSON.stringify({ calls, attempts, detailCancelled, detailReaders, failure: failure?.message }))
  assert.ok(failure, 'A terminal detail or changed renderer must not return an inventory')
  assert.equal(attempts, 1)
  assert.equal(getRetryMetadata(failure).attemptsUsed, 1)
  assert.equal(failure.abortRetries, true)
  assert.equal(Object.hasOwn(failure.cause, 'softFailureRecruitmentRecovery'), false)
  return { calls, failure, detailCancelled, detailReaders }
}

const expectedRequest = url => ({ url, method: 'GET', redirect: 'error', credentials: 'omit' })
for (const [label, getInvoke] of [['production default', () => run], ['actual registered default', registeredDefault]]) {
  test(`Baserow ${label} accepts the current publisher and reviewed renderer before terminal detail`, async t => {
    const result = await prefixCase(t, getInvoke())
    assert.deepEqual(result.calls, [ENTRY, RENDERER, DETAIL].map(expectedRequest))
    assert.equal(result.failure.status, 403)
    assert.equal(result.failure.httpStatus, 403)
    assert.equal(result.failure.requestedUrl, DETAIL)
    assert.equal(result.failure.responseUrl, DETAIL)
    assert.equal(classifyScraperError(result.failure).failureKind, 'blocked_or_access_denied')
    assert.equal(result.detailCancelled, 1)
    assert.equal(result.detailReaders, 0)
  })

  test(`Baserow ${label} rejects altered current renderer bytes before any detail`, async t => {
    const result = await prefixCase(t, getInvoke(), true)
    assert.deepEqual(result.calls, [ENTRY, RENDERER].map(expectedRequest))
    assert.equal(classifyScraperError(result.failure).failureKind, 'parser_or_contract_error')
    assert.match(result.failure.message, /unreviewed complete-inventory renderer client/)
    assert.equal(result.failure.sourceScopeComplete, false)
    assert.equal(result.failure.lifecycleCleanupAllowed, false)
    assert.equal(result.detailCancelled, 0)
    assert.equal(result.detailReaders, 0)
  })
}
