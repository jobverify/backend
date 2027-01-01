import assert from 'node:assert/strict'
import test from 'node:test'
import { readQBurstPosting, runCurrentQBurst } from '../../scraper/qburstindia/publicSitemap.js'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const qburstIndiaModule = await import('../../scraper/qburstindia/script.js').catch(() => ({}))

const {
  CAREERS_URL,
  COMPANY,
  DISPOSITION,
  OFFICIAL_BRAND,
  OPENINGS_URL,
  SOURCE,
  VERIFIED_SURFACE_SUMMARY,
  buildJobFromDetail,
  createQBurstIndiaScraper,
  extractJobCardSummary,
  extractSectionLines,
  hasVerifiedCareersLandingSignal,
  hasVerifiedLegacyOpeningsBoardSignal,
  hasVerifiedOpeningsEmptyStateSignal,
  hasVerifiedOpeningsPageSignal,
  normalizeQburstLocation,
  run,
} = qburstIndiaModule

function publishedQBurstFixture({
  country = 'India', full = true, hasForm = true, rawTitle = 'Lead Engineer / Associate Architect  - Java',
  summary = 'Work with the engineering team on application releases.', experience = '5 - 8 yrs', skills = ['Java'],
  position = 'India - Trivandrum',
} = {}) {
  const url = OPENINGS_URL + 'job-details/ler-jv-006/'
  const date = '2026-05-29T11:22:05.099Z'
  const description = full
    ? '<h3>Responsibilities</h3><p>Review proposed service changes and their operational impact. Maintain the release checklist and coordinate deployment with the infrastructure team.</p><h3>Requirements</h3><p>Experience reviewing Java service designs and diagnosing problems in production.</p>'
    : '<h3>Responsibilities</h3><h3>Requirements</h3>'
  const job = {
    id: 1687, documentId: 'qburstnativeidentifier', job_code: 'LER-JV/006', job_title: rawTitle,
    slug: 'ler-jv-006', publishedAt: date, createdAt: '2026-05-18T02:30:00.000Z',
    job_status: 'Approved', is_visible: true, job_description: '$3',
    hero_banner: { description: summary, experience },
    office_locations: [{ id: 7546, value: position }], skills: skills.map(name => ({ name })),
  }
  const schema = {
    '@type': 'JobPosting', '@id': url + '#jobposting', url, title: rawTitle, description, datePosted: date,
    hiringOrganization: { '@id': 'https://www.qburst.com/#organization', name: 'QBurst' },
    jobLocation: { name: position, address: { addressCountry: { name: country } } },
  }
  const publication = JSON.stringify({ '@graph': [schema] })
  const records = [
    '1:I[89831,[],"default"]',
    '2:' + JSON.stringify(['$', '$L1', null, {
      job, locale: 'en-in', dynamicSlug: 'ler-jv-006', form: hasForm ? { id: 650, field: [{ id: 7 }] } : null,
    }]),
    '3:T' + Buffer.byteLength(description).toString(16) + ',' + description,
    '4:T' + Buffer.byteLength(publication).toString(16) + ',' + publication,
    '5:' + JSON.stringify(['$', 'script', null, {
      type: 'application/ld+json', dangerouslySetInnerHTML: { __html: '$4' },
    }]),
  ].join('\n') + '\n'
  const html = '<title>' + rawTitle + '</title><link rel="canonical" href="' + url +
    '"><script>self.__next_f.push(' + JSON.stringify([1, records]) + ')</script>'
  return { html, url, date }
}

test('QBurst reads a full native India posting with its authored publication date', () => {
  const { html, url, date } = publishedQBurstFixture()
  const job = readQBurstPosting(html, url, '2026-12-29T22:43:10.316Z')
  assert.equal(job.jobId, 'LER-JV/006')
  assert.equal(job.title, 'Lead Engineer / Associate Architect - Java')
  assert.equal(job.country, 'India')
  assert.equal(job.nativePublicationDate, date)
  assert.equal(job.sourceDetailComplete, true)
  assert.equal(job.lifecycleCleanupAllowed, false)
})

test('QBurst retains a limited role as evidence and withholds conflicting geography', () => {
  const { html, url } = publishedQBurstFixture({ full: false })
  assert.equal(readQBurstPosting(html, url, '2026-12-29T22:43:10.316Z').sourceDetailComplete, false)
  const conflicting = publishedQBurstFixture({ country: 'United States' })
  assert.throws(() => readQBurstPosting(conflicting.html, conflicting.url, '2026-12-29T22:43:10.316Z'),
    /role worksite scope is unverified/)
})

