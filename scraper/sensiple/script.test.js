import assert from 'node:assert/strict'
import test from 'node:test'

import {
  CAREERS_URL,
  JOBS_API_URL,
  createSensipleScraper,
  extractJobsApiUrl,
  normalizeJobPayload,
} from './script.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'

const FIXED_SCRAPED_AT = '2026-08-04T20:45:00.000Z'

const liveLikeCareersPageHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Careers at Sensiple | Join Our Team of Innovators</title>
    <link rel="canonical" href="https://www.sensiple.com/careers/">
  </head>
  <body>
    <h1>Explore opportunities at Sensiple and take the next step in your career.</h1>
    <h2>Current Openings</h2>
    <div id="jobListings">Loading jobs...</div>
    <script>
      function renderJobs(jobs) { return '<div id="desc-\${escapeHtml(job.ReqIntID)}"></div>'; }
      /* Load Jobs */
      fetch("https://www.sensiple.com/wp-admin/admin-ajax.php?action=sensiple_careers_jobs")
        .then(res => res.json())
        .then(result => {
          if (result.success && result.data.length > 0) {
            allJobs = result.data.map(normalizeJob);
            populateFilterOptions(allJobs);
            renderJobs(allJobs);
          }
        });
    </script>
  </body>
</html>
`

const jobsPayload = {
  success: true,
  data: [
    {
      ReqIntID: 'RQ00000112',
      ReqID: 'Job-0112',
      JobTitle: 'Business Development Executive',
      JobType: 'Experienced',
      Location: 'Chennai',
      TotalExp: '4 to 8 years',
      PrimarySkills: 'US Sales,Inside Sales,Cold Calling,Cloud Sales',
      Status: 'Active',
      Description:
        '<p><strong>Role:</strong> Business Development Executive</p><p>Work timings - US EST timings (6.30 PM to 3.30 AM IST)</p>',
    },
  ],
}

test('extractJobsApiUrl accepts the live double-quoted jobs fetch call', () => {
  assert.equal(extractJobsApiUrl(liveLikeCareersPageHtml), JOBS_API_URL)
})

test('run accepts the verified careers page when the jobs fetch uses double quotes', async () => {
  const jobs = await createSensipleScraper({
    now: () => FIXED_SCRAPED_AT,
  }).run({
    fetchText: async (url) => {
      assert.equal(url, CAREERS_URL)
      return liveLikeCareersPageHtml
    },
    fetchJson: async (url) => {
      assert.equal(url, JOBS_API_URL)
      return jobsPayload
    },
  })

  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].jobId, 'RQ00000112')
  assert.equal(jobs[0].title, 'Business Development Executive')
  assert.equal(jobs[0].link, 'https://www.sensiple.com/careers/#desc-RQ00000112')
  assert.equal(jobs[0].scrapedAt, FIXED_SCRAPED_AT)
})

test('Sensiple keeps requisitions published without the historical status and requisition fields', async () => {
  const aiEngineer = {
    ReqIntID: 'RQ00000198', JobTitle: 'AI Engineer', Location: '', TotalExp: '2 Yrs',
    Description: '<p>Job Title: AI Engineer<br>Location: Chennai<br>Job description Build and evaluate enterprise conversational AI systems.</p>',
  }
  const jobs = await createSensipleScraper().run({
    fetchText: async () => liveLikeCareersPageHtml,
    fetchJson: async () => ({ success: true, data: [aiEngineer] }),
  })
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].requisitionId, 'RQ00000198')
  assert.equal(jobs[0].location, 'Chennai, India')
  assert.equal(jobs[0].sourceUrl, CAREERS_URL + '#desc-RQ00000198')
  assert.equal(jobs[0].applyUrl, CAREERS_URL)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)

  assert.equal(normalizeJobPayload({ ...aiEngineer, Location: 'Austin, Texas' }), null)
  assert.equal(normalizeJobPayload({ ...aiEngineer, Description: '<p>Customers and offices in Chennai.</p>' }), null)
  assert.equal(normalizeJobPayload({ ...aiEngineer, JobTitle: 'Different role' }), null)
})

test('Sensiple leaves a foreign or application action unrequested even when it is embedded in the careers page', async () => {
  const scraper = createSensipleScraper()
  for (const url of [JOBS_API_URL.replace('www.sensiple.com', 'other.example'), JOBS_API_URL.replace('_jobs', '_apply')]) {
    await assert.rejects(scraper.run({
      fetchText: async () => liveLikeCareersPageHtml.replace(JOBS_API_URL, url),
      fetchJson: async () => assert.fail('Only the verified list action may be read'),
    }), /trusted jobs payload URL/)
  }
})

test('Sensiple stops on a terminal listing denial after its publisher read', async () => {
  const calls = []
  await assert.rejects(createSensipleScraper().run({
    fetchImpl: async (url, init) => {
      calls.push(url)
      assert.equal(init.method, 'GET')
      assert.equal(init.redirect, 'manual')
      const response = new Response(url === CAREERS_URL ? liveLikeCareersPageHtml : null, {
        status: url === CAREERS_URL ? 200 : 403, headers: { 'content-type': 'text/html' },
      })
      Object.defineProperty(response, 'url', { value: url })
      return response
    },
  }), { httpStatus: 403, abortRetries: true })
  assert.deepEqual(calls, [CAREERS_URL, JOBS_API_URL])
})
