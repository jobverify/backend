import assert from 'node:assert/strict'
import test from 'node:test'
import profile from './currentNativeProfile20261129.json' with { type: 'json' }
import { projectZoopNativeCards } from './currentNative20261129.js'
import { analyzePublishableJobs } from '../../scraper-support/utils/publishableJobMetrics.js'

const loadZoopPlusIndiaModule = async () => {
  try {
    return await import('./script.js')
  } catch {
    assert.fail('Expected ZoopPlus India scraper module at ./script.js')
  }
}

const officialCareersHtml = `
<!doctype html>
<html lang="en">
  <body>
    <main>
      <h1>Career | Join Our Team</h1>
      <p>Do Work That Matters. With People Who Care.</p>
      <a href="#open-positions">View Openings</a>
      <section>About ZOOP</section>
      <section>Why Join Us?</section>
    </main>
  </body>
</html>
`

const renderedCareersHtml = `
<!doctype html>
<html lang="en">
  <body>
    <main>
      <h1>Career | Join Our Team</h1>
      <p>Do Work That Matters. With People Who Care.</p>
      <a href="#open-positions">View Openings</a>
      <section>About ZOOP</section>
      <section>Why Join Us?</section>
      <a target="_blank" rel="noopener noreferrer" href="https://forms.gle/5UCs1YZiSugpu6La6">
        <div>
          <h3>ML Lead</h3>
          <div>
            <span>Zoop.one</span>
            <span>7+ Years experience</span>
          </div>
          <div>
            <span>Pune</span>
            <span>Full Time</span>
          </div>
        </div>
      </a>
      <a target="_blank" rel="noopener noreferrer" href="https://forms.gle/5UCs1YZiSugpu6La6">
        <div>
          <h3>Quality Analyst</h3>
          <div>
            <span>Zoop Solution</span>
            <span>4-6 Years experience</span>
          </div>
          <div>
            <span>Pune</span>
            <span>Full Time</span>
          </div>
        </div>
      </a>
    </main>
  </body>
</html>
`

const currentEmptyShellHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Career | Join Our Team</title>
  </head>
  <body>
    <main>
      <section>
        <h1>About ZOOP</h1>
        <p>Why Join Us?</p>
        <p>View Openings</p>
      </section>
      <footer>
        <p>Tower B, Panchsheel Business Park, Clover Park, Viman Nagar, Pune, Maharashtra 411014</p>
        <p>sales@zoop.one</p>
        <p>For any grievance related issues contact us at: grievance@zoop.one</p>
        <p>Join our journey today!</p>
        <p>Quagga Tech Pvt. Ltd.</p>
      </footer>
    </main>
  </body>
</html>
`

test('ZoopPlus India extracts rendered first-party role cards', async () => {
  const zoop = await loadZoopPlusIndiaModule()
  const cards = zoop.extractRenderedRoleCards(renderedCareersHtml)

  assert.deepEqual(cards, [
    {
      title: 'ML Lead',
      department: 'Zoop.one',
      experienceRequired: '7+ Years experience',
      city: 'Pune',
      employmentType: 'Full Time',
      applyUrl: 'https://forms.gle/5UCs1YZiSugpu6La6',
    },
    {
      title: 'Quality Analyst',
      department: 'Zoop Solution',
      experienceRequired: '4-6 Years experience',
      city: 'Pune',
      employmentType: 'Full Time',
      applyUrl: 'https://forms.gle/5UCs1YZiSugpu6La6',
    },
  ])
})

test('ZoopPlus India falls back to browser-rendered HTML when static fetch does not expose cards', async () => {
  const zoop = await loadZoopPlusIndiaModule()
  const requestedStaticUrls = []
  const requestedBrowserUrls = []

  const jobs = await zoop.createZoopPlusIndiaScraper().run({
    fetchHtml: async (url) => {
      requestedStaticUrls.push(url)
      return officialCareersHtml
    },
    fetchBrowserHtml: async (url) => {
      requestedBrowserUrls.push(url)
      return renderedCareersHtml
    },
    now: () => '2026-08-02T20:00:00.000Z',
  })

  assert.deepEqual(requestedStaticUrls, [zoop.CAREERS_URL])
  assert.deepEqual(requestedBrowserUrls, [zoop.CAREERS_URL])
  assert.equal(jobs.length, 2)
  assert.equal(jobs[0].company, 'ZoopPlus India')
  assert.equal(jobs[0].location, 'Pune, India')
  assert.equal(jobs[0].applyUrl, null)
  assert.equal(jobs[0].link, null)
  assert.equal(jobs[0].sourceUrl, null)
  assert.equal(jobs[0].nativeAdvertisedApplicationURL, 'https://forms.gle/5UCs1YZiSugpu6La6')
  assert.equal(jobs[0].scrapedAt, '2026-08-02T20:00:00.000Z')
  assert.equal(jobs[0].sourceNativeLocationText, 'Pune')
  assert.equal(jobs[0].jobDescription, null)
  assert.equal(jobs[0].sourceDetailComplete, false)
})

test('native cards normalize exact India worksites while preserving held role details', () => {
  const locations = ['Pune', 'Bengaluru', 'Remote', 'Pune, Singapore']
  const payload = { results: locations.map((location, index) => ({
    id: (index + 1).toString(16).padStart(32, '0'), modelId: profile.modelId,
    name: 'Engineer', published: 'published', query: [], folders: [], variations: {}, testRatio: 1,
    meta: { kind: 'data', lastPreviewUrl: '' }, createdDate: 1, lastUpdated: 2, firstPublished: 2,
    createdBy: 'fixture', lastUpdatedBy: 'fixture', rev: 'fixture',
    data: { experience: '2–4 years', jobCategory: 'Engineering', jobTitle: 'Engineer', location, team: 'Product', type: 'Full Time' },
  })) }
  const jobs = projectZoopNativeCards(payload)

  assert.deepEqual(jobs.map(job => job.location), ['Pune, India', 'Bengaluru, India', 'Remote', 'Pune, Singapore'])
  assert.deepEqual(jobs.map(job => job.country), ['India', 'India', null, null])
  assert.deepEqual(jobs.map(job => job.sourceCountryScopeUnresolved), [false, false, true, true])
  assert.deepEqual(jobs.map(job => job.sourceNativeLocationText), locations)
  assert.ok(jobs.every(job => job.jobDescription === null && job.postingDate === null && job.sourceDetailComplete === false
    && job.sourceAvailabilityVerified === false && job.sourceApplicationQualificationComplete === false && job.lifecycleCleanupAllowed === false
    && job.applyUrl === null && job.link === null && job.sourceUrl === null && job.companyCareerPage === profile.careerURL))
  const metrics = analyzePublishableJobs(jobs)
  assert.equal(metrics.indiaJobs.length, 2)
  assert.equal(metrics.eligibleJobs.length, 0)
  assert.equal(metrics.filterCounts.invalidUrl, 2)
})

test('ZoopPlus India returns an empty list for the current verified branded shell without role cards', async () => {
  const zoop = await loadZoopPlusIndiaModule()

  const jobs = await zoop.createZoopPlusIndiaScraper().run({
    fetchHtml: async () => currentEmptyShellHtml,
    fetchBrowserHtml: async () => currentEmptyShellHtml,
  })

  assert.deepEqual(jobs, [])
})
