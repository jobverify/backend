import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { completePublicationRole } from './currentCollection20261206.js'
import { publicationPage } from './currentPublished20261119.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-full-collection-20261206.json.gz', import.meta.url))))
const body = packet => Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
const rows = new Map(), packets = new Map()
let protocol = null
for (const packet of fixture.responses) {
  const url = packet.request.url
  const id = /\/job\/[^/]+\/(\d+)\/$/.exec(url)?.[1]
  if (id) packets.set(id, packet)
  if (packet.phase !== 'opening' || !/\/search$|\/tile-search-results\//.test(url)) continue
  const offset = Number(new URL(url).searchParams.get('startrow') ?? 0)
  const page = publicationPage(body(packet), url, { offset, fragment: url.includes('/tile-search-results/'), protocol })
  protocol = page.protocol
  for (const row of page.rows) rows.set(row.id, row)
}
const nestedCriteria = ['61927244','59109144','61710244','61709144','61709544','61709044','61708644','61709844',
  '61709744','61709644','61709944','61710044','61708244','61708144','61708544','61708844']
const emptyCriteria = ['61322444','61322044','61321344','61326844','60440744','62107644','61269044','61982844',
  '60199744','60200144','60192844','60199244','60194244','61789544','61760944','61710344','61524444','61523844']

test('Tata alternate-brand classification is supported by current native brand declarations', () => {
  const brands = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-alternate-brands-20261206.json.gz', import.meta.url))))
  assert.equal(brands.synthetic, false)
  assert.equal(brands.failure, null)
  assert.deepEqual(brands.requests.map(packet => packet.id).sort(), ['61834744','61905644'])
  for (const packet of brands.requests) {
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(bytes.length, packet.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
    assert.equal(rows.get(packet.id).url, packet.requestedUrl)
    assert.equal(rows.get(packet.id).nativePublisherNamespace, 'ecofirst')
    const doc = readNativeDocument(bytes.toString('utf8'))
    assert.ok(doc.nodes(node => node.tag === 'a' && node.attrs.href === 'https://careers.tataconsultingengineers.com/ecofirst/search').length > 0)
    assert.ok(doc.nodes(node => node.tag === 'a' && /ecofirst-services-limited-a-tata-enterprise/.test(node.attrs.href ?? '')).length > 0)
    assert.deepEqual(packet.identity.nativeEmployers, ['tatacons02'], 'A shared tenant must not be relabeled as a separate legal-entity proof')
    assert.match(packet.identity.description.join(' '), /Tata Consulting Engineers Limited/)
  }
  assert.match(brands.requests.find(packet => packet.id === '61834744').identity.description.join(' '),
    /Ecofirst Services Limited is a wholly owned subsidiary of Tata Consulting Engineers Limited/)
})

test('Tata does not silently exclude an unrecognized branded namespace', () => {
  const packet = fixture.responses.find(packet => packet.phase === 'opening' && body(packet).includes('/ecofirst/job/'))
  const url = packet.request.url, html = body(packet).replaceAll('/ecofirst/job/', '/unverified-brand/job/')
  assert.throws(() => publicationPage(html, url, { offset: Number(new URL(url).searchParams.get('startrow') ?? 0),
    fragment: url.includes('/tile-search-results/'), protocol }), /native published role identity unavailable/)
})

test('Tata complete current fixture retains every original response and observation time', () => {
  assert.equal(fixture.synthetic, false)
  assert.equal(fixture.responses.length, 546)
  assert.equal(rows.size, 504)
  assert.equal(packets.size, 502)
  for (const packet of fixture.responses) {
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(bytes.length, packet.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
    assert.equal(packet.status, 200)
    assert.ok(Date.parse(packet.capturedAt) >= Date.parse(fixture.capturedAt))
    assert.ok(Date.parse(packet.capturedAt) <= Date.parse(fixture.completedAt))
  }
})

for (const id of nestedCriteria) test('Tata reads actual nested colon-heading criteria for ' + id, () => {
  const packet = packets.get(id)
  const job = completePublicationRole(body(packet), rows.get(id), { observedAt: packet.capturedAt })
  assert.equal(job.sourceDetailComplete, true)
  assert.equal(job.sourceNativeFullCriteria, job.sourceDescription)
  assert.ok(job.sourceNativeFullCriteria.length > 1000)
  assert.match(job.sourceNativeFullCriteria, /Key Responsibilities:/)
  assert.match(job.sourceNativeFullCriteria, /Dahej, Gujarat/)
  assert.equal(job.title, rows.get(id).title)
  assert.equal(job.sourceNativeCountryAddresses[0].city, 'Pune')
  assert.equal(job.country, 'India')
  assert.ok(job.sourceNativeCriteriaSections.some(section => section.heading === 'Key Responsibilities:' && section.text.length > 200))
})

for (const id of emptyCriteria) test('Tata retains the actual empty-template criteria hold for ' + id, () => {
  const packet = packets.get(id)
  assert.throws(() => completePublicationRole(body(packet), rows.get(id), { observedAt: packet.capturedAt }),
    /native role-specific criteria unavailable beyond the company biography/)
})

test('Tata registered full captured sequence preserves all criteria and final census after layout repair', async () => {
  let pointer = 0, observedAt = fixture.capturedAt
  const scraper = createCatalogScraper(getScraperCatalog().find(provider => provider.source === 'tataconsultingengineers'))
  const jobs = await scraper.run({ requestIntervalMs: 0, now: () => observedAt, fetchImpl: async (url, init) => {
    const packet = fixture.responses[pointer++]
    assert.ok(packet, 'No request may exceed the actual current sequence')
    assert.equal(url, packet.request.url)
    assert.equal(init.method, packet.request.method)
    assert.equal(init.redirect, packet.request.redirect)
    assert.equal(init.credentials, 'omit')
    assert.deepEqual(Object.fromEntries([...new Headers(init.headers)].sort(([a],[b]) => a.localeCompare(b))), packet.request.headers)
    observedAt = packet.capturedAt
    const response = new Response(Buffer.from(packet.bodyBase64, 'base64'), { status: packet.status, headers: packet.headers })
    Object.defineProperty(response, 'url', { value: packet.responseUrl })
    Object.defineProperty(response, 'redirected', { value: packet.redirected })
    return response
  } })
  assert.equal(pointer, 546)
  assert.equal(jobs.length, 484)
  assert.deepEqual(jobs.map(job => job.jobId).sort(), [...fixture.expected.roleIds, ...nestedCriteria].sort())
  assert.ok(jobs.every(job => job.sourceDetailComplete && job.sourceNativeFullCriteria === job.sourceDescription && job.country === 'India'))
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.detailAttempts, 502)
  assert.equal(audit.nativeOpeningInventory.length, 504)
  assert.equal(audit.nativeClosingInventory.length, 504)
  assert.equal(audit.listingOpeningPaginationComplete, true)
  assert.equal(audit.listingClosingPaginationComplete, true)
  assert.equal(audit.nativeMembershipReconciled, true)
  assert.equal(audit.publisherReconciled, true)
  assert.deepEqual(audit.held.filter(row => row.stage === 'native-detail').map(row => row.id).sort(), [...emptyCriteria].sort())
  assert.equal(audit.held.filter(row => row.stage === 'employer-scope').length, 0)
  assert.deepEqual(audit.excludedKnownBrands.map(row => row.id).sort(), ['61834744','61905644'])
  assert.ok(audit.excludedKnownBrands.every(row => row.nativePublisherNamespace === 'ecofirst' && row.reason === 'explicit-native-brand-outside-configured-Tata-brand-inventory'))
  assert.equal(audit.configuredBrandRoleCount, 502)
  assert.equal(audit.sourceScopeComplete, false)
  assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})
