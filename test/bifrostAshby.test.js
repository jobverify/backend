import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { BIFROST_COMPANY_URL, BIFROST_DECLARED_BOARD } from '../scraper/bifrostai/catalog.js'
import { getScraperCatalog, createCatalogScraper } from '../scraper-support/providers/index.js'
import { createPublishingGapAtsScraper } from '../scraper-support/utils/publishingGapAts.js'
import { readInventoryEvidence } from '../scraper-support/utils/inventoryEvidence.js'

const provider = { source: 'bifrostai', companyName: 'Bifrost AI', atsPlatform: 'ashby', boardToken: 'bifrost' }
const job = { id: 'native-id', title: 'Software Engineer', location: 'Bengaluru, India',
  address: { postalAddress: { addressLocality: 'Bengaluru', addressRegion: 'Karnataka', addressCountry: 'IND' } },
  jobUrl: 'https://jobs.ashbyhq.com/bifrost/native-id', applyUrl: 'https://jobs.ashbyhq.com/bifrost/native-id/application',
  isListed: true, descriptionHtml: '<p>Build and operate synthetic data simulation tools. Develop reliable rendering pipelines and validate production datasets.</p>' }
const run = payload => createPublishingGapAtsScraper(provider).run({ fetchJson: async () => payload })

test('Bifrost catalog qualifies the current publisher before its exact declared Ashby board', () => {
  const catalog = getScraperCatalog(), rows = catalog.filter(row => row.source === 'bifrostai')
  assert.equal(rows.length, 1)
  assert.equal(rows[0].adapter, 'script')
  assert.equal(rows[0].companyCareerPage, BIFROST_COMPANY_URL)
  assert.equal(rows[0].declaredJobBoardUrl, BIFROST_DECLARED_BOARD)
  assert.equal(rows[0].bindingEvidence.verified, true)
  assert.equal(rows[0].bindingEvidence.declaredBoardStatus, 404)
  assert.equal(rows[0].verifiedIndiaJobCount, null)
})

test('the shared Ashby parser retains the archived complete empty native response contract', async () => {
  const payload = JSON.parse(fs.readFileSync(new URL('fixtures/bifrostai/empty-native.json', import.meta.url)))
  const jobs = await run(payload)
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'verified-empty')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 0)
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
})

const currentPublisher = `<html><head><title>Company · Bifrost</title>
  <link rel="canonical" href="${BIFROST_COMPANY_URL}"><meta property="og:site_name" content="Bifrost">
</head><body><main><a href="${BIFROST_DECLARED_BOARD}">Careers</a></main></body></html>`

function runCurrent({ company = currentPublisher, status = 404, headers = {} } = {}) {
  const calls = []
  const source = getScraperCatalog().find(row => row.source === 'bifrostai')
  const result = createCatalogScraper(source).run({ fetchImpl: async (url, init) => {
    calls.push(url)
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'manual')
    if (url === BIFROST_COMPANY_URL) {
      const page = new Response(company, { headers: { 'content-type': 'text/html; charset=utf-8' } })
      return Object.defineProperty(page, 'url', { value: url })
    }
    assert.equal(url, BIFROST_DECLARED_BOARD)
    return { url, status, headers: new Headers(headers), body: {
      cancel() {}, getReader: () => assert.fail('Unqualified Ashby body was read'),
    } }
  } })
  return { calls, result }
}

test('the registered Bifrost source records the exact board 404 with unknown inventory and no stale API fallback', async () => {
  const { calls, result } = runCurrent()
  const jobs = await result
  assert.deepEqual(calls, [BIFROST_COMPANY_URL, BIFROST_DECLARED_BOARD])
  assert.deepEqual(jobs, [])
  assert.deepEqual(jobs.nativeCollectionEvidence, {
    source: 'bifrostai', declaredBoardUrl: BIFROST_DECLARED_BOARD, declaredBoardStatus: 404,
    sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false,
  })
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.reportedTotal, null)
  assert.equal(inventory.indiaFacetCount, null)
  assert.equal(inventory.lifecycleCleanupAllowed, false)
})

test('the registered Bifrost source holds changed or hidden careers declarations before reading Ashby', async () => {
  for (const company of [currentPublisher.replace(BIFROST_DECLARED_BOARD, 'https://jobs.ashbyhq.com/other'),
    currentPublisher.replace('<a href=', '<a hidden href=')]) {
    const { calls, result } = runCurrent({ company })
    await assert.rejects(result, { failureKind: 'surface_drift_or_fail_closed', lifecycleCleanupAllowed: false })
    assert.deepEqual(calls, [BIFROST_COMPANY_URL])
  }
})

