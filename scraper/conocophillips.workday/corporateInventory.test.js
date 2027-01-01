import assert from 'node:assert/strict'
import test from 'node:test'

import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { CORPORATE_BOARD, CORPORATE_HOME, verifyCorporateIndiaInventory } from './corporateInventory.js'

const workday = 'https://conocophillips.wd1.myworkdayjobs.com/External/'
const now = () => '2026-12-30T00:00:00.000Z'
const positions = [
  { id: 'REQ-1001', title: 'Natural Gas Scheduler', locations: ['HOUSTON, TEXAS'], filters: ['united-states'] },
  { id: 'REQ-1002', title: 'Finance Analyst', locations: ['QATAR', 'KUALA LUMPUR, WILAYAH PERSEKUTUAN KUALA LUMPUR'], filters: ['qatar-2', 'malaysia'] },
]
const options = [['', 'ALL LOCATIONS'], ['united-states', 'United States'], ['qatar-2', 'Qatar'], ['malaysia', 'Malaysia']]

function listings(rows, filter, pagination) {
  const cards = rows.map(({ id, title, locations }) => `<li class="job_search_list_row">
    <h2 class="job_search_list_item_title">${title}</h2>
    <div class="job_search_list_grid_item"><div class="job_search_list_item_col_title">Location</div>
      <ul class="job_search_list_item_value_list">${locations.map(location => `<li>${location}</li>`).join('')}</ul></div>
    <div class="job_search_list_grid_item"><div class="job_search_list_item_col_title">Job ID</div>
      <div class="job_search_list_item_col_value">${id}</div></div>
    <a class="job_search_list_item_link" href="${workday}job/Worksite/Role_${id}" aria-label="Apply for ${title}">Apply</a>
  </li>`).join('')
  const choices = options.map(([value, label]) => `<option value="${value}"${value && value === filter ? ' selected' : ''}>${label}</option>`).join('')
  return `<link rel="canonical" href="${CORPORATE_BOARD}"><h1 id="page_title">Search Open Jobs</h1>
    <form method="GET" action="" class="filter_complex_form"><select name="location">${choices}</select></form>
    <ul id="item_list" aria-label="Job Search Results">${cards}</ul>${pagination ? '<a rel="next" href="?page=2">Next</a>' : ''}`
}

function fixture({ change = rows => rows, pagination = false } = {}) {
  const calls = []
  const fetchImpl = async (url, init) => {
    const isClosing = calls.includes(url)
    calls.push(url)
    let body, status = 200
    if (url === workday) {
      body = '<h1>Too Many Requests</h1>'; status = 429
    } else if (url === CORPORATE_HOME) {
      body = `<link rel="canonical" href="${CORPORATE_HOME}"><a href="${workday}">Candidate home</a><a href="${CORPORATE_BOARD}">Search</a>`
    } else {
      assert.ok(url === CORPORATE_BOARD || url.startsWith(CORPORATE_BOARD + '?location='), 'Unexpected request ' + url)
      assert.equal(init.method, 'GET')
      assert.equal(init.credentials, 'omit')
      const filter = new URL(url).searchParams.get('location') ?? ''
      const rows = positions.filter(role => !filter || role.filters.includes(filter))
      body = listings(change(structuredClone(rows), filter, isClosing), filter, pagination && !filter)
    }
    const response = new Response(body, { status, headers: { 'content-type': 'text/html' } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  }
  return { calls, fetchImpl }
}

test('ConocoPhillips verifies the public India scope through its corporate roster when Workday access is limited', async t => {
  const { calls, fetchImpl } = fixture()
  t.mock.method(globalThis, 'fetch', fetchImpl)
  const provider = getScraperCatalog().find(p => p.source === 'conocophillips')
  const jobs = await createCatalogScraper(provider).run({ fetchImpl, now })
  const evidence = readInventoryEvidence(jobs)
  assert.deepEqual([...jobs], [])
  assert.equal(evidence.status, 'verified-empty')
  assert.equal(evidence.surface, CORPORATE_BOARD)
  assert.equal(evidence.indiaFacetCount, 0)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount, 2)
  assert.equal(jobs.nativeCollectionEvidence.openingAndClosingMatch, true)
  assert.deepEqual(calls.filter(url => url.startsWith(workday)), [workday])
  assert.equal(calls.filter(url => url === CORPORATE_BOARD).length, 2)
})

test('ConocoPhillips needs a supported country for every published worksite', async () => {
  for (const worksite of ['Remote', 'Bengaluru, India']) {
    const { fetchImpl } = fixture({ change(rows) { rows[0].locations = [worksite]; return rows } })
    await assert.rejects(verifyCorporateIndiaInventory({ fetchImpl, now }), /unresolved|India posting/)
  }
})

test('ConocoPhillips rejects incomplete country filters, pagination and closing drift', async () => {
  const missing = fixture({ change(rows, filter) { return filter === 'malaysia' ? [] : rows } })
  const pagination = fixture({ pagination: true })
  const drift = fixture({ change(rows, filter, isClosing) { return !filter && isClosing ? rows.slice(1) : rows } })
  await assert.rejects(verifyCorporateIndiaInventory({ fetchImpl: missing.fetchImpl, now }), /empty or incomplete/)
  await assert.rejects(verifyCorporateIndiaInventory({ fetchImpl: pagination.fetchImpl, now }), /additional result pages/)
  await assert.rejects(verifyCorporateIndiaInventory({ fetchImpl: drift.fetchImpl, now }), /roster changed/)
})
