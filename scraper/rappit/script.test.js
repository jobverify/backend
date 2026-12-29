import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const loadModule = async () => {
  try {
    return await import('./script.js')
  } catch {
    return null
  }
}

const homepageHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Next-Generation Agentic Development Platform - Rappit</title>
    <link rel="canonical" href="https://rappit.io/">
  </head>
  <body>
    <main>
      <h1>Rappit</h1>
      <p>We build custom core systems your competitors can’t copy.</p>
      <a href="https://rappit.io/about-us/">About Us</a>
      <a href="https://rappit.io/about-us/careers/">Careers</a>
    </main>
  </body>
</html>
`

const aboutHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>About us | Rappit - Innovating IT Solutions for Enterprises</title>
    <link rel="canonical" href="https://rappit.io/about-us/">
  </head>
  <body>
    <main>
      <h1>About Us</h1>
      <p>Vanenburg software started in 2009.</p>
      <p>Vanenburg rebrands to Rappit in 2024.</p>
    </main>
  </body>
</html>
`

const careersHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Careers | Rappit - Join our team of experienced IT professionals</title>
    <link rel="canonical" href="https://rappit.io/about-us/careers/">
  </head>
  <body>
    <main>
      <h1>Careers</h1>
      <p>Join our team of experienced IT professionals</p>
      <a href="https://rappit.io/vacancies/">Vacancies</a>
    </main>
  </body>
</html>
`

const makeVacanciesHtml = (count, links = '') => `
<!doctype html>
<html lang="en">
  <head>
    <title>Vacancies - Rappit</title>
    <link rel="canonical" href="https://rappit.io/vacancies/">
  </head>
  <body>
    <main>
      <h1>Discover our open vacancies</h1>
      <form class="tabsListForm" action="https://rappit.io/vacancies/" method="get"
        data-config='{"post_types":["vacancy"],"posts_per_page":"10","post_prefilter":{"filter_type":"none"},"source":"https://rappit.io/vacancies/"}'>
        <div class="s-list__count"><span class="tabsListResultCount">${count}</span> vacancies</div>
        <div class="tabsList">${links}</div>
        <div class="tabsListPager"></div>
      </form>
    </main>
  </body>
</html>
`

const vacanciesHtml = makeVacanciesHtml(1,
  '<a href="https://rappit.io/vacancies/senior-sales-director/">Senior Sales Director</a>')

const vacancyDetailHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Senior Sales Director - Rappit</title>
    <meta property="article:modified_time" content="2026-07-28T07:24:02+00:00" />
    <script type="application/ld+json">
      {"datePublished":"2026-07-24T13:45:36+00:00"}
    </script>
  </head>
  <body>
    <main>
      <h1><span>Senior Sales Director (Global)</span></h1>
      <div class="v-labels__label">Putten, The Netherlands</div>
      <div class="v-labels__label">Sales</div>
      <p class="intro">Due to the continued growth of our international sales activities, we are looking for a strategic and driven Senior Sales Director.</p>
      <h3>Profile</h3>
      <p>In this senior role, you will hold final responsibility for the global commercial strategy and execution.</p>
      <h3>Responsibilities</h3>
      <ul>
        <li><strong>Leadership &amp; coaching:</strong> Managing the international sales team.</li>
        <li><strong>Channel partner strategy:</strong> Building a strong international partner strategy.</li>
      </ul>
      <h3>We also require</h3>
      <ul>
        <li>Extensive enterprise software sales leadership experience.</li>
      </ul>
      <h3>What we offer</h3>
      <p>A competitive compensation package and remote work compensation.</p>
      <h3>About Rappit</h3>
      <p>Rappit has offices in Europe and India.</p>
      <h2>Interested? Apply for this role</h2>
    </main>
  </body>
</html>
`

