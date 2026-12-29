import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const loadModule = async () => import('./script.js')

const homepageHtml = `
  <html>
    <head><title>Omnex Systems</title></head>
    <body>
      <nav>
        <a href="https://careers.omnexsystems.com/Users/Jobs">Careers</a>
      </nav>
      <footer>Omnex Inc. USA</footer>
    </body>
  </html>
`

const aboutHtml = `
  <html>
    <head><title>About Omnex Systems</title></head>
    <body>
      <p>Omnex Systems, LLC is headquartered in Ann Arbor, Michigan.</p>
      <a href="https://careers.omnexsystems.com/Users/Jobs">Careers</a>
    </body>
  </html>
`

const careersHtml = `
  <html>
    <head><title>Jobs</title></head>
    <body>
      <input type="hidden" id="hiddenFooterClientName" value="Omnex Software Solutions Pvt.Ltd." />
      <input type="hidden" id="hdnClientId" value="27" />
      <script src="/Scripts/UsersJobs.js"></script>
    </body>
  </html>
`

const listingClient = `
  var __currentPage = 1, __itemPerPage = 10
  const params = { 'ClientId': $('#hdnClientId').val() }
  ajaxGetCallWithParams('/Users/GetJobs', params)
`

const jobsPayload = {
  Jobs: [{
    Id: 1156,
    Title: 'Sr. Manager - Digital Marketing',
    City: 'Chennai',
    State: 'Tamil Nadu',
    Country: 'India',
    Job_Type: 'Full Time',
    CreatedDate: '/Date(1781481600000)/',
    EndDate: '/Date(1785456000000)/',
    Description: '<p>Lead demand generation.</p>',
    ClientName: 'Omnex Software Solutions Pvt.Ltd.',
  }],
  TotalJobsCount: 1,
}

const detailHtml = `
  <html>
    <head>
      <title>Sr. Manager - Digital Marketing</title>
      <script type="application/ld+json">
        {
          "@context": "https://schema.org",
          "@type": "JobPosting",
          "title": "Sr. Manager - Digital Marketing",
          "description": "<p>Lead demand generation
for India operations.</p>",
          "datePosted": "2026-06-15",
          "validThrough": "2026-07-31",
          "employmentType": "Full Time",
          "identifier": {
            "@type": "PropertyValue",
            "name": "Omnex Software Solutions Pvt.Ltd.",
            "value": "SM-DM61857"
          },
          "hiringOrganization": {
            "@type": "Organization",
            "name": "Omnex Software Solutions Pvt.Ltd."
          },
          "jobLocation": {
            "@type": "Place",
            "address": {
              "@type": "PostalAddress",
              "addressLocality": "Chennai",
              "addressRegion": "Tamil Nadu",
              "addressCountry": "India"
            }
          }
        }
      </script>
    </head>
    <body>
      <input type="hidden" id="hiddenFooterClientName" value="Omnex Software Solutions Pvt.Ltd." />
      <input type="hidden" id="hdnDescription" value="&lt;p&gt;Lead demand generation for India operations.&lt;/p&gt;" />
    </body>
  </html>
`

test('Omnex scraper validates the first-party handoff and maps enriched jobs from the public portal', async () => {
  const omnex = await loadModule()
  const {
    ABOUT_URL,
    CAREERS_URL,
    COMPANY,
    HOME_URL,
    LISTING_CLIENT_URL,
    buildJobDetailUrl,
    buildListingsApiUrl,
    createOmnexSoftwareSolutionsScraper,
    extractSearchResults,
    hasOfficialCareersSignal,
  } = omnex

  assert.equal(COMPANY, 'Omnex Software Solutions Pvt.Ltd.')
  assert.equal(CAREERS_URL, 'https://careers.omnexsystems.com/Users/Jobs')
  assert.equal(hasOfficialCareersSignal(careersHtml), true)
  assert.deepEqual(extractSearchResults(jobsPayload), [{
    title: 'Sr. Manager - Digital Marketing',
    company: 'Omnex Software Solutions Pvt.Ltd.',
    department: null,
    location: 'Chennai, Tamil Nadu, India',
    city: 'Chennai',
    country: 'India',
    jobId: '1156',
    requisitionId: '1156',
    sourceUrl: 'http://careers.omnexsystems.com/Users/Index?JobId=1156',
    applyUrl: 'http://careers.omnexsystems.com/Users/Index?JobId=1156',
    employmentType: 'Full Time',
    experienceRequired: null,
    minimumQualification: null,
    preferredQualification: null,
    requiredSkills: [],
    postingDate: '2026-06-15T00:00:00.000Z',
    closingDate: '2026-07-31T00:00:00.000Z',
    jobDescription: 'Lead demand generation.',
  }])

  const requests = []
  const jobs = await createOmnexSoftwareSolutionsScraper().run({
    fetchText: async (url) => {
      requests.push(url)
      if (url === HOME_URL) return homepageHtml
      if (url === ABOUT_URL) return aboutHtml
      if (url === CAREERS_URL) return careersHtml
      if (url === LISTING_CLIENT_URL) return listingClient
      if (url === buildJobDetailUrl(1156)) return detailHtml
      throw new Error(`Unexpected text URL: ${url}`)
    },
    fetchJson: async (url) => {
      requests.push(url)
      assert.equal(url, buildListingsApiUrl())
      return jobsPayload
    },
    now: () => '2026-07-11T00:00:00.000Z',
  })

  assert.deepEqual(requests, [
    HOME_URL,
    ABOUT_URL,
    CAREERS_URL,
    LISTING_CLIENT_URL,
    buildListingsApiUrl(),
    buildJobDetailUrl(1156),
  ])
  assert.deepEqual(jobs, [{
    title: 'Sr. Manager - Digital Marketing',
    company: 'Omnex Software Solutions Pvt.Ltd.',
    department: null,
    location: 'Chennai, Tamil Nadu, India',
    city: 'Chennai',
    country: 'India',
    jobId: '1156',
    requisitionId: 'SM-DM61857',
    sourceUrl: 'http://careers.omnexsystems.com/Users/Index?JobId=1156',
    applyUrl: 'http://careers.omnexsystems.com/Users/Index?JobId=1156',
    employmentType: 'Full Time',
    experienceRequired: null,
    minimumQualification: null,
    preferredQualification: null,
    requiredSkills: [],
    postingDate: '2026-06-15T00:00:00.000Z',
    closingDate: '2026-07-31T00:00:00.000Z',
    jobDescription: 'Lead demand generation for India operations.',
    source: 'omnexsoftwaresolutionspvtltd',
    link: 'http://careers.omnexsystems.com/Users/Index?JobId=1156',
    scrapedAt: '2026-07-11T00:00:00.000Z',
  }])
  assert.equal(jobs.nativeCollectionEvidence.portalReportedTotal, 1)
  assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
})

