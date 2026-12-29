import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const OFFICIAL_HOME_HTML = `
<!doctype html>
<html lang="en">
  <head>
    <title>Mahanagar Gas Limited, (MGL)</title>
  </head>
  <body>
    <header>Mahanagar Gas Limited</header>
    <a href="/residential-png">PNG Rate</a>
    <a href="/cng">CNG Rate</a>
    <p>Emergency No 18002669944</p>
    <a href="/CNG/Apply-for-CNG-Retail-Outlet">Apply for CNG retail Outlet</a>
  </body>
</html>
`

const CURRENT_HOME_HTML = `<!doctype html><html lang="en"><head>
  <!--<title>Mahanagar Gas Limited, (MGL)</title>-->
  <title>Mahanagar Gas Limited (MGL) | Official Website</title>
  <meta property="og:site_name" content="Mahanagar Gas Limited">
  <link rel="canonical" href="https://www.mahanagargas.com/">
  </head><body><app-root></app-root><script type="module" src="main.js"></script></body></html>`

const loadScriptModule = async () => {
  try {
    return await import('../../scraper/mahanagargas/script.js')
  } catch {
    assert.fail('Expected Mahanagar Gas scraper module at ../../scraper/mahanagargas/script.js')
  }
}

test('Mahanagar Gas validates the reachable official shell for the current no-public-jobs state', async () => {
  const mahanagarGas = await loadScriptModule()

  assert.equal(mahanagarGas.SOURCE, 'mahanagargas')
  assert.equal(mahanagarGas.COMPANY, 'Mahanagar Gas')
  assert.equal(mahanagarGas.OFFICIAL_BRAND_NAME, 'Mahanagar Gas Limited')
  assert.equal(mahanagarGas.VERIFIED_ON, '2026-12-29')
  assert.equal(mahanagarGas.HOMEPAGE_URL, 'https://www.mahanagargas.com/')
  assert.equal(mahanagarGas.CURRENT_OPPORTUNITIES_URL, 'https://www.mahanagargas.com/MGL-corporate/career/current-opp')
  assert.equal(mahanagarGas.hasOfficialMahanagarGasSurfaceSignal(OFFICIAL_HOME_HTML), true)
  assert.equal(mahanagarGas.hasOfficialMahanagarGasSurfaceSignal(CURRENT_HOME_HTML), true)
  for (const drift of ['href="https://other.example/"', 'href="/MGL-corporate/career/current-opp"']) {
    assert.equal(mahanagarGas.hasOfficialMahanagarGasSurfaceSignal(CURRENT_HOME_HTML.replace('href="https://www.mahanagargas.com/"', drift)), false)
  }
  assert.equal(mahanagarGas.hasOfficialMahanagarGasSurfaceSignal(CURRENT_HOME_HTML.replace('src="main.js"', 'src="https://other.example/main.js"')), false)
  assert.equal(mahanagarGas.hasPublicJobsSignal(OFFICIAL_HOME_HTML), false)
  assert.equal(
    mahanagarGas.hasPublicJobsSignal('<main><h1>Current Openings</h1><a href="/jobs/1">Apply Now</a></main>'),
    true,
  )
  assert.equal(
    mahanagarGas.isExpectedNoPublicJobsSurface({
      status: 200,
      html: OFFICIAL_HOME_HTML,
    }),
    true,
  )
})

test('Mahanagar Gas reads the current corporate publisher and its approved careers route with vacancy scope held', async () => {
  const mahanagarGas = await loadScriptModule()
  const requestedUrls = []

  const jobs = await mahanagarGas.createMahanagarGasScraper().run({
    fetchImpl: async (url, init) => {
      requestedUrls.push(url)
      assert.equal(init.method, 'GET')
      assert.equal(init.redirect, 'manual')
      assert.equal(init.credentials, 'omit')
      return Object.defineProperty(new Response(CURRENT_HOME_HTML), 'url', { value: url })
    },
  })

  assert.deepEqual(requestedUrls, [mahanagarGas.HOMEPAGE_URL, mahanagarGas.CURRENT_OPPORTUNITIES_URL])
  assert.equal(jobs.length, 0)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
})

test('Mahanagar Gas preserves earlier publisher identity with an unverified coverage result', async () => {
  const mahanagarGas = await loadScriptModule()
  const urls = []
  const jobs = await mahanagarGas.run({ probeUrl: async url => {
    urls.push(url)
    return { status: 200, finalUrl: url, html: OFFICIAL_HOME_HTML }
  } })
  assert.deepEqual(urls, [mahanagarGas.HOMEPAGE_URL])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Mahanagar Gas fails closed when the official shell changes or a public jobs signal appears', async () => {
  const mahanagarGas = await loadScriptModule()

  await assert.rejects(
    mahanagarGas.createMahanagarGasScraper().run({
      probeUrl: async (url) => ({
        url,
        finalUrl: url,
        status: 200,
        html: '<html><title>Different Company</title><body>Homepage now responds.</body></html>',
        errorKind: null,
      }),
    }),
    /official first-party root/i,
  )

  await assert.rejects(
    mahanagarGas.createMahanagarGasScraper().run({
      probeUrl: async (url) => {
        if (url === mahanagarGas.CURRENT_OPPORTUNITIES_URL) {
          return {
            url,
            finalUrl: url,
            status: 200,
            html: '<html><title>Jobs</title><body><h1>Current Openings</h1><a href="/jobs/engineer">Apply now</a></body></html>',
            errorKind: null,
          }
        }

        return {
          url,
          finalUrl: url,
          status: 200,
          html: CURRENT_HOME_HTML,
          errorKind: null,
        }
      },
    }),
    /public careers page/i,
  )

  await assert.rejects(
    mahanagarGas.createMahanagarGasScraper().run({
      probeUrl: async (url) => ({
        url,
        finalUrl: url,
        status: null,
        html: null,
        errorKind: 'dns',
      }),
    }),
    error => error.failureKind === 'network_or_timeout' && error.errorKind === 'dns',
  )
})

test('Mahanagar Gas stops at publisher access challenges and unreviewed redirects', async () => {
  const mahanagarGas = await loadScriptModule()
  for (const result of [
    { status: 403, accessChallenge: false },
    { status: 200, accessChallenge: true },
    { status: 301, location: 'https://other.example/careers' },
  ]) {
    const calls = []
    await assert.rejects(mahanagarGas.run({ probeUrl: async url => {
      calls.push(url)
      return { ...result, finalUrl: url, html: CURRENT_HOME_HTML }
    } }), error => error.abortRetries === true && error.lifecycleCleanupAllowed === false
      && error.failureKind === (result.status === 301 ? 'surface_drift_or_fail_closed' : 'blocked_or_access_denied'))
    assert.deepEqual(calls, [mahanagarGas.HOMEPAGE_URL])
  }
})
