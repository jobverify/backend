import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const redirectedHomepageHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>MSP Square</title>
    <meta
      name="description"
      content="The Next Generation MSP model, powered by AI, Automation, and Offshore Excellence. Achieve unmatched productivity, profitability, and scalability."
    />
  </head>
  <body>
    <main>
      <h1>MSP Square</h1>
      <nav>
        <a href="/About">About</a>
        <a href="/Contact">Contact</a>
        <a href="/ManagedHelpdesk">Managed Helpdesk</a>
        <a href="/ManagedSecuritySOC">Managed Security SOC</a>
        <a href="/resource-bank">Resource Bank</a>
      </nav>
    </main>
  </body>
</html>
`

const loadModule = async () => {
  try {
    return await import('../../scraper/uandsquaresolutions/script.js')
  } catch {
    assert.fail('Expected U&D Square Solutions scraper module at ../../scraper/uandsquaresolutions/script.js')
  }
}

test('U&D Square Solutions retains the verified MSP Square redirect target and earlier homepage format', async () => {
  const uds = await loadModule()

  assert.equal(uds.SOURCE, 'uandsquaresolutions')
  assert.equal(uds.COMPANY, 'U&D Square Solutions')
  assert.equal(uds.HOMEPAGE_URL, 'http://www.udsquare.com/')
  assert.equal(uds.REDIRECT_TARGET_URL, 'https://mspsquare.com/')
  assert.equal(uds.VERIFIED_ON, '2026-12-28')
  assert.equal(uds.hasRedirectedHomepageSignal(redirectedHomepageHtml), true)
  assert.equal(uds.pageExposesPublicJobListings(redirectedHomepageHtml), false)
})

test('U&D Square Solutions returns [] while the first-party site only hands off to an MSP Square homepage', async () => {
  const uds = await loadModule()
  const requestedUrls = []

  const jobs = await uds.createUAndDSquareSolutionsScraper().run({
    fetchText: async (url) => {
      requestedUrls.push(url)
      if (url === uds.HOMEPAGE_URL) return redirectedHomepageHtml
      throw new Error(`Unexpected U&D Square Solutions URL: ${url}`)
    },
  })

  assert.deepEqual(requestedUrls, [uds.HOMEPAGE_URL])
  assert.deepEqual(jobs, [])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('U&D Square Solutions fails closed when public jobs appear or the verified handoff drifts', async () => {
  const uds = await loadModule()

  await assert.rejects(
    uds.createUAndDSquareSolutionsScraper().run({
      fetchText: async () => '<html><body><h1>Unknown</h1></body></html>',
    }),
    /MSP Square/i,
  )

  await assert.rejects(
    uds.createUAndDSquareSolutionsScraper().run({
      fetchText: async () => `${redirectedHomepageHtml}<a href="/careers/system-administrator-l2">Careers</a>`,
    }),
    /public careers or job listings/i,
  )
})

const currentHomepage = `
  <head><title>MSP Square | Scale your team, not your cost</title><link rel="canonical" href="https://mspsquare.com"></head>
  <h1>Scale your team, not your cost.</h1>
  <nav><a href="/services">Services</a><a href="/about">About</a><a href="/why-msp-square">Why MSP Square</a></nav>`
const currentAbout = `
  <head><title>About | MSP Square Website</title><link rel="canonical" href="https://mspsquare.com/about"></head>
  <p>Delivery by U&amp;D Square, our ISO 9001 and ISO 27001 certified delivery company.</p>`

const currentResponses = [
  ['http://www.udsquare.com/', 302, 'http://www.mspsquare.com/'],
  ['http://www.mspsquare.com/', 301, 'https://www.mspsquare.com/'],
  ['https://www.mspsquare.com/', 301, 'https://mspsquare.com/'],
  ['https://mspsquare.com/', 200, null, currentHomepage],
  ['https://mspsquare.com/about', 200, null, currentAbout],
]

function transport(responses) {
  const calls = []
  return { calls, fetchImpl: async (url, init) => {
    const [expectedUrl, status, location, body] = responses[calls.push(url) - 1]
    assert.equal(url, expectedUrl)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    const headers = { 'content-type': 'text/html; charset=utf-8', ...(location ? { location } : {}) }
    return Object.defineProperty(new Response(body, { status, headers }), 'url', { value: url })
  } }
}

test('U&D Square follows the current declared homepage chain and validates the About organization', async () => {
  const uds = await loadModule()
  const source = transport(currentResponses)
  const jobs = await uds.run(source)
  assert.deepEqual(source.calls, currentResponses.map(([url]) => url))
  assert.equal(jobs.length, 0)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.surface, 'https://mspsquare.com/')
  assert.equal(evidence.pagesFetched, 5)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
})

test('U&D Square stops at a terminal intermediate access response', async () => {
  const uds = await loadModule()
  const source = transport([currentResponses[0], ['http://www.mspsquare.com/', 403, null, '<h1>Access denied</h1>']])
  await assert.rejects(uds.run(source), { status: 403, abortRetries: true, failureKind: 'blocked_or_access_denied' })
  assert.deepEqual(source.calls, ['http://www.udsquare.com/', 'http://www.mspsquare.com/'])
})

test('U&D Square rejects a redirect outside the authorized MSP Square homepage chain', async () => {
  const uds = await loadModule()
  const source = transport([['http://www.udsquare.com/', 302, 'https://other.example/']])
  await assert.rejects(uds.run(source), /left the verified MSP Square homepage chain/)
  assert.deepEqual(source.calls, ['http://www.udsquare.com/'])
})

test('current publisher pages must preserve the canonical identity and the explicit U&D organization', async () => {
  const uds = await loadModule()
  assert.equal(uds.hasRedirectedHomepageSignal(currentHomepage.replace('href="https://mspsquare.com"', 'href="https://other.example"')), false)
  const source = transport([...currentResponses.slice(0, -1), ['https://mspsquare.com/about', 200, null,
    currentAbout.replace('U&amp;D Square', 'Other Company')]])
  await assert.rejects(uds.run(source), /no longer declares the verified U&D Square delivery organization/)
})
