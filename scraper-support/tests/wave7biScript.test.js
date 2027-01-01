import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const FIXED_SCRAPED_AT = '2026-07-18T00:00:00.000Z'

const loadModule = async (relativePath) => {
  try {
    return await import(relativePath)
  } catch {
    assert.fail(`Expected scraper module at ${relativePath}`)
  }
}

const tangoeCareersHtml = `
<!doctype html>
<html lang="en">
  <head><link rel="canonical" href="https://www.tangoe.com/careers/"></head>
  <body>
    <h1>Join Our Innovative Global Team</h1>
    <p>Join Team Tangoe to help us shape the future and lead change.</p>
    <a href="https://workforcenow.adp.com/mascsr/default/mdf/recruitment/recruitment.html?cid=tangoe">Search Careers</a>
    <p>Competitive Salaries</p>
    <p>Remote Work</p>
  </body>
</html>
`

const sewCareersHtml = `
<!doctype html>
<html lang="en">
  <body>
    <h1>Join the SEW Mission</h1>
    <p>We are looking for Skilled Individuals to Help Us Shape the Future.</p>
    <a href="/careers/product-engineer-net">Explore Job Openings</a>
  </body>
</html>
`

const sewIndiaDetailHtml = `
<!doctype html>
<html lang="en">
  <body>
    <h1>Product Engineer- .Net</h1>
    <p>Noida (India)</p>
    <h2>Summary</h2>
    <p>The .NET developer will be part of an agile development team, building and working on enterprise software systems.</p>
    <h2>Apply for This Job</h2>
  </body>
</html>
`

const lumiqCareersHtml = `
<!doctype html>
<html lang="en">
  <body>
    <h1>Careers</h1>
    <a href="https://lumiq.zohorecruit.in/jobs/Careers">See All Open Positions</a>
    <a href="https://lumiq.zohorecruit.in/jobs/Careers">Apply For All Open Positions</a>
    <p>Explore our current openings and find the role that aligns with your skills, interests, and career aspirations.</p>
  </body>
</html>
`

const lumiqPortalHtml = `
<!doctype html>
<html lang="en">
  <head>
    <meta property="og:url" content="https://lumiq.zohorecruit.in/jobs/Careers">
  </head>
  <body>
    <input type="hidden" id="pageJson" value="{}">
    <input type="hidden" id="moduleMeta" value="[]">
    <input type="hidden" id="jobs" value="[]">
  </body>
</html>
`

const lumiqApiPayload = {
  code: 'success',
  data: [
    {
      id: '700100000000000001',
      Job_Opening_Name: 'AI Engineer',
      Posting_Title: 'AI Engineer',
      Job_Type: 'Full time',
      City: 'Gurugram',
      State: 'Haryana',
      Country: 'India',
      Work_Experience: '4-8 years',
      Required_Skills: 'Python, LLMOps, AWS',
      Date_Opened: '2026-07-16',
      Job_Description: 'Build production-grade GenAI and ML systems for financial services clients.',
      $url: 'https://lumiq.zohorecruit.in/jobs/Careers/700100000000000001/AI-Engineer?source=CareerSite',
    },
    {
      id: '700100000000000002',
      Job_Opening_Name: 'Senior Data Engineer',
      Posting_Title: 'Senior Data Engineer',
      Job_Type: 'Full time',
      City: 'Bengaluru',
      State: 'Karnataka',
      Country: 'India',
      Work_Experience: '5-9 years',
      Required_Skills: 'Spark, Airflow, Snowflake',
      Date_Opened: '2026-07-15',
      Job_Description: 'Design modern data pipelines and cloud-native analytics platforms.',
      $url: 'https://lumiq.zohorecruit.in/jobs/Careers/700100000000000002/Senior-Data-Engineer?source=CareerSite',
    },
    {
      id: '700100000000000003',
      Job_Opening_Name: 'Account Executive',
      Posting_Title: 'Account Executive',
      Job_Type: 'Full time',
      City: 'New York',
      Country: 'United States',
      $url: 'https://lumiq.zohorecruit.in/jobs/Careers/700100000000000003/Account-Executive?source=CareerSite',
    },
  ],
}

