import assert from 'node:assert/strict'
import test from 'node:test'

import { ATS_ROOT, CORPORATE_CAREERS, CORPORATE_HOME, buildLocationCountryReferences, readCorporatePublication } from './native.js'
import { run } from './script.js'

const branded = (url, title, body) => `<html><head><link rel="canonical" href="${url}">
  <meta property="og:title" content="${title}"><meta property="og:site_name" content="MyClassBoard"></head>
  <body>${body}</body></html>`
const currentHome = branded(CORPORATE_HOME, 'MyClassBoard – ERP, CRM and LMS, one powerful platform', '<a href="/careers/">Careers</a>')
const currentCareers = branded(CORPORATE_CAREERS, 'Careers at MCB: build careers that shape education| MyClassBoard', `<section id="jobs">
  <h2>Find your next chapter.</h2><a href="${ATS_ROOT}jobdetails/20120"><h3>Support Executive - Hyderabad</h3><span>Hyderabad</span></a>
</section>`)

test('MyClassboard qualifies its redesigned branded homepage and its exact careers section', () => {
  const result = readCorporatePublication(currentHome, currentCareers)
  assert.equal(result.current, true)
  assert.deepEqual(result.rows, [{ id: '20120', sourceUrl: ATS_ROOT + 'jobdetails/20120',
    title: 'Support Executive - Hyderabad', cardText: 'Support Executive - Hyderabad Hyderabad' }])
})

test('MyClassboard holds a changed corporate careers canonical or an inactive jobs section', () => {
  for (const html of [currentCareers.replace(CORPORATE_CAREERS, 'https://elsewhere.example/careers/'),
    currentCareers.replace('id="jobs"', 'id="jobs" style="content-visibility:hidden"')]) {
    assert.throws(() => readCorporatePublication(currentHome, html), /publisher or positions section changed/)
  }
})

test('MyClassboard retains the legacy publisher input with its former explicit identity fields', () => {
  const oldHome = `<meta property="og:title" content="MyClassboard School ERP">
    <a href="mailto:support@myclassboard.in" aria-label="support@myclassboard.in">Contact</a>
    <a href="${CORPORATE_CAREERS}">Careers</a>`
  const oldPage = `<h2>Open Positions</h2><a href="${ATS_ROOT}jobdetails/20120"><h3>Support Executive</h3></a>`
  assert.equal(readCorporatePublication(oldHome, oldPage).current, false)
})

test('MyClassboard borrows country only from exact matching native workplace identities', () => {
  const hydrated = { id: 1744, name: 'Hyderabad', city: 'Hyderabad', state: 'TG', countryCode: 'IN', countryName: 'India' }
  const reference = { id: 1744, name: 'Hyderabad', city: 'Hyderabad' }
  const rows = [{ id: 20120, jobLocations: [hydrated] }, { id: 59073, jobLocations: [reference] }]
  assert.equal(buildLocationCountryReferences(rows).get(1744).countryName, 'India')
  const conflicting = [{ ...rows[0] }, { id: 59073, jobLocations: [{ ...reference, city: 'Other office' }] }]
  assert.equal(buildLocationCountryReferences(conflicting).has(1744), false)
})

test('MyClassboard keeps an exact HTTP 429 and stops before reading the entity', async () => {
  const attempted = []
  await assert.rejects(run({ fetchImpl: async (url, init) => {
    attempted.push(url)
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'manual')
    return { url, status: 429, headers: new Headers({ 'retry-after': '8' }), body: {
      cancel() {}, getReader: () => assert.fail('Consumed an access-denied body'),
    } }
  } }), { status: 429, failureKind: 'blocked_or_access_denied', retryDelayMs: 8000, abortRetries: true })
  assert.deepEqual(attempted, [CORPORATE_HOME])
})
