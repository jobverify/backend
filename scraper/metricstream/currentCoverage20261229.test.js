import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { CAREERS_PAGE_URL, HOMEPAGE_URL, run } from './script.js'

const ownDetails = [
  ['solution-consultant', 'Solution Consultant', 'London (UK)'],
  ['sales-director', 'Sales Director', 'United States'],
  ['head-of-services', 'Head of Services', 'United States'],
]
const roleUrl = slug => new URL('/careers/' + slug + '.html', HOMEPAGE_URL).href
const homepage = `<html><head><title>GRC | Governance, Risk and Compliance Software Solutions</title></head>
  <body><p>MetricStream Connected GRC</p><a href="${CAREERS_PAGE_URL}">Careers</a></body></html>`
const card = (slug, title, location) => `<details class="msp__job"><summary>
  <span class="msp__jobname">${title}</span><span class="msp__tag">Services</span>
  </summary><div class="msp__fact">${location}</div><div class="msp__fact">08/21/2026</div>
  <a class="msp__cta" href="${roleUrl(slug)}">Apply Now</a></details>`
const careers = `<html><head><title>Careers &amp; Job Opportunities - MetricStream</title>
  <link rel="canonical" href="${CAREERS_PAGE_URL}"></head><body><ul class="msp__panel">
  ${card(...ownDetails[0])}
  ${card('sales-director', 'VP Customer Outcomes &amp; Forward Engineering', 'United States')}
  ${card(...ownDetails[1])}
  ${card('head-of-services', 'Head of Services', 'Bangalore, India')}
  </ul></body></html>`
const detail = (slug, title, location) => `<html><head><title>${title}</title>
  <link rel="canonical" href="${roleUrl(slug)}"></head><body><h1 class="ms-jd__title">${title}</h1>
  <p class="ms-jd__chip">${location}</p><main class="ms-jd__content"><h2>About MetricStream</h2>
  <p>${'Lead customer delivery, document role requirements, and maintain their verified project records. '.repeat(4)}</p></main>
  <form id="ms-vp-apply-form" method="post" enctype="multipart/form-data" action="${HOMEPAGE_URL}careers/submit.php">
  <input type="hidden" name="page_url" value="${title}"></form></body></html>`
const pages = new Map([[HOMEPAGE_URL, homepage], [CAREERS_PAGE_URL, careers], ...ownDetails.map(row => [roleUrl(row[0]), detail(...row)])])
const phase = [HOMEPAGE_URL, CAREERS_PAGE_URL, ...ownDetails.map(row => roleUrl(row[0]))]

const readRoster = (mutate = (_url, _index, html) => html) => {
  const calls = []
  const result = run({ fetchImpl: async (url, init) => {
    const index = calls.push(url) - 1
    assert.equal(url, phase[index % phase.length])
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    const html = mutate(url, index, pages.get(url))
    return Object.defineProperty(new Response(html, { headers: { 'content-type': 'text/html' } }), 'url', { value: url })
  } })
  return { calls, result }
}

test('MetricStream retains the reconciled first-party roster as a coverage gap and keeps conflicts held', async () => {
  const { calls, result } = readRoster()
  const jobs = await result
  assert.deepEqual(calls, [...phase, ...phase])
  assert.equal(jobs.length, 0)
  const evidence = readInventoryEvidence(jobs)
  const observations = readSourceObservationEvidence(jobs, 'metricstream')
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.equal(observations.observedVacancyCount, 4)
  assert.equal(observations.companyIndiaTotal, null)
  assert.equal(observations.companyGlobalTotal, null)
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.closingReconciled, true)
  assert.equal(audit.records.find(row => row.title === 'Head of Services').hold, 'listing_detail_country_conflict')
  assert.equal(audit.records.find(row => row.title.startsWith('VP Customer')).hold, 'listing_detail_title_conflict')
})

test('MetricStream rejects revised criteria in the closing roster read', async () => {
  const { result, calls } = readRoster((url, index, html) => url === roleUrl('head-of-services') && index >= phase.length
    ? html.replace('verified project records', 'client project records') : html)
  await assert.rejects(result, error => /opening\/closing models differ/i.test(error.message)
    && error.nativeCollectionEvidence?.closingReconciled === false && error.lifecycleCleanupAllowed === false)
  assert.deepEqual(calls, [...phase, ...phase])
})
