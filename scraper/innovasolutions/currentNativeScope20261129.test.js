import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { run, CAREERS_PAGE_URL, PORTAL_URL, COMPANY_METADATA_URL, JOBS_API_URL } from './script.js'
import { readInventoryEvidence, isVerifiedEmptyEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-native-scope-20261129.json.gz', import.meta.url))))
const originals = new Map(fixture.responses.map(packet => [packet.requestedUrl, packet]))
const decode = packet => Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
const initialBody = {
  filter: { companyCode: 'INNVIND', radius: 3250, skillTypes: [], industryTypes: [], facilityId: 0 },
  resultSize: 10,
  resultPage: 1,
  geoLocation: { latLong: { latitude: 0, longitude: 0 }, requestPref: 'LATLONG' },
  keywords: '',
  Location: { latitude: 0, longitude: 0 },
  sortCriteria: { sortField: '05', sortOrderAsc: true },
}

function replay(payload, entry = run) {
  const reads = []
  return { reads, promise: entry({
    fetchText: async url => {
      reads.push(url)
      assert.ok([CAREERS_PAGE_URL, PORTAL_URL].includes(url))
      return decode(originals.get(url))
    },
    fetchJson: async (url, init = {}) => {
      reads.push(url)
      if (url === COMPANY_METADATA_URL) return JSON.parse(decode(originals.get(url)))
      assert.equal(url, JOBS_API_URL)
      assert.equal(init.method, 'POST')
      assert.equal(init.headers['Content-Type'], 'application/json')
      assert.deepEqual(JSON.parse(init.body), initialBody)
      assert.ok(!Object.hasOwn(init.headers, 'Authorization'))
      return payload === undefined ? JSON.parse(decode(originals.get(url))) : payload
    },
  }) }
}

test('current anonymous native initial request uses bound tenant/filter/paging fields and preserves scoped no-results without company totals', async () => {
  const { promise, reads } = replay()
  const jobs = await promise
  assert.deepEqual(jobs, [])
  assert.deepEqual(reads, [CAREERS_PAGE_URL, PORTAL_URL, COMPANY_METADATA_URL, JOBS_API_URL])
  assert.ok(readInventoryEvidence(jobs), 'Native scoped no-results needs explicit incomplete inventory evidence')
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(isVerifiedEmptyEvidence(readInventoryEvidence(jobs)), false)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readSourceObservationEvidence(jobs, 'innovasolutions').sourceScopeComplete, false)
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.sourceScopeComplete, false)
  assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.equal(audit.companyIndiaTotal, null)
  assert.equal(audit.companyGlobalTotal, null)
  assert.deepEqual(audit.nativeInitialSearch, initialBody)
  assert.equal(audit.nativeSearchResponse.errorCode, '1111')
  assert.equal(audit.nativeSearchResponse.resultCount, null)
  assert.equal(audit.userGeolocationKnown, false)
  assert.equal(audit.applicationsSubmitted, false)
})

test('malformed, errored or contradictory response cannot manufacture an empty native scope', async () => {
  const observed = JSON.parse(decode(originals.get(JOBS_API_URL)))
  for (const payload of [
    {}, null, [],
    { ...observed, errorCode: null, errorMessage: null },
    { ...observed, errorCode: 'AUTH_REQUIRED' },
    { ...observed, errorMessage: 'Internal server error' },
    { ...observed, publishedJobs: [] },
    { ...observed, publishedJobs: {} },
    { ...observed, resultCount: 5 },
    { ...observed, resultPage: 2 },
    { ...observed, resultSize: 10 },
    { ...observed, sessionValid: false },
  ]) await assert.rejects(replay(payload).promise, /scoped.*(?:response|no-results)|response.*scoped/i)
})

test('a newly populated native feed remains held until role identity, employer, India geography and criteria are mapped', async () => {
  const observed = JSON.parse(decode(originals.get(JOBS_API_URL)))
  await assert.rejects(replay({ ...observed, errorCode: null, publishedJobs: [{ jobPostingId: 42, jobTitle: 'Senior Engineer' }] }).promise, /field mapping must be re-verified/)
})

test('actual imported catalog preserves scoped no-results evidence without upgrading it to verified empty', async () => {
  const { getScraperCatalog, createCatalogScraper } = await import('../../scraper-support/providers/index.js')
  const provider = getScraperCatalog().find(item => item.source === 'innovasolutions')
  const scraper = createCatalogScraper(provider)
  const jobs = await replay(undefined, scraper.run.bind(scraper)).promise
  assert.equal(jobs.length, 0)
  assert.ok(readInventoryEvidence(jobs), 'Catalog must retain source incomplete inventory evidence')
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(jobs.nativeCollectionEvidence.nativeSearchResponse.errorCode, '1111')
  assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
})

test('genuine careers, portal, metadata and anonymous listing response bytes retain capture digests', () => {
  assert.equal(fixture.responses.length, 4)
  for (const packet of fixture.responses) {
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(bytes.length, packet.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
    assert.equal(createHash('sha256').update(Buffer.from(packet.originalHeadersBase64, 'base64')).digest('hex'), packet.headersSHA256)
  }
})
