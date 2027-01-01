import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'

const loadModule = async () => {
  try {
    return await import('./script.js')
  } catch {
    return null
  }
}

const listingPageData = {
  url: 'https://careers.envestnet.com/search/jobs/in/country/india',
  title: 'India Careers',
  text: `
    Careers Home Search Jobs Saved Jobs
    Job Search Results
    Showing 1-2 of 2 result(s)
    Set up job alerts
    Showing 1-2 of 2 results
    Data Privacy Advisor II
    Trivandrum, KL, India
    Jul 7, 2026
    Senior Enterprise Applications Engineer - ZScaler
    Trivandrum, KL, India
    Jul 6, 2026
  `,
  links: [
    {
      text: 'Data Privacy Advisor II',
      href: 'https://careers.envestnet.com/jobs/17868789-data-privacy-advisor-ii',
    },
    {
      text: 'Senior Enterprise Applications Engineer - ZScaler',
      href: 'https://careers.envestnet.com/jobs/17961049-senior-enterprise-applications-engineer-zscaler',
    },
    {
      text: 'View more jobs',
      href: 'https://careers.envestnet.com/search/jobs/in/country/india?page=2',
    },
  ],
}

const detailPageData = {
  url: 'https://careers.envestnet.com/jobs/17868789-data-privacy-advisor-ii',
  title: 'Data Privacy Advisor II in Trivandrum, KL, India',
  text: `
    Back to Search Results
    Data Privacy Advisor II
    Location: Trivandrum, KL, India
    Date Posted: Jul 7, 2026
    Share:
    Apply Now
    Save Job
    Description
    Job Location
    The primary work location for this role is Trivandrum with a hybrid work model.
    About Envestnet
    Envestnet is an adaptive WealthTech company.
    How You'll Contribute
    Build privacy processes across the organization.
    What You'll Need to Bring
    Minimum 5+ years of experience in Data Privacy.
    Why You'll Enjoy Working at Envestnet
  `,
  links: [
    {
      text: 'Apply Now',
      href: 'javascript: CareerSite.Apply.launchApplicantJob(17868789, );',
    },
  ],
}

const blockedChallengePage = {
  status: 403,
  url: 'https://careers.envestnet.com/search/jobs/in/country/india',
  headers: {
    server: 'cloudflare',
    'cf-ray': 'a2abc87858e29f61-MAA',
    'cf-mitigated': 'challenge',
  },
  html: `
<!DOCTYPE html>
<html lang="en-US">
  <head>
    <title>Just a moment...</title>
  </head>
  <body>
    <noscript>
      <div>Enable JavaScript and cookies to continue</div>
    </noscript>
    <script src="https://challenges.cloudflare.com"></script>
  </body>
</html>
`,
}

const paginationPages = (pageData, listings) => new Map(listings.map((link, index) => {
  const url = index ? `${pageData.url}?page=${index + 1}` : pageData.url
  return [url, {
    ...pageData,
    url,
    text: `Job Search Results\nSet up job alerts\nShowing ${index + 1}-${index + 1} of ${listings.length} results`,
    links: [link],
  }]
}))

const detailFor = (link) => ({
  ...detailPageData,
  url: link.href,
  title: link.text + ' in Trivandrum, KL, India',
  links: [{ text: 'Apply Now', href: `javascript: CareerSite.Apply.launchApplicantJob(${/\/jobs\/(\d+)/.exec(link.href)[1]}, );` }],
})

test('Envestnet scraper validates and extracts India listing links from the verified public listing surface', async () => {
  const envestnet = await loadModule()
  assert.ok(envestnet, 'Envestnet scraper module should load')

  const {
    INDIA_SEARCH_URL,
    SOURCE,
    VERIFIED_LISTING_TITLE,
    extractListingJobLinks,
    hasVerifiedIndiaListingSurface,
  } = envestnet

  assert.equal(SOURCE, 'envestnet')
  assert.equal(INDIA_SEARCH_URL, 'https://careers.envestnet.com/search/jobs/in/country/india')
  assert.equal(VERIFIED_LISTING_TITLE, 'India Careers')
  assert.equal(hasVerifiedIndiaListingSurface(listingPageData), true)
  assert.deepEqual(extractListingJobLinks(listingPageData), [
    {
      title: 'Data Privacy Advisor II',
      url: 'https://careers.envestnet.com/jobs/17868789-data-privacy-advisor-ii',
    },
    {
      title: 'Senior Enterprise Applications Engineer - ZScaler',
      url: 'https://careers.envestnet.com/jobs/17961049-senior-enterprise-applications-engineer-zscaler',
    },
  ])
})

