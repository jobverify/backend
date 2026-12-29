import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { CAREERS_URL, SOURCE, createMawaiInfotechScraper } from './script.js'

const categories = ['Enterprise Architecture Specialists', 'Agile Delivery Leaders', 'Growth & Partnerships Strategists', 'Core Systems Engineering Experts']
const panels = categories.map((title, index) => `<article><h3><button type="button" class="why-item__btn"
  data-bs-toggle="collapse" data-bs-target="#why-2-${index}" aria-controls="why-2-${index}">${title}</button></h3>
  <div class="collapse" id="why-2-${index}"><p>Learn about work in this career area.</p></div></article>`).join('')
const publisher = `<html><head><title>Careers - Mawai</title><link rel="canonical" href="${CAREERS_URL}">
  <meta property="og:site_name" content="Mawai -"></head><body><main id="main"><h1>SAP Careers and Jobs at Mawai</h1>
  <div class="why-list" id="why-2">${panels}</div></main></body></html>`

function replay(html = publisher, status = 200, headers = {}) {
  const calls = []
  const jobs = createMawaiInfotechScraper().run({ async fetchImpl(url, options) {
    calls.push(url)
    assert.equal(url, CAREERS_URL)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    const reply = new Response(html, { status, headers: { 'content-type': 'text/html', ...headers } })
    return Object.defineProperty(reply, 'url', { value: url })
  } })
  return { jobs, calls }
}

test('Mawai records the active canonical career areas and leaves vacancy totals unknown', async () => {
  const result = replay()
  const jobs = await result.jobs
  assert.deepEqual(result.calls, [CAREERS_URL])
  assert.deepEqual(jobs, [])
  assert.deepEqual(jobs.nativeCollectionEvidence.categories, categories)
  const observation = readSourceObservationEvidence(jobs, SOURCE)
  assert.equal(observation.recordKind, 'role-areas')
  assert.equal(observation.observedRecordCount, 4)
  assert.equal(observation.observedVacancyCount, 0)
  assert.equal(observation.companyGlobalTotal, null)
  assert.equal(observation.companyIndiaTotal, null)
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.reportedTotal, null)
  assert.equal(inventory.lifecycleCleanupAllowed, false)
})

test('Mawai holds a changed canonical, mismatched accordion or newly published role link', async () => {
  const pages = [publisher.replace(CAREERS_URL, 'https://mawai.com/different/'),
    publisher.replace('aria-controls="why-2-1"', 'aria-controls="other"'),
    publisher.replace('</main>', '<a href="/jobs/sap-consultant/">View Job</a></main>')]
  for (const page of pages) {
    const result = replay(page)
    await assert.rejects(result.jobs, { failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false })
    assert.deepEqual(result.calls, [CAREERS_URL])
  }
})

test('Mawai stops on an actual access status or an HTTP 200 challenge marker', async () => {
  for (const status of [200, 429]) {
    const result = replay(publisher, status, status === 200 ? { 'cf-mitigated': 'challenge' } : {})
    await assert.rejects(result.jobs, { status, failureKind: 'blocked_or_access_denied', abortRetries: true, lifecycleCleanupAllowed: false })
    assert.deepEqual(result.calls, [CAREERS_URL])
  }
})
