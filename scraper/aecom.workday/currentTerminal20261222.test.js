import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { run } from './script.js'
import { run as runIndia } from '../aecomindia.workday/script.js'
import { CAREERS, BOARD, CLIENTS, readBoardDeclaration, verifyClient } from './nativeDeclarations.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { withRetry, getRetryMetadata } from '../../scraper-support/utils/retry.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'

// These are synthetic boundary controls, never vacancy evidence. The first four
// alter only the active entry in retained current board bytes; genuine current
// profile acceptance is covered separately by currentProfile20261222.test.js.
const capture = 'reports/scraper-fixes-20261220-latest/aecom-current-20261222/registered-prefix-v1/20261222T003403136Z-prefix-v1-capture'
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const captured = (relative, bytes, hash) => {
  const value = fs.readFileSync(path.join(capture, relative))
  assert.equal(value.length, bytes)
  assert.equal(sha(value), hash)
  return value
}
const actualCorporate = captured('response-1/body.bin', 241037, 'f3587d44a1353876c15710d8454af60d3d7fb7e5c178a1afbb6c7587ab490fa2')
const actualBoard = captured('response-2/body.bin', 23709, 'a3ffc75098da54303d97cfc2a13ea2404e78bdc375ce641bf75e29dc66b258d3')
const unknownBoard = Buffer.from(actualBoard.toString('utf8').replace('src="/_nuxt/DAtdo6R6.js"', 'src="/_nuxt/controlled-unknown-entry.js"'))
assert.notDeepEqual(unknownBoard, actualBoard)
const syntheticCorporate = '<html><head><title>Controlled AECOM careers</title></head><body><a href="https://aecom.jobs/">Careers</a></body></html>'
const syntheticBoard = script => '<html><head><script type="module" src="' + new URL(CLIENTS[0].url).pathname
  + '"></script></head><body><script>' + script + '</script></body></html>'
const response = (url, bytes, status = 200) => Object.defineProperty(new Response(bytes, {
  status, headers: { 'content-type': 'text/html; charset=utf-8' },
}), 'url', { value: url })
const rejected = promise => promise.then(() => assert.fail('Expected source failure'), error => error)
const registered = (source, options) => {
  const matches = getScraperCatalog().filter(provider => provider.source === source)
  assert.equal(matches.length, 1)
  const provider = matches[0]
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.parser, 'runtime-verified-recruitment')
  assert.equal(provider.companyCareerPage, CAREERS)
  assert.equal(provider.modulePath, path.resolve('scraper/' + source + '.workday/script.js'))
  return createCatalogScraper(provider).run(options)
}
const assertContract = error => {
  assert.equal(error.abortRetries, true)
  assert.equal(error.failureKind, 'parser_or_contract_error')
  assert.deepEqual(classifyScraperError(error), { softFailure: false, upstreamOutage: false, failureKind: 'parser_or_contract_error' })
  assert.equal(error.sourceScopeComplete, false)
  assert.equal(error.lifecycleCleanupAllowed, false)
}
async function contractCase(t, invoke, source, pages, message) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const page = pages[calls.length % pages.length]
    calls.push(String(input))
    assert.equal(String(input), page.url)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    assert(init.signal instanceof AbortSignal)
    return response(page.url, page.bytes)
  })
  const signal = AbortSignal.timeout(10000)
  const failure = await rejected(withRetry(() => invoke({ signal }), {
    attempts: 4, baseDelayMs: 0, signal, label: source + '-controlled-contract',
  }))
  t.diagnostic(JSON.stringify({ calls: calls.length, expectedCalls: pages.length, attempts: getRetryMetadata(failure).attemptsUsed, reason: failure.cause?.message }))
  assert.equal(calls.length, pages.length, 'A deterministic contract failure must not reacquire the source')
  assert.equal(getRetryMetadata(failure).attemptsUsed, 1)
  assertContract(failure)
  assert.match(failure.cause.message, message)
  const originals = failure.cause.nativeOriginalResponses
  assert.equal(originals.length, pages.length)
  for (const [index, original] of originals.entries()) {
    const page = pages[index]
    assert.equal(original.source, source)
    assert.equal(original.requestedURL, page.url)
    assert.equal(original.finalURL, page.url)
    assert.equal(original.status, 200)
    assert.equal(original.originalBodyComplete, true)
    assert.equal(original.bodySHA256, sha(page.bytes))
    assert.equal(original.bodyBytes, Buffer.byteLength(page.bytes))
    assert.deepEqual(Buffer.from(original.bodyBase64, 'base64'), Buffer.from(page.bytes))
  }
}

