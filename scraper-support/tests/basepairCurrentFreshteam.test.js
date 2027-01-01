import assert from 'node:assert/strict'
import test from 'node:test'

import { createCatalogScraper, getScraperCatalog } from '../providers/index.js'
import { reconcileBasepairRole } from '../../scraper/basepair/currentFreshteam.js'

const company = 'https://www.basepairtech.com/careers/'
const tenant = 'https://basepairtech.freshteam.com'
const id = 'AbCdEf012345'
const title = 'Software Developer'
const titleSlug = 'software-developer'
const role = tenant + '/jobs/' + id + '/' + titleSlug
const postingDate = '2023-09-18 15:02:18 UTC'
const description = 'Maintain the public service, improve alerting and respond to incidents. Document deployments and share service health updates with engineers.'
const branch = { name: 'Default - Head office', country_code: 'US', location: 'New York, United States of America' }

function posting({ preferred = 'Bengaluru, India | Porto, Portugal', visible = preferred, date = postingDate } = {}) {
  const job = {
    id: 123, unique_id: id, title, remote: true, preferred_remote_job_locations: preferred,
    description: '<p>' + description + '</p>', job_type: 2, closing_date: null, created_at: '2022-04-08T12:14:50.000Z',
  }
  const schema = {
    '@context': 'https://schema.org', '@type': 'JobPosting', title,
    url: tenant + '/jobs/' + id + '/' + encodeURIComponent(title),
    hiringOrganization: { name: 'Basepair' }, description: '&lt;p&gt;' + description + '&lt;/p&gt;',
    datePosted: date, remote: 'true', employmentType: 'FULL_TIME',
    jobLocation: { address: { addressCountry: 'United States of America' } },
  }
  const locationLine = visible ? 'Preferable Location(s): ' + visible : 'Remote'
  const html = `<script type="application/ld+json">${JSON.stringify(schema)}</script>
    <div id="job-details-header"><h1>${title}</h1>${locationLine} Work Type: Full Time
      <a href="#applicant-form">Apply Now</a>
    </div>
    <div class="job-details-content"><p>${description}</p>
      <div id="applicant-form"><h3>Submit Your Application</h3>
        <form method="post" action="/jobs/${id}/applicants"></form>
      </div>
    </div>`
  return { row: { job, branch, card: { url: role } }, html }
}

test('Basepair qualifies an explicit India remote worksite and preserves publication time', () => {
  const { row, html } = posting()
  const { job, nativeRole } = reconcileBasepairRole(row, html)
  assert.equal(job.country, 'India')
  assert.equal(job.city, 'Bengaluru')
  assert.equal(job.applyUrl, role + '#applicant-form')
  assert.equal(job.sourceDescription, description)
  assert.equal(job.postingDate, '2023-09-18T15:02:18.000Z')
  assert.equal(job.sourceNativeCreatedAt, row.job.created_at)
  assert.equal(job.lifecycleCleanupAllowed, false)
  assert.deepEqual(nativeRole.preferredRemoteWorksites, ['Bengaluru, India', 'Porto, Portugal'])
})

test('Basepair keeps unspecified remote worksites unresolved despite the default US branch', () => {
  const { row, html } = posting({ preferred: '' })
  const { job, nativeRole } = reconcileBasepairRole(row, html)
  assert.equal(job, null)
  assert.equal(nativeRole.defaultBranchCountry, 'US')
  assert.deepEqual(nativeRole.preferredRemoteWorksites, [])
})

test('Basepair rejects conflicting worksite labels, invalid dates and mismatched application paths', () => {
  const conflict = posting({ visible: 'London, United Kingdom' })
  assert.throws(() => reconcileBasepairRole(conflict.row, conflict.html), /remote preferences disagree/)
  const date = posting({ date: '2023-02-30 15:02:18 UTC' })
  assert.throws(() => reconcileBasepairRole(date.row, date.html), /posting date/)
  const { row, html } = posting()
  assert.throws(() => reconcileBasepairRole(row, html.replace('/' + id + '/applicants', '/other/applicants')), /application identity/)
})

test('Basepair registered runner stops when the careers handoff belongs to an inert widget', async () => {
  const provider = getScraperCatalog().find(entry => entry.source === 'basepair')
  const requested = []
  await assert.rejects(createCatalogScraper(provider).run({
    fetchImpl: async (url, init) => {
      requested.push(url)
      assert.equal(init.method, 'GET')
      assert.equal(init.redirect, 'manual')
      assert.equal(init.credentials, 'omit')
      const response = new Response(`<title>Careers - Basepair</title><link rel="canonical" href="${company}">
        <a href="mailto:careers@basepairtech.com">Careers contact</a>
        <template><div id="freshteam-widget"></div></template>`, { headers: { 'content-type': 'text/html' } })
      Object.defineProperty(response, 'url', { value: url })
      return response
    },
  }), /employer careers identity changed/)
  assert.deepEqual(requested, [company])
})
