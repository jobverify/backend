import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const loadModule = async () => {
  try {
    return await import('./script.js')
  } catch {
    assert.fail('Expected Odico scraper module at ./script.js')
  }
}

const buildSedoChallengeHtml = (domain) => `
  <!doctype html>
  <html lang="en-US">
    <head>
      <title>Just a moment...</title>
      <meta name="robots" content="noindex,nofollow">
    </head>
    <body>
      <div class="main-content">
        <noscript>
          <span id="challenge-error-text">Enable JavaScript and cookies to continue</span>
        </noscript>
      </div>
      <script>
        window._cf_chl_opt = {
          cZone: 'sedo.com',
          cType: 'managed',
          cUPMDTk: "/search/details/?domain=${domain}&campaignId=329145&origin=sales_lander_15",
          fa: "/search/details/?domain=${domain}&campaignId=329145&origin=sales_lander_15"
        }
      </script>
    </body>
  </html>
`

const dnsFailurePage = (url) => ({
  status: 'DNS_ERROR',
  url,
  html: '',
  errorMessage: `getaddrinfo ENOTFOUND ${new URL(url).hostname}`,
})

test('Odico sentinel pins the verified parked and unresolved first-party contract from July 13, 2026', async () => {
  const odico = await loadModule()

  assert.equal(odico.SOURCE, 'odico')
  assert.equal(odico.COMPANY, 'Odico')
  assert.equal(odico.VERIFIED_AT, '2026-07-13')
  assert.deepEqual(odico.PARKED_ROUTE_URLS, [
    'https://odico.com/',
    'https://odico.com/careers',
    'https://odico.com/jobs',
    'http://www.odico.com/',
    'http://www.odico.com/careers',
  ])
  assert.deepEqual(odico.UNRESOLVED_DOMAIN_URLS, [
    'https://odico.dk/',
    'https://www.odico.dk/',
  ])

  assert.equal(
    odico.hasVerifiedSedoParkingSignal(buildSedoChallengeHtml('odico.com'), 'odico.com'),
    true,
  )
  assert.equal(
    odico.hasVerifiedSedoParkingSignal(buildSedoChallengeHtml('www.odico.com'), 'www.odico.com'),
    true,
  )
  assert.equal(odico.hasPublicJobsSignal(buildSedoChallengeHtml('odico.com')), false)
  assert.equal(odico.hasDnsResolutionFailure('getaddrinfo ENOTFOUND odico.dk'), true)
  assert.equal(
    odico.isVerifiedUnresolvedFirstPartySurface(dnsFailurePage('https://odico.dk/')),
    true,
  )
  assert.equal(
    odico.isVerifiedParkedFirstPartySurface({
      status: 403,
      url: 'https://odico.com/',
      html: buildSedoChallengeHtml('odico.com'),
      errorMessage: '',
    }, 'odico.com'),
    true,
  )
})

test('Odico stops at the exact Sedo declaration after a single anonymous homepage request', async () => {
  const odico = await loadModule()
  const requestedUrls = []
  const jobs = await odico.createOdicoScraper().run({
    fetchImpl: async (url, options) => {
      requestedUrls.push(url)
      assert.equal(url, odico.HOMEPAGE_URL)
      assert.equal(options.method, 'GET')
      assert.equal(options.redirect, 'manual')
      assert.equal(options.credentials, 'omit')
      const response = new Response('<title>301 Moved Permanently</title>', { status: 301, headers: {
        'content-type': 'text/html', location: odico.SEDO_SALE_URL,
      } })
      return Object.defineProperty(response, 'url', { value: url })
    },
  })
  assert.deepEqual(requestedUrls, [odico.HOMEPAGE_URL])
  assert.deepEqual(jobs, [])
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.pagesFetched, 1)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.deepEqual(jobs.nativeCollectionEvidence, { httpStatus: 301, requestedUrl: odico.HOMEPAGE_URL,
    location: odico.SEDO_SALE_URL, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    companyIndiaTotal: null, companyGlobalTotal: null })
})

test('Odico holds unexpected redirects and an unqualified newly visible jobs page', async () => {
  const odico = await loadModule()
  const pages = [
    { status: 301, location: odico.SEDO_SALE_URL.replace('domain=odico.com', 'domain=unrelated.example'), html: '' },
    { status: 302, location: 'https://odico.dk/', html: '' },
    { status: 200, html: '<title>Odico Careers</title><h1>Current Openings</h1>' },
  ]
  for (const page of pages) {
    const calls = []
    await assert.rejects(odico.createOdicoScraper().run({ fetchPage: async url => {
      calls.push(url)
      return { ...page, url }
    } }), { failureKind: 'coverage_gap', abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false })
    assert.deepEqual(calls, [odico.HOMEPAGE_URL])
  }
})

test('Odico preserves a terminal challenge or rate limit ahead of redirect evidence', async () => {
  const odico = await loadModule()
  for (const status of [200, 429]) {
    const calls = []
    await assert.rejects(odico.createOdicoScraper().run({ fetchPage: async url => {
      calls.push(url)
      return { url, status, location: odico.SEDO_SALE_URL, html: status === 200 ? buildSedoChallengeHtml('odico.com') : '' }
    } }), { httpStatus: status, failureKind: 'blocked_or_access_denied', abortRetries: true, lifecycleCleanupAllowed: false })
    assert.deepEqual(calls, [odico.HOMEPAGE_URL])
  }
})
