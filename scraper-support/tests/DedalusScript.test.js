import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CAREERS_URL, createDedalusScraper, JOB_OFFERS_URL, JOBS_API_URL, WORKDAY_BOARD_URL,
} from '../../scraper/dedalus.workday/script.js'
import { WORKDAY_COUNTRY_INVENTORY_PROOF } from '../myworkday/countryInventoryProof.js'
import { createCatalogScraper, getScraperCatalog } from '../providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'

const provider = getScraperCatalog().find(entry => entry.source === 'dedalus')
const registered = createCatalogScraper(provider)
const now = () => '2026-07-17T18:00:00.000Z'
const today = '2026-07-06'
const india = { descriptor: 'India', alpha2Code: 'IN', id: 'c4f78be1a8f14da0ab49ce1162348a5e' }
const legalEmployer = 'DH Healthcare Software Services India Private Limited'
const detailRoot = JOBS_API_URL.slice(0, -'/jobs'.length)
const companyPage = '<html><head><title>Careers - Dedalus Global</title><link rel="canonical" href="'
  + CAREERS_URL + '"></head><body><main><a href="' + JOB_OFFERS_URL + '">Our Job Offers</a></main></body></html>'
const offersPage = '<html><body><main><a href="https://dedalus.wd3.myworkdayjobs.com/en-US/External">'
  + 'Go to open positions</a></main></body></html>'
const requestScheduler = { acquire: async () => () => {}, recordRateLimit() {} }

function listing(id, city = 'Bonn', locationsText = 'Germany') {
  return {
    title: 'Software Engineer ' + id,
    externalPath: '/job/' + city + '/Software-Engineer-' + id + '_JR' + (100000 + id),
    locationsText, postedOn: 'Posted 11 Days Ago', bulletFields: ['JR' + (100000 + id)],
  }
}

function roleDetail(row, { unresolved = false, employer = legalEmployer } = {}) {
  const url = WORKDAY_BOARD_URL + row.externalPath
  const location = unresolved ? 'Remote' : 'IND - Chennai'
  return {
    jobPostingInfo: {
      id: 'b'.repeat(32), title: row.title, externalUrl: url, jobPostingSiteId: 'External',
      jobPostingId: url.split('/').at(-1), jobReqId: row.bulletFields[0],
      location, country: unresolved ? null : india,
      jobRequisitionLocation: unresolved ? null : { descriptor: location, country: india },
      additionalLocations: [], posted: true, canApply: true, startDate: today,
      jobDescription: '<p>Build and maintain reliable software integrations for healthcare teams.</p>'
        + '<p>Investigate integration issues, review designs, and document changes for customers.</p>',
    },
    hiringOrganization: { name: employer },
  }
}

function reply(url, body, { status = 200, type = 'text/html', extra = {} } = {}) {
  const response = new Response(body, { status, headers: { 'Content-Type': type, ...extra } })
  Object.defineProperty(response, 'url', { value: url })
  return response
}

function replay(t, {
  finalRole = listing(21, 'IND---Chennai', 'IND - Chennai'), unresolved = false, blocked = false,
  truncated = false, employer, publisher = companyPage, offers = offersPage,
} = {}) {
  const foreign = Array.from({ length: 20 }, (_, index) => listing(index + 1))
  const href = finalRole && detailRoot + finalRole.externalPath
  const calls = []
  t.mock.method(globalThis, 'fetch', async (input, request) => {
    const url = String(input), method = request?.method ?? 'GET'
    calls.push({ url, method, body: request?.body && JSON.parse(request.body) })
    if (url === CAREERS_URL && method === 'GET') return reply(url, publisher)
    if (url === JOB_OFFERS_URL && method === 'GET') return reply(url, offers)
    if (url === WORKDAY_BOARD_URL && method === 'GET') {
      return blocked ? reply(url, null, { status: 429, extra: { 'cf-mitigated': 'challenge' } })
        : reply(url, '<html><body>Dedalus Workday careers</body></html>')
    }
    if (url === JOBS_API_URL && method === 'POST') {
      const body = JSON.parse(request.body)
      assert.deepEqual(body.appliedFacets, {})
      assert.equal(body.searchText, '')
      assert.equal(body.limit, 20)
      assert.ok([0, 20].includes(body.offset))
      return reply(url, JSON.stringify({
        total: foreign.length + Number(Boolean(finalRole)),
        jobPostings: body.offset === 0 ? foreign : truncated || !finalRole ? [] : [finalRole],
        userAuthenticated: false, facets: [],
      }), { type: 'application/json' })
    }
    if (url === href && method === 'GET') {
      return reply(url, JSON.stringify(roleDetail(finalRole, { unresolved, employer })), { type: 'application/json' })
    }
    assert.fail('Unexpected Dedalus request to ' + url)
  })
  return {
    calls, finalRole,
    run: () => registered.run({ now, requestScheduler, requestTimeoutMs: 1500, retryBaseDelayMs: 0 }),
  }
}