const shipcoHome = 'https://www.shipco-it.com/'
const shipcoOrigin = 'https://careers.scan-group.com'
const shipcoCareers = shipcoOrigin + '/shipco-it'
const shipcoFeed = shipcoOrigin + '/postings.json'
const shipcoUUID = 'd0000000-1111-2222-3333-444444444444'
const shipcoPath = '/en/postings/' + shipcoUUID
const shipcoRole = shipcoOrigin + shipcoPath
const shipcoLocation = { city: 'Pune', province: 'Maharashtra', postal_code: '411001' }

function shipcoFixture(mutateFeed = rows => rows) {
  const india = { id: '6945', title: 'Country', name: 'India' }
  const shipco = { id: '5589', name: 'Shipco IT' }
  const sections = [
    '<p>Develop and maintain the data pipelines used by the operations team.</p>',
    '<p>Document workflows and review production incidents.</p>',
    '<p>Experience with SQL and automated testing.</p>',
  ]
  const row = {
    id: '300', title: 'Data Engineer', url: shipcoRole, path: shipcoPath, location: shipcoLocation,
    job: { division: shipco, structure_custom_group_one: india, requisition_id: 'REQ-300' },
    description: sections[0], key_responsibilities: sections[1], skills_knowledge_expertise: sections[2],
  }
  function otherPosting(id, division, country) {
    const path = shipcoPath.slice(0, -3) + id
    return { ...row, id, url: shipcoOrigin + path, path, job: { division, structure_custom_group_one: country } }
  }
  const jobs = [row, otherPosting('301', { id: '5587', name: 'Scan-IT' }, india),
    otherPosting('302', shipco, { id: '8776', name: 'Spain', title: 'Country' })]
  const handoff = `<meta property="og:site_name" content="Shipco-IT"><a href="${shipcoCareers}">Careers</a>`
  const portal = `<link rel="canonical" href="${shipcoCareers}"><h1>Careers at Shipco IT</h1><div id="public-jobs"></div>
<script type="application/json" data-component-name="External::Jobs" data-dom-id="public-jobs">
{"url":"/postings.json","showPagination":false,"pageSize":null,"excludeFilters":[{"attribute":"exclude_division_id","values":[]}]}</script>`
  const posting = {
    '@type': 'JobPosting', title: row.title, identifier: { name: 'Pinpoint Job Posting ID', value: shipcoUUID },
    description: sections.join(''), datePosted: '2026-12-28T10:00:00+01:00',
    jobLocation: { address: { addressCountry: 'IN', addressLocality: shipcoLocation.city,
      addressRegion: shipcoLocation.province, postalCode: shipcoLocation.postal_code } },
    hiringOrganization: { name: 'Scan-Group', sameAs: 'https://www.scan-group.com' },
  }
  const detail = `<link rel="canonical" href="${shipcoOrigin}/postings/${shipcoUUID}"><meta property="og:url" content="${shipcoRole}">
<h1>${row.title}</h1><a href="${shipcoPath}/applications/new">Apply Now</a>
<a href="/en/shipco-it#js-careers-jobs-block">View all opportunities at Shipco IT</a>
<script type="application/ld+json">${JSON.stringify(posting)}</script>`
  const calls = []
  let feedReads = 0
  return {
    calls, now: () => '2026-12-29T13:00:00Z',
    async fetchText(url) {
      calls.push(url)
      if (url === shipcoFeed) return JSON.stringify({ data: mutateFeed(structuredClone(jobs), ++feedReads) })
      const pages = { [shipcoHome]: handoff, [shipcoCareers]: portal, [shipcoRole]: detail }
      assert.ok(Object.hasOwn(pages, url), url)
      return pages[url]
    },
  }
}

