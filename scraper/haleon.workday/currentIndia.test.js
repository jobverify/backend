import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { BOARD, CORPORATE, detailURL, indiaSearchURL, ORIGIN } from './parser.js'
import { run } from './script.js'

const now = () => '2026-12-30T00:00:00.000Z'
const clientPath = '/gen/js/pcsxPwa.0123456789abcdef.js'
const row = {
  id: 563705893211478,
  name: 'Quality Engineer',
  displayJobId: '550135',
  atsJobId: '550135',
  positionUrl: '/careers/job/563705893211478',
  locations: ['India - Karnataka - Bengaluru R&D', 'London, United Kingdom'],
  standardizedLocations: ['Sompura, KA, IN', 'London, England, GB'],
  postedTs: Date.parse('2026-12-20T00:00:00Z') / 1000,
}
const applicationUrl = 'https://gsknch.wd3.myworkdayjobs.com/GSKCareers/job/India---Karnataka---Bengaluru/Quality-Engineer_550135/apply?source=Eightfold'

function nativeFixture({ position = row, filters = { includeRemote: ['1'], includeRelocation: ['0'] } } = {}) {
  const calls = []
  const board = '<link rel="canonical" href="' + BOARD + '">'
    + '<meta property="og:title" content="Careers at Haleon">'
    + '<script>window._EF_GROUP_ID = "haleon.com"</script>'
    + '<script src="' + clientPath + '"></script>'
  const client = "'/api/pcsx/search?domain=' + tenant + '&query=' + query + '&location=' + location + '&start=' + start + '&sort_by=' + sort"
  const listing = { count: position ? 1 : 0, sortBy: 'distance', appliedFilters: filters, positions: position ? [position] : [] }
  const detail = {
    ...position,
    publicUrl: ORIGIN + position?.positionUrl,
    jobDescription: '<p>Lead quality reviews with engineers and suppliers. Maintain production records and document corrective actions.'
      + ' Review validation reports and help the team improve its manufacturing processes.</p>',
    positionUserActions: { applyAction: { status: 'link_off', applyUrl: applicationUrl } },
  }
  const envelope = data => JSON.stringify({ status: 200, data })
  const bodies = new Map([
    [CORPORATE, ['text/html', '<a href="' + BOARD + '">Search careers</a>']],
    [BOARD, ['text/html', board]],
    [ORIGIN + clientPath, ['text/javascript', client]],
    [indiaSearchURL(0), ['application/json', envelope(listing)]],
    [detailURL(row.id), ['application/json', envelope(detail)]],
  ])
  const transport = async url => {
    calls.push(url)
    assert.ok(bodies.has(url), 'Unexpected request ' + url)
    const [type, body] = bodies.get(url)
    return { url, status: 200, headers: { 'content-type': type }, body: Buffer.from(body), bodyComplete: true }
  }
  return { calls, transport }
}

test('Haleon reconciles the current India search and preserves an authored multi-country role', async () => {
  const { calls, transport } = nativeFixture()
  const jobs = await run({ transport, now })

  assert.deepEqual(calls, [CORPORATE, BOARD, ORIGIN + clientPath, indiaSearchURL(0), detailURL(row.id), indiaSearchURL(0)])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].city, null)
  assert.deepEqual(jobs[0].locations, [row.locations[0]])
  assert.deepEqual(jobs[0].nativeLocationLabels, row.locations)
  assert.equal(jobs[0].applyUrl, applicationUrl)
  assert.equal(jobs[0].postingDate, '2026-12-20T00:00:00.000Z')
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'complete-inventory')
  assert.equal(evidence.indiaFacetCount, 1)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
})

test('Haleon holds a search role with conflicting native country evidence', async () => {
  const { transport } = nativeFixture({ position: { ...row, standardizedLocations: ['Sompura, Karnataka, GB', 'London, England, GB'] } })
  await assert.rejects(() => run({ transport, now }), error => error.code === 'NATIVE_HTML_INCOMPLETE'
    && error.nativeEvidence.failures.some(failure => /country evidence conflicts/.test(failure.message)))
})

test('Haleon treats an unexpected search filter or an uncorroborated zero as incomplete', async () => {
  const changedFilter = nativeFixture({ filters: { includeRemote: ['0'], includeRelocation: ['0'] } })
  await assert.rejects(() => run({ transport: changedFilter.transport, now }), error => error.code === 'NATIVE_HTML_INCOMPLETE'
    && error.nativeEvidence.failures.some(failure => /listing filter or ordering changed/.test(failure.message)))

  const empty = nativeFixture({ position: null })
  const jobs = await run({ transport: empty.transport, now })
  const evidence = readInventoryEvidence(jobs)
  assert.equal(jobs.length, 0)
  assert.equal(evidence.reportedTotal, 0)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.lifecycleCleanupAllowed, false)
})