test('Envestnet scraper normalizes an India job detail page', async () => {
  const envestnet = await loadModule()
  assert.ok(envestnet, 'Envestnet scraper module should load')

  const { extractJobFromDetailPage } = envestnet

  const job = extractJobFromDetailPage(detailPageData)

  assert.equal(job.title, 'Data Privacy Advisor II')
  assert.equal(job.company, 'Envestnet')
  assert.equal(job.location, 'Trivandrum, KL, India')
  assert.equal(job.city, 'Trivandrum')
  assert.equal(job.country, 'India')
  assert.equal(job.jobId, '17868789')
  assert.equal(job.requisitionId, '17868789')
  assert.equal(job.sourceUrl, 'https://careers.envestnet.com/jobs/17868789-data-privacy-advisor-ii')
  assert.equal(job.applyUrl, job.sourceUrl)
  assert.equal(job.postingDate, 'Jul 7, 2026')
  assert.match(job.jobDescription, /Envestnet is an adaptive WealthTech company/i)
})

test('Envestnet scraper runs through listing and detail pages and decorates final jobs', async () => {
  const envestnet = await loadModule()
  assert.ok(envestnet, 'Envestnet scraper module should load')

  const { createEnvestnetScraper, INDIA_SEARCH_URL } = envestnet

  const requestedUrls = []
  const pageMap = new Map([
    [INDIA_SEARCH_URL, listingPageData],
    ['https://careers.envestnet.com/jobs/17868789-data-privacy-advisor-ii', detailPageData],
  ])

  const jobs = await createEnvestnetScraper({ maxJobs: 1 }).run({
    collectPageDataImpl: async (url) => {
      requestedUrls.push(url)
      const pageData = pageMap.get(url)
      if (!pageData) throw new Error(`Unexpected URL: ${url}`)
      return pageData
    },
  })

  assert.deepEqual(requestedUrls, [
    INDIA_SEARCH_URL,
    'https://careers.envestnet.com/jobs/17868789-data-privacy-advisor-ii',
  ])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].source, 'envestnet')
  assert.equal(jobs[0].link, jobs[0].sourceUrl)
  assert.match(jobs[0].scrapedAt, /^\d{4}-\d{2}-\d{2}T/)
})

test('Envestnet run can use direct HTML fetches to build listing and detail page data', async () => {
  const envestnet = await loadModule()
  assert.ok(envestnet, 'Envestnet scraper module should load')

  const { createEnvestnetScraper, INDIA_SEARCH_URL } = envestnet
  const requestedUrls = []

  const htmlByUrl = new Map([
    [INDIA_SEARCH_URL, `
      <html>
        <head><title>India Careers</title></head>
        <body>
          Job Search Results
          Showing 1-2 of 2 result(s)
          Set up job alerts
          <a href="https://careers.envestnet.com/jobs/17868789-data-privacy-advisor-ii">Data Privacy Advisor II</a>
          <a href="https://careers.envestnet.com/jobs/17961049-senior-enterprise-applications-engineer-zscaler">Senior Enterprise Applications Engineer - ZScaler</a>
        </body>
      </html>
    `],
    ['https://careers.envestnet.com/jobs/17868789-data-privacy-advisor-ii', `
      <html>
        <head><title>Data Privacy Advisor II in Trivandrum, KL, India</title></head>
        <body>
          Location: Trivandrum, KL, India
          Date Posted: Jul 7, 2026
          Description
          The primary work location for this role is Trivandrum with a hybrid work model.
          About Envestnet
          Envestnet is an adaptive WealthTech company.
          Apply Now
          <a href="javascript: CareerSite.Apply.launchApplicantJob(17868789, );">Apply Now</a>
        </body>
      </html>
    `],
  ])

  const jobs = await createEnvestnetScraper({ maxJobs: 1 }).run({
    fetchText: async (url) => {
      requestedUrls.push(url)
      const html = htmlByUrl.get(url)
      if (!html) throw new Error(`Unexpected URL: ${url}`)
      return html
    },
  })

  assert.deepEqual(requestedUrls, [
    INDIA_SEARCH_URL,
    'https://careers.envestnet.com/jobs/17868789-data-privacy-advisor-ii',
  ])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].source, 'envestnet')
})

test('Envestnet scraper rejects unsupported listing or detail page changes', async () => {
  const envestnet = await loadModule()
  assert.ok(envestnet, 'Envestnet scraper module should load')

  const { createEnvestnetScraper, extractJobFromDetailPage } = envestnet

  await assert.rejects(
    createEnvestnetScraper().run({
      collectPageDataImpl: async () => ({
        title: 'Jobs',
        text: 'Open roles',
        links: [],
      }),
    }),
    /verified public surface/i,
  )

  assert.throws(
    () => extractJobFromDetailPage({
      ...detailPageData,
      text: 'Apply Now',
    }),
    /verified public surface/i,
  )
})