const flatworldFormHtml = `
<!doctype html>
<html lang="en">
  <body>
    <h1>Do you think you can s-t-r-e-t-c-h your limits?</h1>
    <h2>Please fill in the form below</h2>
    <label>Select profile applying for*</label>
    <p>Head of Recruitment Mortgage Processor Mortgage Underwriters Business Development Executive Jr .Net Developer</p>
    <h3>INDIA</h3>
    <p>Flatworld Mortgage Pvt. Ltd.</p>
    <p>No.744, 15th Cross, 24th Main, J P Nagar 6th Phase, Bangalore - 560 078</p>
  </body>
</html>
`

test('Tangoe rejects a changed ADP tenant before requesting a roster', async () => {
  const tangoe = await loadModule('../../scraper/tangoe/script.js')
  const calls = []
  await assert.rejects(tangoe.createTangoeScraper().run({
    requestIntervalMs: 0,
    fetchImpl: async (url) => {
      calls.push(url)
      assert.equal(url, tangoe.CAREERS_URL)
      return new Response(tangoeCareersHtml, { headers: { 'content-type': 'text/html' } })
    },
  }), /careers handoff changed/)
  assert.deepEqual(calls, [tangoe.CAREERS_URL])
})

test('Smart Energy Water sentinel validates the careers shell and known India detail page before returning []', async () => {
  const sew = await loadModule('../../scraper/smartenergywater/script.js')
  const requestedUrls = []

  assert.equal(sew.hasOfficialCareersSignal(sewCareersHtml), true)
  assert.equal(sew.hasVerifiedIndiaDetailSignal(sewIndiaDetailHtml), true)

  const jobs = await sew.createSmartEnergyWaterScraper().run({
    fetchText: async (url) => {
      requestedUrls.push(url)
      if (url === sew.CAREERS_URL) return sewCareersHtml
      if (url === sew.INDIA_DETAIL_URL) return sewIndiaDetailHtml
      throw new Error(`Unexpected SEW URL: ${url}`)
    },
  })

  assert.deepEqual(requestedUrls, [sew.CAREERS_URL, sew.INDIA_DETAIL_URL])
  assert.deepEqual(jobs, [])
})

test('Lumiq run validates the first-party careers handoff and public Zoho board before extracting India jobs', async () => {
  const lumiq = await loadModule('../../scraper/lumiq/script.js')
  const requestedUrls = []

  assert.equal(lumiq.hasOfficialCareersPageSignal(lumiqCareersHtml), true)
  assert.equal(lumiq.hasOfficialPortalSignal(lumiqPortalHtml), true)

  const jobs = await lumiq.createLumiqScraper({ maxJobs: 2 }).run({
    fetchText: async (url) => {
      requestedUrls.push(url)
      if (url === lumiq.CAREERS_PAGE_URL) return lumiqCareersHtml
      if (url === lumiq.CAREERS_PORTAL_URL) return lumiqPortalHtml.replace('id="jobs" value="[]"', 'id="jobs" value="' + JSON.stringify(lumiqApiPayload.data).replaceAll('"', '&quot;') + '"')
      throw new Error(`Unexpected Lumiq HTML request: ${url}`)
    },
    fetchJson: async (url) => {
      requestedUrls.push(url)
      assert.equal(url, lumiq.CAREERS_API_URL)
      return lumiqApiPayload
    },
    now: () => FIXED_SCRAPED_AT,
  })

  assert.deepEqual(requestedUrls, [
    lumiq.CAREERS_PAGE_URL,
    lumiq.CAREERS_PORTAL_URL,
    lumiq.CAREERS_API_URL,
  ])
  assert.deepEqual(
    jobs.map((job) => ({
      title: job.title,
      location: job.location,
      city: job.city,
      state: job.state,
      country: job.country,
      employmentType: job.employmentType,
      applyUrl: job.applyUrl,
      scrapedAt: job.scrapedAt,
    })),
    [
      {
        title: 'AI Engineer',
        location: 'Gurugram, Haryana, India',
        city: 'Gurugram',
        state: 'Haryana',
        country: 'India',
        employmentType: 'Full-time',
        applyUrl: 'https://lumiq.zohorecruit.in/jobs/Careers/700100000000000001/AI-Engineer?source=CareerSite&$apply=true',
        scrapedAt: FIXED_SCRAPED_AT,
      },
      {
        title: 'Senior Data Engineer',
        location: 'Bengaluru, Karnataka, India',
        city: 'Bengaluru',
        state: 'Karnataka',
        country: 'India',
        employmentType: 'Full-time',
        applyUrl: 'https://lumiq.zohorecruit.in/jobs/Careers/700100000000000002/Senior-Data-Engineer?source=CareerSite&$apply=true',
        scrapedAt: FIXED_SCRAPED_AT,
      },
    ],
  )
  assert.match(jobs[0].jobDescription, /GenAI/i)
  assert.match(jobs[1].jobDescription, /data pipelines/i)
})

