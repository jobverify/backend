import assert from 'node:assert/strict'
import test from 'node:test'
import { LIVPURE_CATALOG as provider } from '../../scraper/livpure/catalog.js'
import { run } from '../../scraper/livpure/script.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'

const { homepageUrl: home, jobListingsUrl: portal, portalOrigin: origin, jobsApiUrl: roster } = provider
const api = origin + '/api/cp/rest/altone/cp/'
const program = origin + '/main-TEST.js'
const homepage = '<title>Livpure RO Water Purifier on Rent</title><link rel="canonical" href="' + home + '">'
  + '<a href="' + portal + '">Careers</a>'
const shell = '<title>Candidate Portal</title><base href="/">'
  + '<app-root data-testid="src-index-app-root-page-1"></app-root><script type="module" src="main-TEST.js"></script>'
const script = '/api/cp/rest/altone/cp/; this.http.get(this.orgUrl+`urlinfo`); '
  + 'this.makePostReq(`jobs/v1?offset=`+t); this.offset=0,this.limit=45'
const body = (response, properties = {}) => JSON.stringify({ messageCode: { code: 200, messages: 'success' }, response, ...properties })
const packet = (url, value, { status = 200, method = 'GET', type = 'text/html' } = {}) => ({ url, value, status, method, type })
const app = packet(portal, shell, { status: 404 })
const tenant = packet(api + 'urlinfo', body({ url: new URL(origin).hostname, title: '' }), { type: 'application/json' })
const search = (rows, total) => packet(roster, body(rows, { totalRecords: total }), { type: 'application/json', method: 'POST' })
const zero = search([], 0)
const prefix = [packet(home, homepage), app, packet(program, script, { type: 'application/javascript' }), tenant]

function closedWorld(packets) {
  let reads = 0
  return {
    async fetchImpl(url, options) {
      const packet = packets[reads++]
      assert.equal(url, packet?.url)
      assert.equal(options.method, packet.method)
      assert.equal(options.body, packet.method === 'POST' ? '{}' : undefined)
      assert.equal(options.credentials, 'omit')
      assert.equal(options.redirect, 'manual')
      const response = new Response(packet.value, { status: packet.status, headers: { 'content-type': packet.type } })
      Object.defineProperty(response, 'url', { value: packet.url })
      return response
    },
    assertComplete() { assert.equal(reads, packets.length) },
  }
}

test('Livpure verifies an empty configured board through its active 404 app shell and two explicit zeros', async () => {
  const transport = closedWorld([...prefix, zero, zero])
  const jobs = await run({ fetchImpl: transport.fetchImpl })
  transport.assertComplete()
  const evidence = readInventoryEvidence(jobs)
  assert.equal(jobs.length, 0)
  assert.equal(evidence.status, 'verified-empty')
  assert.equal(evidence.surface, roster)
  assert.equal(evidence.pagesFetched, 2)
  assert.equal(evidence.reportedTotal, 0)
  assert.equal(evidence.indiaFacetCount, 0)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Livpure holds changing roster coverage without claiming verified zero or returning metadata-only roles', async () => {
  const transport = closedWorld([...prefix, zero, search([{ jobCode: 'C1', title: 'Technical Associate' }], 1)])
  const jobs = await run({ fetchImpl: transport.fetchImpl })
  transport.assertComplete()
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Livpure rejects a missing native count before another inventory request', async () => {
  const transport = closedWorld([...prefix, packet(roster, body([]), { method: 'POST', type: 'application/json' })])
  await assert.rejects(run({ fetchImpl: transport.fetchImpl }), /did not establish a valid configured-board count/)
  transport.assertComplete()
})

test('Livpure refuses a mismatched public tenant identity', async () => {
  const other = packet(tenant.url, body({ url: 'other.peoplestrong.com', title: '' }), { type: 'application/json' })
  const transport = closedWorld([...prefix.slice(0, -1), other])
  await assert.rejects(run({ fetchImpl: transport.fetchImpl }), /tenant identity changed/)
  transport.assertComplete()
})

test('Livpure stops at real public access denial before requesting any portal asset', async () => {
  const transport = closedWorld([prefix[0], packet(portal, '<title>Access Denied</title>', { status: 403 })])
  await assert.rejects(run({ fetchImpl: transport.fetchImpl }), error => error.status === 403
    && error.abortRetries === true && error.failureKind === 'blocked_or_access_denied')
  transport.assertComplete()
})

test('Livpure requires an active same-tenant Careers anchor', async () => {
  const hidden = homepage.replace('<a href=', '<a hidden href=')
  const transport = closedWorld([packet(home, hidden)])
  await assert.rejects(run({ fetchImpl: transport.fetchImpl }), /official homepage Careers handoff changed/)
  transport.assertComplete()
})
