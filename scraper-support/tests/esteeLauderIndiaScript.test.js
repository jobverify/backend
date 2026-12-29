import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const careersHubHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <title>Careers - The Estee Lauder Companies Inc.</title>
  <meta
    name="description"
    content="At The Estee Lauder Companies there are exciting opportunities to play a role in our global success. Browse open jobs by career area, brand or location."
  />
  <link rel="canonical" href="https://www.elcompanies.com/en/careers" />
</head>
<body id="ip3-careers">
  <div class="hide jobValues">
    <div id="JobCountry">India</div>
    <div id="JobCity">Chennai</div>
  </div>
  <a href="/en/careers/brand-jobs">Brands</a>
  <a href="/en/careers/corporate-jobs">Corporate</a>
  <a href="/en/careers/retail-jobs">Retail</a>
  <a href="/en/careers/technology-jobs">Technology</a>
  <p class="jobAvailability hide">No jobs available.</p>
  <p class="jobsBtnExternalText hide">See all</p>
  <p class="jobsRoles hide">Latest Roles</p>
  <div class="container-fluid search-with-eightfold">
    <h2>Search all jobs:</h2>
    <input autocomplete="off" type="text" class="jobTitle form-control" id="job-search" placeholder="Search all Jobs and all Brands">
    <input autocomplete="off" type="text" class="form-control" id="location-search" placeholder="Location">
    <a href="#" class="btn btn-primary submit-link show-non-us" id="search-button">Search</a>
  </div>
</body>
</html>
`

const categoryFixture = (title, slug) => careersHubHtml
  .replace('<title>Careers -', `<title>${title} -`)
  .replace('href="https://www.elcompanies.com/en/careers"', `href="https://www.elcompanies.com/en/careers/${slug}"`)

const brandJobsHtml = categoryFixture('Brands', 'brand-jobs')
const corporateJobsHtml = categoryFixture('Corporate', 'corporate-jobs')
const retailJobsHtml = categoryFixture('Retail', 'retail-jobs')
const technologyJobsHtml = categoryFixture('Technology', 'technology-jobs')

const pageNotFoundHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <title>Page Not Found - The Estee Lauder Companies Inc.</title>
  <link rel="canonical" href="https://www.elcompanies.com/en/careers/search-jobs" />
</head>
<body id="ip3-404-error">
  <h1>Page Not Found</h1>
  <p>Page not found</p>
</body>
</html>
`

const publicJobsHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <title>Careers - The Estee Lauder Companies Inc.</title>
</head>
<body>
  <div id="JobCountry">India</div>
  <div id="JobCity">Chennai</div>
  <h2>Search all jobs:</h2>
  <a href="https://www.elcompanies.com/en/careers/job/12345">Apply now</a>