test('Rappit validates the verified homepage, rebrand about page, careers page, and live vacancies board', async () => {
  const rappit = await loadModule()
  assert.ok(rappit, 'Rappit scraper module should load')

  assert.equal(rappit.SOURCE, 'rappit')
  assert.equal(rappit.COMPANY, 'Rappit')
  assert.equal(rappit.HOMEPAGE_URL, 'https://rappit.io/')
  assert.equal(rappit.ABOUT_URL, 'https://rappit.io/about-us/')
  assert.equal(rappit.CAREERS_URL, 'https://rappit.io/about-us/careers/')
  assert.equal(rappit.VACANCIES_URL, 'https://rappit.io/vacancies/')
  assert.equal(rappit.hasOfficialHomepageSignal(homepageHtml), true)
  assert.equal(rappit.hasRebrandAboutSignal(aboutHtml), true)
  assert.equal(rappit.hasOfficialCareersSignal(careersHtml), true)
  assert.deepEqual(rappit.extractVacancyUrls(vacanciesHtml), [
    'https://rappit.io/vacancies/senior-sales-director/',
  ])

  const job = rappit.extractVacancyDetails(
    vacancyDetailHtml,
    'https://rappit.io/vacancies/senior-sales-director/',
  )

  assert.equal(job.title, 'Senior Sales Director (Global)')
  assert.equal(job.location, 'Putten, The Netherlands')
  assert.equal(job.city, 'Putten')
  assert.equal(job.country, 'The Netherlands')
  assert.equal(job.department, 'Sales')
  assert.equal(job.jobId, 'senior-sales-director')
  assert.equal(job.postingDate, '2026-07-24')
  assert.equal(job.lastUpdatedDate, '2026-07-28')
  assert.match(job.jobDescription, /continued growth of our international sales activities/i)
  assert.match(job.jobDescription, /global commercial strategy/i)
  assert.equal(job.requiredSkills.length, 3)
})

test('Rappit run returns the live first-party vacancies when the board exposes public job links', async () => {
  const rappit = await loadModule()
  assert.ok(rappit, 'Rappit scraper module should load')

  const requestedUrls = []
  const jobs = await rappit.createRappitScraper().run({
    fetchPage: async (url) => {
      requestedUrls.push(url)
      if (url === rappit.HOMEPAGE_URL) return { status: 200, url, html: homepageHtml }
      if (url === rappit.ABOUT_URL) return { status: 200, url, html: aboutHtml }
      if (url === rappit.CAREERS_URL) return { status: 200, url, html: careersHtml }
      if (url === rappit.VACANCIES_URL) return { status: 200, url, html: vacanciesHtml }
      if (url === 'https://rappit.io/vacancies/senior-sales-director/') {
        return { status: 200, url, html: vacancyDetailHtml }
      }
      throw new Error(`Unexpected URL: ${url}`)
    },
    now: () => '2026-08-04T00:00:00.000Z',
  })

  assert.deepEqual(requestedUrls, [
    rappit.HOMEPAGE_URL,
    rappit.ABOUT_URL,
    rappit.CAREERS_URL,
    rappit.VACANCIES_URL,
    'https://rappit.io/vacancies/senior-sales-director/',
  ])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].source, 'rappit')
  assert.equal(jobs[0].link, 'https://rappit.io/vacancies/senior-sales-director/')
  assert.equal(jobs[0].scrapedAt, '2026-08-04T00:00:00.000Z')
  assert.equal(jobs[0].country, 'The Netherlands')
  assert.match(jobs[0].jobDescription, /Extensive enterprise software sales leadership experience/)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Rappit preserves unknown company totals when the current published board shows zero vacancies', async () => {
  const rappit = await loadModule()
  assert.ok(rappit, 'Rappit scraper module should load')

  const emptyBoard = makeVacanciesHtml(0)
  const pages = new Map([
    [rappit.HOMEPAGE_URL, homepageHtml], [rappit.ABOUT_URL, aboutHtml],
    [rappit.CAREERS_URL, careersHtml], [rappit.VACANCIES_URL, emptyBoard],
  ])
  const requested = []
  const jobs = await rappit.run({
    fetchPage: async url => {
      requested.push(url)
      assert.ok(pages.has(url))
      return { status: 200, url, html: pages.get(url) }
    },
    now: () => '2026-12-28T21:41:33.470Z',
  })

  assert.deepEqual(requested, [...pages.keys()])
  assert.deepEqual(jobs, [])
  assert.equal(rappit.hasEmptyVacanciesSignal(emptyBoard), true)
  assert.equal(rappit.hasEmptyVacanciesSignal('<main><p>0 vacancies</p></main>'), false)
  assert.deepEqual(readSourceObservationEvidence(jobs, rappit.SOURCE), {
    source: rappit.SOURCE, recordKind: 'vacancy-rows', observedRecordCount: 0, observedVacancyCount: 0,
    sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null,
  })
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Rappit ignores dormant declarations and unreconciled vacancy destinations', async () => {
  const rappit = await loadModule()
  assert.ok(rappit, 'Rappit scraper module should load')

  assert.equal(rappit.hasOfficialHomepageSignal(homepageHtml.replace(
    '<a href="https://rappit.io/about-us/careers/">Careers</a>',
    '<template><a href="https://rappit.io/about-us/careers/">Careers</a></template>',
  )), false)
  assert.deepEqual(rappit.extractVacancyUrls(makeVacanciesHtml(1, `
    <!-- <a href="/vacancies/commented-role/">Commented role</a> -->
    <div hidden><a href="/vacancies/hidden-role/">Hidden role</a></div>
    <a href="https://other.example/vacancies/foreign-role/">Foreign role</a>
    <a href="/vacancies/senior-sales-director/?action=apply">Application action</a>
    <a href="/vacancies/senior-sales-director/">Senior Sales Director</a>
  `)), ['https://rappit.io/vacancies/senior-sales-director/'])
})

