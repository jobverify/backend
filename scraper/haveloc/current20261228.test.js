import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { assessSoftFailureAcquisition } from '../../scripts/softFailureAssessment20261113.mjs'
import { HOMEPAGE_URL, NO_PUBLIC_CAREERS_ROUTE_URLS, hasOfficialHomepageSignal, isMissingCareerRoute } from './script.js'

const pages = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-20261228.json.gz', import.meta.url))))
const provider = getScraperCatalog().find(row => row.source === 'haveloc')
const scraper = createCatalogScraper(provider)

function replay(change = page => page) {
  const requests = []
  const fetchPage = async url => {
    const index = requests.push(url) - 1
    assert.equal(pages[index]?.url, url)
    return change(pages[index], index)
  }
  return { fetchPage, requests }
}

test('Haveloc verifies the public campus app and reports unknown employer and India totals', async () => {
  const { fetchPage, requests } = replay()
  const jobs = await scraper.run({ fetchPage,
    emptyOnlyRecovery: { fetchPage: () => assert.fail('Unexpected placements recovery') } })
  assert.deepEqual(requests, pages.map(page => page.url))
  assert.deepEqual(jobs, [])
  assert.equal(jobs.emptyOnlyRecruitmentRecovery, undefined)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.surface, pages[2].url)
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  const assessment = assessSoftFailureAcquisition(provider, jobs)
  assert.equal(assessment.runnerOutcome.success, false)
  assert.equal(assessment.cleanupOptions.replaceExisting, false)
})

test('Haveloc rejects a changed publisher page, client, or student product before going further', async () => {
  const withChangedModule = html => html.replace('index-C47nlyeU.js', 'index-other.js')
  const homepage = replay((page, index) => index === 0 ? { ...page, html: withChangedModule(page.html) } : page)
  await assert.rejects(scraper.run(homepage), /verified official homepage/)
  assert.deepEqual(homepage.requests, [HOMEPAGE_URL])

  const program = replay((page, index) => index === 1 ? { ...page, html: page.html + ' ' } : page)
  await assert.rejects(scraper.run(program), /campus client changed/)
  assert.deepEqual(program.requests, pages.slice(0, 2).map(page => page.url))

  const product = replay((page, index) => index === 2 ? { ...page, html: withChangedModule(page.html) } : page)
  await assert.rejects(scraper.run(product), /student product changed/)
  assert.deepEqual(product.requests, pages.map(page => page.url))
})

test('Haveloc preserves a terminal response and avoids the product handoff', async () => {
  const denied = replay((page, index) => index === 1 ? { ...page, status: 429 } : page)
  await assert.rejects(scraper.run(denied), { status: 429, abortRetries: true })
  assert.deepEqual(denied.requests, pages.slice(0, 2).map(page => page.url))
})

test('Haveloc preserves historical route checks for the prior shell', async () => {
  const oldTitle = 'Haveloc \u2014 Placement Operations Software'
  const oldDescription = 'Haveloc \u2014 the placement system for campuses and recruiters. From job posts to offer letters.'
  const old = '<html><head><title>' + oldTitle + '</title><meta name="description" content="' + oldDescription
    + '"><script src="/assets/index-C1orAJ7r.js"></script></head><body><div id="root"></div></body></html>'
  assert.equal(hasOfficialHomepageSignal(old), true)
  assert.equal(isMissingCareerRoute({ status: 200, html: old }), true)
  assert.equal(isMissingCareerRoute({ status: 404 }), true)
  assert.equal(isMissingCareerRoute({ status: 200, html: pages[2].html }), false)
  const requests = []
  const jobs = await scraper.run({ fetchPage: async url => {
    requests.push(url)
    return url === HOMEPAGE_URL ? { status: 200, url, html: old } : { status: 404, url, html: '' }
  } })
  assert.deepEqual(requests, [HOMEPAGE_URL, ...NO_PUBLIC_CAREERS_ROUTE_URLS])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})
