import assert from 'node:assert/strict'
import test from 'node:test'
import { MATRIMONYCOM_CATALOG as provider } from '../../scraper/matrimonycom/catalog.js'
import { run } from '../../scraper/matrimonycom/script.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'

const { companyCareerPage: careers, jobListingsUrl: portal, portalOrigin: origin, jobsApiUrl: roster } = provider
const api = origin + '/api/cp/rest/altone/cp/'
const program = origin + '/main-TEST.js'
const publisher = '<title>Careers at Matrimony.com</title><link rel="canonical" href="' + careers + '">'
  + '<a href="' + portal + '">Apply Now</a><a href="' + portal + '">Begin here!</a>'
const shell = '<title>Candidate Portal</title><base href="/">'
  + '<app-root data-testid="src-index-app-root-page-1"></app-root><script type="module" src="main-TEST.js"></script>'
const script = '/api/cp/rest/altone/cp/; this.http.get(this.orgUrl+`urlinfo`); '
  + 'this.makePostReq(`jobs/v1?offset=`+t); this.offset=0,this.limit=45'
const payload = (response, fields = {}) => JSON.stringify({ messageCode: { code: 200, messages: 'success' }, response, ...fields })
const packet = (url, body, options = {}) => ({ url, body, status: 200, method: 'GET', type: 'text/html', ...options })
const config = packet(api + 'urlinfo', payload({ url: new URL(origin).hostname, title: '' }), { type: 'application/json' })
const search = (rows, total) => packet(roster, payload(rows, { totalRecords: total }), { type: 'application/json', method: 'POST' })
const zero = search([], 0)
const prefix = [packet(careers, publisher), packet(portal, shell, { status: 404 }),
  packet(program, script, { type: 'application/javascript' }), config]

function closedWorld(packets) {
  let reads = 0
  return {
    async fetchImpl(url, options) {
      const row = packets[reads++]
      assert.equal(url, row?.url)
      assert.equal(options.method, row.method)
      assert.equal(options.body, row.method === 'POST' ? '{}' : undefined)
      assert.equal(options.credentials, 'omit')
      assert.equal(options.redirect, 'manual')
      const response = new Response(row.body, { status: row.status, headers: { 'content-type': row.type, ...row.headers } })
      Object.defineProperty(response, 'url', { value: row.url })
      return response
    },
    assertComplete() { assert.equal(reads, packets.length) },
  }
}

test('Matrimony.com follows the exact declared listing and verifies two scoped empty roster reads', async () => {
  const transport = closedWorld([...prefix, zero, zero])
  const jobs = await run({ fetchImpl: transport.fetchImpl })
  transport.assertComplete()
  const inventory = readInventoryEvidence(jobs)
  assert.equal(jobs.length, 0)
  assert.equal(inventory.status, 'verified-empty')
  assert.equal(inventory.surface, roster)
  assert.equal(inventory.pagesFetched, 2)
  assert.equal(inventory.reportedTotal, 0)
  assert.equal(inventory.indiaFacetCount, 0)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Matrimony.com requires the currently published listing path instead of a tenant root or mixed CTA destinations', async () => {
  const historic = closedWorld([packet(careers, publisher.replaceAll(portal, origin + '/'))])
  await assert.rejects(run({ fetchImpl: historic.fetchImpl }), /official careers listing handoff changed/)
  historic.assertComplete()

  const mixed = closedWorld([packet(careers, publisher.replace(portal, 'https://different.example/portal/job/joblist'))])
  await assert.rejects(run({ fetchImpl: mixed.fetchImpl }), /official careers listing handoff changed/)
  mixed.assertComplete()
})

test('Matrimony.com preserves the hold when the roster changes from empty to nonempty', async () => {
  const transport = closedWorld([...prefix, zero, search([{ jobCode: 'X1', jobTitle: 'Engineer' }], 1)])
  const jobs = await run({ fetchImpl: transport.fetchImpl })
  transport.assertComplete()
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Matrimony.com stops at a challenge on the exact listing before trying the declared client', async () => {
  const gate = packet(portal, shell, { status: 404, headers: { 'cf-mitigated': 'challenge' } })
  const transport = closedWorld([prefix[0], gate])
  await assert.rejects(run({ fetchImpl: transport.fetchImpl }), error => error.accessChallenge === true
    && error.failureKind === 'blocked_or_access_denied' && error.abortRetries === true)
  transport.assertComplete()
})

test('Matrimony.com holds a valid portal shell when the native company hostname fails to match', async () => {
  const mismatch = packet(config.url, payload({ url: 'unrelated.peoplestrong.com' }), { type: 'application/json' })
  const transport = closedWorld([...prefix.slice(0, -1), mismatch])
  await assert.rejects(run({ fetchImpl: transport.fetchImpl }), /tenant identity changed/)
  transport.assertComplete()
})