test('Rappit ends the declared read sequence on an access denial', async () => {
  const rappit = await loadModule()
  assert.ok(rappit, 'Rappit scraper module should load')

  const requested = []
  await assert.rejects(rappit.run({
    fetchImpl: async (url, init) => {
      requested.push(url)
      assert.equal(init.method, 'GET')
      assert.equal(init.redirect, 'manual')
      assert.equal(init.credentials, 'omit')
      const response = new Response(url === rappit.HOMEPAGE_URL ? homepageHtml : new Uint8Array([255]), {
        status: url === rappit.HOMEPAGE_URL ? 200 : 403,
        headers: { 'content-type': 'text/html' },
      })
      Object.defineProperty(response, 'url', { value: url })
      return response
    },
  }), { failureKind: 'blocked_or_access_denied', abortRetries: true, lifecycleCleanupAllowed: false })
  assert.deepEqual(requested, [rappit.HOMEPAGE_URL, rappit.ABOUT_URL])
})

test('Rappit fails closed when the homepage, about page, careers page, or first-party vacancy detail contract drifts', async () => {
  const rappit = await loadModule()
  assert.ok(rappit, 'Rappit scraper module should load')

  await assert.rejects(
    rappit.createRappitScraper().run({
      fetchPage: async (url) => {
        if (url === rappit.HOMEPAGE_URL) return { status: 200, url, html: '<html><body><h1>Placeholder</h1></body></html>' }
        if (url === rappit.ABOUT_URL) return { status: 200, url, html: aboutHtml }
        if (url === rappit.CAREERS_URL) return { status: 200, url, html: careersHtml }
        if (url === rappit.VACANCIES_URL) return { status: 200, url, html: vacanciesHtml }
        return { status: 200, url, html: vacancyDetailHtml }
      },
    }),
    /homepage/i,
  )

  await assert.rejects(
    rappit.createRappitScraper().run({
      fetchPage: async (url) => {
        if (url === rappit.HOMEPAGE_URL) return { status: 200, url, html: homepageHtml }
        if (url === rappit.ABOUT_URL) return { status: 200, url, html: '<html><body><h1>About</h1></body></html>' }
        if (url === rappit.CAREERS_URL) return { status: 200, url, html: careersHtml }
        if (url === rappit.VACANCIES_URL) return { status: 200, url, html: vacanciesHtml }
        return { status: 200, url, html: vacancyDetailHtml }
      },
    }),
    /about page/i,
  )

  await assert.rejects(
    rappit.createRappitScraper().run({
      fetchPage: async (url) => {
        if (url === rappit.HOMEPAGE_URL) return { status: 200, url, html: homepageHtml }
        if (url === rappit.ABOUT_URL) return { status: 200, url, html: aboutHtml }
        if (url === rappit.CAREERS_URL) return { status: 200, url, html: '<html><body><h1>Careers</h1></body></html>' }
        if (url === rappit.VACANCIES_URL) return { status: 200, url, html: vacanciesHtml }
        return { status: 200, url, html: vacancyDetailHtml }
      },
    }),
    /careers page/i,
  )

  await assert.rejects(
    rappit.createRappitScraper().run({
      fetchPage: async (url) => {
        if (url === rappit.HOMEPAGE_URL) return { status: 200, url, html: homepageHtml }
        if (url === rappit.ABOUT_URL) return { status: 200, url, html: aboutHtml }
        if (url === rappit.CAREERS_URL) return { status: 200, url, html: careersHtml }
        if (url === rappit.VACANCIES_URL) return { status: 200, url, html: '<html><body><h1>Vacancies</h1></body></html>' }
        return { status: 200, url, html: vacancyDetailHtml }
      },
    }),
    /vacancies page/i,
  )

  await assert.rejects(
    rappit.createRappitScraper().run({
      fetchPage: async (url) => {
        if (url === rappit.HOMEPAGE_URL) return { status: 200, url, html: homepageHtml }
        if (url === rappit.ABOUT_URL) return { status: 200, url, html: aboutHtml }
        if (url === rappit.CAREERS_URL) return { status: 200, url, html: careersHtml }
        if (url === rappit.VACANCIES_URL) return { status: 200, url, html: vacanciesHtml }
        return { status: 200, url, html: '<html><body><h1>Missing detail</h1></body></html>' }
      },
    }),
    /vacancy detail page/i,
  )
})
