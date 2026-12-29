import assert from 'node:assert/strict'
import path from 'node:path'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { createCatalogScraper, getScraperCatalog } from '../providers/index.js'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../utils/sourceObservationEvidence.js'

const fixturesDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'fixtures',
  'ihxprivatelimited',
)

const readFixture = (name) => readFileSync(path.join(fixturesDir, name), 'utf8')

const verifiedHomepageHtml = readFixture('homepage.html')
const firstPartyJobsHtml = readFixture('homepage-first-party-jobs.html')

const loadIhxPrivateLimitedModule = async () => {
  try {
    return await import('../../scraper/ihxprivatelimited/script.js')
  } catch {
    assert.fail('Expected IHX Private Limited scraper module at ../../scraper/ihxprivatelimited/script.js')
  }
}

test('IHX Private Limited scraper validates the verified first-party careers section and LinkedIn-only handoff', async () => {
  const ihx = await loadIhxPrivateLimitedModule()

  assert.equal(ihx.SOURCE, 'ihxprivatelimited')
  assert.equal(ihx.COMPANY, 'IHX Private Limited')
  assert.equal(ihx.HOMEPAGE_URL, 'https://www.ihx.in/')
  assert.equal(
    ihx.VERIFIED_LINKEDIN_JOBS_URL,
    'https://www.linkedin.com/company/ihx-india/jobs/',
  )
  assert.equal(ihx.hasOfficialHomepageSignal(verifiedHomepageHtml), true)
  assert.equal(
    ihx.extractExploreOpportunitiesUrl(verifiedHomepageHtml),
    'https://www.linkedin.com/company/ihx-india/jobs/',
  )
  assert.equal(ihx.pageExposesFirstPartyJobRecords(verifiedHomepageHtml), false)

  const requestedUrls = []
  const jobs = await ihx.createIhxPrivateLimitedScraper().run({
    fetchText: async (url) => {
      requestedUrls.push(url)
      if (url === ihx.HOMEPAGE_URL) return verifiedHomepageHtml
      throw new Error(`Unexpected URL: ${url}`)
    },
  })

  assert.deepEqual(requestedUrls, [ihx.HOMEPAGE_URL])
  assert.deepEqual(jobs, [])
})

test('IHX Private Limited scraper fails closed when the careers handoff changes or first-party public jobs appear', async () => {
  const ihx = await loadIhxPrivateLimitedModule()

  await assert.rejects(
    ihx.createIhxPrivateLimitedScraper().run({
      fetchText: async (url) => {
        if (url === ihx.HOMEPAGE_URL) {
          return verifiedHomepageHtml.replace(
            'https://www.linkedin.com/company/ihx-india/jobs/',
            'https://jobs.ihx.in/openings',
          )
        }

        throw new Error(`Unexpected URL: ${url}`)
      },
    }),
    /verified linkedin handoff/i,
  )

  await assert.rejects(
    ihx.createIhxPrivateLimitedScraper().run({
      fetchText: async (url) => {
        if (url === ihx.HOMEPAGE_URL) return firstPartyJobsHtml
        throw new Error(`Unexpected URL: ${url}`)
      },
    }),
    /first-party public job records/i,
  )
})

test('IHX registered acquisition preserves the publisher link as a hiring observation', async () => {
  const ihx = await loadIhxPrivateLimitedModule()
  const provider = getScraperCatalog().find(row => row.source === ihx.SOURCE)
  let requests = 0
  const rejectRecovery = () => assert.fail('Generic recruitment recovery would leave the configured IHX origin')
  const recovery = { fetchImpl: rejectRecovery }
  const jobs = await createCatalogScraper(provider).run({ emptyOnlyRecovery: recovery, softFailureRecovery: recovery,
    fetchImpl: async (url, options) => {
      requests++
      assert.equal(url, ihx.HOMEPAGE_URL)
      assert.equal(options.method, 'GET')
      assert.equal(options.redirect, 'manual')
      assert.equal(options.credentials, 'omit')
      return Object.defineProperty(new Response(verifiedHomepageHtml, { headers: { 'content-type': 'text/html' } }), 'url', { value: url })
    },
  })

  assert.equal(requests, 1)
  assert.equal(jobs.length, 0)
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.reportedTotal, null)
  assert.equal(inventory.indiaFacetCount, null)
  assert.equal(inventory.lifecycleCleanupAllowed, false)
  assert.equal(readSourceObservationEvidence(jobs, ihx.SOURCE).observedRecordCount, 1)
  assert.equal(jobs.nativeCollectionEvidence.declaredRecruitingLink.url, ihx.VERIFIED_LINKEDIN_JOBS_URL)
})

for (const status of [302, 403, 429]) {
  test(`IHX retains HTTP ${status} before acquiring any response entity`, async () => {
    const ihx = await loadIhxPrivateLimitedModule()
    let requests = 0
    let pulls = 0
    let cancels = 0
    const body = new ReadableStream({ pull() { pulls++ }, cancel() { cancels++ } }, { highWaterMark: 0 })
    await assert.rejects(ihx.run({ fetchImpl: async (url) => {
      requests++
      return Object.defineProperty(new Response(body, { status, headers: { location: 'https://other.invalid/' } }), 'url', { value: url })
    } }), error => error.httpStatus === status && error.abortRetries === true)
    assert.equal(requests, 1)
    assert.equal(pulls, 0)
    assert.equal(cancels, 1)
  })
}

test('IHX current acquisition holds a hiring declaration moved out of the Careers section', async () => {
  const ihx = await loadIhxPrivateLimitedModule()
  const moved = verifiedHomepageHtml.replace(/(<a[^>]+>Explore Opportunities<\/a>)\s*<\/section>/, '</section>$1')
  assert.notEqual(moved, verifiedHomepageHtml)
  await assert.rejects(ihx.run({ fetchImpl: async (url) => Object.defineProperty(
    new Response(moved, { headers: { 'content-type': 'text/html' } }), 'url', { value: url },
  ) }), error => error.failureKind === 'coverage_gap' && error.abortRetries === true)
})
