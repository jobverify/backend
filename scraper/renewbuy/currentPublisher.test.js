import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { HOMEPAGE_URL, JOBS_URL, PROFILE_URL, run } from './script.js'

const currentWebsite = 'https://www.insurancedekho.com/'
const employerProfile = `<html><head><link rel="canonical" href="${PROFILE_URL}"></head><body>
  <h1 class="top-card-layout__title">RenewBuy</h1>
  <a data-tracking-control-name="about_website"
    href="https://www.linkedin.com/redir/redirect?url=${encodeURIComponent(currentWebsite)}">${currentWebsite}</a>
  <a href="https://www.linkedin.com/jobs/renewbuy-jobs-worldwide?f_C=9350817">See jobs</a>
</body></html>`

function website(operator = 'D2C Insurance Broking Private Limited') {
  return `<html><head><link rel="canonical" href="${currentWebsite}"></head>
    <body><footer><p>${operator}</p><a href="/term-use">Terms of Use</a></footer></body></html>`
}

function response(url, status, body, headers = {}) {
  const result = new Response(body, { status, headers: { 'content-type': 'text/html', ...headers } })
  Object.defineProperty(result, 'url', { value: url })
  return result
}

test('current profile website requires a matching legal publisher before the exact native India board', async () => {
  const calls = []
  const fetchImpl = async (url, options) => {
    calls.push(url)
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    if (url === HOMEPAGE_URL) return response(url, 503, null)
    if (url === PROFILE_URL) return response(url, 200, employerProfile)
    if (url === currentWebsite) return response(url, 200, website())
    assert.equal(url, JOBS_URL)
    return response(url, 429, null, { 'cf-mitigated': 'challenge' })
  }
  await assert.rejects(run({ fetchImpl }), error => {
    assert.equal(error.httpStatus, 429)
    assert.equal(error.requestUrl, JOBS_URL)
    assert.equal(error.abortRetries, true)
    assert.equal(error.lifecycleCleanupAllowed, false)
    return true
  })
  assert.deepEqual(calls, [HOMEPAGE_URL, PROFILE_URL, currentWebsite, JOBS_URL])
})

test('a different legal publisher holds the company profile before reading the jobs board', async () => {
  const calls = []
  await assert.rejects(run({ fetchImpl: async url => {
    calls.push(url)
    if (url === HOMEPAGE_URL) return response(url, 503, null)
    if (url === PROFILE_URL) return response(url, 200, employerProfile)
    assert.equal(url, currentWebsite)
    return response(url, 200, website('Different Insurance Brokerage Limited'))
  } }), /current linked website legal publisher changed/)
  assert.deepEqual(calls, [HOMEPAGE_URL, PROFILE_URL, currentWebsite])
})

test('an unavailable original homepage holds first-party inventory without another request on its origin', async () => {
  const calls = []
  const jobs = await run({ nativeRecovery: false, fetchImpl: async url => {
    calls.push(url)
    return response(url, 503, null)
  } })
  const evidence = readInventoryEvidence(jobs)
  assert.deepEqual(calls, [HOMEPAGE_URL])
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.reportedTotal, null)
})
