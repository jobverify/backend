import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { CAREERS_URL, HOMEPAGE_URL, JOBS_LISTING_ENDPOINT, SOURCE, createSystraEngineeringScraper } from './script.js'

const homepage = `<h1>Confidence moves the world</h1><a href="${CAREERS_URL}">Join Us!</a>`
const programUrl = 'https://www.systra.com/wp-content/themes/systra/dist/theme/jobs.js?ver=123'
const program = 'e("#jobs-filter").serialize();o+="&lang="+SYSTRA.lang;const a=SYSTRA.jobs_listing_endpoint,i=SYSTRA.jobs_listing_nonce;'
  + 'e.ajax({url:a,method:"POST",data:o,beforeSend:function(e){e.setRequestHeader("X-WP-Nonce",i)}});a(!1),e(".page-template-template-job-list");'
const initialBody = 'search=&domain=&experience=&country=&contract=&page=1&lang=en'
const openingNonce = 'abcdef1234'
const closingNonce = 'abcdef5678'
const select = name => `<select name="${name}"><option value="">${name}</option></select>`
const board = (nonce = openingNonce, src = programUrl) => `<html><head><title>Join Us - SYSTRA</title><link rel="canonical" href="${CAREERS_URL}">
  <script>var SYSTRA = ${JSON.stringify({ jobs_listing_endpoint: JOBS_LISTING_ENDPOINT, jobs_listing_nonce: nonce, lang: 'en' })};</script>
  <script id="jobs-js" src="${src}"></script></head><body><h1>Join Us</h1>
  <form id="jobs-filter" action="${JOBS_LISTING_ENDPOINT}"><input type="text" name="search" value="">
  ${['domain', 'experience', 'country', 'contract'].map(select).join('')}<input type="hidden" name="page" value="1"></form></body></html>`
const empty = { jobs: '<div class="no-result">No results match the search criteria</div><button class="back-to-list">View all the job offers</button>',
  search: '', params: { systra_job_country: '', systra_job_domain: '', systra_job_contract: '', systra_job_experience: '' },
  stats: { c: 0, l: 10, cp: 1, mp: 0 } }
const request = (url, content, type = 'text/html', status = 200, nonce = null) => ({ url, content, type, status, nonce })
const prefix = () => [request(HOMEPAGE_URL, homepage), request(CAREERS_URL, board()), request(programUrl, program, 'text/javascript')]
const native = (payload = empty, nonce = openingNonce, status = 200) =>
  request(JOBS_LISTING_ENDPOINT, JSON.stringify(payload), 'application/json', status, nonce)

function run(requests) {
  const calls = []
  const jobs = createSystraEngineeringScraper().run({ async fetchImpl(url, options) {
    const current = requests[calls.length]
    assert.equal(url, current?.url)
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.method, current.nonce ? 'POST' : 'GET')
    assert.equal(options.body, current.nonce ? initialBody : undefined)
    if (current.nonce) assert.equal(options.headers['X-WP-Nonce'], current.nonce)
    calls.push(url)
    const response = new Response(current.content, { status: current.status, headers: { 'content-type': current.type } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } })
  return { jobs, calls }
}

test('Systra verifies a stable default English board zero with no India facet or company scope', async () => {
  const requests = [...prefix(), native(), request(CAREERS_URL, board(closingNonce)), native(empty, closingNonce)]
  const replay = run(requests)
  const jobs = await replay.jobs
  assert.deepEqual(replay.calls, requests.map(row => row.url))
  assert.deepEqual(jobs, [])
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'verified-empty')
  assert.equal(inventory.pagesFetched, 2)
  assert.equal(inventory.reportedTotal, 0)
  assert.equal(inventory.indiaFacetCount, null)
  assert.equal(inventory.lifecycleCleanupAllowed, false)
  const observations = readSourceObservationEvidence(jobs, SOURCE)
  assert.equal(observations.observedVacancyCount, 0)
  assert.equal(observations.companyGlobalTotal, null)
  assert.equal(observations.companyIndiaTotal, null)
})

test('Systra withholds zero when the anonymous search reports a selected country or a role card', async () => {
  const filtered = { ...empty, params: { ...empty.params, systra_job_country: 'india_en' } }
  const contradiction = { ...empty, jobs: empty.jobs + '<a class="job" href="/en/job-offers/current-1/">An open role</a>' }
  for (const payload of [filtered, contradiction]) {
    const requests = [...prefix(), native(payload)]
    const replay = run(requests)
    const inventory = readInventoryEvidence(await replay.jobs)
    assert.equal(replay.calls.length, requests.length)
    assert.equal(inventory.status, 'coverage-gap')
    assert.equal(inventory.reportedTotal, null)
    assert.equal(inventory.lifecycleCleanupAllowed, false)
  }
})

test('Systra withholds zero when the closing publisher reports a different jobs program', async () => {
  const changed = board(closingNonce, programUrl.replace('ver=123', 'ver=124'))
  const requests = [...prefix(), native(), request(CAREERS_URL, changed)]
  const replay = run(requests)
  const inventory = readInventoryEvidence(await replay.jobs)
  assert.equal(replay.calls.length, requests.length)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.lifecycleCleanupAllowed, false)
})

test('Systra stops at a terminal public search response', async () => {
  const requests = [...prefix(), native({ code: 'rest_cookie_invalid_nonce' }, openingNonce, 403)]
  const replay = run(requests)
  await assert.rejects(replay.jobs, { status: 403, failureKind: 'blocked_or_access_denied', abortRetries: true })
  assert.equal(replay.calls.length, requests.length)
})
