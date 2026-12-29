import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { assessSoftFailureAcquisition } from '../../scripts/softFailureAssessment20261113.mjs'
import { CAREERS_URL, HOMEPAGE_URL } from './script.js'

const pages = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-20261228.json.gz', import.meta.url))))
const expected = [...pages, pages[1], pages[0]]
const provider = getScraperCatalog().find(row => row.source === 'iqnextsynconext')
const scraper = createCatalogScraper(provider)

function replay(change = page => page) {
  const requests = []
  return { requests, now: () => '2026-12-28T20:30:10.794Z', fetchPage: async url => {
    const index = requests.push(url) - 1
    assert.equal(expected[index]?.url, url)
    return change(expected[index], index)
  } }
}

test('IQnext reconciles the active Webflow board and its declared Bangalore role', async () => {
  const options = replay()
  const jobs = await scraper.run(options)
  assert.deepEqual(options.requests, expected.map(page => page.url))
  assert.equal(jobs.length, 1)
  const [role] = jobs
  assert.equal(role.title, 'Sales Development Representative (SDR) Intern')
  assert.equal(role.location, 'Bangalore, India')
  assert.equal(role.jobId, 'sales-development-representative-sdr-intern')
  assert.equal(role.postingDate, '2026-12-07T00:00:00.000Z')
  assert.equal(role.applyUrl, pages[2].url)
  assert.match(role.jobDescription, /Responsibilities\nResearch and identify potential leads/)
  assert.match(role.jobDescription, /What you should have\nAny fresher interested/)
  assert.equal(jobs.nativeCollectionEvidence.closingListingMatches, true)
  assert.equal(jobs.nativeCollectionEvidence.applicationInteractions, 0)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  const result = assessSoftFailureAcquisition(provider, jobs)
  assert.equal(result.runnerOutcome.success, true)
  assert.equal(result.eligibleJobs, 0)
  assert.equal(result.filterCounts.excludedTitle, 1)
  assert.equal(result.cleanupOptions.replaceExisting, false)
})

test('IQnext stops when the current board declares another authority', async () => {
  const options = replay((page, index) => index === 1 ? { ...page, html: page.html.replace(
    '/open-roles/sales-development-representative-sdr-intern', 'https://other.example/open-roles/other-role',
  ) } : page)
  await assert.rejects(scraper.run(options), /declarations do not match/)
  assert.deepEqual(options.requests, [HOMEPAGE_URL, CAREERS_URL])
})

test('IQnext keeps a role observed when its application binding changes', async () => {
  const options = replay((page, index) => index === 2 ? { ...page,
    html: page.html.replace('field.defaultValue = slug;', 'field.defaultValue = "";') } : page)
  const jobs = await scraper.run(options)
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(jobs.nativeCollectionEvidence.observations.length, 1)
  assert.equal(jobs.nativeCollectionEvidence.observations[0].applicationDeclared, false)
})

test('IQnext preserves terminal access status and rejects a changed closing roster', async () => {
  const rateLimited = replay((page, index) => index === 2 ? { ...page, status: 429 } : page)
  await assert.rejects(scraper.run(rateLimited), { status: 429, abortRetries: true })
  assert.deepEqual(rateLimited.requests, expected.slice(0, 3).map(page => page.url))

  const changed = replay((page, index) => index === 3 ? { ...page,
    html: page.html.replace('Sales Development Representative (SDR) Intern', 'Updated role title') } : page)
  await assert.rejects(scraper.run(changed), /changed before closing verification/)
  assert.deepEqual(changed.requests, expected.slice(0, 4).map(page => page.url))
})
