import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const aboutPageHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title data-rh="true">About Us | Read More - LazyPay</title>
  </head>
  <body>
    <h1>About Us</h1>
    <p>We are part of PayU, a leading financial services provider in global growth markets.</p>
    <h2>India’s Credit Super-app</h2>
    <p>Get Credit in 90 seconds. Shop at Millions of Merchants. Pay Later.</p>
    <p>LazyPay Private Limited is a part of PayU group, a leading financial services provider in global market.</p>
    <p>Lending done by our Lending Partner – PayU Finance India Private Limited</p>
    <p>wecare@lazypay.in</p>
    <footer>© 2026 Lazypay. All rights reserved</footer>
  </body>
</html>
`

const publicJobsHtml = `
<!doctype html>
<html lang="en">
  <body>
    <h1>Open Jobs</h1>
    <a href="https://jobs.example.com/product-manager">Apply now</a>
  </body>
</html>
`

const loadModule = async () => {
  try {
    return await import('../../scraper/lazypay/script.js')
  } catch {
    assert.fail('Expected LazyPay scraper module at ../../scraper/lazypay/script.js')
  }
}

test('LazyPay scraper exports the verified PayU-affiliated exact-name sentinel contract', async () => {
  const lazypay = await loadModule()

  assert.equal(lazypay.COMPANY, 'LazyPay')
  assert.equal(lazypay.OFFICIAL_BRAND_NAME, 'LazyPay Private Limited')
  assert.equal(lazypay.VERIFIED_ON, '2026-12-29')
  assert.equal(lazypay.HOMEPAGE_URL, 'https://www.lazypay.in/')
  assert.equal(lazypay.ABOUT_PAGE_URL, 'https://lazypay.in/about-us')
  assert.equal(lazypay.PARENT_CAREERS_URL, 'https://corporate.payu.in/careers/')
  assert.equal(lazypay.PARENT_JOB_BOARD_URL, 'https://careers.payu.in/PayU/go/_/514880/')
  assert.equal(lazypay.EXPECTED_404_URL, 'https://www.lazypay.in/404')
  assert.equal(lazypay.hasOfficialAboutPageSignal(aboutPageHtml), true)
  assert.equal(lazypay.pageExposesPublicJobListings(aboutPageHtml), false)
  assert.equal(lazypay.pageExposesPublicJobListings(publicJobsHtml), true)
})

test('LazyPay historical callbacks preserve the original 404 contract with a coverage hold', async () => {
  const lazypay = await loadModule()
  const requestedUrls = []

  const jobs = await lazypay.createLazyPayScraper().run({
    fetchPage: async (url) => {
      requestedUrls.push(url)

      if (url === lazypay.ABOUT_PAGE_URL) {
        return { status: 200, url, html: aboutPageHtml }
      }

      if (lazypay.NO_PUBLIC_CAREER_ROUTE_URLS.includes(url)) {
        return { status: 404, url: lazypay.EXPECTED_404_URL, html: '<html><body>404</body></html>' }
      }

      throw new Error(`Unexpected LazyPay URL: ${url}`)
    },
  })

  assert.deepEqual(requestedUrls, [
    lazypay.ABOUT_PAGE_URL,
    ...lazypay.NO_PUBLIC_CAREER_ROUTE_URLS,
  ])
  assert.deepEqual(jobs, [])
  assert.equal(readInventoryEvidence(jobs)?.reason, 'lazypay-historical-vacancy-inventory-unverified')
  assert.equal(readInventoryEvidence(jobs)?.lifecycleCleanupAllowed, false)
})

test('LazyPay fails closed when the exact-name about page or common careers routes stop matching the verified sentinel surface', async () => {
  const lazypay = await loadModule()

  await assert.rejects(
    lazypay.createLazyPayScraper().run({
      fetchPage: async (url) => {
        if (url === lazypay.ABOUT_PAGE_URL) {
          return { status: 200, url, html: '<html><body>Unexpected</body></html>' }
        }

        if (lazypay.NO_PUBLIC_CAREER_ROUTE_URLS.includes(url)) {
          return { status: 404, url: lazypay.EXPECTED_404_URL, html: '<html><body>404</body></html>' }
        }

        throw new Error(`Unexpected LazyPay URL: ${url}`)
      },
    }),
    /verified about page/i,
  )

  await assert.rejects(
    lazypay.createLazyPayScraper().run({
      fetchPage: async (url) => {
        if (url === lazypay.ABOUT_PAGE_URL) {
          return { status: 200, url, html: publicJobsHtml }
        }

        if (lazypay.NO_PUBLIC_CAREER_ROUTE_URLS.includes(url)) {
          return { status: 404, url: lazypay.EXPECTED_404_URL, html: '<html><body>404</body></html>' }
        }

        throw new Error(`Unexpected LazyPay URL: ${url}`)
      },
    }),
    /first-party public jobs surface/i,
  )

  await assert.rejects(
    lazypay.createLazyPayScraper().run({
      fetchPage: async (url) => {
        if (url === lazypay.ABOUT_PAGE_URL) {
          return { status: 200, url, html: aboutPageHtml }
        }

        if (lazypay.NO_PUBLIC_CAREER_ROUTE_URLS.includes(url)) {
          return { status: 200, url, html: publicJobsHtml }
        }

        throw new Error(`Unexpected LazyPay URL: ${url}`)
      },
    }),
    /verified no-public-careers route changed/i,
  )
})

// Synthetic controls for the current HTTP reader. The exact current documents are checked in registered replay.
const currentAbout = aboutPageHtml.replace('</head>', `
  <link rel="canonical" href="https://lazypay.in/about-us">
  <meta property="og:site_name" content="LazyPay Website">