test('Shipco IT reconciles the group feed and returns detailed India roles for its own division', async () => {
  const shipco = await loadModule('../../scraper/shipcoit/script.js')
  const fixture = shipcoFixture()
  const jobs = await shipco.createShipcoItScraper().run(fixture)
  assert.equal(jobs.length, 1)
  const [job] = jobs
  assert.equal(job.requisitionId, 'REQ-300')
  assert.equal(job.city, 'Pune')
  assert.equal(job.country, 'India')
  assert.equal(job.postedAt, '2026-12-28T09:00:00.000Z')
  assert.equal(job.nativePublicationDate, '2026-12-28T10:00:00+01:00')
  assert.equal(job.applyUrl, shipcoRole + '/applications/new')
  assert.ok(job.sourceDetailComplete && job.sourceListingComplete)
  assert.match(job.jobDescription, /SQL and automated testing/)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 3)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 1)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.deepEqual(fixture.calls, [shipcoHome, shipcoCareers, shipcoFeed, shipcoRole, shipcoHome, shipcoCareers, shipcoFeed])
})

test('Shipco IT keeps complete role details when the closing roster changes', async () => {
  const shipco = await loadModule('../../scraper/shipcoit/script.js')
  const jobs = await shipco.run(shipcoFixture((rows, read) => read === 1 ? rows : rows.slice(1)))
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceListingComplete, false)
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('Shipco IT surfaces conflicting division or country metadata as incomplete inventory', async () => {
  const shipco = await loadModule('../../scraper/shipcoit/script.js')
  for (const [key, otherName, message] of [
    ['division', 'Scan-IT', /conflicting Pinpoint division/],
    ['structure_custom_group_one', 'Spain', /conflicting Shipco IT posting country/],
  ]) {
    const fixture = shipcoFixture(rows => {
      rows[0].job[key].name = otherName
      return rows
    })
    await assert.rejects(shipco.run(fixture), error => {
      assert.equal(error.nativeEvidence.verifiedZeroInventory, false)
      assert.match(error.nativeEvidence.failures[0].message, message)
      return true
    })
    assert.ok(!fixture.calls.includes(shipcoRole))
  }
})

test('Flatworld Mortgage Processing sentinel retains a generic application form as unknown inventory', async () => {
  const flatworld = await loadModule('../../scraper/flatworldmortgageprocessing/script.js')

  assert.equal(flatworld.hasVerifiedApplicationFormSignal(flatworldFormHtml), true)
  assert.equal(flatworld.hasPublicJobListingsSignal(flatworldFormHtml), false)

  await assert.rejects(flatworld.createFlatworldMortgageProcessingScraper().run({
    fetchText: async (url) => {
      assert.equal(url, flatworld.CAREERS_URL)
      return flatworldFormHtml
    },
  }), error => error.failureKind === 'source_inventory_unavailable' && error.lifecycleCleanupAllowed === false)
})
