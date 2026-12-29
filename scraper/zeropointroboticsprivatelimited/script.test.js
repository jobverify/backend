import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const loadModule = async () => {
  try {
    return await import('./script.js')
  } catch {
    assert.fail('Expected Zeropoint Robotics Private Limited scraper module at ./script.js')
  }
}

const parkedPageHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>ZeropointRobotics.com is for sale | HugeDomains</title>
  </head>
  <body>
    <main>
      <h1>ZeropointRobotics.com is for sale</h1>
      <p>Own this domain today.</p>
      <a href="/domain_profile.cfm?d=ZeropointRobotics.com">Buy Now</a>
      <p>HugeDomains helps you secure premium domains.</p>
    </main>
  </body>
</html>
`

const publicJobsHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Careers | Zeropoint Robotics</title>
  </head>
  <body>
    <main>
      <h1>Current Openings</h1>
      <a href="https://jobs.lever.co/zeropointrobotics/founding-robotics-engineer">Apply now</a>
    </main>
  </body>
</html>
`

const parkedPage = {
  status: 200,
  url: 'https://www.hugedomains.com/domain_profile.cfm?d=zeropointrobotics.com',
  html: parkedPageHtml,
}

test('Zeropoint Robotics Private Limited sentinel pins the verified HugeDomains parked first-party surface from July 13, 2026', async () => {
  const scraper = await loadModule()

  assert.equal(scraper.SOURCE, 'zeropointroboticsprivatelimited')
  assert.equal(scraper.COMPANY, 'Zeropoint Robotics Private Limited')
  assert.equal(scraper.VERIFIED_ON, '2026-07-13')
  assert.equal(
    scraper.VERIFIED_SURFACE_SUMMARY,
    'No trustworthy first-party careers surface was discoverable on July 13, 2026; the verified Zeropoint Robotics first-party homepage and careers-like routes all redirected to the same HugeDomains parked page for zeropointrobotics.com.',
  )
  assert.equal(
    scraper.PARKED_TARGET_URL,
    'https://www.hugedomains.com/domain_profile.cfm?d=zeropointrobotics.com',
  )
  assert.deepEqual(scraper.CHECKED_ROUTE_URLS, [
    'http://zeropointrobotics.com/',
    'http://www.zeropointrobotics.com/',
    'http://zeropointrobotics.com/careers',
    'http://www.zeropointrobotics.com/careers',
    'http://zeropointrobotics.com/jobs',
    'http://www.zeropointrobotics.com/jobs',
  ])
  assert.equal(scraper.hasVerifiedParkedPageSignal(parkedPage), true)
  assert.equal(scraper.hasVerifiedParkedPageSignal({
    ...parkedPage,
    url: 'https://example.com/domain_profile.cfm?d=zeropointrobotics.com',
  }), false)
  assert.equal(scraper.hasPublicJobsSignal(parkedPageHtml), false)
  assert.equal(scraper.hasPublicJobsSignal(publicJobsHtml), true)
})

test('Zeropoint Robotics follows the exact declared sale profile and retains unknown vacancy coverage', async () => {
  const scraper = await loadModule()
  const requestedUrls = []

  const jobs = await scraper.createZeropointRoboticsScraper().run({
    fetchPage: async (url) => {
      requestedUrls.push(url)
      if (url === scraper.HOMEPAGE_URL) return { status: 302, url, location: parkedPage.url }
      return parkedPage
    },
  })

  assert.deepEqual(requestedUrls, [scraper.HOMEPAGE_URL, parkedPage.url])
  assert.deepEqual(jobs, [])
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.firstParty, false)
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
})

test('Zeropoint Robotics keeps changed first-party pages held without probing aliases', async () => {
  const scraper = await loadModule()
  for (const html of ['<html><body><h1>Zeropoint Robotics</h1></body></html>', publicJobsHtml]) {
    const requested = []
    const jobs = await scraper.createZeropointRoboticsScraper().run({
      fetchPage: async (url) => {
        requested.push(url)
        return { status: 200, url, html }
      },
    })
    assert.deepEqual(requested, [scraper.HOMEPAGE_URL])
    assert.deepEqual(jobs, [])
    assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  }
})

test('Zeropoint Robotics preserves an actual parking-page access denial and stops at that destination', async () => {
  const scraper = await loadModule()
  const requested = []
  await assert.rejects(scraper.createZeropointRoboticsScraper().run({
    fetchPage: async (url) => {
      requested.push(url)
      if (url === scraper.HOMEPAGE_URL) return { status: 302, url, location: parkedPage.url }
      assert.equal(url, parkedPage.url)
      return { status: 403, url, accessChallenge: true, html: '<title>Just a moment</title>' }
    },
  }), error => {
    assert.equal(error.status, 403)
    assert.equal(error.accessChallenge, true)
    assert.equal(error.failureKind, 'blocked_or_access_denied')
    assert.equal(error.upstreamOutage, true)
    assert.equal(error.abortRetries, true)
    assert.equal(error.inventoryEvidence.status, 'coverage-gap')
    assert.equal(error.inventoryEvidence.reportedTotal, null)
    assert.equal(error.inventoryEvidence.indiaFacetCount, null)
    assert.equal(error.inventoryEvidence.lifecycleCleanupAllowed, false)
    return true
  })
  assert.deepEqual(requested, [scraper.HOMEPAGE_URL, parkedPage.url])
})

test('Zeropoint Robotics keeps foreign and further redirects outside the exact route', async () => {
  const scraper = await loadModule()
  for (const initial of ['https://somewhere.example/', parkedPage.url]) {
    const requested = []
    const jobs = await scraper.createZeropointRoboticsScraper().run({
      fetchPage: async (url) => {
        requested.push(url)
        return { status: 302, url, location: url === scraper.HOMEPAGE_URL ? initial : 'https://somewhere.example/' }
      },
    })
    assert.deepEqual(requested, initial === parkedPage.url ? [scraper.HOMEPAGE_URL, parkedPage.url] : [scraper.HOMEPAGE_URL])
    assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  }
})

test('Zeropoint Robotics stops at a blocked initial response even if it supplies a broker link', async () => {
  const scraper = await loadModule()
  const requested = []
  await assert.rejects(scraper.createZeropointRoboticsScraper().run({
    fetchPage: async (url) => {
      requested.push(url)
      return { status: 429, url, location: parkedPage.url, retryAfter: '90' }
    },
  }), error => error.status === 429 && error.retryAfter === '90' && error.inventoryEvidence.lifecycleCleanupAllowed === false)
  assert.deepEqual(requested, [scraper.HOMEPAGE_URL])
})
