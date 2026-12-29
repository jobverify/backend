import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'

const loadModule = async () => {
  try {
    return await import('./script.js')
  } catch {
    return null
  }
}

const careersHtml = `
  <!doctype html>
  <html lang="en">
    <head>
      <title>Graycommit Careers</title>
    </head>
    <body>
      <main>
        <h1>Careers at Graycommit</h1>
        <p>Build AI products with Graycommit.</p>

        <article>
          <h2>GTM Sales Exec - AI</h2>
          <p>Bangalore</p>
          <p>Own outbound AI sales and partnerships for India growth.</p>
          <a href="https://forms.gle/JRRyEqayaV32F3xC7">Apply Now</a>
        </article>

        <article>
          <h2>Founding Engineer</h2>
          <p>San Francisco</p>
          <p>Build full-stack AI systems from zero to one.</p>
          <a href="https://forms.gle/JRRyEqayaV32F3xC7">Apply Now</a>
        </article>

        <article>
          <h2>Founding AI Researcher</h2>
          <p>San Francisco</p>
          <p>Work on frontier model evaluation and productization.</p>
          <a href="https://forms.gle/JRRyEqayaV32F3xC7">Apply Now</a>
        </article>
      </main>
    </body>
  </html>
`

const currentCareersHtml = `
  <!doctype html>
  <html lang="en">
    <head>
      <title>Graycommit Stock Radar - AI Market Intelligence</title>
    </head>
    <body>
      <nav>
        <a href="/careers">Careers</a>
      </nav>
      <main>
        <h1>Join Our Team</h1>
        <section id="open-positions">
          <h2>Open Positions</h2>
          <p>Ready to join our mission? Check out our current openings below.</p>

          <div class="job-card">
            <div class="job-card__header">
              <div>
                <h3>GTM Sales Exec - AI</h3>
                <div class="job-meta">
                  <div>Sales</div>
                  <div><span class="icon-map-pin"></span>Bangalore</div>
                  <div>Full-time</div>
                </div>
              </div>
              <a href="https://forms.gle/JRRyEqayaV32F3xC7">
                <button>Apply Now</button>
              </a>
            </div>
            <p>Drive revenue growth by selling our AI-powered sales platform to enterprise customers and building strategic partnerships.</p>
          </div>

          <div class="job-card">
            <div class="job-card__header">
              <div>
                <h3>Founding Engineer</h3>
                <div class="job-meta">
                  <div>Engineering</div>
                  <div><span class="icon-map-pin"></span>San Francisco</div>
                  <div>Full-time</div>
                </div>
              </div>
              <a href="https://forms.gle/JRRyEqayaV32F3xC7">
                <button>Apply Now</button>
              </a>
            </div>
            <p>Build full-stack AI systems from zero to one.</p>
          </div>
        </section>
      </main>
    </body>
  </html>
`

const currentShellHtml = `
  <!DOCTYPE html>
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <title>Graycommit</title>
    </head>
    <body>
      <noscript>You need to enable JavaScript to run this app.</noscript>
      <div id="root"></div>
      <!-- Use static rendering with Expo Router to support running without JavaScript. -->
      <script src="/_expo/static/js/web/entry-215fea92581564a9c3e940efb96ccdb8.js" defer></script>
    </body>
  </html>
`

const currentShellBundleText = `
  globalThis.__appConfig = {
    brand: 'graycommit',
    screens: ['home', 'about', 'privacy'],
    notes: 'expo shell bundle'
  };
`

test('Graycommit scraper extracts the verified India opening from the official careers page', async () => {
  const graycommit = await loadModule()
  assert.ok(graycommit, 'Graycommit scraper module should load')

  assert.equal(graycommit.HOMEPAGE_URL, 'https://graycommit.com/')
  assert.equal(graycommit.CAREERS_URL, 'https://www.graycommit.com/careers')
  assert.equal(graycommit.VERIFIED_ON, '2026-12-29')
  assert.equal(graycommit.hasOfficialCareersSignal(careersHtml), true)

  assert.deepEqual(graycommit.extractJobCards(careersHtml), [{
    title: 'GTM Sales Exec - AI',
    company: 'Graycommit',
    department: null,
    location: 'Bangalore, India',
    city: 'Bangalore',
    country: 'India',
    jobId: 'graycommit-gtm-sales-exec-ai-bangalore',
    requisitionId: 'graycommit-gtm-sales-exec-ai-bangalore',
    sourceUrl: 'https://www.graycommit.com/careers',
    applyUrl: 'https://forms.gle/JRRyEqayaV32F3xC7',
    employmentType: null,
    experienceRequired: null,
    minimumQualification: null,
    preferredQualification: null,
    requiredSkills: [],
    postingDate: null,
    closingDate: null,
    jobDescription: 'Own outbound AI sales and partnerships for India growth.',
  }])
})

