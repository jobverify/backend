import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { canRecoverSoftRecruitmentFailure } from '../../scraper-support/utils/softFailureRecruitmentRecovery.js'
import { CANONICAL_HOMEPAGE_URL, CURRENT_CAREERS_URL, hasCurrentStoreysHomepage, HOMEPAGE_URL, run } from './script.js'

const home = `<html><head><title>Real Estate Company in Dubai: Off-Plan &amp; Ready | STOREYS</title>
<link rel="canonical" href="${CANONICAL_HOMEPAGE_URL}">
<script type="application/ld+json">{"@type":"RealEstateAgent","name":"STOREYS Real Estate","url":"${CANONICAL_HOMEPAGE_URL}","email":"enquiries@storeys.ae","address":{"addressCountry":"AE","addressLocality":"Dubai"}}</script>
</head><body><a href="/careers.html">Careers</a></body></html>`
const careers = `<html><head><title>Careers at Storeys Real Estate — Dubai, Abu Dhabi &amp; Sharjah</title>
<link rel="canonical" href="${CURRENT_CAREERS_URL}">
<script type="application/ld+json">{"@type":"RealEstateAgent","name":"Storeys Real Estate LLC","url":"${CANONICAL_HOMEPAGE_URL}","email":"hiring@storeys.ae","address":{"addressCountry":"AE","addressLocality":"Dubai"}}</script>
</head><body><p>Real estate careers in Dubai, Abu Dhabi and Sharjah.</p>
<a href="mailto:hiring@storeys.ae">Hiring contact</a>
<p>Your CV is emailed to our hiring team and is not stored on this website.</p>
<form id="jobForm"><input name="cv" accept="application/pdf,.pdf"></form>
<script>function send(daten) { return fetch("/api/bewerbung", { method: "POST", body: daten }); }</script>
</body></html>`
const page = (url, html) => ({ status: 200, url, contentType: 'text/html', html })
const packet = (url, status, body, headers = {}) => {
  const response = new Response(body, { status, headers })
  Object.defineProperty(response, 'url', { value: url })
  return response
}

test('Storeys current canonical identity returns a typed coverage hold instead of a homepage drift error', async (t) => {
  const urls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.body, undefined)
    urls.push(url)
    if (url === HOMEPAGE_URL) return packet(url, 308, '', { location: CANONICAL_HOMEPAGE_URL })
    if (url === CANONICAL_HOMEPAGE_URL) return packet(url, 200, home, { 'content-type': 'text/html' })
    assert.equal(url, CURRENT_CAREERS_URL)
    return packet(url, 200, careers, { 'content-type': 'text/html' })
  })
  const jobs = await run({ now: () => '2026-12-28T17:00:00Z' })
  assert.deepEqual(urls, [HOMEPAGE_URL, CANONICAL_HOMEPAGE_URL, CURRENT_CAREERS_URL])
  assert.deepEqual(jobs, [])
  assert.deepEqual(readInventoryEvidence(jobs), {
    status: 'coverage-gap', surface: CURRENT_CAREERS_URL, firstParty: true, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: 2, reportedTotal: null, indiaFacetCount: null,
    verifiedAt: '2026-12-28T17:00:00.000Z',
    reason: 'Storeys publishes a generic UAE resume intake. Public role inventory and India coverage are unverified.',
  })
})

test('Storeys rejects an unverified publisher identity or inactive careers declaration', () => {
  for (const html of [
    home.replace('"STOREYS Real Estate"', '"Other Property Company"'),
    home.replace('"addressCountry":"AE"', '"addressCountry":"IN"'),
    home.replace('<a href="/careers.html">Careers</a>', '<template><a href="/careers.html">Careers</a></template>'),
    home.replace('<a href="/careers.html">Careers</a>', '<a href="https://foreign.example/careers.html">Careers</a>'),
    home.replace('<title>', '<base href="https://foreign.example/"><title>'),
  ]) {
    assert.equal(hasCurrentStoreysHomepage(page(CANONICAL_HOMEPAGE_URL, html)), false)
  }
  assert.equal(hasCurrentStoreysHomepage(page(CANONICAL_HOMEPAGE_URL.replace('.ae', '.ae:444'), home)), false)
})

test('Storeys preserves title and role authority if the generic intake changes to a role listing', async () => {
  const changed = careers.replace('</body>', '<h2>Current Openings</h2><a href="/positions/property-agent">Property Agent</a></body>')
  await assert.rejects(run({ fetchPage: async url => url === HOMEPAGE_URL
    ? page(CANONICAL_HOMEPAGE_URL, home) : page(CURRENT_CAREERS_URL, changed) }), /careers page no longer matches/)
})

test('Storeys stops when the original publisher returns an access restriction or a foreign redirect', async t => {
  for (const [status, headers, denied] of [
    [308, { location: 'https://foreign.example/' }, false],
    [429, { location: CANONICAL_HOMEPAGE_URL, 'retry-after': '60' }, true],
    [200, { 'cf-mitigated': 'challenge' }, true],
  ]) {
    await t.test('HTTP ' + status, async subtest => {
      const fetch = subtest.mock.method(globalThis, 'fetch', async url => packet(url, status, '', headers))
      await assert.rejects(run(), error => denied ? error.status === status && error.abortRetries
        && error.failureKind === 'blocked_or_access_denied' && !canRecoverSoftRecruitmentFailure(error)
        : /official homepage no longer matches/.test(error.message))
      assert.equal(fetch.mock.callCount(), 1)
      assert.equal(fetch.mock.calls[0].arguments[0], HOMEPAGE_URL)
    })
  }
})