for (const [source, direct] of [['aecom', run], ['aecomindia', runIndia]]) {
  for (const [label, invoke] of [['source default', direct], ['registered default', options => registered(source, options)]]) {
    test(source + ' ' + label + ' stops a controlled unknown-entry retry and retains both bodies', async t => {
      await contractCase(t, invoke, source, [{ url: CAREERS, bytes: actualCorporate }, { url: BOARD, bytes: unknownBoard }],
        /^AECOM native active reviewed entry module missing$/)
    })
  }
}

for (const [label, pages, message] of [
  ['missing active handoff', [{ url: CAREERS, bytes: '<html><body><!-- <a href="https://aecom.jobs/">Careers</a> --></body></html>' }], /corporate recruitment handoff missing/],
  ['malformed corporate HTML', [{ url: CAREERS, bytes: '<html><body><a href="https://aecom.jobs/' }], /HTML parse failed/],
  ['malformed bootstrap syntax', [{ url: CAREERS, bytes: syntheticCorporate }, { url: BOARD, bytes: syntheticBoard('window.__NUXT__.config={public:') }], /bootstrap parse failed/],
  ['dynamic bootstrap value', [{ url: CAREERS, bytes: syntheticCorporate }, { url: BOARD, bytes: syntheticBoard('window.__NUXT__.config={public:makeConfig()};') }], /dynamic bootstrap value/],
  ['invalid original UTF-8', [{ url: CAREERS, bytes: Buffer.from([0xc3, 0x28]) }], /invalid UTF-8 original body/],
  ['NUL in original body', [{ url: CAREERS, bytes: syntheticCorporate + '\u0000' }], /NUL in original response/],
]) test('AECOM owned ' + label + ' is terminal without losing original bytes', async t => {
  await contractCase(t, run, 'aecom', pages, message)
})

test('AECOM exact response identity remains a terminal contract predicate', async t => {
  let calls = 0, cancelled = 0
  t.mock.method(globalThis, 'fetch', async () => {
    calls++
    const value = response(BOARD, new ReadableStream({ cancel() { cancelled++ } }))
    return value
  })
  const failure = await rejected(withRetry(() => run(), { attempts: 4, baseDelayMs: 0 }))
  assert.equal(calls, 1)
  assert.equal(cancelled, 1)
  assertContract(failure)
  assert.equal(failure.cause.message, 'AECOM native unexpected redirect or response identity')
  assert.equal(failure.cause.nativeOriginalResponses[0].originalBodyComplete, false)
  assert.equal(failure.cause.nativeOriginalResponses[0].finalURL, BOARD)
})

test('AECOM reviewed client bytes still require the exact digest', () => {
  const bytes = Buffer.from('Controlled immutable client; never executed')
  const contract = { url: BOARD + '_nuxt/controlled.js', sha256: sha(bytes) }
  assert.doesNotThrow(() => verifyClient(bytes, contract))
  assert.throws(() => verifyClient(Buffer.concat([bytes, Buffer.from('changed')]), contract), error => {
    assertContract(error)
    assert.equal(error.message, 'AECOM native published client contract changed: /_nuxt/controlled.js')
    return true
  })
})

for (const [status, classification] of [[301, 'surface_drift_or_fail_closed'], [403, 'blocked_or_access_denied'], [503, 'network_or_timeout']]) {
  test('AECOM HTTP' + status + ' preserves its existing retry and body-cancellation semantics', async t => {
    let calls = 0, cancelled = 0, readers = 0
    t.mock.method(globalThis, 'fetch', async () => {
      calls++
      const stream = new ReadableStream({ start(controller) { controller.enqueue(Buffer.from('Controlled HTTP body')) }, cancel() { cancelled++ } })
      const value = response(CAREERS, stream, status)
      const original = value.body.getReader.bind(value.body)
      value.body.getReader = (...args) => { readers++; return original(...args) }
      return value
    })
    const failure = await rejected(withRetry(() => registered('aecom', {}), { attempts: 2, baseDelayMs: 0 }))
    assert.equal(calls, 2)
    assert.equal(cancelled, 2)
    assert.equal(readers, 0)
    assert.equal(getRetryMetadata(failure).attemptsUsed, 2)
    assert.equal(failure.abortRetries, undefined)
    assert.notEqual(failure.failureKind, 'parser_or_contract_error')
    assert.equal(classifyScraperError(failure).failureKind, classification)
    assert.equal(failure.cause.message, 'AECOM native HTTP ' + status + ' at ' + CAREERS)
    assert.equal(failure.cause.nativeOriginalResponses[0].status, status)
    assert.equal(failure.cause.nativeOriginalResponses[0].originalBodyComplete, false)
    assert.equal(failure.cause.nativeOriginalResponses[0].bodyBase64, undefined)
  })
}

