import assert from 'node:assert/strict'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../utils/sourceObservationEvidence.js'

const HOMEPAGE_HTML = `
<!doctype html>
<html lang="en">
  <body>
    <p>OYO for Business</p>
    <p>Trusted by 5000 Corporates</p>
    <p>List your property</p>
    <h1>Over 174,000+ hotels and homes across 35+ countries</h1>
    <footer>
      <a href="https://www.oyorooms.com/about/">About Us</a>
      <a href="https://www.linkedin.com/company/oyo-rooms/jobs/">Teams / Careers</a>
      <a href="https://www.oyorooms.com/blog/">Blogs</a>
    </footer>
    <p>2013-2022 © Oravel Stays Limited</p>
  </body>
</html>
`

const LOCALIZED_CONSUMER_HTML = `
<!doctype html>
<html lang="en">
  <body>
    <p>OYO for Business</p>
    <p>List your property</p>
    <h1>From Stays to Experiences — Your Trusted Hotel Partner</h1>
    <p>Search</p>
  </body>
</html>
`

const PUBLIC_JOBS_HTML = `
<!doctype html>
<html lang="en">
  <body>
    <h1>Open Positions</h1>
    <a href="https://jobs.example.com/revenue-manager">Apply now</a>
  </body>
</html>
`

const loadModule = async () => {
  try {
    return await import('../../scraper/oyo/script.js')
  } catch {
    assert.fail('Expected OYO scraper module at ../../scraper/oyo/script.js')
  }
}

test('OYO sentinel helpers stay pinned to the official homepage careers handoff and non-jobs careers route', async () => {
  const oyo = await loadModule()

  assert.equal(oyo.COMPANY, 'OYO')
  assert.equal(oyo.OFFICIAL_BRAND_NAME, 'OYO')
  assert.equal(oyo.VERIFIED_ON, null)
  assert.equal(oyo.HOMEPAGE_URL, 'https://www.oyorooms.com/')
  assert.equal(oyo.CAREERS_PAGE_URL, 'https://www.oyorooms.com/careers')
  assert.equal(oyo.LINKEDIN_CAREERS_URL, 'https://www.linkedin.com/company/oyo-rooms/jobs/')
  assert.equal(oyo.hasOfficialHomepageSignal(HOMEPAGE_HTML), true)
  assert.equal(
    oyo.extractVerifiedLinkedInCareersUrl(HOMEPAGE_HTML),
    'https://www.linkedin.com/company/oyo-rooms/jobs/',
  )
  assert.equal(oyo.hasConsumerBookingSurfaceSignal(HOMEPAGE_HTML), true)
  assert.equal(oyo.hasConsumerBookingSurfaceSignal(LOCALIZED_CONSUMER_HTML), true)
  assert.equal(oyo.pageExposesPublicJobListings(HOMEPAGE_HTML), false)
  assert.equal(oyo.pageExposesPublicJobListings(LOCALIZED_CONSUMER_HTML), false)
  assert.equal(oyo.pageExposesPublicJobListings(PUBLIC_JOBS_HTML), true)
  assert.equal(
    oyo.isAcceptedCareersRedirect('https://www.oyorooms.com/id/', LOCALIZED_CONSUMER_HTML),
    true,
  )
})

test('OYO returns [] when the official homepage only hands careers traffic to LinkedIn and /careers resolves to a consumer page', async () => {
  const oyo = await loadModule()
  const requestedUrls = []

  const jobs = await oyo.createOyoScraper().run({
    fetchPage: async (url) => {
      requestedUrls.push(url)

      if (url === oyo.HOMEPAGE_URL) {
        return { status: 200, url, html: HOMEPAGE_HTML }
      }

      if (url === oyo.CAREERS_PAGE_URL) {
        return { status: 200, url: oyo.HOMEPAGE_URL, html: HOMEPAGE_HTML }
      }

      throw new Error(`Unexpected OYO URL: ${url}`)
    },
  })

  assert.deepEqual(requestedUrls, [
    oyo.HOMEPAGE_URL,
    oyo.CAREERS_PAGE_URL,
  ])
  assert.deepEqual(jobs, [])
})

test('OYO also returns [] when /careers resolves to a localized consumer booking surface instead of a jobs board', async () => {
  const oyo = await loadModule()

  const jobs = await oyo.createOyoScraper().run({
    fetchPage: async (url) => {
      if (url === oyo.HOMEPAGE_URL) {
        return { status: 200, url, html: HOMEPAGE_HTML }
      }

      if (url === oyo.CAREERS_PAGE_URL) {
        return { status: 200, url: 'https://www.oyorooms.com/id/', html: LOCALIZED_CONSUMER_HTML }
      }

      throw new Error(`Unexpected OYO URL: ${url}`)
    },
  })

  assert.deepEqual(jobs, [])
})