test('QBurst accepts a role-specific overview with published duties and experience', () => {
  const summary = 'We are seeking a Firmware Validation Engineer to join the device testing group. The role covers preparing test cases for new boards, verifying radio drivers, and documenting test results with the product team.'
  const { html, url } = publishedQBurstFixture({ full: false, rawTitle: 'Consultant - Firmware Validation',
    summary, experience: '8 yrs', skills: ['None'] })
  const job = readQBurstPosting(html, url, '2026-12-29T22:43:10.316Z')
  assert.equal(job.sourceDetailComplete, true)
  assert.equal(job.jobDescription, summary)
  assert.equal(job.experienceRequired, '8 yrs')
  assert.equal(job.applyUrl, url)
  assert.deepEqual(job.requiredSkills, [])
})

test('QBurst holds a generic overview or a role without its published application form', () => {
  const similar = 'We are seeking a Firmware Validation Engineer to join our global organization. Our company brings together supportive colleagues and an established culture of learning with many opportunities for development.'
  for (const options of [
    { full: false, rawTitle: 'Consultant - Firmware Validation', summary: similar, experience: '8 yrs' },
    { hasForm: false },
  ]) {
    const { html, url } = publishedQBurstFixture(options)
    assert.equal(readQBurstPosting(html, url, '2026-12-29T22:43:10.316Z').sourceDetailComplete, false)
  }
})

test('QBurst distinguishes a complete foreign roster from an empty board', async () => {
  const posting = publishedQBurstFixture({ country: 'United States', position: 'USA - Edison' })
  const root = new URL(CAREERS_URL).origin
  const sitemaps = ['en-in', 'en-sg'].map(locale => root + '/' + locale + '-sitemap.xml')
  const xml = (element, hrefs) => `<${element} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">` +
    hrefs.map(href => `<loc>${href}</loc>`).join('') + `</${element}>`
  const identity = (title, url) => `<title>${title}</title><link rel="canonical" href="${url}">`
  const listing = '2:' + JSON.stringify(['$', 'section', null, { __component: 'careers.job-listing', locale: 'en-in' }]) + '\n'
  const documents = new Map([
    [CAREERS_URL, identity('Careers | QBurst', CAREERS_URL)],
    [OPENINGS_URL, identity('Job Openings | QBurst', OPENINGS_URL) +
      '<script>self.__next_f.push(' + JSON.stringify([1, listing]) + ')</script>'],
    [root + '/sitemap.xml', xml('sitemapindex', sitemaps)],
    ...sitemaps.map((url, index) => [url, xml('urlset', [CAREERS_URL, OPENINGS_URL, posting.url]
      .map(href => index === 0 ? href : href.replace('/en-in/', '/en-sg/')))]),
    [posting.url, posting.html],
  ])
  const jobs = await runCurrentQBurst({ now: '2026-12-29T22:43:10.316Z', fetchImpl: async url => {
    assert.ok(documents.has(url), 'Unexpected public read ' + url)
    const response = new Response(documents.get(url), {
      headers: { 'content-type': url.endsWith('.xml') ? 'application/xml' : 'text/html' },
    })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } })
  assert.equal(jobs.length, 0)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'complete-inventory')
  assert.equal(evidence.reportedTotal, 1)
  assert.equal(evidence.indiaFacetCount, 0)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
})

const VERIFIED_CAREERS_LANDING_HTML = `
  <!doctype html>
  <html lang="en">
    <head>
      <title>Careers | QBurst</title>
      <link rel="canonical" href="https://www.qburst.com/en-in/company/career/" />
    </head>
    <body>
      <main>
        <h1>Join a High AI-Q Company Powered by People</h1>
        <p>Search Open Roles</p>
        <p>Recruitment Fraud Alert</p>
      </main>
    </body>
  </html>
`

const VERIFIED_LEGACY_OPENINGS_HTML = `
  <!doctype html>
  <html lang="en">
    <head>
      <title>Job Openings | QBurst</title>
      <meta
        name="description"
        content="Match your experience with the current openings and apply where you think you fit best."
      />
      <link rel="canonical" href="https://www.qburst.com/en-in/company/career/openings/" />
    </head>
    <body>
      <main>
        <script>
          window.__QBURST_FILTERS__ = { block: 'job-list-filter-block', count_display_text: 'We Found {{count}} Job Openings for You' }
        </script>
        <p>Sort by Location</p>
        <p>Sort by Skills</p>
        <p>Sort by Department</p>
      </main>
    </body>
  </html>
`

