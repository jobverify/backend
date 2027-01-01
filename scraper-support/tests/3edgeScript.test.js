import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'
import { createCatalogScraper, getScraperCatalog } from '../providers/index.js'

const load3EdgeModule = async () => {
  try {
    return await import('../../scraper/3edge/script.js')
  } catch {
    return null
  }
}

const homepageHtml = `
  <html>
    <head>
      <title>3Edge Institute: Software Training in Chennai</title>
      <script type="application/ld+json">{
        "@type":"EducationalOrganization", "name":"3Edge Solutions", "url":"https://www.3edge.in",
        "address":{"addressLocality":"Chennai", "addressCountry":"IN"}
      }</script>
    </head>
    <body>
      <nav>
        <a href="/about-us">About 3Edge</a>
        <a href="#">Open Positions</a>
      </nav>
      <h1>Build your career with 3Edge Solutions</h1>
      <p>Training and career preparation for students.</p>
    </body>
  </html>
`

const notFoundHtml = `
  <html>
    <head>
      <title>404 Not Found</title>
    </head>
    <body>
      <h1>Not Found</h1>
    </body>
  </html>
`

test('official site is present while public career routes are missing', async () => {
  const edge = await load3EdgeModule()
  assert.ok(edge)

  assert.equal(edge.hasOfficialSiteSignal(homepageHtml), true)
  assert.equal(edge.isMissingCareerRoute(notFoundHtml), true)
})

test('run keeps homepage discovery unqualified without probing guessed career routes', async () => {
  const edge = await load3EdgeModule()
  assert.ok(edge)

  const requestedUrls = []
  const jobs = await edge.create3EdgeScraper().run({
    fetchText: async (url) => {
      requestedUrls.push(url)

      if (url === edge.CAREER_PAGE_URL) {
        return homepageHtml
      }

      throw new Error(`Unexpected URL: ${url}`)
    },
  })

  assert.deepEqual(requestedUrls, ['https://www.3edge.in/'])
  assert.deepEqual(jobs, [])
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.firstParty, false)
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
})

const registered = () => createCatalogScraper(getScraperCatalog().find(provider => provider.source === '3edge'))

function mockPublicHomepage(html, calls) {
  return async (url, init) => {
    calls.push(url)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    const response = new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  }
}

test('registered 3Edge reads the Chennai publisher and ignores a placeholder openings link', async () => {
  const calls = []
  const jobs = await registered().run({ fetchImpl: mockPublicHomepage(homepageHtml, calls) })
  const evidence = readInventoryEvidence(jobs)
  assert.deepEqual(calls, ['https://www.3edge.in/'])
  assert.equal(evidence.firstParty, true)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.reportedTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
  assert.deepEqual(jobs.nativeCollectionEvidence.observations, [])
})

test('registered 3Edge rejects the former publisher and contradictory structured geography', async () => {
  for (const html of [
    '<title>3Edge Technologies: When it comes down to IT</title>',
    homepageHtml.replace('"addressCountry":"IN"', '"addressCountry":"GR"'),
  ]) {
    const calls = []
    await assert.rejects(registered().run({ fetchImpl: mockPublicHomepage(html, calls) }), error => {
      assert.match(error.message, /publisher identity changed/)
      assert.equal(error.inventoryEvidence.firstParty, false)
      assert.equal(error.inventoryEvidence.reportedTotal, null)
      return true
    })
    assert.deepEqual(calls, ['https://www.3edge.in/'])
  }
})
