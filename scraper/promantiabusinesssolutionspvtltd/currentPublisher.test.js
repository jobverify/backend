import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { APPLY_POPUP_CLASS, APPLY_POPUP_CONTAINER, CAREERS_EMAIL, CAREERS_URL, SOURCE, run } from './script.js'

const roleUrl = 'https://promantia.in/erp-coordinator/'
const publisher = 'Promantia Business Solutions Pvt. Ltd.'
const page = (url, title, body, metadata = '') => `<!doctype html><head><title>${title} - ${publisher}</title>
  <link rel="canonical" href="${url}">${metadata}</head>${body}`
const careers = page(CAREERS_URL, 'Career', `<div class="entry-content">
  <p><a href="mailto:${CAREERS_EMAIL}">Send a resume</a></p>
  <p>The following are the positions for which we are currently recruiting.</p>
  <div class="career-box"><p><strong>ERP Coordinator</strong></p><p>This role will be based in NCR and coordinates implementation.</p>
    <p><a href="${roleUrl}">For more details</a></p></div></div>`)
const detail = page(roleUrl, 'ERP Coordinator', `<h1 class="entry-title">ERP Coordinator</h1><div class="entry-content">
  <p><span><b>Location:</b></span> Bangalore<br><b>Experience:</b> 3-5 years</p>
  <p><strong>Qualifications:</strong> Bachelor’s degree</p>
  <p><strong>Key responsibilities:</strong></p>
  <p>● Coordinate ERP implementation stages and report documented project milestones.<br>
    ● Work with stakeholders to review business process requirements and train new users.</p>
  <a class="${APPLY_POPUP_CLASS}" href="javascript:void(0);">Apply Now</a></div>
  <div class="${APPLY_POPUP_CONTAINER}" style="opacity: 0"></div>`,
  '<meta property="article:published_time" content="2025-02-13T07:35:58+00:00">'
    + '<meta property="article:modified_time" content="2026-12-22T09:21:21+00:00">')

const reply = (url, body, status = 200, headers = {}) => Object.defineProperty(new Response(body, {
  status, headers: { 'content-type': 'text/html', ...headers },
}), 'url', { value: url })

test('Promantia retains authored criteria formatted as paragraph bullets and the original posting date', async () => {
  const requests = []
  const jobs = await run({ fetchImpl: async (url, options) => {
    requests.push(url)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    if (requests.length === 1) throw Object.assign(Error('Connection timed out'), { code: 'UND_ERR_CONNECT_TIMEOUT' })
    if (url === CAREERS_URL) return reply(url, careers)
    assert.equal(url, roleUrl)
    return reply(url, detail)
  } })
  assert.deepEqual(requests, [CAREERS_URL, CAREERS_URL, roleUrl, CAREERS_URL])
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(jobs[0].postingDate, '2025-02-13')
  assert.equal(jobs[0].location, 'Bangalore, India')
  assert.equal(jobs[0].applyUrl, roleUrl)
  assert.equal(jobs[0].requiredSkills.length, 2)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('Promantia keeps an unavailable linked detail as an incomplete card with its authored summary worksite', async () => {
  const jobs = await run({ fetchImpl: async url => url === CAREERS_URL ? reply(url, careers) : reply(url, 'Not found', 404) })
  assert.deepEqual(jobs, [])
  const [observation] = jobs.nativeCollectionEvidence.held
  assert.equal(observation.location, 'NCR, India')
  assert.equal(observation.country, 'India')
  assert.equal(observation.applicationDeclaration, null)
  assert.equal(observation.status, 404)
  assert.equal(readSourceObservationEvidence(jobs, SOURCE).observedVacancyCount, 1)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Promantia stops a challenge before reading the body or following other URLs', async () => {
  let calls = 0
  let pulls = 0
  let canceled = false
  await assert.rejects(run({ fetchImpl: async url => {
    calls += 1
    const body = new ReadableStream({
      pull() { pulls += 1 },
      cancel() { canceled = true },
    }, { highWaterMark: 0 })
    return reply(url, body, 200, { 'cf-mitigated': 'challenge' })
  } }), { status: 200, failureKind: 'blocked_or_access_denied', abortRetries: true })
  assert.equal(calls, 1)
  assert.equal(pulls, 0)
  assert.equal(canceled, true)
})

test('Promantia rejects a changed closing role card instead of emitting prior details', async () => {
  let careerReads = 0
  await assert.rejects(run({ fetchImpl: async url => {
    if (url === roleUrl) return reply(url, detail)
    assert.equal(url, CAREERS_URL)
    careerReads += 1
    return reply(url, careerReads === 1 ? careers : careers.replace('coordinates implementation', 'manages delivery'))
  } }), /current careers roster changed during closing/)
  assert.equal(careerReads, 2)
})