test('the registered Bifrost source retains an Ashby challenge and its retry hint', async () => {
  const { calls, result } = runCurrent({ status: 429, headers: { 'cf-mitigated': 'challenge', 'retry-after': '7' } })
  await assert.rejects(result, { status: 429, accessChallenge: true, retryDelayMs: 7000,
    failureKind: 'blocked_or_access_denied', abortRetries: true })
  assert.deepEqual(calls, [BIFROST_COMPANY_URL, BIFROST_DECLARED_BOARD])
})

test('a reactivated Bifrost board requires a fresh inventory review before using an API', async () => {
  const { calls, result } = runCurrent({ status: 200 })
  await assert.rejects(result, { failureKind: 'surface_drift_or_fail_closed', lifecycleCleanupAllowed: false })
  assert.deepEqual(calls, [BIFROST_COMPANY_URL, BIFROST_DECLARED_BOARD])
})

test('future valid India roles retain native complete descriptions and exact application identity', async () => {
  const jobs = await run({ apiVersion: '1', jobs: [job] })
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].jobDescription, job.descriptionHtml)
  assert.equal(jobs[0].applyUrl, job.applyUrl)
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
})

test('Ashby error envelopes, unsupported schemas and ambiguous active status cannot establish zero', async () => {
  for (const payload of [
    { apiVersion: '1', jobs: [], error: 'temporarily unavailable' },
    { apiVersion: '1', jobs: [], errors: [{ message: 'unavailable' }] },
    { apiVersion: '1', jobs: [], success: false },
    { apiVersion: '1', jobs: [], status: 503 },
    { apiVersion: '2', jobs: [] },
    { apiVersion: '1', jobs: [{ ...job, isListed: 'true' }] },
    { apiVersion: '1', jobs: [{ ...job, isListed: undefined }] },
  ]) await assert.rejects(run(payload), /inventory|schema|status/i)
  const unknown = await run({ jobs: [] })
  assert.equal(readInventoryEvidence(unknown).listingComplete, false)
  assert.equal(readInventoryEvidence(unknown).status, 'discovery-only')
})

test('Ashby duplicate identity, foreign tenant and non-string content reject before mapping', async () => {
  for (const jobs of [
    [job, { ...job }],
    [{ ...job, applyUrl: 'https://jobs.ashbyhq.com/unrelated/native-id/application' }],
    [{ ...job, jobUrl: 'https://jobs.ashbyhq.com/bifrost/other-id' }],
    [{ ...job, jobUrl: [job.jobUrl], applyUrl: [job.applyUrl] }],
    [job, { ...job, id: ' native-id ', jobUrl: 'https://jobs.ashbyhq.com/bifrost/%20native-id%20', applyUrl: 'https://jobs.ashbyhq.com/bifrost/%20native-id%20/application' }],
    [{ ...job, descriptionHtml: { text: 'not native text' } }],
    [{ ...job, location: { name: 'India' } }],
    [{ ...job, address: { postalAddress: { addressCountry: 'USA' } } }],
    [{ ...job, location: 'Bengaluru, India, United States' }],
    ...[false, 0, ''].map(postalAddress => [{ ...job, address: { postalAddress } }]),
  ]) await assert.rejects(run({ apiVersion: '1', jobs }), /identity|inventory|content|location/i)
})

test('native India country includes India remote roles and cities outside the legacy location regex', async () => {
  for (const country of ['India', 'IN', 'IND']) for (const location of ['Jaipur', 'Kochi', 'Gangtok', 'Remote']) {
    const jobs = await run({ apiVersion: '1', jobs: [{ ...job, location,
      address: { postalAddress: { addressCountry: country, addressLocality: location } } }] })
    assert.equal(jobs.length, 1, `${country}/${location} must retain explicit native India scope`)
    assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 1)
    assert.equal(readInventoryEvidence(jobs).listingComplete, true)
  }
})

test('unlocated Ashby records retain unknown scope; foreign inventory is distinct from globally empty', async () => {
  const unlocated = await run({ apiVersion: '1', jobs: [{ ...job, location: 'Remote', address: null }] })
  assert.equal(unlocated.length, 0)
  assert.equal(readInventoryEvidence(unlocated).listingComplete, false)
  const foreign = await run({ apiVersion: '1', jobs: [{ ...job, location: 'San Francisco, United States',
    address: { postalAddress: { addressLocality: 'San Francisco', addressCountry: 'USA' } } }] })
  assert.equal(foreign.length, 0)
  assert.equal(readInventoryEvidence(foreign).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(foreign).reportedTotal, 1)
})
