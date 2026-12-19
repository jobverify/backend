import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {CAREERS_URL, createMorrisonsLifecareScraper, extractJobCards, extractJobDetail} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-20261206.json.gz', import.meta.url))))
const pages = new Map(fixture.responses.map(row => [row.requestedUrl, Buffer.from(row.bodyBase64, 'base64').toString('utf8')]))
const first = extractJobCards(pages.get(CAREERS_URL))[0]
const roleHtml = pages.get(first.sourceUrl)
const application = '/careers/morrisonsjobform/?role=sales_and_marketing_executive'

test('current Morrisons role-bound application links survive detail validation', () => {
  const detail = extractJobDetail(roleHtml, first)
  assert.equal(detail.applyUrl, new URL(application, CAREERS_URL).href)
  assert.match(detail.jobDescription, /Key Responsibilities:.*Qualifications:/)
  assert.match(detail.experienceRequired, /experience in sales and marketing/)
})

test('all current Morrisons roles reconcile with the closing listing and carry complete evidence', async () => {
  const requests = []
  const jobs = await createMorrisonsLifecareScraper({now: () => fixture.capturedAt}).run({
    fetchText: async url => {
      requests.push(url)
      assert.ok(pages.has(url), `unrecorded request: ${url}`)
      return pages.get(url)
    },
  })
  assert.equal(jobs.length, 32)
  assert.equal(new Set(jobs.map(job => job.jobId)).size, 32)
  for (const job of jobs) {
    assert.equal(new URL(job.applyUrl).searchParams.get('role'), job.jobId)
    assert.equal(job.country, 'India')
    assert.equal(job.applicationUrlIsGeneric, false)
    assert.equal(job.sourceListingComplete, true)
    assert.ok(job.jobDescription.length > 300)
  }
  assert.equal(requests.length, 34)
  assert.equal(requests.at(-1), CAREERS_URL)
  assert.deepEqual(readInventoryEvidence(jobs), {
    status: 'complete-inventory', surface: CAREERS_URL, firstParty: true,
    listingComplete: true, pagesFetched: 34, reportedTotal: 32, indiaFacetCount: 32,
    verifiedAt: fixture.capturedAt, reason: 'first-party-listing-total-and-details-reconciled',
  })
})

for (const invalid of [
  '/careers/morrisonsjobform/?role=office_executive',
  '/careers/morrisonsjobform/?role=sales_and_marketing_executive&role=office_executive',
  'https://example.com/careers/morrisonsjobform/?role=sales_and_marketing_executive',
  '/careers/unreviewed-form/?role=sales_and_marketing_executive',
]) {
  test(`rejects an unbound or foreign Morrisons application: ${invalid}`, () => {
    assert.throws(() => extractJobDetail(roleHtml.replace(application, invalid), first), /application/)
  })
}

test('an inventory change during detail collection cannot produce complete Morrisons evidence', async () => {
  let listingReads = 0
  await assert.rejects(createMorrisonsLifecareScraper().run({fetchText: async url => {
    if (url === CAREERS_URL && ++listingReads === 2) {
      return pages.get(url).replace('Sales and Marketing Executive', 'Sales and Marketing Manager')
    }
    return pages.get(url)
  }}), /changed during detail collection/)
})

test('a limited current Morrisons run stays incomplete', async () => {
  const jobs = await createMorrisonsLifecareScraper({maxJobs: 1}).run({fetchText: async url => pages.get(url)})
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceListingComplete, false)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).status, 'discovery-only')
})
