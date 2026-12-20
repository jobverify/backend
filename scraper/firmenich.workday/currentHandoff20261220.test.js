import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import { encodeHTML } from 'entities'
import { run, CAREERS_URL } from './script.js'
import { readEightfoldDataCarrier } from '../../scraper-support/utils/recruitmentEightfoldData.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { assessSoftFailureAcquisition } from '../../scripts/softFailureAssessment20261113.mjs'
const packets = ['configured-careers', 'board'].map(name => JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-' + name + '-20261220.json.gz', import.meta.url)))))
const BOARD = packets[1].url, route = [CAREERS_URL, BOARD, CAREERS_URL, BOARD]
function exchange(t, alter = html => html, onRead = () => {}) {
  const reads = [], saved = globalThis.fetch
  const fetchImpl = async (input, init) => {
    const url = String(input); assert.equal(url, route[reads.length], 'Only configured careers and its literal group handoff'); const packet = packets.find(p => p.url === url)
    const html = alter(Buffer.from(packet.bodyBase64, 'base64').toString('utf8'), url, reads.length + 1)
    reads.push({ url, init, html }); onRead(init, reads.length)
    return Object.defineProperties(new Response(html, { status: packet.status, headers: packet.headers }), { url: { value: url }, redirected: { value: false } })
  }
  globalThis.fetch = fetchImpl; t.after(() => { globalThis.fetch = saved })
  return { reads, options: { fetchImpl, requestIntervalMs: 0, maxRequests: 4, maxPages: 2, maxDetails: 1 } }
}
function held(jobs) {
  assert.equal(jobs.length, 0)
  const inventory = readInventoryEvidence(jobs), observation = readSourceObservationEvidence(jobs, 'firmenich'), audit = jobs.nativeCollectionEvidence
  assert.equal(inventory.status, 'coverage-gap'); assert.equal(inventory.listingComplete, false); assert.equal(inventory.lifecycleCleanupAllowed, false); assert.equal(inventory.reportedTotal, null)
  assert.equal(observation.recordKind, 'hiring-signals'); assert.equal(observation.observedRecordCount, 1); assert.equal(observation.observedVacancyCount, 0)
  assert.equal(audit.companyGlobalTotal, null); assert.equal(audit.companyIndiaTotal, null); assert.equal(audit.sourceScopeComplete, false); assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.equal(audit.legacyEmployerInventoryQualified, false); assert.equal(audit.groupName, 'dsm-firmenich'); assert.equal(audit.groupTenant, 'dsm.com')
}
function carrierChange(html, id, change) {
  const carrier = readEightfoldDataCarrier(html, { id }), value = structuredClone(carrier.value); change(value)
  const changed = html.replace(carrier.rawText, encodeHTML(JSON.stringify(value))); assert.notEqual(changed, html); return changed
}
test('Firmenich follows the current declared group handoff and preserves all original documents without merging employers', async t => {
  const mock = exchange(t), jobs = await run(mock.options); held(jobs)
  assert.equal(mock.reads.length, 4); assert.equal(jobs.nativeCollectionEvidence.originalDocuments.length, 4)
  assert.deepEqual(jobs.nativeCollectionEvidence.originalDocuments.map(p => p.originalHTML), mock.reads.map(r => r.html))
  for (const { init } of mock.reads) { assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit') }
  const board = jobs.nativeCollectionEvidence.originalDocuments[1].model
  assert.equal(board.pcsx.value.domain, 'dsm.com'); assert.equal(board.branding.value.domain, 'dsm.com')
})
test('Firmenich registered default retains the legacy/group distinction and cannot authorize empty cleanup', async t => {
  const mock = exchange(t), provider = getScraperCatalog().find(p => p.source === 'firmenich'), jobs = await createCatalogScraper(provider).run({ signal: new AbortController().signal })
  held(jobs); assert.equal(mock.reads.length, 4); assert.equal(provider.authoritativeCurrentPublication, true); assert.equal(provider.verifiedOn, null)
  assert(provider.discoveryAliases.some(a => /no source alias, legal-employer equivalence or inventory merge/.test(a.relation)))
  const assessment = assessSoftFailureAcquisition(provider, jobs)
  assert.equal(assessment.runnerOutcome.partial, true); assert.equal(assessment.runnerOutcome.failureKind, 'coverage_gap'); assert.equal(assessment.cleanupOptions.replaceExisting, false)
})
test('Firmenich does not substitute an unbound board or request unrelated culture pages', async t => {
  const mock = exchange(t, (html, url) => url === CAREERS_URL ? html.replaceAll('https://jobs.dsm-firmenich.com/careers', 'https://other.invalid/careers') : html)
  await assert.rejects(run(mock.options), /handoff|recruitment|board/i); assert.equal(mock.reads.length, 1)
})
for (const closing of [false, true]) test('Firmenich retains ' + (closing ? 'closing' : 'opening') + ' board original before rejecting a foreign canonical', async t => {
  let changed
  const mock = exchange(t, (html, url, n) => { if (url !== BOARD || n !== (closing ? 4 : 2)) return html; changed = html.replace(/(<link\s+rel="canonical"\s+href=")https:\/\/jobs\.dsm-firmenich\.com\/careers("\s*\/?>)/, '$1https://other.invalid/careers$2'); assert.notEqual(changed, html); return changed })
  await assert.rejects(run(mock.options), error => { assert.match(error.message, /canonical|identity/i); assert.equal(error.nativeCollectionEvidence.originalDocuments.at(-1).originalHTML, changed); return true })
  assert.equal(mock.reads.length, closing ? 4 : 2)
})
for (const id of ['pcsx-data', 'branding-data']) test('Firmenich rejects contradictory ' + id + ' tenant without treating it as an empty list', async t => {
  const mock = exchange(t, (html, url) => url === BOARD ? carrierChange(html, id, value => { value.domain = 'other.invalid' }) : html)
  await assert.rejects(run(mock.options), /tenant|identity/i); assert.equal(mock.reads.length, 2)
})
test('Firmenich retains newly declared group positions without promoting them to legacy Firmenich vacancies', async t => {
  const position = { id: 771, name: 'Group Scientist', locations: ['Mumbai, India'], hiringOrganization: 'dsm-firmenich', description: 'New publisher-owned group criteria retained in full.' }
  const mock = exchange(t, (html, url, n) => url === BOARD && n === 4 ? carrierChange(html, 'pcsx-data', value => { value.positions = [position]; value.count = 1 }) : html)
  const jobs = await run(mock.options); held(jobs)
  assert.deepEqual(jobs.nativeCollectionEvidence.originalDocuments[3].model.pcsx.value.positions, [position])
})
test('Firmenich permits non-authority theme changes without a programme or whole-document hash gate', async t => {
  const mock = exchange(t, (html, url, n) => url === BOARD && n === 4 ? carrierChange(html, 'branding-data', value => { value.themeOptions.reviewNeighbor = { color: '#fff' } }) : html)
  const jobs = await run(mock.options); held(jobs); assert.equal(mock.reads.length, 4)
})
test('Firmenich rejects an inert copied native data carrier', async t => {
  const mock = exchange(t, (html, url) => url === BOARD ? html.replace(/(<code\b[^>]*\bid="pcsx-data"[^>]*>[\s\S]*?<\/code>)/, '<template>$1</template>') : html)
  await assert.rejects(run(mock.options), /carrier|context/i); assert.equal(mock.reads.length, 2)
})
for (const status of [301, 403, 429]) test('Firmenich stops HTTP' + status + ' before body or retry', async t => {
  const saved = globalThis.fetch; let reads = 0, pulls = 0, cancels = 0
  globalThis.fetch = async () => { reads++; return Object.defineProperty(new Response(new ReadableStream({ pull() { pulls++ }, cancel() { cancels++ } }, { highWaterMark: 0 }), { status, headers: { location: 'https://other.invalid/', 'content-type': 'text/html' } }), 'url', { value: CAREERS_URL }) }
  t.after(() => { globalThis.fetch = saved })
  await assert.rejects(run({ signal: new AbortController().signal }), error => (error.status ?? error.httpStatus) === status)
  assert.equal(reads, 1); assert.equal(pulls, 0); assert.equal(cancels, 1)
})
test('Firmenich original preabort reason wins before callback access', async () => {
  for (const reason of [Object.freeze({ firmenich: 'preabort' }), null, 0]) {
    const caller = new AbortController(); caller.abort(reason); let getters = 0, rejected = false
    try { await run({ signal: caller.signal, get fetchPage() { getters++; throw Error('secondary') } }) } catch (error) { rejected = true; assert.equal(error, reason) }
    assert.equal(rejected, true); assert.equal(getters, 0)
  }
})
test('Firmenich rejects mixed historical callbacks before any network read', async () => {
  let reads = 0
  await assert.rejects(run({ fetchPage: () => { reads++ }, fetchImpl: () => { reads++ } }), /isolated|historical/i)
  assert.equal(reads, 0)
})
test('Firmenich preserves opaque cancellation during final body disposal', async t => {
  for (const reason of [Object.freeze({ firmenich: 'completion' }), null, 0]) {
    const caller = new AbortController(), mock = exchange(t, undefined, (init, n) => { if (n === 4) init.signal.addEventListener('abort', () => caller.abort(reason), { once: true }) }); let rejected = false
    try { await run({ ...mock.options, signal: caller.signal }) } catch (error) { rejected = true; assert.equal(error, reason) }
    assert.equal(rejected, true); assert.equal(mock.reads.length, 4)
  }
})
