import assert from 'node:assert/strict'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { RECRUITING_PAGE, WORKABLE_BOARD } from './currentBoard.js'

const tenant = 'crewbloom'
const uid = '53568b5e-6585-43a9-930b-705aec25df28'
const accountURL = `https://apply.workable.com/api/v1/accounts/${tenant}?full=true`
const listingURL = `https://apply.workable.com/api/v3/accounts/${tenant}/jobs`
const detailURL = id => `https://apply.workable.com/api/v2/accounts/${tenant}/jobs/${id}`
const now = () => '2026-12-30T09:00:00.000Z'
const posting = ({ title, department, shortcode, id, description, hidden = false }) => {
  const location = { countryCode: 'IN', country: 'India', city: '', region: null, hidden }
  return { id, shortcode, title, department, description: `<p>${description}</p>`, location, locations: [location],
    accountUid: uid, state: 'published', approvalStatus: 'approved', isInternal: false, remote: true, workplace: 'remote',
    published: '2026-12-29T00:00:00.000Z', code: '', type: 'part' }
}
const roles = [
  posting({ id: 1, shortcode: 'INTERNAL01', title: 'Growth Specialist', department: ['Operations & Compliance'],
    description: 'CrewBloom is looking for a specialist to maintain our search reporting.' }),
  posting({ id: 2, shortcode: 'CLIENT0001', title: 'Community Manager', department: ['CLIENT-BASED'],
    description: 'CrewBloom is looking for a remote community manager on behalf of our client.' }),
  posting({ id: 3, shortcode: 'PROSPECT01', title: 'Join Our Talent Pool - Future Remote Opportunities', department: [],
    description: 'Join our talent pool to be considered for future roles as new requests arise.' }),
  posting({ id: 4, shortcode: 'HIDDEN0001', title: 'Outreach Specialist', department: ['CLIENT-BASED'], hidden: true,
    description: 'Support outreach and book meetings with new prospects.' }),
]

function replay(context, { closedLink = WORKABLE_BOARD, desktopStyle = '', deny = false, fixtureRoles = roles,
  closingDetail = detail => detail } = {}) {
  let clock = Date.parse(now()), snapshot = 0
  context.mock.method(Date, 'now', () => { clock += 1700; return clock })
  const calls = []
  const account = { id: 598445, uid, subdomain: tenant, name: 'CrewBloom', url: 'https://crewbloom.com/' }
  return { calls, now, async fetchImpl(url, init) {
    const method = url === listingURL ? 'POST' : 'GET'
    assert.equal(init.method, method)
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    calls.push([url, method])
    let body, status = 200, type = 'application/json'
    if (url === RECRUITING_PAGE) {
      const link = ++snapshot === 1 ? WORKABLE_BOARD : closedLink
      type = 'text/html'
      status = deny ? 403 : 200
      body = `<head><link rel="canonical" href="${RECRUITING_PAGE}"><style>
        @media (max-width: 767px) { .elementor .elementor-hidden-mobile { display:none } }
        @media (min-width: 768px) { .elementor .elementor-hidden-desktop { display:none } }
        ${desktopStyle}</style></head><header class="elementor">
        <nav class="elementor-hidden-mobile"><a href="${link}">Explore Remote Roles</a></nav>
        <nav class="elementor-hidden-desktop"><a href="${link}">Explore Remote Roles</a></nav></header>`
    } else if (url === accountURL) body = account
    else if (url === listingURL) {
      assert.equal(init.headers['Content-Type'], 'application/json')
      const request = JSON.parse(init.body)
      assert.deepEqual(request.workplace, [])
      assert.equal(Object.hasOwn(request, 'remote'), false)
      if (request.token === 'second-page') body = { total: fixtureRoles.length, results: fixtureRoles.slice(2) }
      else {
        assert.equal(request.token, undefined)
        body = { total: fixtureRoles.length, results: fixtureRoles.slice(0, 2), nextPage: 'second-page' }
      }
    } else {
      body = fixtureRoles.find(role => detailURL(role.shortcode) === url)
      if (body && snapshot === 2) body = closingDetail(body)
    }
    assert.ok(body, `Unexpected public read ${url}`)
    const response = new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status, headers: { 'content-type': type },
    })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } }
}