</head>`).replace('</body>', '<a href="/personal-loan">Apply now</a></body>')

function makeResponse(url, body, status = 200, headers = { 'content-type': 'text/html' }) {
  const response = new Response(body, { status, headers })
  Object.defineProperty(response, 'url', { value: url })
  return response
}

test('LazyPay does not treat a group careers link as verified LazyPay vacancy authority', async () => {
  const lazypay = await loadModule()
  const calls = []
  await assert.rejects(lazypay.run({ fetchImpl: async (url, init) => {
    calls.push(url)
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'manual')
    const groupLink = '<a href="https://corporate.payu.in/careers/">PayU Careers</a>'
    return makeResponse(url, currentAbout.replace('</body>', `${groupLink}</body>`))
  } }), error => error.softFailure === true && /needs employer verification/.test(error.message))
  assert.deepEqual(calls, [lazypay.ABOUT_PAGE_URL])
})

test('LazyPay requires the active first-party brand and distinct lender declarations', async () => {
  const lazypay = await loadModule()
  const calls = []
  await assert.rejects(lazypay.run({ fetchImpl: async (url) => {
    calls.push(url)
    const wrongPublisher = currentAbout.replace('LazyPay Private Limited is a part of PayU group', 'PayU India is a part of PayU group')
    return makeResponse(url, wrongPublisher)
  } }), error => error.abortRetries === true && /corporate publisher identity has changed/.test(error.message))
  assert.deepEqual(calls, [lazypay.ABOUT_PAGE_URL])
})

test('LazyPay stops at a challenged homepage while retaining the verified About identity', async () => {
  const lazypay = await loadModule()
  const calls = []
  const jobs = await lazypay.run({ fetchImpl: async (url) => {
    calls.push(url)
    if (url === lazypay.ABOUT_PAGE_URL) return makeResponse(url, currentAbout)
    assert.equal(url, lazypay.HOMEPAGE_URL)
    return makeResponse(url, '<title>Attention Required! | Cloudflare</title>', 403)
  } })
  assert.deepEqual(calls, [lazypay.ABOUT_PAGE_URL, lazypay.HOMEPAGE_URL])
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.publisherVerified, true)
  assert.equal(jobs.nativeCollectionEvidence.failureKind, 'blocked_or_access_denied')
  assert.equal(readInventoryEvidence(jobs)?.reason, 'lazypay-corporate-access-challenge-http-403')
  assert.equal(readInventoryEvidence(jobs)?.indiaFacetCount, null)
  assert.equal(readInventoryEvidence(jobs)?.lifecycleCleanupAllowed, false)
})
