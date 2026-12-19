import assert from 'node:assert/strict'
import test from 'node:test'

const loadModule = async () => {
  try {
    return await import('../../scraper/coupasoftwareinc/script.js')
  } catch {
    assert.fail('Expected Coupa Software Inc scraper module at ../../scraper/coupasoftwareinc/script.js')
  }
}

const verifiedLegacyJobsHtml = `
  <html>
    <head>
      <title>Jobs - Explore opportunities to make an impact. | Coupa Careers</title>
    </head>
    <body>
      <h1>Shape your career at Coupa</h1>
      <p>Displaying 1 to 2 of 2 matching jobs</p>
      <a href="/en/jobs/?page=2">Next</a>
      <article>
        <h2><a href="/en/jobs/lead-cloud-software-engineer-11625/">Lead Cloud Software Engineer - 11625</a></h2>
        <ul>
          <li>Bangalore, India</li>
          <li>Engineering</li>
          <li>Remote</li>
        </ul>
      </article>
      <article>
        <h2><a href="/en/jobs/staff-engineer-11700/">Staff Engineer - 11700</a></h2>
        <ul>
          <li>San Francisco, United States</li>
          <li>Engineering</li>
          <li>On-site</li>
        </ul>
      </article>
    </body>
  </html>
`

const verifiedLegacyJobsPageTwoHtml = `
  <html>
    <head>
      <title>Jobs - Explore opportunities to make an impact. | Coupa Careers - Page 2</title>
    </head>
    <body>
      <h1>Shape your career at Coupa</h1>
      <p>Displaying 3 to 3 of 3 matching jobs</p>
      <article>
        <h2><a href="/en/jobs/staff-data-engineer-11888/">Staff Data Engineer - 11888</a></h2>
        <ul>
          <li>Pune, India</li>
          <li>Engineering</li>
          <li>Hybrid</li>
        </ul>
      </article>
    </body>
  </html>
`

test('Coupa keeps the verified legacy first-party jobs-page parser for India cards', async () => {
  const coupa = await loadModule()

  assert.equal(coupa.hasOfficialJobsPageSignal(verifiedLegacyJobsHtml), true)
  assert.deepEqual(coupa.extractIndiaJobsFromPage(verifiedLegacyJobsHtml), [
    {
      title: 'Lead Cloud Software Engineer - 11625',
      location: 'Bangalore, India',
      department: 'Engineering',
      employmentType: 'Remote',
      sourceUrl: 'https://careers.coupa.com/en/jobs/lead-cloud-software-engineer-11625/',
      jobId: '11625',
    },
  ])
})

test('Coupa rejects an HTTP 200 challenge body without claiming empty inventory', async () => {
  const coupa = await loadModule()
  let probes = 0
  await assert.rejects(coupa.createCoupaSoftwareIncScraper().run({
    fetchText: async () => '<title>Just a moment...</title><p>Enable JavaScript and cookies to continue</p>',
    fetchPage: async () => { probes++; throw new Error('Unexpected fallback') },
  }), error => error.status === 200 && error.failureKind === 'blocked_or_access_denied')
  assert.equal(probes, 0)
})

test('Coupa recovers when the fallback probe resolves to the verified official jobs page after an initial 503', async () => {
  const coupa = await loadModule()
  const requestedPages = []
  const singlePageHtml = verifiedLegacyJobsHtml.replace('<a href="/en/jobs/?page=2">Next</a>', '')

  const jobs = await coupa.createCoupaSoftwareIncScraper({
    now: () => '2026-08-14T02:30:00.000Z',
  }).run({
    detailEnrichmentBudgetMs: 0,
    fetchText: async (url) => {
      if (url === coupa.JOBS_PAGE_URL) {
        throw new Error(`HTTP 503 for ${url}`)
      }

      throw new Error(`Unexpected URL: ${url}`)
    },
    fetchPage: async (url) => {
      requestedPages.push(url)
      return {
        status: 200,
        url,
        headers: {
          server: 'cloudflare',
          'cf-ray': 'a2ac03331f18f651-MAA',
        },
        html: singlePageHtml,
      }
    },
  })

  assert.deepEqual(requestedPages, [coupa.JOBS_PAGE_URL])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].jobId, '11625')
  assert.equal(jobs[0].scrapedAt, '2026-08-14T02:30:00.000Z')
})

test('Coupa continues pagination when page 2 only becomes available through the verified fallback probe', async () => {
  const coupa = await loadModule()
  const requestedPages = []

  const jobs = await coupa.createCoupaSoftwareIncScraper({
    now: () => '2026-08-14T03:00:00.000Z',
  }).run({
    detailEnrichmentBudgetMs: 0,
    fetchText: async (url) => {
      if (url === coupa.JOBS_PAGE_URL) {
        return verifiedLegacyJobsHtml
      }

      if (url === 'https://careers.coupa.com/en/jobs/?page=2') {
        throw new Error(`HTTP 503 for ${url}`)
      }

      throw new Error(`Unexpected URL: ${url}`)
    },
    fetchPage: async (url) => {
      requestedPages.push(url)
      return {
        status: 200,
        url,
        headers: {
          server: 'cloudflare',
          'cf-ray': 'a2ac051ba9c28026-MAA',
        },
        html: verifiedLegacyJobsPageTwoHtml,
      }
    },
  })

  assert.deepEqual(requestedPages, ['https://careers.coupa.com/en/jobs/?page=2'])
  assert.deepEqual(
    jobs.map((job) => job.jobId),
    ['11625', '11888'],
  )
  assert.equal(jobs[1].scrapedAt, '2026-08-14T03:00:00.000Z')
})
