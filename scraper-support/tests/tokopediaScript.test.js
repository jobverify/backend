import assert from 'node:assert/strict'
import test from 'node:test'

import { createCatalogScraper, getScraperCatalog } from '../providers/index.js'
import { isVerifiedEmptyEvidence, readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../utils/sourceObservationEvidence.js'
import { CAREERS_URL, JOBS_API_URL, JOBS_URL } from '../../scraper/tokopedia/script.js'

const ASSET_ROOT = 'https://lf-web-assets.tokopedia-static.net/obj/tokopedia-web-sg/arael_v3/'
const MAIN = ASSET_ROOT + 'main.abc123.js'
const PROGRAM = ASSET_ROOT + 'chunk.career-jobs.abc123.js'
const NOW = '2026-12-30T11:25:00.000Z'
const provider = getScraperCatalog().find(row => row.source === 'tokopedia')

const careers = '<html><head><title>Find Your Purpose in E-commerce - Tokopedia Career</title></head><body>'
  + '<a href="/careers/jobs">Join Us</a><footer>PT Tokopedia</footer></body></html>'
// The client starts with zero before the native listing request completes.
const listing = [
  '<html><head><title>Embark on A Journey and Craft the Future - Tokopedia Career</title>',
  '<script src="' + MAIN + '"></script><script src="' + PROGRAM + '"></script>',
  '</head><body><p>0 jobs available in all departments and in all location</p><footer>PT Tokopedia</footer></body></html>',
].join('')
const main = 'const app={CAREER_API_HRIS:String("https://api.tokopedia.com/ent-hris/")};'
const client = 'const endpoint=base.concat("/career","/job");fetchList(endpoint,{variables:{search:t,department:r,location:i}});'
  + 'const rows=payload.items.flatMap(group=>group.job_list);'
const order = [CAREERS_URL, JOBS_URL, MAIN, PROGRAM, JOBS_API_URL]

function replay({ apiStatus = 200, apiBody = { data: { items: [] } }, listingPage = listing, jobsProgram = client } = {}) {
  const calls = []
  const answers = new Map([
    [CAREERS_URL, { type: 'text/html', body: careers }],
    [JOBS_URL, { type: 'text/html', body: listingPage }],
    [MAIN, { type: 'application/javascript', body: main }],
    [PROGRAM, { type: 'application/javascript', body: jobsProgram }],
    [JOBS_API_URL, { type: 'application/json', body: JSON.stringify(apiBody), status: apiStatus }],
  ])
  const run = createCatalogScraper(provider).run({
    now: () => new Date(NOW),
    fetchImpl: async (url, init) => {
      calls.push(url)
      assert.deepEqual([init.method, init.redirect, init.credentials, init.body], ['GET', 'manual', 'omit', undefined])
      const answer = answers.get(url)
      assert.ok(answer, 'Only publisher-declared URLs may be read')
      const response = new Response(answer.body, { status: answer.status ?? 200, headers: { 'content-type': answer.type } })
      return Object.defineProperty(response, 'url', { value: url })
    },
  })
  return { calls, run }
}

test('registered Tokopedia records the native HTTP 404 and holds the displayed zero', async () => {
  const { calls, run } = replay({ apiStatus: 404 })
  await assert.rejects(run, error => {
    assert.equal(error.code, 'TOKOPEDIA_COVERAGE_GAP')
    assert.equal(error.httpStatus, 404)
    assert.equal(error.requestedUrl, JOBS_API_URL)
    const audit = error.nativeCollectionEvidence
    assert.equal(audit.firstPartyPublisherVerified, true)
    assert.equal(audit.renderedJobCount, 0)
    assert.equal(audit.nativeListingRows, null)
    assert.equal(audit.companyIndonesiaTotal, null)
    assert.equal(error.inventoryEvidence.reportedTotal, null)
    assert.equal(error.inventoryEvidence.status, 'coverage-gap')
    assert.equal(error.inventoryEvidence.lifecycleCleanupAllowed, false)
    return true
  })
  assert.deepEqual(calls, order)
})

test('Tokopedia retains a native empty list without certifying company-wide vacancy counts', async () => {
  const { calls, run } = replay()
  const jobs = await run
  assert.deepEqual(calls, order)
  assert.equal(jobs.length, 0)
  assert.deepEqual(jobs.nativeCollectionEvidence.nativeListingRows, [])
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.verifiedAt, NOW)
  assert.equal(isVerifiedEmptyEvidence(evidence), false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Tokopedia retains native vacancy rows as observations until role details are verified', async () => {
  const { run } = replay({ apiBody: { data: { items: [
    { parent_department: 'engineering', job_list: [
      { id: 8123, text: 'Software Engineer', categories: { location: 'Jakarta' } },
    ] },
  ] } } })
  const jobs = await run
  assert.equal(jobs.length, 0)
  assert.deepEqual(jobs.nativeCollectionEvidence.nativeListingRows, [
    { id: '8123', title: 'Software Engineer', location: 'Jakarta', department: 'engineering' },
  ])
  assert.equal(readSourceObservationEvidence(jobs, 'tokopedia').observedVacancyCount, 1)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
})

test('Tokopedia holds a changed program declaration before requesting the listing API', async () => {
  const missingProgram = replay({ listingPage: listing.replace(PROGRAM, 'https://jobs.example.test/chunk.career-jobs.abc123.js') })
  await assert.rejects(missingProgram.run, /careers program declaration changed/i)
  assert.deepEqual(missingProgram.calls, order.slice(0, 2))

  const changedContract = replay({ jobsProgram: client.replace('"/job"', '"/different"') })
  await assert.rejects(changedContract.run, /public listing declaration changed/i)
  assert.deepEqual(changedContract.calls, order.slice(0, 4))
})

test('Tokopedia stops on a native rate limit with no substitute inventory', async () => {
  const { calls, run } = replay({ apiStatus: 429 })
  await assert.rejects(run, { httpStatus: 429, failureKind: 'blocked_or_access_denied', abortRetries: true })
  assert.deepEqual(calls, order)
})
