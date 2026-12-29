import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const CAREERS_PAGE_HTML = `
<!doctype html>
<html>
  <head>
    <title>PTP India Careers: Grow Fast in Biotech &amp; Life Sciences IT</title>
  </head>
  <body>
    <h2>Opportunities at PTP / Stratogent: Build trusted life sciences cloud from India</h2>
    <p>We are an "always hiring" company, please drop us your resume.</p>
    <p>India: <a href="mailto:careers-india@stratogent.com">careers-india@stratogent.com</a></p>
    <p>Verification: <a href="mailto:verifications@stratogent.com">verifications@stratogent.com</a></p>
  </body>
</html>
`

const loadScriptModule = async () => {
  try {
    return await import('../../scraper/stratogenttechnologyservices/script.js')
  } catch {
    assert.fail('Expected Stratogent Technology Services scraper module at ../../scraper/stratogenttechnologyservices/script.js')
  }
}

test('Stratogent Technology Services helpers stay pinned to the verified email-only careers page', async () => {
  const stratogent = await loadScriptModule()

  assert.equal(stratogent.hasOfficialCareersSignal(CAREERS_PAGE_HTML), true)
  assert.equal(stratogent.hasPublicJobsSignal(CAREERS_PAGE_HTML), false)
})

test('Stratogent Technology Services returns [] while the careers page stays email-only', async () => {
  const stratogent = await loadScriptModule()

  const jobs = await stratogent.createStratogentTechnologyServicesScraper().run({
    fetchText: async () => CAREERS_PAGE_HTML,
  })

  assert.deepEqual(jobs, [])
})

test('Stratogent Technology Services fails closed if public jobs appear', async () => {
  const stratogent = await loadScriptModule()

  await assert.rejects(
    stratogent.createStratogentTechnologyServicesScraper().run({
      fetchText: async () => `${CAREERS_PAGE_HTML}<section><h2>Current Openings</h2><a href="/jobs/cloud-platform-engineer">Apply now</a></section>`,
    }),
    /appears to expose public jobs/i,
  )
})

const INDIA_DECLARATION = 'https://ptp.cloud/careers/india'
const INDIA_CANONICAL = `${INDIA_DECLARATION}/`
const ORGANIZATION = 'https://ptp.cloud/#stratogent'
const CURRENT_CAREERS_HTML = CAREERS_PAGE_HTML
  .replace('</head>', `<link rel="canonical" href="${INDIA_CANONICAL}"></head>`)
  .replace('We are an "always hiring" company, please drop us your resume.', 'We are always hiring. Please send us your résumé.')
  .replace('</body>', `<script type="application/ld+json">${JSON.stringify({ '@graph': [
    { '@type': 'Organization', '@id': ORGANIZATION, name: 'Stratogent, Inc.' },
    { '@type': 'JobPosting', title: 'IT Careers at Stratogent (PTP India)', identifier: { value: 'india-it-careers' },
      hiringOrganization: { '@id': ORGANIZATION }, jobLocation: { address: { addressCountry: 'IN', addressLocality: 'Bengaluru' } },
      datePosted: '2025-10-17', validThrough: '2025-12-31' },
  ] })}</script></body>`)

function exactChain(origin, canonicalBody = CURRENT_CAREERS_HTML) {
  const packets = [
    { url: origin, status: 302, headers: { location: INDIA_DECLARATION } },
    { url: INDIA_DECLARATION, status: 301, headers: { location: INDIA_CANONICAL } },
    { url: INDIA_CANONICAL, status: 200, headers: { 'content-type': 'text/html' }, body: canonicalBody },
  ]
  const requests = []
  return { packets, requests, async fetchImpl(url, init) {
    const packet = packets[requests.length]
    assert.equal(url, packet?.url)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    requests.push(url)
    return Object.defineProperty(new Response(packet.body ?? null, { status: packet.status, headers: packet.headers }), 'url', { value: url })
  } }
}

test('Stratogent current chain keeps the authored India posting expired and public scope incomplete', async () => {
  const stratogent = await loadScriptModule()
  const transport = exactChain(stratogent.CAREERS_URL)
  const jobs = await stratogent.run(transport)
  assert.deepEqual(transport.requests, [stratogent.CAREERS_URL, INDIA_DECLARATION, INDIA_CANONICAL])
  assert.equal(jobs.length, 0)
  const { responses, excludedPosting, generalResumeIntakeDeclared } = jobs.nativeCollectionEvidence
  assert.deepEqual(responses.map(({ status, bodyComplete }) => [status, bodyComplete]), [[302, false], [301, false], [200, true]])
  assert.equal(excludedPosting.country, 'India')
  assert.equal(excludedPosting.validThrough, '2025-12-31')
  assert.equal(excludedPosting.exclusionReason, 'expired-publisher-posting')
  assert.equal(generalResumeIntakeDeclared, true)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('Stratogent current chain stops when the configured redirect changes', async () => {
  const stratogent = await loadScriptModule()
  const transport = exactChain(stratogent.CAREERS_URL)
  transport.packets[0].headers.location = 'https://other.invalid/'
  await assert.rejects(stratogent.run(transport), error => error.httpStatus === 302 && error.abortRetries === true)
  assert.deepEqual(transport.requests, [stratogent.CAREERS_URL])
})

test('Stratogent current chain preserves an intermediate access denial before body acquisition', async () => {
  const stratogent = await loadScriptModule()
  const transport = exactChain(stratogent.CAREERS_URL)
  let pulls = 0
  let cancels = 0
  const body = new ReadableStream({ pull() { pulls++ }, cancel() { cancels++ } }, { highWaterMark: 0 })
  Object.assign(transport.packets[1], { status: 403, body })
  await assert.rejects(stratogent.run(transport), error => error.httpStatus === 403
    && error.failureKind === 'blocked_or_access_denied' && error.abortRetries === true)
  assert.deepEqual(transport.requests, [stratogent.CAREERS_URL, INDIA_DECLARATION])
  assert.equal(pulls, 0)
  assert.equal(cancels, 1)
})

test('Stratogent current chain holds a newly dated posting for review', async () => {
  const stratogent = await loadScriptModule()
  const transport = exactChain(stratogent.CAREERS_URL, CURRENT_CAREERS_HTML.replace('2025-12-31', '2999-12-31'))
  await assert.rejects(stratogent.run(transport), error => error.failureKind === 'coverage_gap' && error.abortRetries === true)
  assert.equal(transport.requests.length, 3)
})