const VERIFIED_EMPTY_OPENINGS_HTML = `
  <!doctype html>
  <html lang="en">
    <head>
      <title>Job Openings | QBurst</title>
      <link rel="canonical" href="https://www.qburst.com/en-in/company/career/openings/" />
    </head>
    <body>
      <main>
        <h1>Open Positions</h1>
        <p>We need people like you. Submit your resume for future opportunities.</p>
        <button>Submit Resume</button>
      </main>
    </body>
  </html>
`

test('QBurst India validates the verified empty openings surface and returns []', async () => {
  const requestedUrls = []

  const jobs = await run({
    fetchHtml: async (url) => {
      requestedUrls.push(url)
      if (url === CAREERS_URL) return VERIFIED_CAREERS_LANDING_HTML
      if (url === OPENINGS_URL) return VERIFIED_EMPTY_OPENINGS_HTML
      assert.fail(`Unexpected fetchHtml URL: ${url}`)
    },
    scrapeJobs: async () => {
      assert.fail('scrapeJobs should not run while the openings page is in the verified empty state')
    },
  })

  assert.deepEqual(requestedUrls, [CAREERS_URL, OPENINGS_URL])
  assert.deepEqual(jobs, [])
  assert.equal(SOURCE, 'qburstindia')
  assert.equal(COMPANY, 'Qburst India')
  assert.equal(OFFICIAL_BRAND, 'QBurst')
  assert.equal(DISPOSITION, 'verified-configured-public-roster')
  assert.match(VERIFIED_SURFACE_SUMMARY, /locale sitemaps/)
  assert.match(VERIFIED_SURFACE_SUMMARY, /15 India roles/)
  assert.equal(typeof createQBurstIndiaScraper, 'function')
  assert.equal(hasVerifiedCareersLandingSignal(VERIFIED_CAREERS_LANDING_HTML), true)
  assert.equal(hasVerifiedLegacyOpeningsBoardSignal(VERIFIED_LEGACY_OPENINGS_HTML), true)
  assert.equal(hasVerifiedOpeningsEmptyStateSignal(VERIFIED_EMPTY_OPENINGS_HTML), true)
  assert.equal(hasVerifiedOpeningsPageSignal(VERIFIED_EMPTY_OPENINGS_HTML), true)
})

test('QBurst India still supports the historical job-board surface when public job cards return', async () => {
  const requestedUrls = []
  const expectedJobs = [
    {
      title: 'Associate Director/Director - AI-Native Engineering & Digital Experience',
      company: COMPANY,
      location: 'Multiple Cities, India',
      city: null,
      country: 'India',
      link: 'https://www.qburst.com/en-in/company/career/openings/job-details/de-dev-002/',
      sourceUrl: 'https://www.qburst.com/en-in/company/career/openings/job-details/de-dev-002/',
      applyUrl: 'https://www.qburst.com/en-in/company/career/openings/job-details/de-dev-002/',
      jobId: 'DE-DEV/002',
      requisitionId: 'DE-DEV/002',
      department: null,
      employmentType: null,
      remoteStatus: null,
      experienceRequired: '15 - 20 yrs',
      minimumQualification: 'Build and scale AI-native practices.',
      preferredQualification: null,
      requiredSkills: [],
      postingDate: null,
      closingDate: null,
      jobDescription: 'Responsibilities: Build and scale AI-native practices. Requirements: Build and scale AI-native practices.',
      source: SOURCE,
      scrapedAt: '2026-08-01T00:00:00.000Z',
    },
  ]

  const jobs = await run({
    now: () => '2026-08-01T00:00:00.000Z',
    fetchHtml: async (url) => {
      requestedUrls.push(url)
      if (url === CAREERS_URL) return VERIFIED_CAREERS_LANDING_HTML
      if (url === OPENINGS_URL) return VERIFIED_LEGACY_OPENINGS_HTML
      assert.fail(`Unexpected fetchHtml URL: ${url}`)
    },
    scrapeJobs: async ({ openingsUrl, maxJobs }) => {
      assert.equal(openingsUrl, OPENINGS_URL)
      assert.equal(maxJobs, Number.POSITIVE_INFINITY)
      return expectedJobs
    },
  })

  assert.deepEqual(requestedUrls, [CAREERS_URL, OPENINGS_URL])
  assert.deepEqual(jobs, expectedJobs)
  assert.equal(SOURCE, 'qburstindia')
  assert.equal(COMPANY, 'Qburst India')
  assert.equal(OFFICIAL_BRAND, 'QBurst')
  assert.equal(DISPOSITION, 'verified-configured-public-roster')
  assert.equal(hasVerifiedOpeningsPageSignal(VERIFIED_LEGACY_OPENINGS_HTML), true)
})