const registered = () => createCatalogScraper(getScraperCatalog().find(entry => entry.source === tenant))
const cycle = [RECRUITING_PAGE, accountURL, listingURL, listingURL, ...roles.map(role => detailURL(role.shortcode))]

test('CrewBloom reconciles its employer-owned board and keeps placement and intake records out of direct hiring', async context => {
  const replayInput = replay(context)
  const jobs = await registered().run(replayInput)
  assert.deepEqual(replayInput.calls.map(([url]) => url), [...cycle, ...cycle])
  assert.deepEqual(jobs.map(job => job.jobId), ['INTERNAL01'])
  assert.equal(jobs[0].requisitionId, null)
  assert.equal(jobs[0].employmentType, 'Part-time')
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].companyCareerPage, RECRUITING_PAGE)
  assert.equal(jobs.nativeCollectionEvidence.openingPublishedRecords, 4)
  assert.equal(jobs.nativeCollectionEvidence.closingPublishedRecords, 4)
  assert.deepEqual(jobs.nativeCollectionEvidence.holds, [])
  assert.deepEqual(jobs.nativeCollectionEvidence.exclusions.map(exclusion => [exclusion.id, exclusion.reason]), [
    ['CLIENT0001', 'client-placement'], ['PROSPECT01', 'talent-intake'], ['HIDDEN0001', 'client-placement'],
  ])
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 1)
  assert.equal(jobs[0].sourceListingComplete, true)
  assert.equal(jobs[0].sourceScopeComplete, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('CrewBloom holds its own vacancy when the India worksite is hidden', async context => {
  const fixtureRoles = roles.map(role => role.shortcode === 'HIDDEN0001' ? { ...role, department: ['INTERNAL'] } : role)
  const jobs = await registered().run(replay(context, { fixtureRoles }))
  assert.deepEqual(jobs.map(job => job.jobId), ['INTERNAL01'])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.ok(jobs.nativeCollectionEvidence.holds.some(hold => hold.id === 'HIDDEN0001' && hold.reason === 'india-location-hidden'))
})

test('CrewBloom leaves an explicitly foreign hidden vacancy outside the India roster', async context => {
  const location = { countryCode: 'PH', country: 'Philippines', city: '', region: null, hidden: true }
  const foreign = { ...posting({ title: 'Account Specialist', department: ['INTERNAL'], shortcode: 'FOREIGN001', id: 5,
    description: 'Maintain account records and coordinate customer requests.' }), location, locations: [location] }
  const input = replay(context, { fixtureRoles: [...roles, foreign] })
  const jobs = await registered().run(input)
  assert.deepEqual(jobs.map(job => job.jobId), ['INTERNAL01'])
  assert.ok(input.calls.every(([url]) => url !== detailURL(foreign.shortcode)))
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(jobs.nativeCollectionEvidence.hiddenForeignPostings, 1)
})

test('CrewBloom requires a stable owned detail before excluding a hidden client placement', async context => {
  const jobs = await registered().run(replay(context, { closingDetail: detail => detail.shortcode === 'HIDDEN0001'
    ? { ...detail, description: detail.description + '<p>Prepare progress reports.</p>' } : detail }))
  assert.deepEqual(jobs.map(job => job.jobId), ['INTERNAL01'])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.ok(jobs.nativeCollectionEvidence.pairedRosterIssues.includes('closing-excluded-native-role-details-changed:HIDDEN0001'))
})

test('CrewBloom terminates on denied access or a stylesheet-hidden employer handoff', async context => {
  const denied = replay(context, { deny: true })
  await assert.rejects(registered().run(denied), error => error.httpStatus === 403 && error.abortRetries === true)
  assert.deepEqual(denied.calls, [[RECRUITING_PAGE, 'GET']])

  const hidden = replay(context, { desktopStyle: '.elementor-hidden-mobile { display:none }' })
  await assert.rejects(registered().run(hidden), /active full-board careers handoff unavailable/)
  assert.deepEqual(hidden.calls, [[RECRUITING_PAGE, 'GET']])
})

test('a changed closing link cannot close the CrewBloom roster', async context => {
  const changed = replay(context, { closedLink: 'https://apply.workable.com/other/' })
  await assert.rejects(registered().run(changed), /active full-board careers handoff unavailable/)
  assert.deepEqual(changed.calls.map(([url]) => url), [...cycle, RECRUITING_PAGE])
})
