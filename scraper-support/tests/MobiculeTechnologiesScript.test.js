import assert from 'node:assert/strict'
import test from 'node:test'

const careersHtml = `
<!doctype html>
<html>
  <head><title>Join Us | Careers At Mobicule Technologies</title></head>
  <body>
    <h3>Where Innovation Meets Opportunity</h3>
    <a href="https://mobicule.zohorecruit.com/jobs/Careers">Explore opportunities</a>
  </body>
</html>
`

const jobsPayload = {
  code: 'success',
  data: [
    {
      id: '1001',
      Posting_Title: 'Programmer Analyst - Android',
      Job_Opening_Name: 'Programmer Analyst - Android',
      City: 'Mumbai / Pune',
      State: 'Maharashtra',
      Country: 'India',
      Job_Type: 'Full-time',
      Work_Experience: '3-5 years',
      Job_Description: 'Build and ship Android applications.',
      $url: 'https://mobicule.zohorecruit.com/jobs/Careers/1001/programmer-analyst-android',
    },
  ],
}

const loadScriptModule = async () => {
  try {
    return await import('../../scraper/mobiculetechnologies/script.js')
  } catch {
    assert.fail('Expected Mobicule Technologies scraper module at ../../scraper/mobiculetechnologies/script.js')
  }
}

test('Mobicule Technologies validates the verified careers page and normalizes India jobs from the public Zoho payload', async () => {
  const mobicule = await loadScriptModule()

  assert.equal(mobicule.hasOfficialCareersSignal(careersHtml), true)
  assert.equal(mobicule.extractIndiaJobs(jobsPayload).length, 1)

  const jobs = await mobicule.run({
    fetchText: async () => careersHtml,
    fetchJson: async () => jobsPayload,
    now: () => '2026-07-18T00:00:00.000Z',
  })

  assert.deepEqual(jobs, [
    {
      title: 'Programmer Analyst - Android',
      company: 'Mobicule Technologies',
      location: 'Mumbai / Pune, Maharashtra, India',
      city: 'Mumbai / Pune',
      state: 'Maharashtra',
      country: 'India',
      jobId: '1001',
      requisitionId: '1001',
      sourceUrl: 'https://mobicule.zohorecruit.com/jobs/Careers/1001/programmer-analyst-android',
      applyUrl: 'https://mobicule.zohorecruit.com/jobs/Careers/1001/programmer-analyst-android',
      employmentType: 'Full-time',
      experienceRequired: '3-5 years',
      description: 'Build and ship Android applications.',
      link: 'https://mobicule.zohorecruit.com/jobs/Careers/1001/programmer-analyst-android',
      source: 'mobiculetechnologies',
      scrapedAt: '2026-07-18T00:00:00.000Z',
    },
  ])
})

test('Mobicule Technologies validates the current greytHR company, published feed, locations, and job detail', async () => {
  const mobicule = await loadScriptModule()
  const firstParty = careersHtml.replace('https://mobicule.zohorecruit.com/jobs/Careers', mobicule.CAREERS_PORTAL_URL)
  const job = {
    id: 'f36fda6b-36a7-4c23-abf1-ba5778938c90', title: 'Business Analyst', req_id: '1011',
    slug: 'business-analyst', locations: ['1'], job_type: 'Full-time',
  }
  const expectedUrl = `${mobicule.CAREERS_PORTAL_URL}business-analyst`
  const responses = new Map([
    [mobicule.COMPANY_API_URL, { company_name: 'MOBICULE TECHNOLOGIES PRIVATE LIMITED' }],
    [mobicule.FILTERS_API_URL, { category: [{ name: 'Location', values: [{ id: '1', name: 'Mumbai' }] }] }],
    [mobicule.CAREERS_API_URL, { data: [job] }],
    [`${mobicule.DETAIL_API_ROOT}business-analyst/`, {
      job_status: 'published', job: { ...job, apply_url: expectedUrl,
        description: '<p>Analyze business requirements.</p>', published_on_career_page: '2026-09-30T06:50:13Z' },
    }],
  ])
  assert.equal(mobicule.hasCurrentCareersSignal(firstParty), true)
  assert.equal(mobicule.hasCurrentCareersSignal(firstParty.replace('<a href=', '<a hidden href=')), false)
  const jobs = await mobicule.run({
    fetchText: async url => url === mobicule.CAREERS_URL ? firstParty : '<title>Jobs at MOBICULE TECHNOLOGIES PRIVATE LIMITED</title>',
    fetchJson: async url => responses.get(url),
    now: () => '2026-10-03T00:00:00.000Z',
  })
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].title, 'Business Analyst')
  assert.equal(jobs[0].location, 'Mumbai, India')
  assert.equal(jobs[0].sourceUrl, expectedUrl)
  assert.equal(jobs[0].postingDate, '2026-09-30')
  responses.set(mobicule.FILTERS_API_URL, { category: [{ name: 'Location', values: [{ id: '1', name: 'Unknown' }] }] })
  await assert.rejects(mobicule.run({
    fetchText: async url => url === mobicule.CAREERS_URL ? firstParty : '<title>Jobs at MOBICULE TECHNOLOGIES PRIVATE LIMITED</title>',
    fetchJson: async url => responses.get(url),
  }), /geography is unverified/i)
})

