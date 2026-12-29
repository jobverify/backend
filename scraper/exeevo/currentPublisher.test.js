import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { ABOUT_URL, CAREER_PAGE_URL, HOMEPAGE_URL, runCurrentPublisher } from './currentPublisher.js'

const firstRedirect = 'https://www.exeevo.com/about-us/careers/'
const secondRedirect = 'https://www.exeevo.com/about-us/careers'
const identity = '<script type="application/ld+json">{"@type":"Organization","name":"Exeevo","url":"https://exeevo.com"}</script>'
const about = `<html><head><link rel="canonical" href="https://exeevo.com/about">
  <meta property="og:site_name" content="Exeevo">${identity}</head><body><header><a href="/" aria-label="Exeevo home">Exeevo</a></header>
  <main><h1>About Exeevo</h1><p>Part of Valsoft</p></main></body></html>`
const home = `<html><head><link rel="canonical" href="https://exeevo.com/">
  <meta property="og:site_name" content="Exeevo">${identity}</head><body><main><h1>Exeevo</h1></main></body></html>`

function packet(url, status, data, headers = {}) {
  const result = new Response(data, { status, headers: { 'content-type': 'text/html', ...headers } })
  Object.defineProperty(result, 'url', { value: url })
  return result
}

function transport(requests, { aboutHtml = about, homeHtml = home, firstTarget = firstRedirect } = {}) {
  return async (url, options) => {
    requests.push(url)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.body, undefined)
    if (url === CAREER_PAGE_URL) return packet(url, 308, '', { location: firstTarget })
    if (url === firstRedirect) return packet(url, 308, '', { location: '/about-us/careers' })
    if (url === secondRedirect) return packet(url, 308, '', { location: '/about' })
    if (url === ABOUT_URL) return packet(url, 200, aboutHtml)
    assert.equal(url, HOMEPAGE_URL)
    return packet(url, 200, homeHtml)
  }
}

test('Exeevo follows the exact observed redirect chain and preserves unknown inventory', async () => {
  const requests = []
  const jobs = await runCurrentPublisher({ fetchImpl: transport(requests) })
  assert.deepEqual(requests, [CAREER_PAGE_URL, firstRedirect, secondRedirect, ABOUT_URL, HOMEPAGE_URL])
  assert.deepEqual(jobs, [])
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.surface, CAREER_PAGE_URL)
  assert.equal(evidence.pagesFetched, 2)
  assert.equal(evidence.firstParty, true)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.match(evidence.reason, /no declared public recruitment handoff/)
})

test('Exeevo stops before following a foreign redirect or trusting a different publisher', async () => {
  const foreign = []
  await assert.rejects(runCurrentPublisher({ fetchImpl: transport(foreign, { firstTarget: 'https://foreign.example/about' }) }),
    /redirect no longer reaches the verified corporate publisher/)
  assert.deepEqual(foreign, [CAREER_PAGE_URL])
  const different = []
  await assert.rejects(runCurrentPublisher({ fetchImpl: transport(different, { aboutHtml: about.replace(
    '"name":"Exeevo"', '"name":"Valsoft"',
  ) }) }), /publisher identity could not be verified/)
  assert.equal(different.at(-1), ABOUT_URL)
})

test('Exeevo preserves a real access challenge and stops the exact public branch', async () => {
  const calls = []
  await assert.rejects(runCurrentPublisher({ fetchImpl: async (url, options) => {
    assert.equal(options.redirect, 'manual')
    calls.push(url)
    return packet(url, 403, '<title>Just a moment</title>', { location: firstRedirect })
  } }), error => error.status === 403 && error.accessChallenge && error.failureKind === 'blocked_or_access_denied'
    && error.inventoryEvidence.reportedTotal === null && error.inventoryEvidence.lifecycleCleanupAllowed === false)
  assert.deepEqual(calls, [CAREER_PAGE_URL])
})

test('Exeevo preserves publisher uncertainty if a new recruitment declaration appears', async () => {
  const calls = []
  const jobs = await runCurrentPublisher({ fetchImpl: transport(calls, {
    homeHtml: home.replace('</body>', '<a href="https://apply.workable.com/example/">Careers</a></body>'),
  }) })
  assert.deepEqual(jobs, [])
  assert.match(readInventoryEvidence(jobs).reason, /declares recruitment content/)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.equal(calls.at(-1), HOMEPAGE_URL)
})