test('AECOM injected original-response HTTP status remains untyped with its complete body', async () => {
  const bytes = Buffer.from('Controlled injected HTTP 503 original')
  const failure = await rejected(run({ fetchResponse: async () => ({ status: 503, finalURL: CAREERS, contentType: 'text/html', bytes }) }))
  assert.equal(failure.message, 'AECOM native HTTP 503 at ' + CAREERS)
  assert.equal(failure.abortRetries, undefined)
  assert.notEqual(failure.failureKind, 'parser_or_contract_error')
  assert.equal(failure.nativeOriginalResponses[0].originalBodyComplete, true)
  assert.equal(failure.nativeOriginalResponses[0].bodySHA256, sha(bytes))
  assert.deepEqual(Buffer.from(failure.nativeOriginalResponses[0].bodyBase64, 'base64'), bytes)
})

for (const [label, options, message] of [
  ['read deadline', { readTimeoutMs: 10, sourceTimeoutMs: 1000 }, 'AECOM native read/body deadline exceeded'],
  ['source deadline', { readTimeoutMs: 1000, sourceTimeoutMs: 10 }, 'AECOM native source deadline exceeded'],
]) test('AECOM ' + label + ' retains transport classification and retry behavior', async t => {
  let calls = 0
  t.mock.method(globalThis, 'fetch', () => { calls++; return new Promise(() => {}) })
  const failure = await rejected(withRetry(() => run(options), { attempts: 2, baseDelayMs: 0 }))
  assert.equal(calls, 2)
  assert.equal(getRetryMetadata(failure).attemptsUsed, 2)
  assert.equal(failure.abortRetries, undefined)
  assert.notEqual(failure.failureKind, 'parser_or_contract_error')
  assert.equal(classifyScraperError(failure).failureKind, 'network_or_timeout')
  assert.equal(failure.cause.message, message)
  assert.equal(failure.cause.nativeOriginalResponses.length, 1)
  assert.equal(failure.cause.nativeOriginalResponses[0].originalBodyComplete, false)
})

test('AECOM unrelated frozen transport error is returned unchanged', async t => {
  const reason = Object.freeze(Object.assign(new Error('AECOM native caller-owned transport error'), { code: 'ECONNRESET' }))
  const descriptors = Object.getOwnPropertyDescriptors(reason)
  t.mock.method(globalThis, 'fetch', async () => { throw reason })
  const failure = await rejected(run())
  assert.equal(failure, reason)
  assert.deepEqual(Object.getOwnPropertyDescriptors(reason), descriptors)
  assert.equal(failure.failureKind, undefined)
})

for (const [label, reason] of [
  ['frozen opaque object', Object.freeze({ owner: 'aecom-caller' })], ['null', null], ['primitive', 'caller-stop'],
  ['source-like caller error', new Error('AECOM native active reviewed entry module missing')],
  ['frozen caller deadline', Object.freeze(new DOMException('Caller deadline', 'TimeoutError'))],
]) test('AECOM actual registered retry boundary preserves ' + label + ' identity', async t => {
  const controller = new AbortController()
  const descriptors = reason && typeof reason === 'object' ? Object.getOwnPropertyDescriptors(reason) : null
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => {
    calls++
    controller.abort(reason)
    throw new DOMException('Controlled transport cancellation envelope', 'AbortError')
  })
  const failure = await rejected(withRetry(() => registered('aecom', { signal: controller.signal }), {
    attempts: 4, baseDelayMs: 0, signal: controller.signal,
  }))
  assert.equal(calls, 1)
  assert.equal(failure, reason)
  if (descriptors) assert.deepEqual(Object.getOwnPropertyDescriptors(reason), descriptors)
})

test('AECOM India already-aborted caller prevents the first registered request', async t => {
  const controller = new AbortController(), reason = Object.freeze({ owner: 'aecomindia-pre-abort' })
  controller.abort(reason)
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => { calls++; assert.fail('No request permitted') })
  assert.equal(await rejected(registered('aecomindia', { signal: controller.signal })), reason)
  assert.equal(calls, 0)
})

test('AECOM existing literal bootstrap predicates and public projection remain exact', () => {
  const config = { public: { source: 'solr', 'api-proxy': true, 'x-origin': 'aecom.jobs', 'job-folder': 'aecom-jobs', num_items: 10,
    'add-assets': '', buids: [55872, 38582], filters: [{ display: 'Country', key: 'country', name: 'location' }] },
  app: { baseURL: '/', buildAssetsDir: '/_nuxt/', buildId: 'controlled-build' } }
  const result = readBoardDeclaration(syntheticBoard('window.__NUXT__.config=' + JSON.stringify(config) + ';'))
  assert.equal(result.boardURL, BOARD)
  assert.deepEqual(result.buids, [55872, 38582])
  assert.deepEqual(result.clientContracts, CLIENTS)
  assert.equal(result.programsExecuted, false)
  assert.equal(result.buildID, 'controlled-build')
})