test('Omnex scraper rejects a careers page that loses the verified company identity signal', async () => {
  const omnex = await loadModule()

  await assert.rejects(
    omnex.createOmnexSoftwareSolutionsScraper().run({
      fetchText: async (url) => {
        if (url === omnex.HOME_URL) return homepageHtml
        if (url === omnex.ABOUT_URL) return aboutHtml
        if (url === omnex.CAREERS_URL) {
          return '<html><body><input id="hiddenFooterClientName" value="Another Company" /></body></html>'
        }
        throw new Error(`Unexpected text URL: ${url}`)
      },
    }),
    /verified Omnex Software Solutions jobs page/i,
  )
})

test('Omnex validates its canonical India office card and requires the active board declaration', async () => {
  const omnex = await loadModule()
  const currentAbout = `
    <title>About Omnex Systems | Digitalization of Quality</title>
    <link rel="canonical" href="${omnex.ABOUT_URL}">
    <h1>About Omnex Systems</h1>
    <div class="abx-office">Omnex Software Solutions Pvt Ltd. Chennai, Tamil Nadu, India</div>
    <a href="${omnex.CAREERS_URL}">Careers</a>
  `
  assert.equal(omnex.hasOfficialAboutSignal(currentAbout), true)
  assert.equal(omnex.hasOfficialAboutSignal(currentAbout.replace('Chennai, Tamil Nadu, India', 'Ann Arbor, Michigan')), false)
  assert.equal(omnex.hasOfficialAboutSignal(currentAbout.replace('<a href=', '<template><a href=')), false)
})

test('Omnex keeps an explicit empty tenant feed separate from company vacancy coverage', async () => {
  const omnex = await loadModule()
  const pages = new Map([
    [omnex.HOME_URL, homepageHtml], [omnex.ABOUT_URL, aboutHtml],
    [omnex.CAREERS_URL, careersHtml], [omnex.LISTING_CLIENT_URL, listingClient],
  ])
  const jobs = await omnex.createOmnexSoftwareSolutionsScraper().run({
    fetchText: async (url) => {
      assert.ok(pages.has(url), url)
      return pages.get(url)
    },
    fetchJson: async (url) => {
      assert.equal(url, 'https://careers.omnexsystems.com/Users/GetJobs?pageNumber=1&rowsPerPage=10&sorting=&ClientId=27&SearchQuery=&Location=&Experience=&JobType=&skills=')
      return { Jobs: [], TotalJobsCount: 0 }
    },
  })
  assert.deepEqual(jobs, [])
  assert.equal(jobs.nativeCollectionEvidence.portalReportedTotal, 0)
  assert.equal(jobs.nativeCollectionEvidence.portalInventoryComplete, true)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('Omnex stops a denied public receipt before reading declared URLs', async () => {
  const omnex = await loadModule()
  const requests = []
  await assert.rejects(omnex.run({ fetchImpl: async (url, options) => {
    requests.push(url)
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    return new Response('Denied', { status: 403 })
  } }), { failureKind: 'blocked_or_access_denied', abortRetries: true, status: 403 })
  assert.deepEqual(requests, [omnex.HOME_URL])
})

test('Omnex follows the native page field until the reported tenant count is reconciled', async () => {
  const omnex = await loadModule()
  const pages = new Map([
    [omnex.HOME_URL, homepageHtml], [omnex.ABOUT_URL, aboutHtml],
    [omnex.CAREERS_URL, careersHtml], [omnex.LISTING_CLIENT_URL, listingClient],
  ])
  const queries = []
  const jobs = await omnex.createOmnexSoftwareSolutionsScraper({ maxJobs: 0, rowsPerPage: 1 }).run({
    fetchText: async (url) => {
      assert.ok(pages.has(url), url)
      return pages.get(url)
    },
    fetchJson: async (url) => {
      const pageNumber = queries.push(url)
      assert.equal(url, omnex.buildListingsApiUrl({ pageNumber, rowsPerPage: 1 }))
      return { Jobs: [{ ...jobsPayload.Jobs[0], Id: 1155 + pageNumber }], TotalJobsCount: 2 }
    },
  })
  assert.equal(queries.length, 2)
  assert.equal(jobs.nativeCollectionEvidence.portalListingsObserved, 2)
  assert.equal(jobs.nativeCollectionEvidence.portalInventoryComplete, true)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})
