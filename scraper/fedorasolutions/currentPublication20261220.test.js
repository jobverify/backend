import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import { run, OFFICIAL_CAREERS_URL } from './script.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { assessSoftFailureAcquisition } from '../../scripts/softFailureAssessment20261113.mjs'
const packets = ['redirect', 'careers', 'contact'].map(name => JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-' + name + '-20261220.json.gz', import.meta.url)))))
const CAREERS = packets[1].url, CONTACT = packets[2].url, route = [OFFICIAL_CAREERS_URL, CAREERS, CONTACT, OFFICIAL_CAREERS_URL, CAREERS, CONTACT]
function exchange(t, alter = html => html, onRead = () => {}) {
  const reads = [], saved = globalThis.fetch
  const fetchImpl = async (input, init) => {
    const url = String(input); assert.equal(url, route[reads.length], 'Only configured and literal publisher routes'); const packet = packets.find(p => p.url === url)
    const html = packet.bodyComplete ? alter(Buffer.from(packet.bodyBase64, 'base64').toString('utf8'), url, reads.length + 1) : null
    reads.push({ url, init, html }); onRead(init, reads.length)
    return Object.defineProperties(new Response(html, { status: packet.status, headers: packet.headers }), { url: { value: url }, redirected: { value: false } })
  }
  globalThis.fetch = fetchImpl; t.after(() => { globalThis.fetch = saved })
  return { reads, options: { fetchImpl, requestIntervalMs: 0 } }
}
function held(jobs) {
  assert.equal(jobs.length, 0)
  const inventory = readInventoryEvidence(jobs), observation = readSourceObservationEvidence(jobs, 'fedorasolutions'), audit = jobs.nativeCollectionEvidence
  assert.equal(inventory.status, 'coverage-gap'); assert.equal(inventory.listingComplete, false); assert.equal(inventory.lifecycleCleanupAllowed, false); assert.equal(inventory.reportedTotal, null)
  assert.equal(observation.recordKind, 'hiring-signals'); assert.equal(observation.observedRecordCount, 1); assert.equal(observation.observedVacancyCount, 0)
  assert.equal(audit.companyGlobalTotal, null); assert.equal(audit.companyIndiaTotal, null); assert.equal(audit.sourceScopeComplete, false); assert.equal(audit.lifecycleCleanupAllowed, false)
}
test('Fedora current literal careers and contact retain all originals without assuming vacancy zero', async t => {
  const mock = exchange(t), jobs = await run(mock.options); held(jobs)
  assert.equal(mock.reads.length, 6); assert.equal(jobs.nativeCollectionEvidence.originalDocuments.length, 4)
  assert.deepEqual(jobs.nativeCollectionEvidence.originalDocuments.map(p => p.originalHTML), mock.reads.filter(r => r.html !== null).map(r => r.html))
  assert.equal(jobs.nativeCollectionEvidence.resumeIntake.email, 'recruitment@ifedora.com')
  for (const { init } of mock.reads) { assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit') }
})
test('Fedora registered default reports partial hiring intake and avoids old guessed recovery', async t => {
  const mock = exchange(t), provider = getScraperCatalog().find(p => p.source === 'fedorasolutions'), jobs = await createCatalogScraper(provider).run({ signal: new AbortController().signal })
  held(jobs); assert.equal(mock.reads.length, 6); assert.equal(provider.authoritativeCurrentPublication, true); assert.equal(provider.verifiedOn, null)
  const assessment = assessSoftFailureAcquisition(provider, jobs)
  assert.equal(assessment.runnerOutcome.partial, true); assert.equal(assessment.runnerOutcome.failureKind, 'coverage_gap'); assert.equal(assessment.cleanupOptions.replaceExisting, false)
})
for (const closing of [false, true]) test('Fedora retains ' + (closing ? 'closing' : 'opening') + ' changed contact original before rejecting foreign authority', async t => {
  let changed
  const mock = exchange(t, (html, url, n) => { if (url !== CONTACT || n !== (closing ? 6 : 3)) return html; changed = html.replace('rel="canonical" href="https://ifedora.com/contact/"', 'rel="canonical" href="https://other.invalid/contact/"'); assert.notEqual(changed, html); return changed })
  await assert.rejects(run(mock.options), error => { assert.match(error.message, /canonical|identity/i); assert.equal(error.nativeCollectionEvidence.originalDocuments.at(-1).originalHTML, changed); return true })
  assert.equal(mock.reads.length, closing ? 6 : 3)
})
test('Fedora new native vacancy links remain observed without declaring empty inventory', async t => {
  const addition = '<article data-job-id="991"><h2>Senior Billing Specialist</h2><p>Ahmedabad, India</p><a href="/careers/senior-billing">View job</a></article>'
  const mock = exchange(t, (html, url, n) => url === CAREERS && n === 5 ? html.replace('</body>', addition + '</body>') : html), jobs = await run(mock.options); held(jobs)
  assert.equal(mock.reads.length, 6); assert(jobs.nativeCollectionEvidence.originalDocuments[2].originalHTML.includes(addition))
  assert(jobs.nativeCollectionEvidence.originalDocuments[2].model.recruitingLinks.some(link => link.url === 'https://ifedora.com/careers/senior-billing'))
})
for (const status of [301, 401, 403, 429]) test('Fedora stops unrelated HTTP' + status + ' before body or retry', async t => {
  const saved = globalThis.fetch; let reads = 0, pulls = 0, cancels = 0
  globalThis.fetch = async () => { reads++; return Object.defineProperty(new Response(new ReadableStream({ pull() { pulls++ }, cancel() { cancels++ } }, { highWaterMark: 0 }), { status, headers: { location: 'https://other.invalid/', 'content-type': 'text/html' } }), 'url', { value: OFFICIAL_CAREERS_URL }) }
  t.after(() => { globalThis.fetch = saved })
  await assert.rejects(run({ signal: new AbortController().signal }), error => status === 301 ? /redirect/i.test(error.message) : (error.status ?? error.httpStatus) === status)
  assert.equal(reads, 1); assert.equal(pulls, 0); assert.equal(cancels, 1)
})
test('Fedora original preabort reason wins before callback access', async () => {
  for (const reason of [Object.freeze({ fedora: 'preabort' }), null, 0]) {
    const caller = new AbortController(); caller.abort(reason); let getters = 0, rejected = false
    try { await run({ signal: caller.signal, get fetchText() { getters++; throw Error('secondary') } }) } catch (error) { rejected = true; assert.equal(error, reason) }
    assert.equal(rejected, true); assert.equal(getters, 0)
  }
})
test('Fedora caller cancellation during option capture keeps its exact zero reason', async () => {
  const caller = new AbortController(); let rejected = false, calls = 0
  try { await run({ signal: caller.signal, get fetchText() { caller.abort(0); return () => { calls++; return '' } } }) } catch (error) { rejected = true; assert.equal(error, 0) }
  assert.equal(rejected, true); assert.equal(calls, 0)
})
test('Fedora source deadline includes synchronous option getter time', async t => {
  const mock = exchange(t)
  await assert.rejects(run({ ...mock.options, sourceTimeoutMs: 10, get requestTimeoutMs() { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25); return 1000 } }), error => error.name === 'TimeoutError')
  assert.equal(mock.reads.length, 0)
})
test('Fedora historical text diagnostics cannot be mixed with current transport', async t => {
  const mock = exchange(t); let callbacks = 0
  await assert.rejects(run({ ...mock.options, fetchText() { callbacks++; return '' } }), /historical|callback/i)
  assert.equal(callbacks, 0); assert.equal(mock.reads.length, 0)
})
test('Fedora final owned cleanup retains object null and zero caller reasons', async t => {
  for (const reason of [Object.freeze({ fedora: 'completion' }), null, 0]) {
    const caller = new AbortController(), mock = exchange(t, undefined, (init, n) => { if (n === 6) init.signal.addEventListener('abort', () => caller.abort(reason), { once: true }) }); let rejected = false
    try { await run({ ...mock.options, signal: caller.signal }) } catch (error) { rejected = true; assert.equal(error, reason) }
    assert.equal(rejected, true); assert.equal(mock.reads.length, 6)
  }
})