test('QBurst India blocks its browser-only historical board path before a browser can launch', async () => {
  await assert.rejects(
    run({
      fetchHtml: async (url) => (
        url === CAREERS_URL ? VERIFIED_CAREERS_LANDING_HTML : VERIFIED_LEGACY_OPENINGS_HTML
      ),
    }),
    /qburstindia.*api-only migration.*browser automation is disabled/i,
  )
})

test('QBurst India parses the live job card summary structure', () => {
  assert.deepEqual(
    extractJobCardSummary([
      'DE-DEV/002',
      'Associate Director/Director - AI-Native Engineering & Digital Experience',
      'Multiple Cities, India',
      '15 - 20 yrs',
      'View and Apply',
    ]),
    {
      jobId: 'DE-DEV/002',
      title: 'Associate Director/Director - AI-Native Engineering & Digital Experience',
      location: 'Multiple Cities, India',
      experienceRequired: '15 - 20 yrs',
      previewText: null,
    },
  )
})

test('QBurst India extracts detail sections and normalizes multi-city India jobs', () => {
  const detailLines = [
    'Associate Director/Director - AI-Native Engineering & Digital Experience',
    'Multiple Cities, India',
    '15 - 20 yrs',
    'Locations',
    'India - Trivandrum,',
    'India - Cochin,',
    'India - Chennai,',
    'India - Bangalore',
    'Responsibilities',
    'Build and scale AI-native practices.',
    'Requirements',
    'Build and scale AI-native practices.',
    'Apply For Associate Director/Director - AI-Native Engineering & Digital Experience',
  ]

  assert.deepEqual(
    extractSectionLines(detailLines, 'Locations', ['Responsibilities', 'Requirements', 'Apply For']),
    ['India - Trivandrum,', 'India - Cochin,', 'India - Chennai,', 'India - Bangalore'],
  )
  assert.equal(
    normalizeQburstLocation('Multiple Cities, India', [
      'India - Trivandrum,',
      'India - Cochin,',
      'India - Chennai,',
      'India - Bangalore',
    ]),
    'Multiple Cities, India',
  )
  assert.deepEqual(
    buildJobFromDetail({
      summary: {
        jobId: 'DE-DEV/002',
        title: 'Associate Director/Director - AI-Native Engineering & Digital Experience',
        location: 'Multiple Cities, India',
        experienceRequired: '15 - 20 yrs',
      },
      detailLines,
      detailUrl: 'https://www.qburst.com/en-in/company/career/openings/job-details/de-dev-002/',
      scrapedAt: '2026-08-01T00:00:00.000Z',
    }),
    {
      title: 'Associate Director/Director - AI-Native Engineering & Digital Experience',
      company: COMPANY,
      location: 'Multiple Cities, India',
      city: null,
      country: 'India',
      link: 'https://www.qburst.com/en-in/company/career/openings/job-details/de-dev-002/',
      sourceUrl: 'https://www.qburst.com/en-in/company/career/openings/job-details/de-dev-002/',
      applyUrl: 'https://www.qburst.com/en-in/company/career/openings/job-details/de-dev-002/',
      jobId: 'DE-DEV/002',
      requisitionId: 'DE-DEV/002',
      department: null,
      employmentType: null,
      remoteStatus: null,
      experienceRequired: '15 - 20 yrs',
      minimumQualification: 'Build and scale AI-native practices.',
      preferredQualification: null,
      requiredSkills: [],
      postingDate: null,
      closingDate: null,
      jobDescription: 'Responsibilities: Build and scale AI-native practices. Requirements: Build and scale AI-native practices.',
      source: SOURCE,
      scrapedAt: '2026-08-01T00:00:00.000Z',
    },
  )
})

test('QBurst India rejects when the verified careers landing or openings surface drifts', async () => {
  await assert.rejects(
    run({
      fetchHtml: async (url) => (
        url === CAREERS_URL
          ? '<html><head><title>Example</title></head><body>Example</body></html>'
          : VERIFIED_EMPTY_OPENINGS_HTML
      ),
      scrapeJobs: async () => [],
    }),
    /careers landing page/i,
  )

  await assert.rejects(
    run({
      fetchHtml: async (url) => (
        url === CAREERS_URL
          ? VERIFIED_CAREERS_LANDING_HTML
          : '<html><head><title>Example</title></head><body>Example</body></html>'
      ),
      scrapeJobs: async () => [],
    }),
    /openings page/i,
  )
})