test('Mobicule retains a native on-hold slug conflict and qualifies the independent Bangalore detail', async () => {
  const mobicule = await loadScriptModule()
  const firstParty = careersHtml.replace('https://mobicule.zohorecruit.com/jobs/Careers', mobicule.CAREERS_PORTAL_URL)
  const listedManager = {
    id: '20300000-4400-4f00-aa00-a00000000003', slug: 'project-manager', title: 'Project Manager',
    req_id: 1079, locations: ['26'], job_type: 'Full-time',
  }
  const business = {
    id: 'f36fda6b-36a7-4c23-abf1-ba5778938c90', slug: 'business-development-executive', title: 'Business Development Executive',
    req_id: 1041, locations: ['1', '3', '4'], job_type: 'Full-time',
  }
  const managerDetail = { job_status: 'on_hold', job: { ...listedManager,
    id: '8e6aebc1-6e21-4774-bef7-961a3ef366b0', req_id: 1010, locations: ['1'],
    published_on_career_page: null, apply_url: mobicule.CAREERS_PORTAL_URL + listedManager.slug,
    description: '<p>Previous job criteria.</p>',
  } }
  const filterValues = [{ id: '1', name: 'Mumbai' }, { id: '3', name: 'Chennai' },
    { id: '4', name: 'Bangalore' }, { id: '26', name: 'Pune' }]
  const responses = new Map([
    [mobicule.COMPANY_API_URL, { company_name: 'MOBICULE TECHNOLOGIES PRIVATE LIMITED' }],
    [mobicule.FILTERS_API_URL, { category: [{ name: 'Location', values: filterValues }] }],
    [mobicule.CAREERS_API_URL, { data: [listedManager, business] }],
    [`${mobicule.DETAIL_API_ROOT}${listedManager.slug}/`, managerDetail],
    [`${mobicule.DETAIL_API_ROOT}${business.slug}/`, { job_status: 'published', job: {
      ...business, apply_url: mobicule.CAREERS_PORTAL_URL + business.slug, description: '<p>Develop partnerships and qualify client opportunities.</p>',
      published_on_career_page: '2026-12-08T11:59:01.812170Z',
    } }],
  ])
  const options = { fetchText: async url => url === mobicule.CAREERS_URL ? firstParty : '<title>Jobs at MOBICULE TECHNOLOGIES PRIVATE LIMITED</title>',
    fetchJson: async url => { assert(responses.has(url)); return responses.get(url) } }
  const jobs = await mobicule.run(options)
  assert.deepEqual(jobs.map(role => [role.title, role.location, role.atsPlatform]), [['Business Development Executive', 'Mumbai, Chennai, Bangalore, India', 'greythr']])
  assert.deepEqual(jobs.nativeCollectionEvidence.heldNativeRecords, [{ slug: listedManager.slug,
    listedJobId: listedManager.id, detailJobId: managerDetail.job.id, reason: 'native-slug-resolves-to-different-on-hold-requisition' }])
  assert.equal(jobs.nativeCollectionEvidence.nativeDetails.length, 2)
  assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)

  managerDetail.job_status = 'published'
  await assert.rejects(mobicule.run(options), /greytHR detail changed: project-manager/)
  managerDetail.job_status = 'on_hold'
  filterValues[2].name = 'Bangalore, United States'
  await assert.rejects(mobicule.run(options), /geography is unverified/)
})

test('Mobicule stops at the denied greytHR filter read', async () => {
  const mobicule = await loadScriptModule()
  const firstParty = careersHtml.replace('https://mobicule.zohorecruit.com/jobs/Careers', mobicule.CAREERS_PORTAL_URL)
  const calls = []
  await assert.rejects(mobicule.run({
    fetchText: async url => url === mobicule.CAREERS_URL ? firstParty : '<title>Jobs at MOBICULE TECHNOLOGIES PRIVATE LIMITED</title>',
    fetchJson: async url => {
      calls.push(url)
      if (url === mobicule.COMPANY_API_URL) return { company_name: 'MOBICULE TECHNOLOGIES PRIVATE LIMITED' }
      throw Object.assign(new Error('HTTP 403'), { status: 403 })
    },
  }), error => error.status === 403)
  assert.deepEqual(calls, [mobicule.COMPANY_API_URL, mobicule.FILTERS_API_URL])
})
