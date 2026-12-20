import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import { run, HOMEPAGE_URL, CAREERS_URL } from './script.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { assessSoftFailureAcquisition } from '../../scripts/softFailureAssessment20261113.mjs'

const packets = ['homepage', 'careers'].map(name => JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-' + name + '-20261220.json.gz', import.meta.url)))))
function exchange(t, alter = value => value) {
  const reads = [], saved = globalThis.fetch
  const fetchImpl = async (input, init) => {
    const url = String(input), packet = packets.find(value => value.url === url)
    assert(packet); assert(reads.length < 4); reads.push({ url, init })
    const body = alter(Buffer.from(packet.bodyBase64, 'base64').toString('utf8'), url, reads.length)
    return Object.defineProperty(new Response(body, { status: 200, headers: packet.headers }), 'url', { value: url })
  }
  globalThis.fetch = fetchImpl; t.after(() => { globalThis.fetch = saved })
  return { reads, fetchImpl }
}
const currentOptions = mock => ({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 })

test('Engati current relative handoff and careers email qualify fresh configured empty inventory', async t => {
  const mock = exchange(t), jobs = await run(currentOptions(mock)), inventory = readInventoryEvidence(jobs)
  assert.equal(jobs.length, 0); assert.equal(inventory?.status, 'verified-empty')
  assert.equal(inventory.surface, CAREERS_URL); assert.equal(inventory.listingComplete, true)
  assert.equal(inventory.reportedTotal, 0); assert.equal(inventory.pagesFetched, 2)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
  assert.deepEqual(mock.reads.map(r => r.url), [HOMEPAGE_URL, CAREERS_URL, HOMEPAGE_URL, CAREERS_URL])
  for (const { init } of mock.reads) { assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit') }
})

test('Engati registered pipeline accepts current native zero with fresh proof', async t => {
  const mock = exchange(t), provider = getScraperCatalog().find(row => row.source === 'engati')
  const jobs = await createCatalogScraper(provider).run(currentOptions(mock)), assessed = assessSoftFailureAcquisition(provider, jobs)
  assert.equal(assessed.runnerOutcome.success, true); assert.equal(assessed.zeroJobEvidence, 'verified-empty')
  assert.deepEqual(assessed.cleanupOptions, {}); assert.equal(mock.reads.length, 4)
})

const holdCases = [
  ['hidden empty', html => html.replace('<p class="empty">', '<p hidden class="empty">'), /native.*(?:empty|visible)/i],
  ['filtered search', html => html.replace('aria-label="Search openings" value=""', 'aria-label="Search openings" value="India"'), /native.*(?:search|filter)/i],
  ['live native role', html => html.replace('<p class="empty">No items found.</p>', '<p>Software Engineer in India</p>'), /native.*(?:empty|vacanc)/i],
  ['duplicate jobs list', html => html.replace('</body>', '<div class="jobs"><p class="empty">No items found.</p></div></body>'), /native.*(?:ambiguous|listing)/i],
  ['changed canonical', html => html.replace('rel="canonical" href="https://www.engati.ai/careers"', 'rel="canonical" href="https://example.org/careers"'), /native.*canonical/i],
  ['array JobPosting conflict', html => html.replace('</head>', '<script type="application/ld+json">{"@type":["JobPosting"],"title":"Synthetic role"}</script></head>'), /native.*(?:vacancy|structured)/i],
  ['malformed structured data', html => html.replace('</head>', '<script type="application/ld+json">{"@type":</script></head>'), /native.*structured/i],
  ['additional vacancy link', html => html.replace('</body>', '<a href="/careers/engineer">Apply for this job</a></body>'), /native.*(?:vacancy|recruitment)/i],
]
for (const [label, alter, expected] of holdCases) test('Engati zero rejects ' + label, async t => {
  let mutations = 0
  const mock = exchange(t, (html, url) => { if (url !== CAREERS_URL) return html; const changed = alter(html); assert.notEqual(changed, html); mutations++; return changed })
  await assert.rejects(run(currentOptions(mock)), expected); assert.equal(mutations, 1)
})

test('Engati closing empty publication must still match opening', async t => {
  const mock = exchange(t, (html, url, n) => url === CAREERS_URL && n === 4 ? html.replace('No items found.', 'Software Engineer') : html)
  await assert.rejects(run(currentOptions(mock)), /native.*empty/i); assert.equal(mock.reads.length, 4)
})

test('Engati preabort is checked before historical callback getters', async () => {
  const caller = new AbortController(), reason = Object.freeze({ engati: 'preabort' }); caller.abort(reason); let getters = 0
  await assert.rejects(run({ signal: caller.signal, get fetchText() { getters++; throw Error('Unexpected historical getter') } }), error => error === reason)
  assert.equal(getters, 0)
})

test('Engati entry deadline includes option getter time before reads', async t => {
  const mock = exchange(t)
  await assert.rejects(run({ ...currentOptions(mock), sourceTimeoutMs: 10, get requestTimeoutMs() { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25); return 1000 } }), error => error.name === 'TimeoutError')
  assert.equal(mock.reads.length, 0)
})

test('Engati actual registered default stops one denial before reading its entity', async t => {
  const saved = globalThis.fetch; let reads = 0, entityReads = 0, cancellations = 0, request
  globalThis.fetch = async (url, init) => {
    reads++; request = { url, init }
    return { url, status: 403, headers: new Headers(), body: { getReader() { entityReads++; throw Error('Denied body') }, cancel() { cancellations++; return Promise.resolve() } } }
  }
  t.after(() => { globalThis.fetch = saved })
  const provider = getScraperCatalog().find(row => row.source === 'engati')
  await assert.rejects(createCatalogScraper(provider).run(), error => error.httpStatus === 403 && error.nativeCollectionEvidence.source === 'engati')
  assert.equal(request.url, HOMEPAGE_URL); assert.equal(request.init.redirect, 'manual'); assert.equal(request.init.credentials, 'omit')
  assert.equal(reads, 1); assert.equal(entityReads, 0); assert.equal(cancellations, 1)
})