test('OYO fails closed when the verified homepage link or /careers route changes into a real jobs surface', async () => {
  const oyo = await loadModule()

  await assert.rejects(
    oyo.createOyoScraper().run({
      fetchPage: async (url) => {
        if (url === oyo.HOMEPAGE_URL) {
          return { status: 200, url, html: '<html><body><h1>Unexpected</h1></body></html>' }
        }

        throw new Error(`Unexpected OYO URL: ${url}`)
      },
    }),
    /verified official oyo homepage/i,
  )

  await assert.rejects(
    oyo.createOyoScraper().run({
      fetchPage: async (url) => {
        if (url === oyo.HOMEPAGE_URL) {
          return {
            status: 200,
            url,
            html: HOMEPAGE_HTML.replace(
              'https://www.linkedin.com/company/oyo-rooms/jobs/',
              'https://www.oyorooms.com/jobs',
            ),
          }
        }

        throw new Error(`Unexpected OYO URL: ${url}`)
      },
    }),
    /verified oyo careers handoff/i,
  )

  await assert.rejects(
    oyo.createOyoScraper().run({
      fetchPage: async (url) => {
        if (url === oyo.HOMEPAGE_URL) {
          return { status: 200, url, html: HOMEPAGE_HTML }
        }

        if (url === oyo.CAREERS_PAGE_URL) {
          return { status: 200, url: 'https://www.oyorooms.com/jobs', html: PUBLIC_JOBS_HTML }
        }

        throw new Error(`Unexpected OYO URL: ${url}`)
      },
    }),
    /verified oyo exact-name careers route changed materially|careers route now appears to expose public jobs/i,
  )
})

const profile = 'https://www.linkedin.com/company/oyo-rooms'
const board = 'https://www.linkedin.com/jobs/oyo-jobs-worldwide?f_C=14552221%2C58056'
const registered = getScraperCatalog().find(provider => provider.source === 'oyo')

function currentReplay({ searchUrl = board, status = 200, html = '', profileRedirect = profile } = {}) {
  const calls = []
  const homepage = HOMEPAGE_HTML.replace('<body>', '<head><title>OYO: Hotel Booking</title></head><body>')
  const company = '<head><title>OYO | LinkedIn</title><link rel="canonical" href="' + profile
    + '"></head><body><h1>OYO</h1><a href="' + searchUrl + '">See jobs</a></body>'
  const pages = new Map([
    [registered.homepageUrl, { status: 200, html: homepage }],
    [registered.linkedinCareersUrl, { status: 301, html: null, headers: { location: profileRedirect } }],
    [profile, { status: 200, html: company }],
    [board, { status, html, headers: status === 429 ? { 'retry-after': '120' } : {} }],
  ])
  const run = createCatalogScraper(registered).run({
    now: () => '2026-12-30T12:00:00.000Z',
    fetchImpl: async (url, init) => {
      calls.push(url)
      assert.deepEqual([init.method, init.redirect, init.credentials], ['GET', 'manual', 'omit'])
      const page = pages.get(url)
      assert.ok(page, 'Only declared public routes may be read')
      const response = new Response(page.html, { status: page.status, headers: { 'content-type': 'text/html', ...page.headers } })
      return Object.defineProperty(response, 'url', { value: url })
    },
  })
  return { calls, run }
}

const discoveryOrder = [registered.homepageUrl, registered.linkedinCareersUrl, profile, board]

test('registered OYO reaches the declared group search once and records its rate limit', async () => {
  const { calls, run } = currentReplay({ status: 429 })
  await assert.rejects(run, error => {
    assert.equal(error.httpStatus, 429)
    assert.equal(error.failureKind, 'blocked_or_access_denied')
    assert.equal(error.abortRetries, true)
    assert.equal(error.retryDelayMs, 120000)
    assert.equal(error.inventoryEvidence.reportedTotal, null)
    assert.equal(error.inventoryEvidence.lifecycleCleanupAllowed, false)
    assert.equal(error.nativeCollectionEvidence.firstPartyHandoffVerified, true)
    assert.deepEqual(error.nativeCollectionEvidence.companyIds, ['14552221', '58056'])
    return true
  })
  assert.deepEqual(calls, discoveryOrder)
})

function card(id, title, employer, companyUrl) {
  return '<div class="job-search-card" data-entity-urn="urn:li:jobPosting:' + id + '">'
    + '<a class="base-card__full-link" href="https://www.linkedin.com/jobs/view/public-job-' + id + '?trk=source">View</a>'
    + '<h3 class="base-search-card__title">' + title + '</h3>'
    + '<h4 class="base-search-card__subtitle"><a href="' + companyUrl + '">' + employer + '</a></h4>'
    + '<span class="job-search-card__location">Gurugram, Haryana, India</span><time datetime="2026-12-21">Posted</time></div>'
}

test('OYO retains exact-employer cards as observations on the shared group search', async () => {
  const html = '<html><body><h1>3 OYO Jobs in Worldwide</h1>'
    + card('12345', 'Operations Analyst', 'OYO', profile)
    + card('12346', 'Portfolio Manager', 'PRISM', 'https://www.linkedin.com/company/prismlife')
    + card('12347', 'Finance Analyst', 'OYO', 'https://www.linkedin.com/company/other-employer')
    + '</body></html>'
  const { calls, run } = currentReplay({ html })
  const jobs = await run
  assert.deepEqual(calls, discoveryOrder)
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.observedCards, 3)
  assert.deepEqual(jobs.nativeCollectionEvidence.exactEmployer.map(row => row.id), ['12345'])
  assert.equal(readSourceObservationEvidence(jobs, 'oyo').observedVacancyCount, 1)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('OYO holds unverified employer destinations and group scopes without reading their search pages', async () => {
  const redirect = currentReplay({ profileRedirect: 'http://www.linkedin.com/company/oyo-rooms' })
  await assert.rejects(redirect.run, /outside its reviewed employer profile/)
  assert.deepEqual(redirect.calls, discoveryOrder.slice(0, 2))

  const unrelated = currentReplay({ searchUrl: board.replace('14552221%2C', '') })
  await assert.rejects(unrelated.run, /published employer search scope changed/)
  assert.deepEqual(unrelated.calls, discoveryOrder.slice(0, 3))
})
