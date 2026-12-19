import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { run, extractCurrentOpeningSummaries, HOMEPAGE_URL, CURRENT_CAREERS_URL } from './script.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-20261207.json.gz', import.meta.url))))
for (const packet of fixture.packets) {
  const bytes = Buffer.from(packet.bodyBase64, 'base64')
  assert.equal(bytes.length, packet.bytes); assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
}
const body = row => Buffer.from(row.bodyBase64, 'base64').toString('utf8')
const home = body(fixture.packets[1]), listing = body(fixture.packets[2]), detail = body(fixture.packets[3])
const detailURL = fixture.packets[3].requestedUrl
const data = html => JSON.parse(html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)[1])
const rewriteData = (html, change) => html.replace(/(<script id="__NEXT_DATA__"[^>]*>)([\s\S]*?)(<\/script>)/, (_, before, raw, after) => {
  const value = JSON.parse(raw); change(value); return before + JSON.stringify(value) + after
})
async function attempt(change = (_url, _round, html) => html) {
  const calls = [], rounds = new Map()
  const jobs = await run({ now: () => fixture.sourceClock, fetchText: async url => {
    calls.push(url); const round = (rounds.get(url) || 0) + 1; rounds.set(url, round)
    const html = url === HOMEPAGE_URL ? home : url === CURRENT_CAREERS_URL ? listing : url === detailURL ? detail : null
    assert.ok(html, 'No request outside the real declared documents')
    return change(url, round, html)
  } })
  return { jobs, calls }
}

test('the genuine current plant label is retained with Telangana geography and no invented city', () => {
  const [row] = extractCurrentOpeningSummaries(listing)
  assert.equal(row.location, 'Seetharampur Plant, Telangana'); assert.equal(row.country, 'India'); assert.equal(row.state, 'Telangana'); assert.equal(row.city, null)
})

