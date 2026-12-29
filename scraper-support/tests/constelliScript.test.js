import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../utils/inventoryEvidence.js'
const careersHtml = `
  <div class="job-card">
    <button class='accordion'>Senior Software Engineer<span class='toggle-icon'>+</span></button>
    <div class='panel'><div class='job-desc'>
      <h4>About the Role</h4><p>Build high-throughput, real-time data applications.</p>
      <h4>Employee Status and Commitments</h4><p>Full-time position based in Bangalore.</p>
    </div></div>
  </div>
  <div class="job-card">
    <button class='accordion'>Senior RF Design Engineer<span class='toggle-icon'>+</span></button>
    <div class='panel'><div class='job-desc'>
      <p>Design RF and microwave hardware subsystems.</p>
      <p>Permanent full-time position located at our Hyderabad office.</p>
    </div></div>
  </div>
`

const loadConstelliModule = async () => {
  try {
    return await import('../../scraper/constelli/script.js')
  } catch {
    return null
  }
}

test('extractJobCards maps public Constelli role cards with India locations', async () => {
  const constelli = await loadConstelliModule()
  assert.ok(constelli, 'Constelli scraper module must exist')

  const jobs = constelli.extractJobCards(careersHtml)

  assert.deepEqual(jobs, [
    {
      title: 'Senior Software Engineer',
      company: 'Constelli Signals Private Limited',
      department: null,
      location: 'Bangalore, India',
      city: 'Bangalore',
      country: 'India',
      jobId: 'senior-software-engineer',
      requisitionId: 'senior-software-engineer',
      sourceUrl: 'https://www.constelli.com/careers/',
      applyUrl: 'https://www.constelli.com/careers/',
      employmentType: 'Full-time',
      experienceRequired: null,
      minimumQualification: null,
      preferredQualification: null,
      requiredSkills: [],
      postingDate: null,
      closingDate: null,
      jobDescription: 'About the Role Build high-throughput, real-time data applications. Employee Status and Commitments Full-time position based in Bangalore.',
      remoteStatus: 'On-site',
      compensation: null,
    },
    {
      title: 'Senior RF Design Engineer',
      company: 'Constelli Signals Private Limited',
      department: null,
      location: 'Hyderabad, India',
      city: 'Hyderabad',
      country: 'India',
      jobId: 'senior-rf-design-engineer',
      requisitionId: 'senior-rf-design-engineer',
      sourceUrl: 'https://www.constelli.com/careers/',
      applyUrl: 'https://www.constelli.com/careers/',
      employmentType: 'Full-time',
      experienceRequired: null,
      minimumQualification: null,
      preferredQualification: null,
      requiredSkills: [],
      postingDate: null,
      closingDate: null,
      jobDescription: 'Design RF and microwave hardware subsystems. Permanent full-time position located at our Hyderabad office.',
      remoteStatus: 'On-site',
      compensation: null,
    },
  ])
})

test('run fetches the official Constelli careers page and decorates runner fields', async () => {
  const constelli = await loadConstelliModule()
  assert.ok(constelli, 'Constelli scraper module must exist')

  const jobs = await constelli.createConstelliScraper().run({
    fetchText: async (url) => {
      assert.equal(url, constelli.CAREERS_URL)
      return careersHtml
    },
  })

  assert.equal(jobs.length, 2)
  assert.equal(jobs[0].source, 'constelli')
  assert.equal(jobs[0].link, 'https://www.constelli.com/careers/')
  assert.equal(typeof jobs[0].scrapedAt, 'string')
})

test('extractJobCards retains Constelli roles whose official card omits a city', async () => {
  const constelli = await loadConstelliModule()
  assert.ok(constelli, 'Constelli scraper module must exist')

  const jobs = constelli.extractJobCards(`
    <div class="job-card">
      <button class='accordion'>Systems Engineer<span class='toggle-icon'>+</span></button>
      <div class='panel'><div class='job-desc'><p>Build real-time systems.</p></div></div>
    </div>
  `)

  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].title, 'Systems Engineer')
  assert.equal(jobs[0].location, 'India')
  assert.equal(jobs[0].city, null)
})

test('Constelli’s current Keka path verifies one public role and keeps unresolved location and wider coverage held', async () => {
  const constelli = await loadConstelliModule()
  const official = constelli.CAREERS_URL
  const native = 'https://constelli.keka.com/careers/'
  const identifier = '5a26b171-4df9-48c2-9895-f7d7c695c964'
  const document = `https://constelli.keka.com/ats/documents/${identifier}/careerportal/a0f53622398843ed8a0f8b673e23c055.html`
  const renderer = `${native}api/embedjobs/js/${identifier}`
  const account = `${native}api/organization/default/careerportalinfo`
  const active = `${native}api/embedjobs/default/active/${identifier}`
  const detail = `${native}jobdetails/101`
  const description = '<h1>Responsibilities</h1><p>Maintain public business reports and collaborate with the reporting team.</p>'
  const rows = [{ id: 101, title: 'Reporting Analyst', description, publishedOn: '2026-12-20T05:20:00Z', jobType: 2,
    jobLocations: [{ id: 1, city: 'Hyderabad', state: 'Telangana', countryCode: 'IN', countryName: 'India' }] },
  { id: 102, title: 'Technical Writer', description, publishedOn: '2026-12-20T05:20:00Z', jobLocations: [] }]
  const pages = new Map([
    [official, [`<html><head><title>Careers - Constelli</title><link rel="canonical" href="${official}"></head><body>
      <p>Constelli Signals Private Limited</p><a href="${native}">Open Constelli Careers in a new tab</a></body></html>`, 'text/html']],
    [native, [`<html><script>fetch('${document}')</script></html>`, 'text/html']],
    [document, [`<html><script>window.khConfig = {identifier:'${identifier}', domain:'${native}'}</script>
      <script src="${renderer}"></script></html>`, 'text/html']],
    [renderer, ['api/organization/${portalName}/careerportalinfo api/embedjobs/${portalName}/active/ khConfig.identifier job.jobLocations jobdetails/', 'text/js']],
    [account, [JSON.stringify({ name: 'Constelli', shortName: 'Constelli', careersPortalDomain: 'constelli.keka.com',
      jobListingSetting: { jobFields: ['jobType', 'location', 'experience', 'dateOfPosting'] } }), 'application/json']],
    [active, [JSON.stringify(rows), 'application/json']],
    [detail, [`<html><body><h1>Reporting Analyst</h1><div class="job-description-container">${description}</div>
      <button id="apply-job" selectedjobid="101" selectedjobtitle="Reporting Analyst">Apply for this job</button></body></html>`, 'text/html']],
  ])
  const calls = []
  const jobs = await constelli.run({
    now: () => '2026-12-29T12:00:00Z',
    async fetchImpl(url, init) {
      calls.push(url)
      assert.deepEqual([init.method, init.redirect, init.credentials], ['GET', 'manual', 'omit'])
      assert(pages.has(url))
      const [body, type] = pages.get(url)
      return Object.defineProperty(new Response(body, { headers: { 'content-type': type } }), 'url', { value: url })
    },
  })

  assert.deepEqual(calls, [official, native, document, renderer, account, active, detail, active])
  assert.deepEqual(jobs.map(job => [job.jobId, job.country, job.applyUrl]), [['101', 'India', detail]])
  assert.deepEqual(jobs.nativeCollectionEvidence.heldRoles, [{ id: '102', reason: 'native-work-country-unresolved' }])
  assert.equal(jobs.nativeCollectionEvidence.closingRosterReconciled, true)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})
