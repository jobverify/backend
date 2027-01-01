import assert from 'node:assert/strict'
import test from 'node:test'
import { buildScrapers } from '../../scraper-support/providers/index.js'
import { finishCurrentKekaInventory } from '../../scraper-support/shared/kekaCurrentSourceScope.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const about = 'https://www.olyv.co.in/about-us'
const root = 'https://smartcoin.keka.com/careers/'
const handoff = root.slice(0, -1)
const identifier = 'a6d6f744-09bc-4a25-8a31-edb4868b09bc'
const portal = `https://smartcoin.keka.com/ats/documents/${identifier}/careerportal/test.html`
const renderer = `${root}api/embedjobs/js/${identifier}`
const active = `${root}api/embedjobs/default/active/${identifier}`
const board = `${root}api/jobs/default/active`
const roleUrl = id => `${root}jobdetails/${id}`
const roles = [
  { id: 101, title: 'Example product engineer' },
  { id: 102, title: 'Example data analyst' },
  { id: 103, title: 'Example support specialist' },
].map(role => ({
  ...role,
  description: '<p>Work with product and engineering colleagues to document customer needs, review issues and improve delivery workflows.</p>',
  publishedOn: '2026-12-29',
  jobLocations: [{ id: 123, name: 'Bengaluru', city: 'Bengaluru', state: 'Karnataka', countryCode: 'IN', countryName: 'India' }],
}))

// Synthetic public documents and roster payloads exercise the normal registered adapter.
function fixture({ missingStatus = 404, disagree = true } = {}) {
  const calls = []
  const bodies = new Map([
    [about, `<p>SmartCoin Financials Pvt. Ltd.</p><a href="${handoff}">Careers</a>`],
    [handoff, `<script>fetch('${portal}');</script>`],
    [portal, `<script>window.khConfig = { identifier: '${identifier}', domain: '${root}' };</script><script src="${renderer}"></script>`],
    [renderer, [
      'api/organization/${portalName}/careerportalinfo', 'api/embedjobs/${portalName}/active/',
      'jobdetails/', 'job.jobLocations', 'khConfig.identifier',
    ].join('\n')],
    [`${root}api/organization/default/careerportalinfo`, JSON.stringify({
      name: 'Jobs at Olyv', shortName: 'Jobs at Olyv', careersPortalDomain: 'smartcoin.keka.com',
    })],
    [active, JSON.stringify(roles)],
    [board, JSON.stringify(roles)],
    [`${root}api/embedjobs/grouplinkstatus/${identifier}`, '{"isGroupLinked":false}'],
    [`${root}api/organization/grouplinkstatus`, '{"isGroupLinked":false}'],
    ...roles.map(role => [roleUrl(role.id), `<article selectedjobid="${role.id}">
      <h1 title="${role.title}">${role.title}</h1>
      <div class="job-description-container">${role.description}</div>
    </article>`]),
  ])

  return {
    calls,
    async fetchImpl(url) {
      calls.push(url)
      assert.ok(bodies.has(url), `Unexpected request to ${url}`)
      const status = url === roleUrl(101) ? missingStatus : 200
      const body = url === roleUrl(102) && disagree ? '<h1>Another vacancy</h1>' : bodies.get(url)
      const response = new Response(body, { status })
      return Object.defineProperty(response, 'url', { value: url })
    },
  }
}

const source = () => buildScrapers().find(scraper => scraper.name === 'smartcoin')

test('SmartCoin keeps a verified role when other details disappear or contradict the roster', async () => {
  const { calls, fetchImpl } = fixture()
  const jobs = await source().run({ fetchImpl })

  assert.deepEqual(jobs.map(job => job.jobId), ['103'])
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(jobs[0].sourceListingComplete, false)
  assert.equal(jobs[0].lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.closingRosterMatched, true)
  assert.deepEqual(jobs.nativeCollectionEvidence.detailFailures, [
    { id: '101', reason: 'native-detail-unavailable', status: 404 },
    { id: '102', reason: 'native-detail-disagrees-with-listing' },
  ])
  assert.deepEqual(calls.filter(url => url === board), [board, board])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('SmartCoin stops at a publisher access denial during the detail read', async () => {
  const { calls, fetchImpl } = fixture({ missingStatus: 403, disagree: false })
  await assert.rejects(source().run({ fetchImpl }), { httpStatus: 403, failureKind: 'blocked_or_access_denied' })
  assert.equal(calls.at(-1), roleUrl(101))
})

test('a detail failure keeps an otherwise reconciled Keka roster incomplete', () => {
  const jobs = finishCurrentKekaInventory([{ jobId: '103' }], {
    raw: [{ id: 101 }, { id: 103 }],
    detailFailures: [{ id: '101', reason: 'native-detail-unavailable' }],
    scope: { gaps: new Set() },
    evidence: { surface: active, firstParty: true, pagesFetched: 2 },
  })

  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.reportedTotal, 2)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.equal(jobs[0].sourceListingComplete, false)
  assert.equal(jobs[0].lifecycleCleanupAllowed, false)
})