test('Envestnet records a coverage gap and stops when the India jobs route is challenged', async () => {
  const envestnet = await loadModule()
  assert.ok(envestnet, 'Envestnet scraper module should load')

  const {
    INDIA_SEARCH_URL,
    createEnvestnetScraper,
    hasVerifiedCloudflareChallengeSignal,
  } = envestnet

  assert.equal(hasVerifiedCloudflareChallengeSignal(blockedChallengePage), true)

  const requestedUrls = []
  const jobs = await createEnvestnetScraper().run({
    fetchPage: async (url) => {
      requestedUrls.push(url)
      if (url === INDIA_SEARCH_URL) return blockedChallengePage
      throw new Error(`Unexpected URL: ${url}`)
    },
  })

  assert.deepEqual(requestedUrls, [INDIA_SEARCH_URL])
  assert.deepEqual(jobs, [])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Envestnet follows the advertised range across short pages and reconciles the full roster twice', async () => {
  const { createEnvestnetScraper, INDIA_SEARCH_URL } = await loadModule()
  const listings = listingPageData.links.slice(0, 2)
  const pages = paginationPages(listingPageData, listings)
  listings.forEach(link => pages.set(link.href, detailFor(link)))
  const requested = []
  const jobs = await createEnvestnetScraper().run({
    collectPageDataImpl: async (url) => {
      requested.push(url)
      assert.ok(pages.has(url), `Unexpected URL ${url}`)
      return pages.get(url)
    },
  })

  assert.deepEqual(requested, [
    INDIA_SEARCH_URL, INDIA_SEARCH_URL + '?page=2', ...listings.map(link => link.href),
    INDIA_SEARCH_URL, INDIA_SEARCH_URL + '?page=2',
  ])
  assert.deepEqual(jobs.map(job => job.title), listings.map(link => link.text))
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).pagesFetched, 4)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 2)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Envestnet keeps verified postings while a repeated later range leaves the count open', async () => {
  const { createEnvestnetScraper, INDIA_SEARCH_URL } = await loadModule()
  const [first, second] = listingPageData.links
  const pages = paginationPages(listingPageData, [first, second])
  pages.get(INDIA_SEARCH_URL + '?page=2').links = [first]
  pages.set(first.href, detailFor(first))
  const jobs = await createEnvestnetScraper().run({
    collectPageDataImpl: async (url) => {
      assert.ok(pages.has(url), `Unexpected URL ${url}`)
      return pages.get(url)
    },
  })
  assert.deepEqual(jobs.map(job => job.title), [first.text])
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 2)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(jobs[0].sourceListingComplete, false)
})

test('Envestnet drops a posting that disappears from the second full roster even when the total matches', async () => {
  const { createEnvestnetScraper, INDIA_SEARCH_URL } = await loadModule()
  const [first, second] = listingPageData.links
  const replacement = { text: 'Engineer in Test', href: 'https://careers.envestnet.com/jobs/18297003-engineer-in-test' }
  const pages = new Map([[first.href, detailFor(first)], [second.href, detailFor(second)]])
  let rosterReads = 0
  const jobs = await createEnvestnetScraper().run({
    collectPageDataImpl: async (url) => url === INDIA_SEARCH_URL
      ? { ...listingPageData, links: [first, ++rosterReads === 1 ? second : replacement] }
      : pages.get(url),
  })
  assert.deepEqual(jobs.map(job => job.title), [first.text])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.match(readInventoryEvidence(jobs).reason, /changed between reads/)
})

test('Envestnet preserves a verified role when the next detail is denied and stops further requests', async () => {
  const { createEnvestnetScraper, INDIA_SEARCH_URL } = await loadModule()
  const [first, second] = listingPageData.links
  const html = '<title>India Careers</title>Job Search Results. Set up job alerts. Showing 1-2 of 2 results.' +
    [first, second].map(link => `<a href="${link.href}">${link.text}</a>`).join('')
  const detail = '<title>' + detailPageData.title + '</title>' + detailPageData.text +
    `<a href="${detailPageData.links[0].href}">Apply Now</a>`
  const requested = []
  const jobs = await createEnvestnetScraper().run({ fetchPage: async (url) => {
    requested.push(url)
    if (url === INDIA_SEARCH_URL) return { status: 200, url, html }
    if (url === first.href) return { status: 200, url, html: detail }
    return { status: 429, url }
  } })
  assert.deepEqual(requested, [INDIA_SEARCH_URL, first.href, second.href])
  assert.deepEqual(jobs.map(job => job.title), [first.text])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.match(readInventoryEvidence(jobs).reason, /HTTP 429/)
})

test('Envestnet matches the application to the posting and classifies the explicit country', async () => {
  const { extractJobFromDetailPage } = await loadModule()
  const role = detailFor({ text: 'Engineer in Test', href: detailPageData.url })
  assert.equal(extractJobFromDetailPage(role).title, 'Engineer in Test')
  assert.equal(extractJobFromDetailPage({
    ...role, text: role.text.replace('Location: Trivandrum, KL, India', 'Location: Indianapolis, IN, United States'),
  }), null)
  assert.throws(() => extractJobFromDetailPage({
    ...role, links: [{ ...role.links[0], href: role.links[0].href.replace('17868789', '17868790') }],
  }), /matching application link/)
})
