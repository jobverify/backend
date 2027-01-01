import assert from 'node:assert/strict'
import test from 'node:test'

import { buildHttpError } from '../utils/fetch.js'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'
import { normalizeScrapedJob } from '../utils/normalizeScrapedJob.js'
import { readSourceObservationEvidence } from '../utils/sourceObservationEvidence.js'

const loadInctureModule = async () => {
  try {
    return await import('../../scraper/incture/script.js')
  } catch {
    assert.fail('Expected Incture scraper module at ../../scraper/incture/script.js')
  }
}

const officialCareersHtml = `
  <!doctype html>
  <html lang="en">
    <head>
      <title>Careers | Incture</title>
      <link rel="canonical" href="https://incture.com/careers/">
    </head>
    <body>
      <main>
        <h1>Careers at Incture</h1>
        <p>Shape digital innovation with our global teams.</p>
        <a href="https://incture.zohorecruit.com/jobs/Careers">View Open Roles</a>
      </main>
    </body>
  </html>
`

const officialPortalHtml = `
  <!doctype html>
  <html lang="en">
    <head>
      <title>Jobs at Incture</title>
      <meta property="og:url" content="https://incture.zohorecruit.com/jobs/Careers">
    </head>
    <body>
      <input type="hidden" id="pageJson" value="{}">
      <input type="hidden" id="moduleMeta" value="[]">
      <input type="hidden" id="jobs" value="[]">

      <article class="job-card">
        <h2>
          <a href="https://incture.zohorecruit.com/jobs/Careers/90010000000012345/Senior-Software-Engineer?source=CareerSite">
            Senior Software Engineer
          </a>
        </h2>
        <p>Location: Bengaluru, India</p>
        <a href="https://incture.zohorecruit.com/jobs/Careers/90010000000012345/Senior-Software-Engineer?source=CareerSite">Apply</a>
        <section>
          <h3>Job Description</h3>
          <p>Build SAP commerce integrations for enterprise retail clients.</p>
        </section>
      </article>

      <article class="job-card">
        <h2>
          <a href="https://incture.zohorecruit.com/jobs/Careers/90010000000012346/Associate-Consultant?source=CareerSite">
            Associate Consultant
          </a>
        </h2>
        <p>Location: Mysuru</p>
        <a href="https://incture.zohorecruit.com/jobs/Careers/90010000000012346/Associate-Consultant?source=CareerSite">Apply</a>
        <section>
          <h3>Job Description</h3>
          <p>Support rollout and application managed services projects.</p>
        </section>
      </article>

      <article class="job-card">
        <h2>
          <a href="https://incture.zohorecruit.com/jobs/Careers/90010000000012347/US-Sales-Director?source=CareerSite">
            US Sales Director
          </a>
        </h2>
        <p>Location: Austin, United States</p>
        <a href="https://incture.zohorecruit.com/jobs/Careers/90010000000012347/US-Sales-Director?source=CareerSite">Apply</a>
        <section>
          <h3>Job Description</h3>
          <p>Lead public-sector sales strategy in North America.</p>
        </section>
      </article>
    </body>
  </html>
`

const nonIndiaPortalHtml = officialPortalHtml
  .replace('Location: Bengaluru, India', 'Location: Austin, United States')
  .replace('Location: Mysuru', 'Location: Berlin, Germany')

test('Incture constants stay pinned to the official careers surfaces and portal markers', async () => {
  const incture = await loadInctureModule()

  assert.equal(incture.CAREERS_URL, 'https://incture.com/careers/')
  assert.equal(incture.CAREERS_PORTAL_URL, 'https://incture.zohorecruit.com/jobs/Careers')
  assert.equal(incture.hasOfficialCareersSignal(officialCareersHtml), true)
  assert.equal(incture.hasOfficialPortalSignal(officialPortalHtml), true)
})