test('registered Dedalus finds the India role on page two without an advertised India facet', async t => {
  const io = replay(t)
  const jobs = await io.run()
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].company, 'Dedalus')
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].nativeEmployer, legalEmployer)
  assert.equal(jobs[0].requisitionId, io.finalRole.bulletFields[0])
  assert.equal(jobs[0].postingDate, today)
  assert.equal(jobs[0].sourceUrl, WORKDAY_BOARD_URL + io.finalRole.externalPath)
  assert.match(jobs[0].jobDescription, /Investigate integration issues/)
  const inventory = jobs[WORKDAY_COUNTRY_INVENTORY_PROOF].boards[0]
  assert.equal(inventory.observedIndia, 1)
  assert.equal(inventory.reportedTotal, 21)
  assert.equal(inventory.reconciliation.initial.sha256, inventory.reconciliation.closing.sha256)
  assert.deepEqual(io.calls.filter(call => call.method === 'POST').map(call => call.body.offset), [0, 20, 0, 20, 0])
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Dedalus leaves an unresolved worksite out of the India results without certifying a zero', async t => {
  const io = replay(t, { finalRole: listing(21, 'Remote', 'Remote'), unresolved: true })
  const jobs = await io.run()
  assert.equal(jobs.length, 0)
  assert.equal(jobs[WORKDAY_COUNTRY_INVENTORY_PROOF].boards[0].unresolvedCountryRoles.length, 1)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('a board with explicit foreign listings still leaves Dedalus company-wide coverage open', async t => {
  const io = replay(t, { finalRole: null })
  const jobs = await io.run()
  assert.equal(jobs.length, 0)
  assert.equal(jobs[WORKDAY_COUNTRY_INVENTORY_PROOF].boards[0].countryScopeComplete, true)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Dedalus rejects an incomplete second page', async t => {
  const io = replay(t, { truncated: true })
  await assert.rejects(io.run(), error => error.name === 'WorkdayJobsApiContractError' && error.abortRetries === true)
  assert.ok(io.calls.some(call => call.body?.offset === 20))
})

test('Dedalus rejects an India role attributed to an unrelated employer', async t => {
  await assert.rejects(replay(t, { employer: 'Another legal company' }).run(), /employer unavailable or mismatched/)
})

test('Dedalus stops at a Workday access challenge without requesting the jobs API', async t => {
  const io = replay(t, { blocked: true })
  await assert.rejects(io.run(), error => error.accessChallenge === true && error.abortRetries === true)
  assert.deepEqual(io.calls.map(call => call.url), [CAREERS_URL, JOB_OFFERS_URL, WORKDAY_BOARD_URL])
})

test('Dedalus stops if its corporate page delegates to an unrelated jobs publisher', async t => {
  const io = replay(t, { publisher: companyPage.replace(JOB_OFFERS_URL, 'https://example.com/jobs') })
  await assert.rejects(io.run(), /no longer declares its job-offers page/)
  assert.deepEqual(io.calls.map(call => call.url), [CAREERS_URL])
})

test('Dedalus rejects a hidden Workday handoff before requesting its board', async t => {
  const io = replay(t, { offers: offersPage.replace('<a ', '<a hidden ') })
  await assert.rejects(io.run(), /company scope|workday|country/i)
  assert.deepEqual(io.calls.map(call => call.url), [CAREERS_URL, JOB_OFFERS_URL])
})

test('Dedalus respects a pre-aborted caller before any public read', async () => {
  const cause = Error('Caller canceled')
  await assert.rejects(createDedalusScraper().run({ signal: AbortSignal.abort(cause) }), error => error === cause)
})
