import assert from 'node:assert/strict'
import test from 'node:test'
import { buildScrapers } from '../providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'

const stackboxModule = await import('../../scraper/stackbox/script.js').catch(() => ({}))

const {
  BROKEN_ROUTE_URL,
  CAREERS_URL,
  COMPANY,
  DISPOSITION,
  HOMEPAGE_URL,
  NOT_FOUND_CANONICAL_URL,
  SOURCE,
  VERIFIED_SURFACE_SUMMARY,
  createStackboxScraper,
  hasVerifiedHomepage,
  isVerifiedBrokenCompanyRoute,
  run,
} = stackboxModule

const VERIFIED_HOMEPAGE_HTML = `
  <!doctype html>
  <html lang="en">
    <head>
      <title>Stackbox | Cloud WMS, TMS, OMS &amp; Route-to-Market Platform - India</title>
      <link rel="canonical" href="https://www.stackbox.xyz" />
    </head>
    <body>
      <main>
        <h1>Stackbox</h1>
        <p>Lead the Next Fulfilment Era</p>
        <p>We are the premier supply chain SaaS partners for growing enterprises.</p>
        <a href="/resources/about-us">About us</a>
      </main>
    </body>
  </html>
`

const VERIFIED_BROKEN_ROUTE_HTML = `
  <!doctype html>
  <html lang="en">
    <head>
      <title>Stackbox</title>
      <link rel="canonical" href="${NOT_FOUND_CANONICAL_URL}" />
    </head>
    <body>
      <main>
        <div>404</div>
        <h1>Page Not Found</h1>
        <p>The page you are looking for doesn't exist or has been moved</p>
        <a href="/">Back to Home</a>
      </main>
    </body>
  </html>
`

test('Stackbox validates the homepage and the branded broken company route', async () => {
  const requestedUrls = []

  const jobs = await run({
    fetchPage: async (url) => {
      requestedUrls.push(url)
      if (url === HOMEPAGE_URL) {
        return {
          status: 200,
          url: HOMEPAGE_URL,
          html: VERIFIED_HOMEPAGE_HTML,
        }
      }

      if (url === CAREERS_URL) {
        return {
          status: 404,
          url: BROKEN_ROUTE_URL,
          html: VERIFIED_BROKEN_ROUTE_HTML,
        }
      }

      assert.fail(`Unexpected fetchPage URL: ${url}`)
    },
  })

  assert.deepEqual(requestedUrls, [HOMEPAGE_URL, CAREERS_URL])
  assert.deepEqual(jobs, [])
  assert.equal(SOURCE, 'stackbox')
  assert.equal(COMPANY, 'Stackbox')
  assert.equal(DISPOSITION, 'verified-homepage-with-broken-company-route-sentinel')
  assert.match(VERIFIED_SURFACE_SUMMARY, /Saturday, August 1, 2026/)
  assert.match(VERIFIED_SURFACE_SUMMARY, /untitled\/about-us/i)
  assert.match(VERIFIED_SURFACE_SUMMARY, /canonical https:\/\/www\.stackbox\.xyz\/404/i)
  assert.equal(typeof createStackboxScraper, 'function')
  assert.equal(hasVerifiedHomepage(VERIFIED_HOMEPAGE_HTML), true)
  assert.equal(
    isVerifiedBrokenCompanyRoute({
      status: 404,
      url: BROKEN_ROUTE_URL,
      html: VERIFIED_BROKEN_ROUTE_HTML,
    }),
    true,
  )
})

test('Stackbox rejects when the verified homepage disappears', async () => {
  assert.equal(
    hasVerifiedHomepage(`
      <html>
        <head><title>Example</title></head>
        <body><h1>Example</h1></body>
      </html>
    `),
    false,
  )

  await assert.rejects(
    run({
      fetchPage: async (url) => ({
        status: 200,
        url,
        html: '<html><head><title>Example</title></head><body><h1>Example</h1></body></html>',
      }),
    }),
    /verified homepage/i,
  )
})

test('Stackbox rejects when the broken company route no longer resolves to the branded 404 surface', async () => {
  await assert.rejects(
    run({
      fetchPage: async (url) => {
        if (url === HOMEPAGE_URL) {
          return {
            status: 200,
            url: HOMEPAGE_URL,
            html: VERIFIED_HOMEPAGE_HTML,
          }
        }

        return {
          status: 200,
          url: 'https://www.stackbox.xyz/resources/about-us',
          html: `
            <html>
              <head><title>About Us | Stackbox</title></head>
              <body><h1>About us</h1></body>
            </html>
          `,
        }
      },
    }),
    /branded 404 surface/i,
  )
})

test('Stackbox still supports fetchHtml-based unit injection for the homepage plus broken route sentinel', async () => {
  const jobs = await run({
    fetchHtml: async (url) => {
      if (url === HOMEPAGE_URL) return VERIFIED_HOMEPAGE_HTML
      if (url === CAREERS_URL) return VERIFIED_BROKEN_ROUTE_HTML
      assert.fail(`Unexpected fetchHtml URL: ${url}`)
    },
  })

  assert.deepEqual(jobs, [])
})

const liveResponse = (url, html, status = 200, headers = {}) => {
  const response = new Response(html, { status, headers: { 'content-type': 'text/html', ...headers } })
  Object.defineProperty(response, 'url', { value: url })
  return response
}

test('registered Stackbox preserves a genuine HTTP 200 access challenge and stops at the homepage', async () => {
  const scraper = buildScrapers().find(item => item.name === 'stackbox')
  const calls = []
  assert.equal(scraper.provider.verifiedIndiaJobCount, null)
  assert.equal(scraper.provider.lifecycleCleanupAllowed, false)
  await assert.rejects(scraper.run({
    async fetchImpl(url, init) {
      calls.push([url, init.redirect, init.credentials])
      return {
        status: 200, url, headers: new Headers({ 'cf-mitigated': 'challenge' }), body: null,
        async text() { assert.fail('Challenge response must stay unread') },
      }
    },
  }), error => error.httpStatus === 200 && error.accessChallenge === true
    && error.failureKind === 'blocked_or_access_denied' && error.lifecycleCleanupAllowed === false)
  assert.deepEqual(calls, [[HOMEPAGE_URL, 'manual', 'omit']])
})

test('Stackbox holds an unknown company redirect and ignores its body and destination', async () => {
  const calls = []
  await assert.rejects(run({
    async fetchImpl(url) {
      calls.push(url)
      if (url === HOMEPAGE_URL) return liveResponse(url, VERIFIED_HOMEPAGE_HTML)
      return liveResponse(url, null, 302, { location: 'https://other.example/company' })
    },
  }), error => error.httpStatus === 302 && error.responseUrl === CAREERS_URL)
  assert.deepEqual(calls, [HOMEPAGE_URL, CAREERS_URL])
})

test('Stackbox retains scoped coverage for the reviewed historical redirect and branded 404', async () => {
  const calls = []
  const jobs = await run({
    async fetchImpl(url) {
      calls.push(url)
      if (url === HOMEPAGE_URL) return liveResponse(url, VERIFIED_HOMEPAGE_HTML)
      if (url === CAREERS_URL) return liveResponse(url, null, 301, { location: new URL(BROKEN_ROUTE_URL).pathname })
      assert.equal(url, BROKEN_ROUTE_URL)
      return liveResponse(url, VERIFIED_BROKEN_ROUTE_HTML, 404)
    },
  })
  assert.deepEqual(calls, [HOMEPAGE_URL, CAREERS_URL, BROKEN_ROUTE_URL])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})