test('extractIndiaJobs returns zero-or-more India job summaries from representative Incture Zoho HTML', async () => {
  const incture = await loadInctureModule()

  assert.deepEqual(incture.extractIndiaJobs(officialPortalHtml), [
    {
      title: 'Senior Software Engineer',
      company: 'Incture',
      department: null,
      location: 'Bengaluru, India',
      city: 'Bangalore',
      country: 'India',
      jobId: '90010000000012345',
      requisitionId: '90010000000012345',
      sourceUrl: 'https://incture.zohorecruit.com/jobs/Careers/90010000000012345/Senior-Software-Engineer?source=CareerSite',
      applyUrl: 'https://incture.zohorecruit.com/jobs/Careers/90010000000012345/Senior-Software-Engineer?source=CareerSite',
      employmentType: null,
      experienceRequired: null,
      minimumQualification: null,
      preferredQualification: null,
      requiredSkills: [],
      postingDate: null,
      closingDate: null,
      jobDescription: 'Build SAP commerce integrations for enterprise retail clients.',
    },
    {
      title: 'Associate Consultant',
      company: 'Incture',
      department: null,
      location: 'Mysuru',
      city: 'Mysuru',
      country: 'India',
      jobId: '90010000000012346',
      requisitionId: '90010000000012346',
      sourceUrl: 'https://incture.zohorecruit.com/jobs/Careers/90010000000012346/Associate-Consultant?source=CareerSite',
      applyUrl: 'https://incture.zohorecruit.com/jobs/Careers/90010000000012346/Associate-Consultant?source=CareerSite',
      employmentType: null,
      experienceRequired: null,
      minimumQualification: null,
      preferredQualification: null,
      requiredSkills: [],
      postingDate: null,
      closingDate: null,
      jobDescription: 'Support rollout and application managed services projects.',
    },
  ])
})

test('run validates the official careers page before fetching and decorating Incture India jobs', async () => {
  const incture = await loadInctureModule()
  const requestedUrls = []

  const jobs = await incture.createInctureScraper({ maxJobs: 1 }).run({
    fetchText: async (url) => {
      requestedUrls.push(url)
      if (url === incture.CAREERS_URL) return officialCareersHtml
      if (url === incture.CAREERS_PORTAL_URL) return officialPortalHtml
      throw new Error(`Unexpected URL: ${url}`)
    },
    now: () => '2026-07-09T00:00:00.000Z',
  })

  assert.deepEqual(requestedUrls, [
    incture.CAREERS_URL,
    incture.CAREERS_PORTAL_URL,
  ])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].source, 'incture')
  assert.equal(
    jobs[0].link,
    'https://incture.zohorecruit.com/jobs/Careers/90010000000012345/Senior-Software-Engineer?source=CareerSite',
  )
  assert.equal(jobs[0].scrapedAt, '2026-07-09T00:00:00.000Z')
})

test('legacy Incture markup without India cards cannot verify an empty inventory', async () => {
  const incture = await loadInctureModule()

  const jobs = await incture.createInctureScraper().run({
    fetchText: async (url) => {
      if (url === incture.CAREERS_URL) return officialCareersHtml
      if (url === incture.CAREERS_PORTAL_URL) return nonIndiaPortalHtml
      throw new Error(`Unexpected URL: ${url}`)
    },
    now: () => '2026-09-14T00:00:00.000Z',
  })

  const inventoryEvidence = readInventoryEvidence(jobs)

  assert.deepEqual(jobs, [])
  assert.equal(inventoryEvidence?.status, 'coverage-gap')
  assert.equal(inventoryEvidence?.reportedTotal, null)
  assert.equal(inventoryEvidence?.indiaFacetCount, null)
})

