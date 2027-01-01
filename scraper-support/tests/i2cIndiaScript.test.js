import assert from 'node:assert/strict'
import test from 'node:test'

import { classifyScraperError } from '../utils/failureClassification.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'

const careersLandingHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Careers - Be A Part of i2c - Current Openings</title>
  </head>
  <body>
    <main>
      <h1>Race ahead Make your mark</h1>
      <p>At i2c, innovation isn't optional-it's our lifeline.</p>
      <p>The future won't wait-and neither should you.</p>
      <a href="https://careers.i2cinc.com/careers/">Join Our Team</a>
      <a href="https://careers.i2cinc.com/careers/">Work With Us</a>
    </main>
  </body>
</html>
`

const jobsListHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>i2c Recruitment Portal | Jobs List</title>
  </head>
  <body>
    <main>
      <h1>Power your career Accelerate your future</h1>
      <p>89 Open Positions</p>
      <section>
        <h2>All Locations</h2>
        <ul>
          <li>United States</li>
          <li>Pakistan</li>
        </ul>
      </section>
      <section>
        <a href="https://careers.i2cinc.com/careers/index.php/showjob/software-engineer-technical-product-support-28-positions">
          Software Engineer - Product Operations
        </a>
        <span>Lahore, Punjab</span>
      </section>
    </main>
  </body>
</html>
`

const jobsListWithIndiaHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>i2c Recruitment Portal | Jobs List</title>
  </head>
  <body>
    <main>
      <h1>Power your career Accelerate your future</h1>
      <p>89 Open Positions</p>
      <section>
        <h2>All Locations</h2>
        <ul>
          <li>United States</li>
          <li>Pakistan</li>
          <li>India</li>
        </ul>
      </section>
    </main>
  </body>
