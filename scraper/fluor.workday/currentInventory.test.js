import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { run } from './script.js'
import { BOARD, CORPORATE, detailURL, searchURL, worksiteCountry } from './parser.js'

const now = () => '2026-12-30T01:34:00.000Z'
const roleId = 1099000001001
const india = 'Gurgaon, IN-HR, India'
const foreign = 'Houston, US-TX, USA'

function listing(id, locations) {
  return {
    id, name: 'Electrical Design Engineer', locations,
    ats_job_id: `open-${id}`, display_job_id: `R${id}`, isPrivate: false, type: 'ATS',
    t_create: 1798000000, t_update: 1798100000, canonicalPositionUrl: `${BOARD}/job/${id}`,
  }
}

function fixture({ indiaOpen = true, closingPageChanged = false, lastLocation = foreign } = {}) {
  const firstRole = listing(roleId, [indiaOpen ? india : foreign])
  const secondPageRole = listing(roleId + 10, [lastLocation])
  const positions = [firstRole, ...Array.from({ length: 9 }, (_, index) => listing(roleId + index + 1, [foreign]))]
  const payload = rows => ({ domain: 'fluor.com', isUserAuthenticated: false, isPcsEnabled: true,
    query: { query: '', location: '' }, count: 11, positions: rows })
  const calls = []

  function packet(url, payload, type) {
    return { url, status: 200, bodyComplete: true, headers: { 'content-type': type }, body: Buffer.from(payload) }
  }

  async function transport(url) {
    calls.push(url)
    if (url === CORPORATE) return packet(url, `<a href="${BOARD}">Search jobs</a>`, 'text/html')
    if (url === BOARD) return packet(url, `<code id="smartApplyData">${JSON.stringify(payload(positions))}</code>`, 'text/html')
    if (url === searchURL(0)) return packet(url, JSON.stringify(payload(positions)), 'application/json')
    if (url === searchURL(10)) {
      const changed = closingPageChanged && calls.filter(value => value === url).length === 2
      const row = changed ? { ...secondPageRole, t_update: secondPageRole.t_update + 1 } : secondPageRole
      return packet(url, JSON.stringify(payload([row])), 'application/json')
    }
    assert.equal(url, detailURL(roleId))
    assert.equal(indiaOpen, true)
    const data = {
      id: roleId, name: firstRole.name, atsJobId: firstRole.ats_job_id, displayJobId: firstRole.display_job_id,
      locations: firstRole.locations, standardizedLocations: ['Gurgaon, HR, IN'], publicUrl: firstRole.canonicalPositionUrl,
      positionUrl: `/careers/job/${roleId}`, postedTs: 1798200000, creationTs: 1798000000,
      jobDescription: '<p>Engineer electrical distribution systems for industrial projects. Review design specifications and verify installation drawings and equipment selections.</p>',
      workLocationOption: 'onsite', positionUserActions: { applyAction: { status: 'allowed' } },
    }
    return packet(url, JSON.stringify({ status: 200, data }), 'application/json')
  }

  return { transport, calls }
}

test('Fluor corroborates an explicitly written country with its region prefix', () => {
  assert.equal(worksiteCountry(india), 'India')
  assert.equal(worksiteCountry(foreign), 'United States')
  assert.equal(worksiteCountry('Piketon, OH, USA'), 'United States')
  assert.equal(worksiteCountry('British Columbia'), 'Canada')
  assert.equal(worksiteCountry('Houston, US-TX, India'), null)
  assert.equal(worksiteCountry('Vancouver, IN-TG, British Columbia'), null)
  assert.equal(worksiteCountry('Remote'), null)
})

test('Fluor returns verified India details after checking every closing page', async () => {
  const model = fixture({ lastLocation: 'British Columbia' })
  const jobs = await run({ transport: model.transport, now })
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(jobs[0].sourceListingComplete, true)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 11)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 1)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.deepEqual(model.calls.filter(url => url.startsWith(searchURL(0).split('?')[0])),
    [searchURL(0), searchURL(10), searchURL(0), searchURL(10)])
})

test('Fluor verifies India zero after reconciling a roster of explicit foreign worksites', async () => {
  const model = fixture({ indiaOpen: false })
  const jobs = await run({ transport: model.transport, now })
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'verified-empty')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 0)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('a changed later page or an unknown worksite keeps the verified India roles with incomplete scope', async () => {
  for (const options of [{ closingPageChanged: true }, { lastLocation: 'Remote' }]) {
    const model = fixture(options)
    const jobs = await run({ transport: model.transport, now })
    assert.equal(jobs.length, 1)
    assert.equal(jobs[0].sourceDetailComplete, true)
    assert.equal(jobs[0].sourceListingComplete, false)
    assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
    assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  }
})

test('the normal Fluor transport stops public reads after an upstream rate limit', async () => {
  const model = fixture()
  const requests = []
  async function fetchImpl(url) {
    requests.push(url)
    const packet = await model.transport(url)
    const restricted = url === searchURL(10)
    const response = new Response(restricted ? 'Rate limited' : packet.body,
      { status: restricted ? 429 : packet.status, headers: packet.headers })
    Object.defineProperty(response, 'url', { value: url })
    return response
  }
  await assert.rejects(run({ fetchImpl, now }), error =>
    error.nativeEvidence?.failures.some(failure => /HTTP 429/.test(failure.message)))
  assert.deepEqual(requests, [CORPORATE, BOARD, searchURL(0), searchURL(10)])
})