const zohoRecord = {
  id: '90010000000012345', Posting_Title: 'Senior Software Engineer', Publish: true, Is_Locked: false,
  Country: 'India', City: 'Bengaluru', State: 'Karnataka', Date_Opened: '2026-09-10',
  Job_Description: '<p>Build inventory integrations for enterprise retail clients.</p>',
}
const zohoMeta = {
  list_url: 'https://incture.zohorecruit.com/jobs/Careers', page_name: 'Careers', source: 'CareerSite',
  page_id: '637404000000366640',
  org_info: { id: '637404000000366498', company_name: 'Incture Technologies', website: 'incture.com' },
}
const attributeJSON = value => JSON.stringify(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
const zohoPortal = rows => {
  return nonIndiaPortalHtml
    .replace('<input type="hidden" id="jobs" value="[]">', `<input id="jobs" type="hidden" value="${attributeJSON(rows)}">`)
    .replace('<input type="hidden" id="pageJson"', `<input id="meta" type="hidden" value="${attributeJSON(zohoMeta)}"><input type="hidden" id="pageJson"`)
    .replace(/<article\b[\s\S]*?<\/article>/g, '')
}
const zohoDetail = (row, roleUrl, { record = row, meta = zohoMeta } = {}) => {
  const detail = JSON.stringify([record]).replaceAll('\\', '\\\\').replaceAll("'", "\\'").replaceAll('<', '\\x3c')
  return `<title>Incture Technologies - ${row.Posting_Title} in ${row.City || ''}</title>
    <meta property="og:url" content="${roleUrl}">
    <script>var jobs = JSON.parse('${detail}'); var meta = ${JSON.stringify({ ...meta, detail_url: roleUrl })};</script>`
}

test('Incture retains India vacancies whose reconciled roster and role page omit their description', async () => {
  const incture = await loadInctureModule()
  const detailPath = incture.CAREERS_PORTAL_URL + '/' + zohoRecord.id
  const roleUrl = detailPath + '/Senior-Software-Engineer?source=CareerSite'
  const unknownDescription = { ...zohoRecord, id: '90010000000012346', Posting_Title: 'Associate Lead', Job_Description: null }
  const heldPath = incture.CAREERS_PORTAL_URL + '/' + unknownDescription.id
  const inactive = { ...zohoRecord, id: '90010000000012347', Publish: false }
  const requests = []
  const jobs = await incture.run({ now: () => '2026-09-14T00:00:00.000Z', fetchText: async (url, options = {}) => {
    requests.push([url, options.cache])
    if (url === incture.CAREERS_URL) return officialCareersHtml
    if (url === incture.CAREERS_PORTAL_URL) return zohoPortal([zohoRecord, unknownDescription, inactive])
    if (url === detailPath) return zohoDetail(zohoRecord, roleUrl)
    if (url === heldPath) return zohoDetail(unknownDescription, heldPath)
    assert.fail('Unexpected URL ' + url)
  } })
  assert.deepEqual(requests, [
    [incture.CAREERS_URL, undefined], [incture.CAREERS_PORTAL_URL, undefined], [detailPath, undefined], [heldPath, undefined],
    [incture.CAREERS_PORTAL_URL, 'no-store'], [incture.CAREERS_URL, 'no-store'],
  ])
  assert.equal(jobs.length, 2)
  assert.equal(jobs[0].postingDate, zohoRecord.Date_Opened)
  assert.equal(jobs[0].link, roleUrl)
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(normalizeScrapedJob(jobs[0]).workArrangement, null)
  assert.equal(jobs[1].jobId, unknownDescription.id)
  assert.equal(jobs[1].country, 'India')
  assert.equal(jobs[1].applyUrl, heldPath)
  assert.equal(jobs[1].postingDate, unknownDescription.Date_Opened)
  assert.equal(jobs[1].sourceDescription, null)
  assert.equal(jobs[1].sourceDetailComplete, false)
  assert.equal(jobs[1].sourceDetailFailureKind, 'missing-description')
  assert.equal(jobs[1].preserveExistingSourceContent, true)
  assert.equal(jobs.nativeCollectionEvidence.verifiedRoleDetails, 2)
  assert.equal(jobs.nativeCollectionEvidence.qualifiedPartialJobs, 1)
  assert.deepEqual(jobs.nativeCollectionEvidence.held, [{ id: unknownDescription.id, sourceUrl: heldPath, reason: 'native-description-unavailable' }])
  assert.equal(readSourceObservationEvidence(jobs, 'incture').observedVacancyCount, 2)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'complete-inventory')
  assert.equal(evidence.listingComplete, true)
  assert.equal(evidence.indiaFacetCount, 2)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.ok(jobs.every(job => job.sourceListingComplete && !job.sourceScopeComplete))
})