test('Graycommit scraper extracts the current India opening from the live open-positions card layout', async () => {
  const graycommit = await loadModule()
  assert.ok(graycommit, 'Graycommit scraper module should load')

  assert.equal(graycommit.hasOfficialCareersSignal(currentCareersHtml), true)

  assert.deepEqual(graycommit.extractJobCards(currentCareersHtml), [{
    title: 'GTM Sales Exec - AI',
    company: 'Graycommit',
    department: null,
    location: 'Bangalore, India',
    city: 'Bangalore',
    country: 'India',
    jobId: 'graycommit-gtm-sales-exec-ai-bangalore',
    requisitionId: 'graycommit-gtm-sales-exec-ai-bangalore',
    sourceUrl: 'https://www.graycommit.com/careers',
    applyUrl: 'https://forms.gle/JRRyEqayaV32F3xC7',
    employmentType: null,
    experienceRequired: null,
    minimumQualification: null,
    preferredQualification: null,
    requiredSkills: [],
    postingDate: null,
    closingDate: null,
    jobDescription: 'Drive revenue growth by selling our AI-powered sales platform to enterprise customers and building strategic partnerships.',
  }])
})

test('Graycommit scraper recognizes the verified Friday, August 7, 2026 Expo shell with no public careers payload', async () => {
  const graycommit = await loadModule()
  assert.ok(graycommit, 'Graycommit scraper module should load')

  assert.equal(
    graycommit.extractBundleUrl(currentShellHtml),
    'https://www.graycommit.com/_expo/static/js/web/entry-215fea92581564a9c3e940efb96ccdb8.js',
  )
  assert.equal(graycommit.hasOfficialCareersShellSignal(currentShellHtml), true)
  assert.equal(graycommit.hasPublicCareersBundleSignal(currentShellBundleText), false)
  assert.equal(graycommit.hasVerifiedNoPublicCareersSignal(currentShellBundleText), true)
})

test('Graycommit scraper run decorates the verified India opening', async () => {
  const graycommit = await loadModule()
  assert.ok(graycommit, 'Graycommit scraper module should load')

  const requestedUrls = []
  const jobs = await graycommit.createGraycommitScraper({
    now: () => '2026-07-12T10:00:00.000Z',
  }).run({
    fetchText: async (url) => {
      requestedUrls.push(url)
      return careersHtml
    },
  })

  assert.deepEqual(requestedUrls, ['https://www.graycommit.com/careers'])
  assert.equal(jobs.length, 1)
  assert.deepEqual(
    {
      title: jobs[0].title,
      source: jobs[0].source,
      company: jobs[0].company,
      location: jobs[0].location,
      link: jobs[0].link,
      scrapedAt: jobs[0].scrapedAt,
    },
    {
      title: 'GTM Sales Exec - AI',
      source: 'graycommit',
      company: 'Graycommit',
      location: 'Bangalore, India',
      link: 'https://forms.gle/JRRyEqayaV32F3xC7',
      scrapedAt: '2026-07-12T10:00:00.000Z',
    },
  )
})

test('Graycommit returns an honest zero result when the verified careers route is an Expo shell with no public job markers', async () => {
  const graycommit = await loadModule()
  assert.ok(graycommit, 'Graycommit scraper module should load')

  const requestedUrls = []
  const jobs = await graycommit.createGraycommitScraper().run({
    fetchText: async (url) => {
      requestedUrls.push(url)
      if (url === graycommit.CAREERS_URL) return currentShellHtml
      if (url === 'https://www.graycommit.com/_expo/static/js/web/entry-215fea92581564a9c3e940efb96ccdb8.js') {
        return currentShellBundleText
      }

      throw new Error(`Unexpected Graycommit URL: ${url}`)
    },
  })

  assert.deepEqual(requestedUrls, [
    'https://www.graycommit.com/careers',
    'https://www.graycommit.com/_expo/static/js/web/entry-215fea92581564a9c3e940efb96ccdb8.js',
  ])
  assert.deepEqual(jobs, [])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Graycommit scraper fails closed when the official careers surface changes materially', async () => {
  const graycommit = await loadModule()
  assert.ok(graycommit, 'Graycommit scraper module should load')

  await assert.rejects(
    graycommit.createGraycommitScraper().run({
      fetchText: async () => `
        <html>
          <body>
            <h1>Graycommit</h1>
            <p>Product updates only.</p>
          </body>
        </html>
      `,
    }),
    /Graycommit official careers surface changed/i,
  )

  await assert.rejects(
    graycommit.createGraycommitScraper().run({
      fetchText: async (url) => {
        if (url === graycommit.CAREERS_URL) return currentShellHtml
        return `
          window.__routes = ['careers'];
          const applyLink = 'https://forms.gle/JRRyEqayaV32F3xC7';
        `
      },
    }),
    /Graycommit careers surface now exposes public listings and needs a structured scraper/i,
  )
})