</body>
</html>
`

const loadEsteeLauderIndiaModule = async () => {
  try {
    return await import('../../scraper/esteelauderindia/script.js')
  } catch {
    assert.fail('Expected Estee Lauder India scraper module at ../../scraper/esteelauderindia/script.js')
  }
}

test('Estee Lauder India scraper helpers stay pinned to the verified empty first-party careers shell', async () => {
  const esteeLauderIndia = await loadEsteeLauderIndiaModule()

  assert.equal(esteeLauderIndia.SOURCE, 'esteelauderindia')
  assert.equal(esteeLauderIndia.COMPANY, 'Estee Lauder India')
  assert.equal(esteeLauderIndia.OFFICIAL_BRAND_NAME, 'The Estee Lauder Companies')
  assert.equal(esteeLauderIndia.VERIFIED_ON, '2026-12-29')
  assert.equal(esteeLauderIndia.CAREERS_URL, 'https://www.elcompanies.com/en/careers')
  assert.equal(esteeLauderIndia.SEARCH_JOBS_URL, 'https://www.elcompanies.com/en/careers/search-jobs')
  assert.deepEqual(esteeLauderIndia.EMPTY_CAREERS_ROUTE_DEFINITIONS, [
    {
      label: 'brand jobs',
      url: 'https://www.elcompanies.com/en/careers/brand-jobs',
      expectedTitle: 'Brands',
    },
    {
      label: 'corporate jobs',
      url: 'https://www.elcompanies.com/en/careers/corporate-jobs',
      expectedTitle: 'Corporate',
    },
    {
      label: 'retail jobs',
      url: 'https://www.elcompanies.com/en/careers/retail-jobs',
      expectedTitle: 'Retail',
    },
    {
      label: 'technology jobs',
      url: 'https://www.elcompanies.com/en/careers/technology-jobs',
      expectedTitle: 'Technology',
    },
  ])
  assert.deepEqual(esteeLauderIndia.extractLocationConfig(careersHubHtml), {
    country: 'India',
    city: 'Chennai',
  })
  assert.equal(esteeLauderIndia.hasVerifiedCareersHubSignal(careersHubHtml), true)
  assert.equal(
    esteeLauderIndia.hasVerifiedCareersHubSignal(careersHubHtml.replace('Chennai', 'Kallakurichi')),
    true,
  )
  assert.equal(esteeLauderIndia.hasVerifiedEmptyCategoryPageSignal(brandJobsHtml, 'Brands'), true)
  assert.equal(esteeLauderIndia.hasVerifiedEmptyCategoryPageSignal(corporateJobsHtml, 'Corporate'), true)
  assert.equal(esteeLauderIndia.hasVerifiedEmptyCategoryPageSignal(retailJobsHtml, 'Retail'), true)
  assert.equal(esteeLauderIndia.hasVerifiedEmptyCategoryPageSignal(technologyJobsHtml, 'Technology'), true)
  assert.equal(esteeLauderIndia.hasVerifiedMissingSearchRouteSignal(pageNotFoundHtml), true)
  assert.equal(esteeLauderIndia.hasPublicJobsSignal(publicJobsHtml), true)
})

test('Estee Lauder India records the declared careers shells with unknown vacancy scope', async () => {
  const esteeLauderIndia = await loadEsteeLauderIndiaModule()
  const requestedUrls = []

  const jobs = await esteeLauderIndia.createEsteeLauderIndiaScraper().run({
    fetchPage: async (url) => {
      requestedUrls.push(url)

      if (url === esteeLauderIndia.CAREERS_URL) {
        return { status: 200, url, html: careersHubHtml }
      }

      if (url === esteeLauderIndia.EMPTY_CAREERS_ROUTE_DEFINITIONS[0].url) {
        return { status: 200, url, html: brandJobsHtml }
      }

      if (url === esteeLauderIndia.EMPTY_CAREERS_ROUTE_DEFINITIONS[1].url) {
        return { status: 200, url, html: corporateJobsHtml }
      }

      if (url === esteeLauderIndia.EMPTY_CAREERS_ROUTE_DEFINITIONS[2].url) {
        return { status: 200, url, html: retailJobsHtml }
      }

      if (url === esteeLauderIndia.EMPTY_CAREERS_ROUTE_DEFINITIONS[3].url) {
        return { status: 200, url, html: technologyJobsHtml }
      }

      throw new Error(`Unexpected Estee Lauder India URL: ${url}`)
    },
  })

  assert.deepEqual(requestedUrls, [
    esteeLauderIndia.CAREERS_URL,
    ...esteeLauderIndia.EMPTY_CAREERS_ROUTE_DEFINITIONS.map((route) => route.url),
  ])
  assert.deepEqual(jobs, [])
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.reportedTotal, null)
  assert.equal(inventory.indiaFacetCount, null)
  assert.equal(inventory.lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.widgetLocations.length, 5)
})

test('Estee Lauder India fails closed when the publisher identity or declared category changes', async () => {
  const esteeLauderIndia = await loadEsteeLauderIndiaModule()

  await assert.rejects(
    esteeLauderIndia.createEsteeLauderIndiaScraper().run({
      fetchPage: async (url) => {
        if (url === esteeLauderIndia.CAREERS_URL) {
          return { status: 200, url, html: '<html><head><title>Unexpected</title></head><body></body></html>' }
        }

        throw new Error(`Unexpected Estee Lauder India URL: ${url}`)
      },
    }),
    /official careers hub/i,
  )

  await assert.rejects(
    esteeLauderIndia.createEsteeLauderIndiaScraper().run({
      fetchPage: async (url) => {
        if (url === esteeLauderIndia.CAREERS_URL) {
          return { status: 200, url, html: careersHubHtml }
        }

        if (url === esteeLauderIndia.EMPTY_CAREERS_ROUTE_DEFINITIONS[0].url) {
          return { status: 200, url, html: publicJobsHtml.replace('Careers', 'Brands') }
        }

        if (url === esteeLauderIndia.EMPTY_CAREERS_ROUTE_DEFINITIONS[1].url) {
          return { status: 200, url, html: corporateJobsHtml }
        }

        if (url === esteeLauderIndia.EMPTY_CAREERS_ROUTE_DEFINITIONS[2].url) {
          return { status: 200, url, html: retailJobsHtml }
        }

        if (url === esteeLauderIndia.EMPTY_CAREERS_ROUTE_DEFINITIONS[3].url) {
          return { status: 200, url, html: technologyJobsHtml }
        }

        if (url === esteeLauderIndia.SEARCH_JOBS_URL) {
          return { status: 200, url, html: pageNotFoundHtml }
        }

        throw new Error(`Unexpected Estee Lauder India URL: ${url}`)
      },
    }),
    /declared careers category changed/i,
  )

  await assert.rejects(
    esteeLauderIndia.createEsteeLauderIndiaScraper().run({
      fetchPage: async (url) => {
        if (url === esteeLauderIndia.CAREERS_URL) {
          return { status: 200, url, html: careersHubHtml }
        }

        if (url === esteeLauderIndia.EMPTY_CAREERS_ROUTE_DEFINITIONS[0].url) {
          return { status: 200, url: 'https://other.example/careers/brand-jobs', html: brandJobsHtml }
        }

        throw new Error(`Unexpected Estee Lauder India URL: ${url}`)
      },
    }),
    /verified careers publisher response changed/i,
  )
})

test('an alternate visitor location and an unpopulated widget do not change publisher authority', async () => {
  const { CAREERS_URL, EMPTY_CAREERS_ROUTE_DEFINITIONS, run } = await loadEsteeLauderIndiaModule()
  const pages = [careersHubHtml, brandJobsHtml, corporateJobsHtml, retailJobsHtml, technologyJobsHtml].map(html =>
    html.replace('>India<', '>United States<').replace('>Chennai<', '>New York<').replace('No jobs available.', ''))
  const expected = [CAREERS_URL, ...EMPTY_CAREERS_ROUTE_DEFINITIONS.map(route => route.url)]
  const calls = []
  const jobs = await run({ fetchPage: async url => {
    const index = calls.push(url) - 1
    assert.equal(url, expected[index])
    return { status: 200, url, html: pages[index] }
  } })
  assert.deepEqual(calls, expected)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(jobs.nativeCollectionEvidence.widgetLocations[0].country, 'United States')
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
})

test('a category access denial is terminal before another declared page is read', async () => {
  const { CAREERS_URL, EMPTY_CAREERS_ROUTE_DEFINITIONS, run } = await loadEsteeLauderIndiaModule()
  const firstCategory = EMPTY_CAREERS_ROUTE_DEFINITIONS[0].url
  const calls = []
  await assert.rejects(run({ fetchPage: async url => {
    calls.push(url)
    if (url === CAREERS_URL) return { status: 200, url, html: careersHubHtml }
    return { status: 403, url, html: '<title>Access Denied</title>' }
  } }), { status: 403, abortRetries: true, failureKind: 'blocked_or_access_denied' })
  assert.deepEqual(calls, [CAREERS_URL, firstCategory])
})