test('Incture honors a zero job cap without declaring a complete returned roster', async () => {
  const incture = await loadInctureModule()
  const roleUrl = incture.CAREERS_PORTAL_URL + '/' + zohoRecord.id
  const jobs = await incture.run({ maxJobs: 0, now: () => '2026-09-14T00:00:00.000Z', fetchText: async url => {
    if (url === incture.CAREERS_URL) return officialCareersHtml
    if (url === incture.CAREERS_PORTAL_URL) return zohoPortal([zohoRecord])
    assert.equal(url, roleUrl)
    return zohoDetail(zohoRecord, roleUrl)
  } })
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Incture holds a role when the detail omits a description still published in the roster', async () => {
  const incture = await loadInctureModule()
  const roleUrl = incture.CAREERS_PORTAL_URL + '/' + zohoRecord.id
  const jobs = await incture.run({ now: () => '2026-09-14T00:00:00.000Z', fetchText: async url => {
    if (url === incture.CAREERS_URL) return officialCareersHtml
    if (url === incture.CAREERS_PORTAL_URL) return zohoPortal([zohoRecord])
    assert.equal(url, roleUrl)
    return zohoDetail(zohoRecord, roleUrl, { record: { ...zohoRecord, Job_Description: null } })
  } })

  assert.deepEqual(jobs, [])
  assert.deepEqual(jobs.nativeCollectionEvidence.held, [{ id: zohoRecord.id, sourceUrl: roleUrl,
    reason: 'native-detail-description-disagrees-with-listing' }])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Incture withholds roles removed or changed at closing and keeps an unchanged verified role', async () => {
  const incture = await loadInctureModule()
  const other = { ...zohoRecord, id: '90010000000012346', Posting_Title: 'Associate Lead', Job_Description: null }
  const removed = { ...zohoRecord, id: '90010000000012347', Posting_Title: 'Software Engineer' }
  const rows = [zohoRecord, other, removed]
  const closing = [zohoRecord, { ...other, Is_Locked: true }]
  const jobs = await incture.run({ now: () => '2026-09-14T00:00:00.000Z', fetchText: async (url, options = {}) => {
    if (url === incture.CAREERS_URL) return officialCareersHtml
    if (url === incture.CAREERS_PORTAL_URL) return zohoPortal(options.cache === 'no-store' ? closing : rows)
    const row = rows.find(row => url === incture.CAREERS_PORTAL_URL + '/' + row.id)
    assert.ok(row)
    return zohoDetail(row, url)
  } })

  assert.deepEqual(jobs.map(job => job.jobId), [zohoRecord.id])
  assert.equal(jobs.nativeCollectionEvidence.closingInventoryMatches, false)
  assert.deepEqual(jobs.nativeCollectionEvidence.held.map(row => [row.id, row.reason]), [
    [other.id, 'native-posting-changed-during-collection'], [removed.id, 'native-posting-changed-during-collection'],
  ])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('Incture uses the verified role description when the roster omits it', async () => {
  const incture = await loadInctureModule()
  const listed = { ...zohoRecord, Job_Description: null, Remote_Job: true }
  const role = { ...zohoRecord, Remote_Job: true }
  const roleUrl = incture.CAREERS_PORTAL_URL + '/' + role.id
  const jobs = await incture.run({ now: () => '2026-09-14T00:00:00.000Z', fetchText: async url => {
    if (url === incture.CAREERS_URL) return officialCareersHtml
    if (url === incture.CAREERS_PORTAL_URL) return zohoPortal([listed])
    assert.equal(url, roleUrl)
    return zohoDetail(role, roleUrl)
  } })

  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceDescription, role.Job_Description)
  assert.equal(jobs[0].remoteStatus, 'Remote')
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
})

test('Incture holds a conflicting native detail while keeping the other verified role', async () => {
  const incture = await loadInctureModule()
  const other = { ...zohoRecord, id: '90010000000012346', Posting_Title: 'Associate Lead' }
  const roleUrl = incture.CAREERS_PORTAL_URL + '/' + zohoRecord.id
  const otherUrl = incture.CAREERS_PORTAL_URL + '/' + other.id
  for (const mismatch of [
    { record: { ...other, Country: 'United States' } },
    { meta: { ...zohoMeta, org_info: { ...zohoMeta.org_info, id: '90010000000054321' } } },
  ]) {
    const jobs = await incture.run({ now: () => '2026-09-14T00:00:00.000Z', fetchText: async url => {
      if (url === incture.CAREERS_URL) return officialCareersHtml
      if (url === incture.CAREERS_PORTAL_URL) return zohoPortal([zohoRecord, other])
      if (url === roleUrl) return zohoDetail(zohoRecord, roleUrl)
      assert.equal(url, otherUrl)
      return zohoDetail(other, otherUrl, mismatch)
    } })

    assert.deepEqual(jobs.map(job => job.jobId), [zohoRecord.id])
    assert.deepEqual(jobs.nativeCollectionEvidence.held, [{ id: other.id, reason: 'native-detail-unverified' }])
    assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  }
})

test('Incture retains verified roles when a listed detail returns 404 or 410', async () => {
  const incture = await loadInctureModule()
  const missing = { ...zohoRecord, id: '90010000000012346', Posting_Title: 'Associate Lead' }
  const roleUrl = incture.CAREERS_PORTAL_URL + '/' + zohoRecord.id
  const missingUrl = incture.CAREERS_PORTAL_URL + '/' + missing.id

  for (const status of [404, 410]) {
    const jobs = await incture.run({ now: () => '2026-09-14T00:00:00.000Z', fetchText: async url => {
      if (url === incture.CAREERS_URL) return officialCareersHtml
      if (url === incture.CAREERS_PORTAL_URL) return zohoPortal([zohoRecord, missing])
      if (url === roleUrl) return zohoDetail(zohoRecord, roleUrl)
      assert.equal(url, missingUrl)
      throw buildHttpError({ status, url }, url)
    } })

    assert.deepEqual(jobs.map(job => job.jobId), [zohoRecord.id])
    assert.deepEqual(jobs.nativeCollectionEvidence.held, [{ id: missing.id, reason: 'native-detail-unavailable', httpStatus: status }])
    assert.equal(jobs.nativeCollectionEvidence.closingInventoryMatches, true)
    assert.equal(jobs[0].sourceListingComplete, false)
    assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
    assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  }
})

test('Incture propagates rate limits and failures from a different detail URL', async () => {
  const incture = await loadInctureModule()
  const roleUrl = incture.CAREERS_PORTAL_URL + '/' + zohoRecord.id
  for (const error of [
    buildHttpError({ status: 429, url: roleUrl }, roleUrl),
    buildHttpError({ status: 404, url: incture.CAREERS_PORTAL_URL }, roleUrl),
  ]) {
    await assert.rejects(incture.run({ fetchText: async url => {
      if (url === incture.CAREERS_URL) return officialCareersHtml
      if (url === incture.CAREERS_PORTAL_URL) return zohoPortal([zohoRecord])
      assert.equal(url, roleUrl)
      throw error
    } }), failure => failure === error)
  }
})

test('Incture verifies zero only for two matching and explicitly empty Zoho rosters', async () => {
  const incture = await loadInctureModule()
  for (const [closing, status] of [[[], 'verified-empty'], [[zohoRecord], 'coverage-gap']]) {
    const jobs = await incture.run({ now: () => '2026-09-14T00:00:00.000Z', fetchText: async (url, options = {}) => {
      if (url === incture.CAREERS_URL) return officialCareersHtml
      assert.equal(url, incture.CAREERS_PORTAL_URL)
      return zohoPortal(options.cache === 'no-store' ? closing : [])
    } })
    assert.equal(jobs.length, 0)
    assert.equal(readInventoryEvidence(jobs).status, status)
  }
})

test('run fails closed when the official Incture careers page signal disappears', async () => {
  const incture = await loadInctureModule()

  await assert.rejects(
    incture.createInctureScraper().run({
      fetchText: async () => '<html><body>Unexpected page</body></html>',
    }),
    /official Incture careers page/i,
  )
})
