import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { run, CAREER_PAGE_URL, LINKEDIN_COMPANY_JOBS_URL } from './script.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-preview-20261221.json.gz', import.meta.url))).toString('utf8'))
const corporate = fixture.records.corporate.body
const preview = fixture.records.preview.body
assert.equal(createHash('sha256').update(corporate).digest('hex'), '48743e33b79eefa2a91652cdf5b73bf4a4a40f783cd62e58e698c65e427e161a')
assert.equal(createHash('sha256').update(preview).digest('hex'), 'b165729bccd42d3a99da64443295dbda42fe949d3f0f8d743a56c19026d7f34d')
const ids = ['4480544926', '4487345951', '4480565096', '4453561966', '4480550705', '4480543942', '4479642096', '4480564106', '4479631507']
const broaderURL = 'https://www.linkedin.com/jobs/lixil-jobs-worldwide?f_C=17888%2C28892910%2C3022155&trk=job-results_see-all-jobs-link'
const execute = async ({ html = preview, corporateHtml = corporate, registered = false } = {}) => {
  const requests = []
  const options = { fetchText: async url => {
    requests.push(url)
    if (url === CAREER_PAGE_URL) return corporateHtml
    if (url === LINKEDIN_COMPANY_JOBS_URL) return html
    assert.fail('Unobserved or denied downstream target must not be fetched: ' + url)
  } }
  const provider = getScraperCatalog().find(row => row.source === 'lixil')
  const jobs = await (registered ? createCatalogScraper(provider).run(options) : run(options))
  assert.deepEqual(requests, [CAREER_PAGE_URL, LINKEDIN_COMPANY_JOBS_URL])
  return jobs
}
const auditOf = jobs => {
  const audit = Object.getOwnPropertyDescriptor(jobs, 'nativeCollectionEvidence')?.value
  assert.ok(audit, 'The native preview observations must survive the empty India result')
  return audit
}
const replaceOne = (html, before, after) => {
  assert.equal(html.split(before).length - 1, 1, 'Boundary mutation must target exactly one native field')
  return html.replace(before, after)
}

test('Lixil retains all nine genuine preview observations when no India card qualifies', async () => {
  const jobs = await execute()
  assert.equal(jobs.length, 0)
  assert.deepEqual(readSourceObservationEvidence(jobs, 'lixil'), {
    source: 'lixil', recordKind: 'vacancy-rows', observedRecordCount: 9, observedVacancyCount: 9,
    sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null,
  })
  const audit = auditOf(jobs)
  assert.deepEqual(audit.observations.map(row => row.id), ids)
  assert.equal(audit.corporateHtml, corporate)
  assert.equal(audit.previewHtml, preview)
  assert.equal(audit.observations[0].nativeLocationText, 'Albergaria-A-Velha, Aveiro, Portugal')
  assert.equal(audit.observations[0].employerText, 'LIXIL')
  assert.match(audit.observations[0].rawListingHtml, /Activation Manager Portugal/)
})

test('Lixil empty preview result forbids verified-zero and lifecycle cleanup', async () => {
  const jobs = await execute()
  const evidence = readInventoryEvidence(jobs)
  assert.ok(evidence)
  assert.equal(evidence.status, 'discovery-only')
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  const audit = auditOf(jobs)
  assert.equal(audit.sourceScopeComplete, false)
  assert.equal(audit.companyGlobalTotal, null)
  assert.equal(audit.companyIndiaTotal, null)
})

test('Lixil retains the broader aggregate search declaration without fetching it or assigning its company IDs to roles', async () => {
  const audit = auditOf(await execute())
  assert.equal(audit.broaderScopeDeclarations.length, 1)
  assert.equal(audit.broaderScopeDeclarations[0].url, broaderURL)
  assert.equal(audit.broaderScopeDeclarations[0].label, 'See all jobs')
  assert.equal(audit.broaderScopeDeclarations[0].followed, false)
  for (const observation of audit.observations) assert.equal(observation.employerId ?? null, null)
})

for (const location of ['', 'Remote']) test('Lixil preserves a native preview row with untyped country: ' + (location || 'missing location'), async () => {
  const html = replaceOne(preview, 'Albergaria-A-Velha, Aveiro, Portugal', location)
  const jobs = await execute({ html })
  assert.equal(jobs.length, 0)
  const audit = auditOf(jobs)
  assert.equal(audit.observations.length, 9)
  const row = audit.observations.find(value => value.id === '4480544926')
  assert.equal(row.country, null)
  assert.equal(row.nativeLocationText, location || null)
  assert.ok(row.holds.includes('country-unknown'))
  assert.deepEqual(audit.observations.slice(1).map(value => value.id), ids.slice(1))
})

test('Lixil preserves meaningful preview criteria as raw evidence without full-description credit', async () => {
  const criterion = '<p data-native-criterion="mandatory">Mandatory: a current regional installation certification.</p>'
  const needle = 'Activation Manager Portugal'
  const start = preview.indexOf('data-entity-urn="urn:li:jobPosting:4480544926"')
  const end = preview.indexOf('</li>', start)
  assert.ok(start >= 0 && end > start)
  const html = preview.slice(0, end) + criterion + preview.slice(end)
  assert.match(html.slice(start, end), new RegExp(needle))
  const jobs = await execute({ html })
  assert.equal(jobs.length, 0)
  const row = auditOf(jobs).observations.find(value => value.id === '4480544926')
  assert.ok(row.rawListingHtml.includes(criterion))
  assert.equal(row.fullDescriptionObserved, false)
  assert.ok(row.holds.includes('full-description-unobserved'))
})

test('Lixil actual catalog decoration preserves nine observations and the full incomplete audit', async () => {
  const jobs = await execute({ registered: true })
  assert.equal(jobs.length, 0)
  assert.equal(readSourceObservationEvidence(jobs, 'lixil')?.observedRecordCount, 9)
  const audit = auditOf(jobs)
  assert.deepEqual(audit.observations.map(row => row.id), ids)
  assert.equal(audit.previewHtml, preview)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Lixil still rejects a corporate page without the required official LinkedIn handoff', async () => {
  const html = replaceOne(corporate, 'https://www.linkedin.com/company/lixil-global/jobs/', 'https://example.invalid/unapproved/')
  let reads = 0
  await assert.rejects(run({ fetchText: async url => {
    reads += 1
    assert.equal(url, CAREER_PAGE_URL)
    return html
  } }), /no longer exposes the expected LinkedIn/)
  assert.equal(reads, 1)
})
