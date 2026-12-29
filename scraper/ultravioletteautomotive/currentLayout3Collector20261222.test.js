import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { parse } from 'acorn'
import { nativeDocument } from './native.js'
import { readLiteralModel } from '../../scraper-support/native-sources/literalModel.js'
import { createUltravioletteAutomotiveScraper } from './script.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { assessSoftFailureAcquisition } from '../../scripts/softFailureAssessment20261113.mjs'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const root = new URL('./fixtures/current-layout3-20261222/', import.meta.url)
const manifestBytes = fs.readFileSync(new URL('manifest.json', root))
assert.equal(hash(manifestBytes), '168992ced2541a98bf57f785037de9a7045c27db5c727cace0050e36d10e4161')
const manifest = JSON.parse(manifestBytes.toString('utf8').replace(/^\uFEFF/, ''))
const packets = new Map(manifest.fixtures.map(pin => {
  const compressed = fs.readFileSync(new URL(pin.file, root)), bytes = gunzipSync(compressed)
  assert.equal(hash(compressed), pin.gzipSHA256); assert.equal(hash(bytes), pin.sha256); assert.equal(bytes.length, pin.bytes)
  return [pin.name, { url: pin.url, bytes, mime: pin.name.endsWith('.js') ? 'application/javascript' : 'text/html' }]
}))
const [publisher, chunk, board, common, detail] = ['publisher.html', 'careers-chunk.js', 'board.html', 'common.js', 'first-detail.html'].map(name => packets.get(name))
const ID = '89246000010545109', UNPUBLISHED = '89246000009717285', KARNATA = '89246000009100210'
const AT = '2026-12-22T01:31:00.000Z'
const HEADERS = { Accept: 'text/html,application/json', 'User-Agent': 'Jobverify/1.0' }
const order = [publisher, chunk, board, common, detail, detail, common, board, chunk, publisher]
const contextOnly = [publisher, chunk, board, common, common, board, chunk, publisher]
const exact = (items, name) => { assert.equal(items.length, 1, name); return items[0] }
const changed = (packet, text) => ({ ...packet, bytes: Buffer.from(text) })
const copy = value => JSON.parse(JSON.stringify(value))
const attribute = value => JSON.stringify(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
const mutateBoardInput = (id, mutate) => {
  const html = board.bytes.toString('utf8'), doc = nativeDocument(html)
  const node = exact(doc.nodes(value => value.tag === 'input' && value.attrs.id === id), 'original input carrier')
  const rows = copy(readLiteralModel(node.attrs.value).value)
  mutate(rows)
  return changed(board, html.slice(0, node.start) + '<input type="hidden" id="' + id + '" value="' + attribute(rows) + '">' + html.slice(node.end))
}
const mutateBoard = mutate => mutateBoardInput('jobs', mutate)
const mutateDetail = (name, mutate) => {
  const html = detail.bytes.toString('utf8'), doc = nativeDocument(html)
  const script = exact(doc.nodes(node => node.tag === 'script' && !node.attrs.src && /\bvar\s+jobs\s*=/.test(node.raw || '')), 'detail model')
  const program = parse(script.raw, { ecmaVersion: 'latest' })
  const declaration = exact(program.body.filter(node => node.type === 'VariableDeclaration').flatMap(node => node.declarations).filter(node => node.id.name === name), 'literal slot')
  const literal = node => node.type === 'Literal' ? node.value : node.type === 'ArrayExpression' ? node.elements.map(literal)
    : node.type === 'ObjectExpression' ? Object.fromEntries(node.properties.map(item => [item.key.value ?? item.key.name, literal(item.value)]))
      : readLiteralModel(node.arguments[0].value).value
  const value = copy(literal(declaration.init)); mutate(value)
  const encoded = (name === 'jobs' ? 'JSON.parse(' + JSON.stringify(JSON.stringify(value)) + ')' : JSON.stringify(value)).replaceAll('<', '\\u003c')
  const offset = html.indexOf('>', script.start) + 1
  return changed(detail, html.slice(0, offset + declaration.init.start) + encoded + html.slice(offset + declaration.init.end))
}
const replace = (packet, before, after) => {
  const text = packet.bytes.toString('utf8'); assert.equal(text.split(before).length, 2, 'unique mutation target')
  return changed(packet, text.replace(before, after))
}

// Only the absent exact new module invokes the existing legacy collector for RED.
// An existing-file syntax/import error, including missing transitive imports, fails.
const moduleURL = new URL('./currentLayout3Collector20261222.js', import.meta.url)
let absent = false
try { fs.statSync(moduleURL) } catch (error) {
  if (error.code !== 'ENOENT' || path.resolve(error.path ?? '') !== fileURLToPath(moduleURL)) throw error
  absent = true
}
const run = absent ? options => createUltravioletteAutomotiveScraper().run(options)
  : (await import(moduleURL.href)).runCurrentLayout3

const response = (packet, overrides = {}) => {
  const value = new Response(overrides.body ?? packet.bytes, { status: overrides.status ?? 200,
    headers: { 'content-type': overrides.mime ?? packet.mime, ...overrides.headers } })
  Object.defineProperties(value, { url: { value: overrides.url ?? packet.url }, redirected: { value: overrides.redirected ?? false } })
  return value
}
function replay(sequence = order, intercept) {
  const calls = []
  return { calls, options: { requestIntervalMs: 0, now: () => AT, fetchImpl: async (url, init) => {
    const index = calls.length
    calls.push({ url, init })
    const packet = sequence[index]
    assert(packet, 'No read outside the finite test schedule')
    assert.equal(url, packet.url, 'Exact declared request order')
    return intercept ? intercept(packet, index, init) : response(packet)
  } } }
}
const rejection = async pending => { try { await pending } catch (error) { return error }; assert.fail('Expected rejection') }
const auditOf = jobs => Object.getOwnPropertyDescriptor(jobs, 'nativeCollectionEvidence')?.value
function incomplete(jobs) {
  const audit = auditOf(jobs), evidence = readInventoryEvidence(jobs)
  assert(audit && typeof audit === 'object' && !Array.isArray(audit))
  for (const value of [audit, ...jobs]) {
    assert.equal(value.sourceListingComplete, false); assert.equal(value.sourceScopeComplete, false)
    assert.equal(value.lifecycleCleanupAllowed, false); assert.equal(value.companyGlobalTotal, null); assert.equal(value.companyIndiaTotal, null)
    assert.equal(value.storeRuntimeQualified, false); assert.equal(value.browserRenderingQualified, false)
  }
  assert.equal(evidence.status, 'coverage-gap'); assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.reportedTotal, null); assert.equal(evidence.indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  return audit
}
function requestShapes(calls) {
  for (const { init } of calls) {
    assert.deepEqual(Object.keys(init).sort(), ['credentials', 'headers', 'method', 'redirect', 'signal'])
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
    assert.deepEqual(init.headers, HEADERS); assert(init.signal instanceof AbortSignal)
  }
}
function ownGraph(value, seen = new Map()) {
  if (value === null || typeof value !== 'object') return value
  if (seen.has(value)) return { reference: seen.get(value) }
  const id = seen.size; seen.set(value, id)
  return { id, array: Array.isArray(value), fields: Reflect.ownKeys(value).map(key => {
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    assert(Object.hasOwn(descriptor, 'value'), 'No getters in result evidence')
    return { key: typeof key === 'symbol' ? 'symbol:' + Symbol.keyFor(key) : key,
      enumerable: descriptor.enumerable, value: ownGraph(descriptor.value, seen) }
  }) }
}

test('five genuine responses stop at the missing closing detail instead of reporting recovery', async () => {
  const stop = Object.assign(Error('Withheld closing response: no sixth genuine fixture'), { code: 'TEST_WITHHELD_CLOSING' })
  const io = replay(order, (packet, index) => { if (index === 5) throw stop; return response(packet) })
  const error = await rejection(run(io.options))
  assert.equal(error, stop)
  assert.deepEqual(io.calls.map(row => row.url), order.slice(0, 6).map(row => row.url))
  assert.equal(error.nativeEvidence.responses.filter(row => row.bodyComplete).length, 5)
  assert.equal(error.nativeEvidence.closingContextQualified, false)
  assert.equal(error.nativeEvidence.lifecycleCleanupAllowed, false)
  assert(error.nativeEvidence.heldRecords.find(row => row.nativeRoleId === ID).reasons.includes('unread-closing-native-detail'))
})

test('synthetic paired schedule of genuine bytes returns one individual role with all collection holds', async t => {
  const io = replay(), jobs = await run(io.options), audit = incomplete(jobs)
  t.diagnostic('Closing schedule is synthetic duplication of genuine bytes, not independently captured closing evidence')
  assert.equal(jobs.length, 1); assert.equal(jobs[0].jobId, ID)
  assert.equal(jobs[0].sourceUrl, detail.url); assert.equal(jobs[0].applyUrl, detail.url)
  assert.equal(jobs[0].country, 'India'); assert.equal(jobs[0].state, 'Karnataka')
  assert.equal(jobs[0].postingDate, null); assert.equal(jobs[0].experienceRequired, null)
  assert.equal(jobs[0].nativeDateOpenedIsPublicationDate, false); assert.equal(jobs[0].applicationVisited, false)
  assert.equal(jobs[0].sourceDetailComplete, true); assert(jobs[0].sourceDescription.length > 4000)
  assert.equal(audit.rawObservedRecordCount, 112); assert.equal(audit.selectedRoleIds.length, 1)
  assert.equal(audit.closingContextQualified, true); assert.equal(audit.responses.length, 10)
  assert.equal(audit.retainedBodyBytes, 12980232)
  assert.equal(audit.heldRecords.length, 111)
  assert(audit.heldRecords.find(row => row.nativeRoleId === UNPUBLISHED).reasons.includes('native-unpublished'))
  assert(audit.heldRecords.find(row => row.nativeRoleId === KARNATA).reasons.includes('unreviewed-native-state'))
  assert(audit.heldRecords.some(row => row.reasons.includes('unread-native-detail-under-default-budget')))
  requestShapes(io.calls)
  const assessed = assessSoftFailureAcquisition({ source: 'ultravioletteautomotive', zeroResultPolicy: 'evidence-required' }, jobs)
  assert.equal(assessed.rawJobs, 1); assert.equal(assessed.indiaJobs, 1)
  assert.equal(assessed.eligibleJobs, 0); assert.equal(assessed.filterCounts.excludedTitle, 1)
  assert.equal(jobs[0].title, 'Engineering Manager - VCU and Cluster')
  assert.equal(assessed.runnerOutcome.partial, true)
  assert.deepEqual(assessed.cleanupOptions, { replaceExisting: false })
  const again = replay(), replayed = await run(again.options)
  assert.deepEqual(ownGraph(replayed), ownGraph(jobs), 'All own result/evidence fields replay with the recorded synthetic source clock')
})

for (const [name, index, mutate, expectedReads] of [
  ['publisher base override', 0, packet => replace(packet, '</head>', '<base href="https://example.invalid/"></head>'), 1],
  ['inactive publisher chunk', 0, packet => replace(packet, 'src="' + new URL(chunk.url).pathname + '"', 'hidden src="' + new URL(chunk.url).pathname + '"'), 1],
  ['changed complete publisher program', 1, packet => replace(packet, 'k=()=>{let[e,t]=', 'k=()=>{throw new Error("synthetic");let[e,t]='), 2],
  ['unsupported layout before common program', 2, () => mutateBoardInput('pageJson', page => { page.detail.section.data[0].layout = 2 }), 3],
  ['hidden common declaration', 2, packet => replace(packet, 'src="' + common.url + '"', 'hidden src="' + common.url + '"'), 3],
  ['changed board bootstrap', 2, packet => replace(packet, 'initializeJobList();', 'initializeJobList("synthetic");'), 3],
  ['changed complete common program', 3, packet => changed(packet, packet.bytes.toString('utf8') + '\n/* synthetic drift */'), 4],
]) test(name + ' stops before an unqualified subsequent URL', async () => {
  const sequence = [...order]; sequence[index] = mutate(sequence[index])
  const io = replay(sequence), error = await rejection(run(io.options))
  assert.equal(io.calls.length, expectedReads)
  assert.equal(error.failureKind, 'parser_or_contract_error')
  assert.equal(error.nativeEvidence.responses.length, expectedReads)
})

for (const [name, mutate] of [
  ['complete closing row changed', rows => { rows[1].Industry += ' synthetic' }],
  ['closing row order changed', rows => { [rows[0], rows[1]] = [rows[1], rows[0]] }],
  ['closing row removed', rows => { rows.pop() }],
]) test(name + ' prevents a reconciled result', async () => {
  const sequence = [...order]; sequence[7] = mutateBoard(mutate)
  const io = replay(sequence), error = await rejection(run(io.options))
  assert.equal(error.failureKind, 'parser_or_contract_error')
  assert.equal(error.nativeEvidence.lifecycleCleanupAllowed, false)
  assert.equal(error.nativeEvidence.closingContextQualified, false)
})

test('closing native detail changes preserve a hold and never try a second candidate', async () => {
  const sequence = [...order]; sequence[5] = mutateDetail('jobs', rows => { rows[0].Zip_Code = '560072' })
  const io = replay(sequence), jobs = await run(io.options), audit = incomplete(jobs)
  assert.equal(jobs.length, 0); assert.deepEqual(audit.selectedRoleIds, [ID])
  assert(audit.heldRecords.find(row => row.nativeRoleId === ID).reasons.includes('opening-closing-native-detail-mismatch'))
  assert.equal(io.calls.length, 10)
})

for (const [name, mutate, reason] of [
  ['unknown detail field', rows => { rows[0].UnreviewedConstraint = 'synthetic' }, 'unreviewed-native-detail-field'],
  ['changed native criteria', rows => { rows[0].Job_Description += '<div>Synthetic changed criteria.</div>' }, 'native-full-criteria-mismatch'],
]) test(name + ' remains held through collection', async () => {
  const altered = mutateDetail('jobs', mutate), sequence = [...order]; sequence[4] = altered; sequence[5] = altered
  const io = replay(sequence), jobs = await run(io.options), audit = incomplete(jobs)
  assert.equal(jobs.length, 0); assert(audit.heldRecords.find(row => row.nativeRoleId === ID).reasons.includes(reason))
  const assessed = assessSoftFailureAcquisition({ source: 'ultravioletteautomotive', zeroResultPolicy: 'evidence-required' }, jobs)
  assert.equal(assessed.runnerOutcome.softFailure, true); assert.equal(assessed.runnerOutcome.failureKind, 'coverage_gap')
})

for (const [name, mutate, count] of [
  ['all native rows unpublished', rows => rows.forEach(row => { row.Publish = false }), 112],
  ['empty observed array', rows => { rows.length = 0 }, 0],
]) test(name + ' skips details and cannot certify company zero', async () => {
  const altered = mutateBoard(mutate), sequence = contextOnly.map(packet => packet === board ? altered : packet)
  const io = replay(sequence), jobs = await run(io.options), audit = incomplete(jobs)
  assert.equal(jobs.length, 0); assert.equal(io.calls.length, 8); assert.equal(audit.rawObservedRecordCount, count)
  assert.deepEqual(audit.selectedRoleIds, [])
})

test('zero detail-pair budget returns context observations with every role held', async () => {
  const io = replay(contextOnly), jobs = await run({ ...io.options, maxDetailPairs: 0 }), audit = incomplete(jobs)
  assert.equal(jobs.length, 0); assert.equal(audit.heldRecords.length, 112); assert.equal(io.calls.length, 8)
})

for (const limit of [4, 5, 6, 9]) test('request cap ' + limit + ' retains incomplete observations without exceeding dispatch budget', async () => {
  const io = replay(), jobs = await run({ ...io.options, maxRequests: limit }), audit = incomplete(jobs)
  assert.equal(io.calls.length, limit); assert.equal(jobs.length, 0)
  assert.equal(audit.closingContextQualified, false); assert.equal(audit.incompleteCollectionFailure.code, 'UV_CURRENT_REQUEST_LIMIT')
})

for (const [name, options, calls, bytes] of [
  ['per-response limit', { maxResponseBytes: 1024 }, 1, 1024],
  ['aggregate limit', { maxTotalBytes: publisher.bytes.length + 100 }, 2, publisher.bytes.length + 100],
]) test(name + ' retains the exact partial byte prefix and terminates', async () => {
  const io = replay(), jobs = await run({ ...io.options, ...options }), audit = incomplete(jobs)
  assert.equal(io.calls.length, calls); assert.equal(audit.retainedBodyBytes, bytes)
  assert.equal(audit.responses.at(-1).bodyComplete, false)
  assert.equal(audit.incompleteCollectionFailure.code, 'UV_CURRENT_BODY_LIMIT')
  const last = audit.responses.at(-1), expected = order[calls - 1].bytes.subarray(0, last.bodyBytes)
  assert.equal(last.bodyBase64, expected.toString('base64')); assert.equal(last.bodySHA256, hash(expected))
})

for (const [name, overrides, code] of [
  ['HTTP403', { status: 403 }, 'UV_CURRENT_HTTP_STATUS'],
  ['HTTP429', { status: 429 }, 'UV_CURRENT_HTTP_STATUS'],
  ['HTTP307', { status: 307, headers: { location: '/other' } }, 'UV_CURRENT_HTTP_STATUS'],
  ['HTTP503', { status: 503 }, 'UV_CURRENT_HTTP_STATUS'],
  ['changed response URL', { url: publisher.url + '?changed' }, 'UV_CURRENT_RESPONSE_IDENTITY'],
  ['followed redirect marker', { redirected: true }, 'UV_CURRENT_RESPONSE_IDENTITY'],
  ['changed MIME', { mime: 'application/json' }, 'UV_CURRENT_MIME'],
  ['challenge header', { headers: { 'cf-mitigated': 'challenge' } }, 'UV_CURRENT_ACCESS_CHALLENGE'],
  ['challenge title', { body: '<title>Just a moment</title>' }, 'UV_CURRENT_ACCESS_CHALLENGE'],
  ['invalid UTF8', { body: Buffer.from([0xc3, 0x28]) }, 'UV_CURRENT_UTF8'],
  ['empty body', { body: '' }, 'UV_CURRENT_EMPTY'],
]) test(name + ' preserves terminal original bytes and makes no later request', async () => {
  const io = replay(order, packet => response(packet, overrides)), error = await rejection(run(io.options))
  assert.equal(error.code, code); assert.equal(io.calls.length, 1)
  if (overrides.status !== undefined) {
    assert.equal(error.status, overrides.status); assert.equal(error.httpStatus, overrides.status)
    const failureKind = [403, 429].includes(overrides.status) ? 'blocked_or_access_denied'
      : overrides.status === 503 ? 'network_or_timeout' : 'surface_drift_or_fail_closed'
    assert.equal(classifyScraperError(error).failureKind, failureKind)
  }
  const receipt = error.nativeEvidence.responses[0], bytes = Buffer.from(overrides.body ?? publisher.bytes)
  assert.equal(receipt.bodyComplete, true); assert.equal(receipt.bodyBase64, bytes.toString('base64'))
  assert.equal(receipt.bodySHA256, hash(bytes)); assert.equal(error.abortRetries, true)
})

for (const stage of ['fetch', 'body']) test('read deadline terminates an ignored signal during ' + stage, async () => {
  let calls = 0
  const error = await rejection(run({ requestIntervalMs: 0, timeoutMs: 20, fetchImpl: () => {
    calls++
    return stage === 'fetch' ? new Promise(() => {}) : response(publisher, { body: new ReadableStream({ start(controller) { controller.enqueue(Buffer.from('partial')) } }) })
  } }))
  assert.equal(error.code, 'UV_CURRENT_READ_TIMEOUT'); assert.equal(calls, 1)
  assert.equal(error.nativeEvidence.responses[0].bodyBase64, Buffer.from(stage === 'body' ? 'partial' : '').toString('base64'))
})

test('overall deadline is checked after synchronous work even before its timer can fire', async () => {
  let calls = 0
  const error = await rejection(run({ requestIntervalMs: 0, overallTimeoutMs: 15, fetchImpl: () => {
    calls++; const until = performance.now() + 30
    while (performance.now() < until) { /* Deliberately block the synthetic client. */ }
    return response(publisher)
  } }))
  assert.equal(error.code, 'UV_CURRENT_OVERALL_TIMEOUT'); assert.equal(calls, 1)
})

for (const stage of ['before dispatch', 'body', 'pacing']) test('caller cancellation preserves a frozen reason during ' + stage, async () => {
  const controller = new AbortController(), reason = Object.freeze({ syntheticCaller: stage })
  let calls = 0, timer
  if (stage === 'before dispatch') controller.abort(reason)
  const pending = run({ signal: controller.signal, fetchImpl: () => {
    calls++; timer = setTimeout(() => controller.abort(reason), 20)
    return response(publisher, stage === 'body' ? { body: new ReadableStream({ start(stream) { stream.enqueue(Buffer.from('prefix')) } }) } : {})
  } })
  try { assert.equal(await rejection(pending), reason); assert.equal(calls, stage === 'before dispatch' ? 0 : 1) }
  finally { clearTimeout(timer) }
})

test('late response after timeout is canceled without a second request', async () => {
  let release, canceled = false, calls = 0
  const pending = run({ timeoutMs: 10, fetchImpl: () => { calls++; return new Promise(resolve => { release = resolve }) } })
  const error = await rejection(pending); assert.equal(error.code, 'UV_CURRENT_READ_TIMEOUT')
  release(response(publisher, { body: new ReadableStream({ cancel() { canceled = true } }) }))
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.equal(canceled, true); assert.equal(calls, 1)
})

test('the default request gap is retained for an injected original-response client', async () => {
  const times = [], stop = Error('Synthetic stop after second dispatch')
  const error = await rejection(run({ fetchImpl: url => {
    times.push(performance.now())
    if (times.length === 2) throw stop
    assert.equal(url, publisher.url); return response(publisher)
  } }))
  assert.equal(error, stop); assert.equal(times.length, 2); assert(times[1] - times[0] >= 1095)
})

test('audit callback rejection is preserved and the callback is not retried', async () => {
  const io = replay(), reason = Object.freeze(Error('Synthetic audit sink rejection')); let calls = 0
  const error = await rejection(run({ ...io.options, onAudit: () => { calls++; throw reason } }))
  assert.equal(error, reason); assert.equal(calls, 1); assert.equal(io.calls.length, 10)
})

test('overall lifetime includes a callback that ignores cancellation', async () => {
  const io = replay(); let callbacks = 0
  const error = await rejection(run({ ...io.options, overallTimeoutMs: 2000, onAudit: () => { callbacks++; return new Promise(() => {}) } }))
  assert.equal(callbacks, 1); assert.equal(error.code, 'UV_CURRENT_OVERALL_TIMEOUT'); assert.equal(io.calls.length, 10)
})

for (const [name, value] of [['timeoutMs', 15001], ['overallTimeoutMs', 60001], ['maxRequests', 11], ['maxRequests', 0],
  ['maxDetailPairs', 2], ['maxDetailPairs', -1], ['maxResponseBytes', 4194305], ['maxTotalBytes', 16777217],
  ['maxTotalBytes', NaN], ['requestIntervalMs', -1], ['onAudit', 'not callable'], ['now', 'not callable']]) {
  test('invalid or raised ' + name + '=' + value + ' is rejected before dispatch', async () => {
    let calls = 0
    const error = await rejection(run({ [name]: value, fetchImpl: () => { calls++; throw Error('unexpected dispatch') } }))
    assert.equal(error.code, 'UV_CURRENT_OPTIONS'); assert.equal(calls, 0)
  })
}

test('disabled pacing and a synthetic clock cannot attach to default physical transport', async () => {
  const previous = globalThis.fetch
  let calls = 0
  globalThis.fetch = () => { calls++; throw Error('Synthetic forbidden default transport dispatch') }
  try {
    for (const options of [{ requestIntervalMs: 0 }, { now: () => AT }]) {
      const error = await rejection(run(options))
      assert.equal(error.code, 'UV_CURRENT_OPTIONS')
    }
    assert.equal(calls, 0)
  } finally { globalThis.fetch = previous }
})