// Synthetic controls for the product publisher. The registered replay uses retained original bodies.
const productHomepage = `<!doctype html><html><head>
  <title>Graycommit Go: stock screener for NSE and US stocks</title>
  <meta property="og:site_name" content="Graycommit"><link rel="canonical" href="https://graycommit.com">
  </head><body><main><h1>Data, not tips. For the stocks you own.</h1></main>
  <footer><p>Operated by Ritlo Technologies Private Limited.</p><a href="/learn">Learn</a></footer></body></html>`
const redirectUrls = ['https://www.graycommit.com/careers', 'https://www.graycommit.com/', 'https://graycommit.com/']
const htmlHeaders = { 'content-type': 'text/html; charset=utf-8' }

function productReplay(graycommit, mutate = page => page) {
  const calls = []
  const jobs = graycommit.run({ fetchImpl: async (url, init) => {
    const index = calls.length
    assert.equal(url, redirectUrls[index])
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    calls.push(url)
    const base = index === 0 ? { status: 307, headers: { ...htmlHeaders, location: '/' }, html: '' }
      : { status: 200, headers: htmlHeaders, html: productHomepage }
    const page = mutate({ ...base, url }, index)
    return Object.defineProperty(new Response(page.html, { status: page.status, headers: page.headers }), 'url', { value: page.url })
  } })
  return { jobs, calls }
}

test('Graycommit product redirect keeps company and India vacancy inventory unknown', async () => {
  const graycommit = await loadModule()
  const replay = productReplay(graycommit)
  const jobs = await replay.jobs
  const evidence = readInventoryEvidence(jobs)
  assert.deepEqual(replay.calls, redirectUrls)
  assert.equal(jobs.length, 0)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.firstParty, true)
  assert.equal(evidence.surface, graycommit.HOMEPAGE_URL)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.listingComplete, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

for (const target of ['https://another.example/', 'https://graycommit.com/', '/other']) {
  test(`Graycommit does not follow an unverified redirect to ${target}`, async () => {
    const replay = productReplay(await loadModule(), (page, index) => index === 0
      ? { ...page, headers: { ...htmlHeaders, location: target } } : page)
    await assert.rejects(replay.jobs, /official careers surface changed/)
    assert.deepEqual(replay.calls, redirectUrls.slice(0, 1))
  })
}

for (const [name, index, change] of [
  ['unverified product operator', 1, html => html.replace('Ritlo Technologies Private Limited', 'Different Employer')],
  ['new hiring link', 1, html => html.replace('</footer>', '<a href="/team-now">Careers</a></footer>')],
  ['changed apex canonical', 2, html => html.replace('https://graycommit.com', 'https://another.example')],
]) {
  test(`Graycommit rejects ${name} on the current product handoff`, async () => {
    const replay = productReplay(await loadModule(), (page, offset) => offset === index ? { ...page, html: change(page.html) } : page)
    await assert.rejects(replay.jobs, /verified (?:canonical )?product publisher or recruitment surface changed/)
    assert.deepEqual(replay.calls, redirectUrls.slice(0, index + 1))
  })
}

test('Graycommit stops at an HTTP 200 access challenge before the canonical page read', async () => {
  const replay = productReplay(await loadModule(), (page, index) => index === 1
    ? { ...page, headers: { ...htmlHeaders, 'cf-mitigated': 'challenge' } } : page)
  await assert.rejects(replay.jobs, { status: 200, failureKind: 'blocked_or_access_denied', abortRetries: true })
  assert.deepEqual(replay.calls, redirectUrls.slice(0, 2))
})

test('Graycommit historical Expo shell never requests a substituted offsite bundle', async () => {
  const graycommit = await loadModule()
  const calls = []
  await assert.rejects(graycommit.run({ fetchText: async url => {
    calls.push(url)
    return currentShellHtml.replace('/_expo/', 'https://another.example/_expo/')
  } }), /verified careers shell bundle declaration changed/)
  assert.deepEqual(calls, [graycommit.CAREERS_URL])
})