test('the current native role retains full source criteria and is reconciled with a complete closing census', async () => {
  const { jobs, calls } = await attempt()
  assert.deepEqual(calls, [HOMEPAGE_URL, CURRENT_CAREERS_URL, detailURL, detailURL, CURRENT_CAREERS_URL, HOMEPAGE_URL])
  assert.equal(jobs.length, 1)
  const job = jobs[0]
  assert.equal(job.title, 'Finance Controller'); assert.equal(job.requisitionId, null)
  assert.deepEqual(job.nativeSourceSummary, data(listing).props.pageProps.openings[0])
  assert.deepEqual(job.nativeSourceRecord, data(detail).props.pageProps.opening)
  assert.equal(job.sourceRawDescription, data(detail).props.pageProps.descriptionHtml)
  assert.equal(job.sourcePublishedAt, '2026-11-30T11:37:31.869Z'); assert.equal(job.postingDate, null)
  assert.equal(job.sourceClosingQualified, true); assert.equal(job.sourceDetailComplete, true)
  assert.equal(job.sourceScopeComplete, false); assert.equal(job.lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.configuredPublicInventoryComplete, true)
  assert.equal(jobs.nativeCollectionEvidence.closingFullNativeModelsMatch, true)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

for (const label of ['Remote', 'Seetharampur Plant', 'Seetharampur Plant, Texas', 'Hyderabad / United States']) {
  test('an unreviewed role geography remains held: ' + label, async () => {
    await assert.rejects(attempt((_url, _round, html) => html.replaceAll('Seetharampur Plant, Telangana', label)), /geography|location/i)
  })
}

test('full changed closing role metadata cannot retain an opening positive', async () => {
  await assert.rejects(attempt((url, round, html) => url === detailURL && round === 2 ? rewriteData(html, value => { value.props.pageProps.opening.updatedAt = '2026-12-07T01:00:00.000Z' }) : html), /closing/i)
})
test('changed closing listing metadata cannot retain an opening positive', async () => {
  await assert.rejects(attempt((url, round, html) => url === CURRENT_CAREERS_URL && round === 2 ? rewriteData(html, value => { value.props.pageProps.careerPage.updatedAt = '2026-12-07T01:00:00.000Z' }) : html), /closing/i)
})
test('changed closing corporate identity cannot retain an opening positive', async () => {
  await assert.rejects(attempt((url, round, html) => url === HOMEPAGE_URL && round === 2 ? html.replace('Olectra-Greentech', 'Unrelated employer') : html), /closing|homepage/i)
})
test('unrendered criteria cannot borrow a complete Next data role description', async () => {
  await assert.rejects(attempt((url, _round, html) => url === detailURL ? html.replace('class="rich-text-body mt-4"', 'class="rich-text-body mt-4" style="display:none"') : html), /render|description|criteria/i)
})
test('inert or duplicate Next data cannot establish a native listing', () => {
  const script = listing.match(/<script id="__NEXT_DATA__"[^>]*>[\s\S]*?<\/script>/)[0]
  assert.throws(() => extractCurrentOpeningSummaries(listing.replace(script, '<template>' + script + '</template>')), /data|native/i)
  assert.throws(() => extractCurrentOpeningSummaries(listing + script), /data|native/i)
})
test('a new unsupported native location field cannot silently contradict the reviewed workplace', () => {
  assert.throws(() => extractCurrentOpeningSummaries(rewriteData(listing, value => { value.props.pageProps.openings[0].country = 'United States' })), /shape|schema|field/i)
})
test('the default registration preserves an unknown-geography hold without generic recovery attempts', async () => {
  const originalFetch = globalThis.fetch, calls = []
  globalThis.fetch = async url => {
    calls.push(String(url))
    const html = String(url) === HOMEPAGE_URL ? home : String(url) === CURRENT_CAREERS_URL ? listing.replaceAll('Seetharampur Plant, Telangana', 'Remote') : null
    assert.ok(html, 'No generic fallback input is available')
    return Object.defineProperty(new Response(html, { headers: { 'content-type': 'text/html' } }), 'url', { value: String(url) })
  }
  try {
    await assert.rejects(createCatalogScraper(getScraperCatalog().find(row => row.source === 'olectragreentechlimited')).run(), /geography|location/i)
    assert.deepEqual(calls, [HOMEPAGE_URL, CURRENT_CAREERS_URL])
  } finally { globalThis.fetch = originalFetch }
})

test('a linked closed detail preserves its mixed record observations and full native audit through registration', async () => {
  const originalFetch = globalThis.fetch, calls = []
  // Explicit synthetic status control on genuine original documents. This is
  // not a claim that the live Finance Controller opening has closed.
  const closedDetail = rewriteData(detail, value => { value.props.pageProps.opening.jobStatus = 'Closed' })
    .replace('class="op-info-value">Open</span>', 'class="op-info-value">Closed</span>')
  assert.notEqual(closedDetail, detail)
  globalThis.fetch = async url => {
    calls.push(String(url))
    const html = String(url) === HOMEPAGE_URL ? home : String(url) === CURRENT_CAREERS_URL ? listing : String(url) === detailURL ? closedDetail : null
    assert.ok(html, 'Only native role documents may be read')
    return Object.defineProperty(new Response(html, { headers: { 'content-type': 'text/html' } }), 'url', { value: String(url) })
  }
  try {
    const jobs = await createCatalogScraper(getScraperCatalog().find(row => row.source === 'olectragreentechlimited')).run()
    assert.deepEqual(jobs, [])
    assert.deepEqual(calls, [HOMEPAGE_URL, CURRENT_CAREERS_URL, detailURL, detailURL, CURRENT_CAREERS_URL, HOMEPAGE_URL])
    const observations = readSourceObservationEvidence(jobs, 'olectragreentechlimited')
    assert.equal(observations?.recordKind, 'mixed')
    assert.equal(observations.observedRecordCount, 1); assert.equal(observations.observedVacancyCount, 0)
    assert.equal(jobs.nativeCollectionEvidence.configuredPublicInventoryComplete, true)
    assert.equal(jobs.nativeCollectionEvidence.closingFullNativeModelsMatch, true)
    assert.deepEqual(jobs.nativeCollectionEvidence.closedDocumentIds, ['ybhmw04lz9a8kouz4mzsutuy'])
    assert.equal(readInventoryEvidence(jobs).status, 'verified-empty')
    assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  } finally { globalThis.fetch = originalFetch }
})