</html>
`

const loadModule = async () => {
  try {
    return await import('../../scraper/i2cindia/script.js')
  } catch {
    assert.fail('Expected i2c India scraper module at ../../scraper/i2cindia/script.js')
  }
}

test('i2c India sentinel pins the verified official i2c landing page and public jobs list URLs', async () => {
  const i2cIndia = await loadModule()

  assert.equal(i2cIndia.SOURCE, 'i2cindia')
  assert.equal(i2cIndia.COMPANY, 'i2c India')
  assert.equal(
    i2cIndia.CAREERS_LANDING_URL,
    'https://www.i2cinc.com/who-we-are/supercharge-your-career/',
  )
  assert.equal(i2cIndia.JOBS_LIST_URL, 'https://careers.i2cinc.com/careers/')
  assert.equal(i2cIndia.hasOfficialCareersLandingSignal(careersLandingHtml), true)
  assert.equal(
    i2cIndia.extractVerifiedJobsListUrl(careersLandingHtml),
    'https://careers.i2cinc.com/careers/',
  )
  assert.equal(i2cIndia.hasOfficialJobsListSignal(jobsListHtml), true)
  assert.equal(i2cIndia.extractLocationFacetSegment(jobsListHtml).includes('United States'), true)
  assert.equal(i2cIndia.extractLocationFacetSegment(jobsListHtml).includes('Pakistan'), true)
  assert.equal(i2cIndia.hasIndiaLocationFilter(jobsListHtml), false)
  assert.equal(i2cIndia.hasIndiaLocationFilter(jobsListWithIndiaHtml), true)
})

test('i2c India reports a coverage gap when country filters load without the public jobs pager', async () => {
  const i2cIndia = await loadModule()
  const requested = []

  await assert.rejects(i2cIndia.run({
    fetchText: async (url) => {
      requested.push(url)

      if (url === i2cIndia.CAREERS_LANDING_URL) return careersLandingHtml
      if (url === i2cIndia.JOBS_LIST_URL) return jobsListHtml.replace('</head>',
        "<script>/* $.ajax('./../ajax.php', {type: 'POST', data: {f: 'getJobsPager'}}) */</script></head>")

      throw new Error(`Unexpected i2c India fixture URL: ${url}`)
    },
    fetchJobsPage: async () => assert.fail('A commented pager cannot authorize a request'),
  }), error => {
    assert.match(error.message, /public jobs pager/i)
    assert.equal(classifyScraperError(error).failureKind, 'coverage_gap')
    return true
  })

  assert.deepEqual(requested, [
    i2cIndia.CAREERS_LANDING_URL,
    i2cIndia.JOBS_LIST_URL,
  ])
})

test('i2c India fails closed when the landing page drifts or India appears on the verified jobs board', async () => {
  const i2cIndia = await loadModule()

  await assert.rejects(
    i2cIndia.createI2cIndiaScraper().run({
      fetchText: async (url) => {
        if (url === i2cIndia.CAREERS_LANDING_URL) {
          return '<html><body><h1>Unexpected</h1></body></html>'
        }

        throw new Error(`Unexpected i2c India fixture URL: ${url}`)
      },
    }),
    /official i2c careers landing page/i,
  )

  await assert.rejects(
    i2cIndia.createI2cIndiaScraper().run({
      fetchText: async (url) => {
        if (url === i2cIndia.CAREERS_LANDING_URL) return careersLandingHtml
        if (url === i2cIndia.JOBS_LIST_URL) return jobsListWithIndiaHtml
        throw new Error(`Unexpected i2c India fixture URL: ${url}`)
      },
    }),
    /India location filter|India jobs/i,
  )

  await assert.rejects(
    i2cIndia.createI2cIndiaScraper().run({
      fetchText: async (url) => {
        if (url === i2cIndia.CAREERS_LANDING_URL) return careersLandingHtml
        if (url === i2cIndia.JOBS_LIST_URL) {
          return '<html><body><h1>Jobs</h1><p>No verified portal markers.</p></body></html>'
        }

        throw new Error(`Unexpected i2c India fixture URL: ${url}`)
      },
    }),
    /official i2c jobs list/i,
  )
})

const readCurrentFixture = async (name) => (await import('node:fs/promises')).readFile(new URL('./fixtures/i2cindia/' + name, import.meta.url), 'utf8')
const loadCurrentFixtures = async () => ({landing:await readCurrentFixture('current-landing.html'),portal:await readCurrentFixture('current-portal.html'),payload:JSON.parse(await readCurrentFixture('current-listing.json'))})

test('i2c accepts current careers copy only with verified title, brand and portal handoff', async () => {
  const i2c = await loadModule(); const fixture=await loadCurrentFixtures()
  assert.equal(i2c.hasOfficialCareersLandingSignal(fixture.landing), true)
  assert.equal(i2c.hasOfficialCareersLandingSignal(fixture.landing.replaceAll('https://careers.i2cinc.com/careers/', 'https://example.com/jobs/')), false)
  assert.equal(i2c.extractVerifiedJobsListUrl(`<!-- <a href="${i2c.JOBS_LIST_URL}">Open positions</a> -->`), null)
})

test('i2c verifies every current public listing before returning zero India roles', async () => {
  const i2c = await loadModule(); const fixture=await loadCurrentFixtures(); const requested=[]
  const jobs=await i2c.run({fetchText:async url=>url===i2c.CAREERS_LANDING_URL?fixture.landing:fixture.portal,fetchJobsPage:async start=>{requested.push(start);return fixture.payload}})
  assert.deepEqual(jobs, [])
  assert.deepEqual(requested, [0, 0])
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'verified-empty')
  assert.equal(evidence.surface, i2c.JOBS_LIST_URL)
  assert.equal(evidence.pagesFetched, 2)
  assert.equal(evidence.indiaFacetCount, 0)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('i2c rejects incomplete, duplicate, unknown or India inventory and blocked portals', async () => {
  const i2c = await loadModule(); const fixture=await loadCurrentFixtures()
  const runWith=payload=>i2c.run({fetchText:async url=>url===i2c.CAREERS_LANDING_URL?fixture.landing:fixture.portal,fetchJobsPage:async()=>payload})
  for (const changes of [
    { jobCount: 17 },
    { html: '' },
    { jobCount: 0, totalOpenings: '0', html: '' },
    { html: fixture.payload.html.replace('Pakistan', 'India') },
    { html: fixture.payload.html.replace('Pakistan', 'Remote') },
    { totalOpenings: '0' },
    { html: fixture.payload.html.replace('senior-data-scientist-3', 'principal-data-scientist') },
    { html: fixture.payload.html.replace('senior-data-scientist-3', 'principal-data-scientist?tracking=other') },
  ]) await assert.rejects(runWith({ ...fixture.payload, ...changes }), /inventory|country|location|positions|duplicate/i)
  await assert.rejects(i2c.run({fetchText:async url=>url===i2c.CAREERS_LANDING_URL?fixture.landing:'window["bobcmn"];window["failureConfig"];TSPD_123'}),/blocked|challenge/i)
})

test('i2c traverses count-advertised public jobs pagination and rejects changing totals', async () => {
  const i2c = await loadModule(); const fixture=await loadCurrentFixtures()
  const articles=[...fixture.payload.html.matchAll(/<article\b[\s\S]*?<\/article>/gi)].map(x=>x[0]); let requests=[]
  const first=Array.from({length:32},(_,index)=>articles[0].replace('principal-data-scientist','role-'+index)); const last=articles[0].replace('principal-data-scientist','role-32')
  const page=(start,changes={})=>({html:start===0?first.join(''):last,startValue:String(start),postPerpage:'32',counterField:start===0?'1':'2',limit:32,jobCount:33,totalOpenings:'33',...changes})
  await i2c.run({fetchText:async url=>url===i2c.CAREERS_LANDING_URL?fixture.landing:fixture.portal,fetchJobsPage:async start=>{requests.push(start);return page(start)}})
  assert.deepEqual(requests,[0,32,0,32])
  await assert.rejects(i2c.run({fetchText:async url=>url===i2c.CAREERS_LANDING_URL?fixture.landing:fixture.portal,fetchJobsPage:async start=>page(start,start?{jobCount:34}:{})}), /inventory|totals/i)
  await assert.rejects(i2c.run({
    fetchText: async url => url === i2c.CAREERS_LANDING_URL ? fixture.landing : fixture.portal,
    fetchJobsPage: async start => page(start, start ? { counterField: '1' } : {}),
  }), /pagination changed/i)
})

test('i2c rejects a role change between complete roster reads even if the totals match', async () => {
  const i2c = await loadModule()
  const { landing, portal, payload } = await loadCurrentFixtures()
  let reads = 0
  await assert.rejects(i2c.run({
    fetchText: async url => url === i2c.CAREERS_LANDING_URL ? landing : portal,
    fetchJobsPage: async () => ++reads === 1 ? payload : {
      ...payload, html: payload.html.replaceAll('principal-data-scientist', 'principal-data-analyst'),
    },
  }), /inventory changed between reads/i)
})

test('i2c reports HTTP and challenge responses as unavailable inventory instead of parser failures', async t => {
  const i2c = await loadModule()
  const fixture = await loadCurrentFixtures()
  for (const [status, url, body, expected] of [
    [403, i2c.JOBS_API_URL, '<html>Forbidden</html>', /HTTP 403/],
    [200, i2c.JOBS_API_URL, 'window["bobcmn"];window["failureConfig"];TSPD_123', /bot challenge/],
    [200, 'https://careers.i2cinc.com/denied', '{}', /redirected/],
  ]) {
    const mock = t.mock.method(globalThis, 'fetch', async () => ({ status, url, ok: status === 200, text: async () => body }))
    await assert.rejects(i2c.run({
      fetchText: async url => url === i2c.CAREERS_LANDING_URL ? fixture.landing : fixture.portal,
    }), error => {
      assert.match(error.message, expected)
      assert.equal(classifyScraperError(error).softFailure, true)
      return true
    })
    mock.mock.restore()
  }
})

test('i2c stops at the official careers access denial before the public jobs list or pager', async t => {
  const i2c = await loadModule()
  const mock = t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, i2c.CAREERS_LANDING_URL)
    return new Response('Forbidden', { status: 403 })
  })
  await assert.rejects(i2c.run(), error => {
    assert.equal(error.httpStatus, 403)
    assert.equal(error.abortRetries, true)
    assert.equal(classifyScraperError(error).failureKind, 'blocked_or_access_denied')
    return true
  })
  assert.equal(mock.mock.callCount(), 1)
})
